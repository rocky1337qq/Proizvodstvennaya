require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { dbConfig } = require('./db-config');

const dbName = process.env.DB_NAME || 'aitochka_db';

async function connect() {
  try {
    return await mysql.createConnection(dbConfig({ multipleStatements: true }));
  } catch (err) {
    if (err.code !== 'ER_BAD_DB_ERROR') throw err;

    // Если БД ещё нет — пробуем создать. На некоторых хостингах CREATE DATABASE
    // запрещён: тогда создайте базу вручную в панели провайдера и повторите.
    const c = await mysql.createConnection(dbConfig({
      database: undefined,
      multipleStatements: true
    }));
    await c.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [dbName]);
    await c.query('USE ??', [dbName]);
    return c;
  }
}

(async () => {
  const c = await connect();

  try {
    await c.query('SET NAMES utf8mb4');
    await c.query(fs.readFileSync(path.join(__dirname, 'schema-hosting.sql'), 'utf8'));

    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@aitochka.ru').trim().toLowerCase();
    const [rows] = await c.query('SELECT id FROM users WHERE email = ? LIMIT 1', [adminEmail]);

    if (rows.length) {
      console.log('БД готова. Администратор уже существует:', adminEmail);
      console.log('Если нужно сменить пароль: npm run admin:password');
      return;
    }

    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword || adminPassword === 'admin123') {
      throw new Error('Задайте ADMIN_PASSWORD (не admin123) и повторите npm run db:init:host');
    }

    const hash = await bcrypt.hash(adminPassword, 10);
    await c.execute(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      ['Администратор', adminEmail, '+7 (900) 000-00-00', hash, 'admin']
    );
    console.log('БД готова. Администратор создан:', adminEmail);
  } finally {
    await c.end();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
