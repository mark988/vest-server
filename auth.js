// 登录鉴权：bcrypt 校验密码 + JWT 签发/校验 + Express 中间件。
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
const JWT_EXPIRES_IN = '7d';

if (!process.env.JWT_SECRET) {
  console.warn('[warn] 未设置 JWT_SECRET，正在使用不安全的默认密钥，请在 .env 中配置。');
}

function hashPassword(plain) {
  return bcrypt.hash(String(plain), 10);
}

function verifyPassword(plain, hash) {
  return bcrypt.compare(String(plain), String(hash || ''));
}

function signToken(user) {
  return jwt.sign({ uid: user.id, username: user.username }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

// 要求请求头带 Authorization: Bearer <token>，校验通过后把用户信息挂到 req.user。
function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: '未登录' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    // 尝试使用 i18n 如果可用（在 index.js 中会注入 i18next middleware）
    if (req && req.t) return res.status(401).json({ error: req.t('error.token_expired') });
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

module.exports = { hashPassword, verifyPassword, signToken, authRequired };
