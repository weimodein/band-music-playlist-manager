const express = require('express');
const bcrypt = require('bcrypt');
const { getDb } = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();
const COST = 10;
// compared against when the username does not exist, so both failures take equally long
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', COST);

function fail(res, status, error) {
  return res.status(status).json({ error });
}

function credentialsError(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return 'Username and password are required';
  }
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username.trim())) {
    return 'Username must be 3-30 characters: letters, numbers, _ . -';
  }
  if (password.length < 6) return 'Password must be at least 6 characters';
  if (Buffer.byteLength(password) > 72) return 'Password must be 72 bytes or fewer';
  return null;
}

// a new session id on every sign-in, so an old id cannot be reused
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      resolve();
    });
  });
}

router.post('/register', async (req, res) => {
  const { username, password } = req.body || {};
  const problem = credentialsError(username, password);
  if (problem) return fail(res, 400, problem);

  const name = username.trim();
  const db = getDb();
  const taken = () => fail(res, 400, 'That username is already taken');
  if (db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(name)) return taken();

  const hash = await bcrypt.hash(password, COST);
  let id;
  try {
    id = Number(db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, hash).lastInsertRowid);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return taken(); // lost a race with another sign-up
    throw err;
  }
  await startSession(req, id);
  res.status(201).json({ user: { id, username: name } });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return fail(res, 400, 'Username and password are required');
  }
  const user = getDb()
    .prepare('SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE')
    .get(username.trim());
  const match = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !match) return fail(res, 401, 'Invalid username or password');
  await startSession(req, user.id);
  res.json({ user: { id: user.id, username: user.username } });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('tracklink.sid');
    res.status(204).end();
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = getDb().prepare('SELECT id, username FROM users WHERE id = ?').get(req.session.userId);
  if (!user) {
    // the account is gone: end the session
    return req.session.destroy(() => fail(res, 401, 'Not signed in'));
  }
  res.json({ user });
});

module.exports = router;
