require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { dbConfig } = require('./db/db-config');

const app = express();
const PORT = process.env.PORT || 3000;

// За прокси (Nginx, Render и т.п.) req.secure и req.ip берутся из X-Forwarded-*.
app.set('trust proxy', 1);

// End-point для Render и сервисов мониторинга (keeping app awake).
app.get('/health', (req, res) => res.json({ ok: true }));

const db = mysql.createPool(dbConfig({
  waitForConnections: true,
  connectionLimit: 10
}));
app.locals.db = db;

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    // JS и CSS не кэшируем, чтобы правки сразу подхватывались в браузере
    if (/\.(js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/public'));

// ---------- Fallback ----------
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------- Error handler ----------
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Ошибка сервера' });
});

// Схема идемпотентна: CREATE TABLE IF NOT EXISTS + INSERT IGNORE.
// Это позволяет подниматься на чистой БД без ручного db:init:host.
async function ensureSchema() {
  const c = await mysql.createConnection(dbConfig({ multipleStatements: true }));
  try {
    await c.query('SET NAMES utf8mb4');
    await c.query(fs.readFileSync(path.join(__dirname, 'db', 'schema-hosting.sql'), 'utf8'));
  } finally {
    await c.end();
  }
}

async function ensureAdmin() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@aitochka.ru').trim().toLowerCase();
  const [rows] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [adminEmail]);
  if (rows.length) return; // Пароль и роль не перезаписываются при перезапуске.

  const isLocalDb = !process.env.DB_HOST || ['127.0.0.1', 'localhost'].includes(process.env.DB_HOST);
  const adminPassword = process.env.ADMIN_PASSWORD || (isLocalDb ? 'admin123' : null);
  if (!adminPassword) {
    throw new Error('На хостинге обязательно задайте ADMIN_PASSWORD в Environment Variables');
  }

  const hash = await bcrypt.hash(adminPassword, 10);
  await db.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ['Администратор', adminEmail, '+7 (900) 000-00-00', hash, 'admin']
  );
  console.log('Администратор создан:', adminEmail);
  if (adminPassword === 'admin123') {
    console.warn('Внимание: используется пароль по умолчанию. Задайте ADMIN_PASSWORD в .env и измените пароль в базе.');
  }
}

async function start() {
  const conn = await db.getConnection();
  await conn.ping();
  conn.release();
  await ensureSchema();
  await ensureAdmin();
  app.listen(PORT, () => {
    console.log(`Aitochka: http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  console.error('Make sure MySQL is running and DB_NAME exists. Tables are created automatically on start.');
  process.exit(1);
});
