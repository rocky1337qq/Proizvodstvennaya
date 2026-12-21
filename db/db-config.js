require('dotenv').config();

function getSsl() {
  const raw = String(process.env.DB_SSL || '').trim().toLowerCase();
  if (!raw || raw === 'false' || raw === '0' || raw === 'off' || raw === 'no') return null;

  // По умолчанию сертификат проверяется. Для самоподписанных БД можно задать
  // DB_SSL_REJECT_UNAUTHORIZED=false.
  const rejectUnauthorized =
    String(process.env.DB_SSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase() !== 'false';

  return { rejectUnauthorized };
}

function dbConfig(extra = {}) {
  const config = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'aitochka_db',
    charset: 'utf8mb4',
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT || 10000)
  };

  const ssl = getSsl();
  if (ssl) config.ssl = ssl;

  return { ...config, ...extra };
}

module.exports = { dbConfig, getSsl };
