const { getDb } = require('../db');

// Mounted on /uploads after requireAuth: only the owner can fetch a song's file.
// Anyone else gets the same 404 as for a file that does not exist.
function ownsUpload(req, res, next) {
  let name;
  try {
    name = decodeURIComponent(req.path.slice(1));
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
  if (!name || name.includes('/') || name.includes('\\')) {
    return res.status(404).json({ error: 'Not found' });
  }
  const song = getDb()
    .prepare('SELECT id FROM songs WHERE file_path = ? AND user_id = ?')
    .get(name, req.session.userId);
  if (!song) return res.status(404).json({ error: 'Not found' });
  next();
}

module.exports = ownsUpload;
