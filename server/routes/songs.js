const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { getDb } = require('../db');
const { uploadsDir } = require('../config');
const requireAuth = require('../middleware/requireAuth');
const playlistRepo = require('../repo/playlistRepo');

const router = express.Router();
router.use(requireAuth); // before multer, so a signed-out upload never writes a file

const MAX_BYTES = 20 * 1024 * 1024;

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      const dir = uploadsDir();
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    // a random name; the original file name is never kept
    filename(req, file, cb) {
      cb(null, `${crypto.randomUUID()}.mp3`);
    },
  }),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5 },
  fileFilter(req, file, cb) {
    const okName = path.extname(file.originalname).toLowerCase() === '.mp3';
    const okType = file.mimetype === 'audio/mpeg' || file.mimetype === 'audio/mp3';
    if (!okName || !okType) return cb(badRequest('Only .mp3 files (audio/mpeg) are allowed'));
    cb(null, true);
  },
});

// An ID3 tag at the start, or an MPEG audio frame sync, within the first 4 KB.
function looksLikeMp3(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    if (n >= 3 && buf.toString('latin1', 0, 3) === 'ID3') return true;
    for (let i = 0; i + 1 < n; i++) {
      if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) return true;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

function removeFile(file) {
  try {
    fs.unlinkSync(file);
  } catch {
    /* already gone */
  }
}

const toSong = (row) => ({ id: row.id, title: row.title, band: row.band, url: `/uploads/${row.file_path}` });

router.get('/', (req, res) => {
  const rows = getDb()
    .prepare('SELECT id, title, band, file_path FROM songs WHERE user_id = ? ORDER BY id')
    .all(req.session.userId);
  res.json(rows.map(toSong));
});

router.post('/', upload.single('file'), (req, res) => {
  const stored = req.file ? req.file.path : null;
  const reject = (message) => {
    if (stored) removeFile(stored); // a rejected upload leaves nothing behind
    return res.status(400).json({ error: message });
  };

  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const band = typeof req.body.band === 'string' ? req.body.band.trim() : '';
  if (!title || !band) return reject('A song title and a band name are required');
  if (title.length > 200 || band.length > 200) return reject('Title and band must be 200 characters or fewer');
  if (!req.file) return reject('An MP3 file is required');
  if (!looksLikeMp3(stored)) return reject('That file is not a valid MP3');

  const id = Number(
    getDb()
      .prepare('INSERT INTO songs (user_id, title, band, file_path) VALUES (?, ?, ?, ?)')
      .run(req.session.userId, title, band, req.file.filename).lastInsertRowid
  );
  res.status(201).json({ song: toSong({ id, title, band, file_path: req.file.filename }) });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  // someone else's song is reported the same way as a missing one
  const owned = Number.isInteger(id)
    ? getDb().prepare('SELECT id FROM songs WHERE id = ? AND user_id = ?').get(id, req.session.userId)
    : null;
  if (!owned) return res.status(404).json({ error: 'Song not found' });

  const filePath = playlistRepo.deleteSong(id); // unlinks its nodes in every playlist, then the row
  if (filePath) removeFile(path.join(uploadsDir(), filePath));
  res.status(204).end();
});

module.exports = router;
