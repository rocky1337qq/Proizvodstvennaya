const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { makeToken, getSessionUser, safeUser, asyncHandler } = require('../middleware/auth');

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function attemptKey(req) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneAttempts() {
  if (loginAttempts.size < 2000) return;
  const now = Date.now();
  for (const [key, rec] of loginAttempts) {
    if (now - rec.first > LOGIN_WINDOW_MS) loginAttempts.delete(key);
  }
}

function tooManyAttempts(req) {
  const key = attemptKey(req);
  const now = Date.now();
  const rec = loginAttempts.get(key) || { count: 0, first: now };
  if (now - rec.first > LOGIN_WINDOW_MS) { rec.count = 0; rec.first = now; }
  return rec.count >= LOGIN_LIMIT;
}

function markFailed(req) {
  const key = attemptKey(req);
  const now = Date.now();
  const rec = loginAttempts.get(key) || { count: 0, first: now };
  if (now - rec.first > LOGIN_WINDOW_MS) { rec.count = 0; rec.first = now; }
  rec.count += 1;
  loginAttempts.set(key, rec);
  pruneAttempts();
}

function sessionCookieOptions(req, expiresAt) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true' || req.secure === true,
    expires: expiresAt,
    path: '/'
  };
}

router.post('/register', asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Заполните имя, email и пароль' });
  if (String(password).length < 6) return res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
  const cleanEmail = email.trim().toLowerCase();
  const [exists] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
  if (exists.length) return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
  const hash = await bcrypt.hash(String(password), 10);
  const cleanName = name.trim();
  const cleanPhone = (phone || '').trim();
  const [result] = await db.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    [cleanName, cleanEmail, cleanPhone, hash, 'user']
  );
  const token = makeToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.query('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)', [result.insertId, token, expiresAt]);
  res.cookie('session_token', token, sessionCookieOptions(req, expiresAt));
  res.json({ user: { id: result.insertId, name: cleanName, email: cleanEmail, phone: cleanPhone, role: 'user' } });
}));

router.post('/login', asyncHandler(async (req, res) => {
  if (tooManyAttempts(req)) {
    return res.status(429).json({ error: 'Слишком много попыток входа. Повторите через 15 минут.' });
  }
  const db = req.app.locals.db;
  const { email, password } = req.body || {};
  if (!email || !password) {
    markFailed(req);
    return res.status(400).json({ error: 'Введите email и пароль' });
  }
  const [rows] = await db.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email.trim().toLowerCase()]);
  if (!rows.length) {
    markFailed(req);
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  const user = rows[0];
  const ok = await bcrypt.compare(String(password), user.password_hash);
  if (!ok) {
    markFailed(req);
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  loginAttempts.delete(attemptKey(req));
  const token = makeToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.query('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)', [user.id, token, expiresAt]);
  res.cookie('session_token', token, sessionCookieOptions(req, expiresAt));
  res.json({ user: safeUser(user) });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const db = req.app.locals.db;
  const token = req.cookies.session_token;
  if (token) await db.query('DELETE FROM sessions WHERE token = ?', [token]);
  res.clearCookie('session_token', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true' || req.secure === true
  });
  res.json({ ok: true });
}));

router.get('/me', asyncHandler(async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) return res.json({ user: null });
  res.json({ user: safeUser(user) });
}));

module.exports = router;
