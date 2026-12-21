const crypto = require('crypto');

function makeToken() {
  return crypto.randomBytes(32).toString('hex');
}

async function getSessionUser(req) {
  const token = req.cookies.session_token;
  if (!token) return null;
  const [rows] = await req.app.locals.db.query(
    `SELECT s.token, s.expires_at, u.id, u.name, u.email, u.phone, u.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > NOW()
     LIMIT 1`,
    [token]
  );
  return rows[0] || null;
}

async function authRequired(req, res, next) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Требуется авторизация' });
    req.user = user;
    next();
  } catch (e) { next(e); }
}

async function adminRequired(req, res, next) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Требуется авторизация' });
    if (user.role !== 'admin') return res.status(403).json({ error: 'Доступ только для администратора' });
    req.user = user;
    next();
  } catch (e) { next(e); }
}

function safeUser(u) {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role };
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { makeToken, getSessionUser, authRequired, adminRequired, safeUser, asyncHandler };
