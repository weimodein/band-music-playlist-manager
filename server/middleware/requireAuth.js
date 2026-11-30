// 401 unless the session holds a user id. Handlers then read req.session.userId.
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Not signed in' });
  }
  next();
}

module.exports = requireAuth;
