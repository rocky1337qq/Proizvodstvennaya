require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { dbConfig } = require('./db-config');

(async () => {
  // Подключаемся без выбора БД: schema.sql сама создаёт и выбирает aitochka_db.
  const c = await mysql.createConnection(dbConfig({
    database: undefined,
    multipleStatements: true
  }));

  await c.query('SET NAMES utf8mb4');
  await c.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  await c.query('USE ??', [process.env.DB_NAME || 'aitochka_db']);

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@aitochka.ru').trim().toLowerCase();
  const [rows] = await c.query('SELECT id FROM users WHERE email = ? LIMIT 1', [adminEmail]);
  if (!rows.length) {
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const hash = await bcrypt.hash(adminPassword, 10);
    await c.execute(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      ['Администратор', adminEmail, '+7 (900) 000-00-00', hash, 'admin']
    );
    console.log('БД создана. Администратор:', adminEmail);
    if (adminPassword === 'admin123') {
      console.warn('Внимание: используется пароль по умолчанию. Задайте ADMIN_PASSWORD в .env до выкладки на хостинг.');
    }
  } else {
    console.log('БД создана. Администратор уже существует:', adminEmail, '— пароль не изменён.');
  }
  await c.end();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
