const express = require('express');
const { getDb } = require('../db');
const requireAuth = require('../middleware/requireAuth');
const repo = require('../repo/playlistRepo');
const { httpError } = require('../httpError');

const router = express.Router();
router.use(requireAuth);

// ---- helpers ----

const toSong = (s) => ({ id: s.id, title: s.title, band: s.band, url: `/uploads/${s.filePath}` });

// The response every route that touches a list sends: { playlist, nodes, current, op }.
// nodes comes from toArray(), and current is client state (M6), so it is null here.
function view(playlist, list, op = null) {
  return {
    playlist: {
      id: playlist.id,
      name: playlist.name,
      headId: list.head ? list.head.id : null,
      tailId: list.tail ? list.tail.id : null,
      size: list.size,
    },
    nodes: list.toArray().map((n) => ({ id: n.id, song: toSong(n.song), prevId: n.prevId, nextId: n.nextId })),
    current: null,
    op: op && {
      name: op.name,
      complexity: op.complexity,
      pointersChanged: op.pointersChanged,
      touched: Array.from(op.touched),
    },
  };
}

function toId(value) {
  const n = Number(value);
  return typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(n) ? n : null;
}

// The playlist named in the URL, if it belongs to the signed-in user.
// Someone else's playlist is reported the same way as a missing one.
function ownedPlaylist(req) {
  const id = toId(req.params.id);
  const row = id === null ? null : getDb().prepare('SELECT id, name FROM playlists WHERE id = ? AND user_id = ?').get(id, req.session.userId);
  if (!row) throw httpError(404, 'Playlist not found');
  return row;
}

function cleanName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 60) throw httpError(400, 'A playlist name of 1-60 characters is required');
  return name;
}

// load -> change -> save in one transaction. `change(list)` validates first, then
// returns the op record; if it throws, nothing is written (not even a new node row).
function mutate(req, res, change, status = 200) {
  const playlist = ownedPlaylist(req);
  const { list, op } = getDb().transaction(() => {
    const list = repo.load(playlist.id);
    const op = change(list);
    repo.save(playlist.id, list, op.touched);
    return { list, op };
  })();
  res.status(status).json(view(playlist, list, op));
}

// id must already be a number: URL params go through toId first, and body values must be real numbers
function nodeInList(list, id, status, message) {
  const node = Number.isSafeInteger(id) ? list.getNode(id) : null;
  if (!node) throw httpError(status, message);
  return node;
}

// ---- playlists ----

router.get('/', (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT p.id, p.name, (SELECT COUNT(*) FROM playlist_nodes n WHERE n.playlist_id = p.id) AS size
       FROM playlists p WHERE p.user_id = ? ORDER BY p.id`
    )
    .all(req.session.userId);
  res.json(rows);
});

router.post('/', (req, res) => {
  const name = cleanName((req.body || {}).name);
  const id = repo.createPlaylist(req.session.userId, name);
  const op = { name: 'newList', complexity: 'O(1)', pointersChanged: 0, touched: new Set() };
  res.status(201).json(view({ id, name }, repo.load(id), op));
});

router.get('/:id', (req, res) => {
  const playlist = ownedPlaylist(req);
  res.json(view(playlist, repo.load(playlist.id)));
});

router.patch('/:id', (req, res) => {
  const playlist = ownedPlaylist(req);
  const name = cleanName((req.body || {}).name);
  getDb().prepare('UPDATE playlists SET name = ? WHERE id = ?').run(name, playlist.id);
  res.json(view({ id: playlist.id, name }, repo.load(playlist.id)));
});

router.delete('/:id', (req, res) => {
  const playlist = ownedPlaylist(req);
  getDb().prepare('DELETE FROM playlists WHERE id = ?').run(playlist.id); // its nodes cascade
  res.status(204).end();
});

// ---- list operations ----

router.post('/:id/nodes', (req, res) => {
  const { songId, where, index, afterId } = req.body || {};
  mutate(
    req,
    res,
    (list) => {
      if (!['head', 'tail', 'index', 'after'].includes(where)) {
        throw httpError(400, 'where must be head, tail, index or after');
      }
      if (!Number.isSafeInteger(songId)) throw httpError(400, 'songId must be an integer');
      if (where === 'index' && !(Number.isInteger(index) && index >= 0 && index <= list.size)) {
        throw httpError(400, `index must be an integer from 0 to ${list.size}`);
      }
      if (where === 'after') nodeInList(list, afterId, 400, 'afterId must be a node of this playlist');
      const song = getDb().prepare('SELECT id FROM songs WHERE id = ? AND user_id = ?').get(songId, req.session.userId);
      if (!song) throw httpError(404, 'Song not found');

      const node = repo.createNode(Number(req.params.id), songId);
      if (where === 'head') return list.prepend(node);
      if (where === 'tail') return list.append(node);
      if (where === 'index') return list.insertAt(index, node);
      return list.insertAfter(afterId, node);
    },
    201
  );
});

router.patch('/:id/nodes/:nodeId/move', (req, res) => {
  const body = req.body || {};
  mutate(req, res, (list) => {
    const node = nodeInList(list, toId(req.params.nodeId), 404, 'Node not found');
    if (!('afterId' in body)) throw httpError(400, 'afterId is required (null moves the node to the head)');
    if (body.afterId === null) return list.moveToHead(node.id);
    const target = nodeInList(list, body.afterId, 400, 'afterId must be null or a node of this playlist');
    return list.moveAfter(node.id, target.id);
  });
});

router.delete('/:id/nodes/:nodeId', (req, res) => {
  mutate(req, res, (list) => {
    const node = nodeInList(list, toId(req.params.nodeId), 404, 'Node not found');
    return list.remove(node.id);
  });
});

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

router.post('/:id/sort', (req, res) => {
  const { by, dir = 'asc' } = req.body || {};
  mutate(req, res, (list) => {
    if (by !== 'title' && by !== 'band') throw httpError(400, 'by must be title or band');
    if (dir !== 'asc' && dir !== 'desc') throw httpError(400, 'dir must be asc or desc');
    const sign = dir === 'asc' ? 1 : -1;
    return list.mergeSort((a, b) => sign * collator.compare(a[by], b[by]));
  });
});

router.get('/:id/search', (req, res) => {
  const playlist = ownedPlaylist(req);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q || q.length > 100) throw httpError(400, 'q is required (1-100 characters)');
  const needle = q.toLowerCase();
  const { matches, checked } = repo
    .load(playlist.id)
    .find((song) => song.title.toLowerCase().includes(needle) || song.band.toLowerCase().includes(needle));
  res.json({ matches: Array.from(matches), checked });
});

module.exports = router;
