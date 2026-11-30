const express = require('express');
const session = require('express-session');
const multer = require('multer');
const { uploadsDir } = require('./config');
const requireAuth = require('./middleware/requireAuth');
const ownsUpload = require('./middleware/ownsUpload');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(
    session({
      name: 'tracklink.sid',
      secret: process.env.SESSION_SECRET || 'tracklink-dev-secret',
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 },
    })
  );

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/songs', require('./routes/songs'));
  app.use('/api/playlists', require('./routes/playlists'));

  // MP3 files: signed in and owned by the user; express.static handles range requests
  app.use('/uploads', requireAuth, ownsUpload, express.static(uploadsDir()));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE' ? 'The file is too large (20 MB maximum)' : 'Upload failed: unexpected form data';
      return res.status(400).json({ error: message });
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

module.exports = { createApp };
