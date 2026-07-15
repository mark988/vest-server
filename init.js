// 首次启动：建表（IF NOT EXISTS）+ 播种商品与默认管理员。
const fs = require('fs');
const path = require('path');
const pool = require('./db');
const { hashPassword } = require('./auth');

// images 用 TEXT 存 JSON 字符串（兼容各版本 MySQL，读写时自行 parse/stringify）
const CREATE_PRODUCTS = `
CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cat VARCHAR(16) NOT NULL DEFAULT 'bag',
  item VARCHAR(64) NOT NULL DEFAULT '',
  name VARCHAR(255) NOT NULL DEFAULT '',
  description TEXT,
  images TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

const CREATE_USERS = `
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

// 招商申请（前台“Become a Retail Partner”表单提交的线索）
const CREATE_PARTNERS = `
CREATE TABLE IF NOT EXISTS partners (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  shop VARCHAR(255) NOT NULL DEFAULT '',
  name VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  city VARCHAR(128) NOT NULL DEFAULT '',
  lang VARCHAR(8) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

// 读取播种数据：优先 seed-data.json；缺失时兜底从 ../index.html 现场解析。
function loadSeed() {
  const jsonPath = path.join(__dirname, 'seed-data.json');
  if (fs.existsSync(jsonPath)) {
    return JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  }
  const indexPath = path.join(__dirname, '..', 'index.html');
  if (fs.existsSync(indexPath)) {
    console.log('[init] 未找到 seed-data.json，改为从 ../index.html 现场解析播种数据');
    return require('./build-seed').extractSeed(indexPath);
  }
  console.warn('[init] 找不到播种数据（seed-data.json 或 ../index.html），跳过商品播种');
  return [];
}

async function ensureSchema() {
  await pool.query(CREATE_PRODUCTS);
  await pool.query(CREATE_USERS);
  await pool.query(CREATE_PARTNERS);
}

async function seedProducts() {
  const [rows] = await pool.query('SELECT COUNT(*) AS n FROM products');
  if (rows[0].n > 0) return { seeded: 0, skipped: true };

  const seed = loadSeed();
  if (!seed.length) return { seeded: 0, skipped: true };

  const values = seed.map((p, idx) => [
    p.cat || 'bag',
    p.item || '',
    p.name || '',
    p.desc || '',
    JSON.stringify(Array.isArray(p.images) ? p.images : []),
    Number.isFinite(p.sort_order) ? p.sort_order : idx + 1,
  ]);
  await pool.query(
    'INSERT INTO products (cat, item, name, description, images, sort_order) VALUES ?',
    [values]
  );
  return { seeded: values.length, skipped: false };
}

async function seedAdmin() {
  const [rows] = await pool.query('SELECT COUNT(*) AS n FROM users');
  if (rows[0].n > 0) return { seeded: 0, skipped: true };

  const username = process.env.DEFAULT_ADMIN_USER || 'admin';
  const password = process.env.DEFAULT_ADMIN_PASSWORD || '123456';
  const hash = await hashPassword(password);
  await pool.query('INSERT INTO users (username, password_hash) VALUES (?, ?)', [username, hash]);
  return { seeded: 1, skipped: false, username };
}

async function initDatabase() {
  await ensureSchema();
  const p = await seedProducts();
  const a = await seedAdmin();
  console.log(
    `[init] 建表完成；商品播种 ${p.skipped ? '已存在跳过' : p.seeded + ' 条'}；` +
      `管理员 ${a.skipped ? '已存在跳过' : '创建 ' + a.username + '/(默认密码)'}`
  );
}

module.exports = { initDatabase, ensureSchema };
