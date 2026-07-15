// MySQL 连接池：从环境变量读取配置。
const mysql = require('mysql2/promise');

const useSSL = String(process.env.DB_SSL || '').toLowerCase() === 'true';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'vest',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  // MySQL 8 默认认证插件是 caching_sha2_password。多数情况下 mysql2 可直接连接；
  // 若报 "public key" / 认证插件相关错误，在 .env 里设 DB_SSL=true 走 TLS 即可解决。
  ...(useSSL ? { ssl: { rejectUnauthorized: false } } : {}),
});

module.exports = pool;
