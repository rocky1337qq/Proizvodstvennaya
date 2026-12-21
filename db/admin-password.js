require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { dbConfig } = require('./db-config');

(async () => {
  const email = (process.env.ADMIN_EMAIL || 'admin@aitochka.ru').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password === 'admin123') {
    throw new Error('Задайте ADMIN_PASSWORD в .env (не admin123) и повторите');
  }

  const hash = await bcrypt.hash(password, 10);
  const c = await mysql.createConnection(dbConfig());

  const [r] = await c.query('UPDATE users SET password_hash = ? WHERE email = ?', [hash, email]);
  console.log(r.affectedRows ? 'Пароль администратора обновлён: ' + email : 'Администратор не найден: ' + email);
  await c.end();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
