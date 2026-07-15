// VEST 后端服务入口：商品接口 + 后台鉴权接口 + 托管后台页面。
require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const i18next = require('i18next');
const Backend = require('i18next-fs-backend');
const middleware = require('i18next-http-middleware');

// 初始化 i18n（同步加载小量语言）
i18next
  .use(Backend)
  .use(middleware.LanguageDetector)
  .init({
    fallbackLng: 'zh',
    preload: ['zh', 'en'],
    backend: { loadPath: path.join(__dirname, 'locales/{{lng}}/translation.json') },
    detection: { order: ['querystring', 'header', 'cookie'], caches: [] },
  });
const pool = require('./db');
const { initDatabase } = require('./init');
const { signToken, verifyPassword, authRequired } = require('./auth');
const products = require('./routes/products');
const usersRouter = require('./routes/users');
const partners = require('./routes/partners');
const uploadRouter = require('./routes/upload');

const app = express();
app.use(express.json({ limit: '2mb' }));

// i18n middleware: attach `req.t` and `req.language`
app.use(middleware.handle(i18next));

// 把 locales 目录当静态资源给前端读取（admin 页面会加载翻译文件）
app.use('/locales', express.static(path.join(__dirname, 'locales')));
// CORS：商品接口是公开数据；后台接口用 JWT(放在 Authorization 头，不依赖 Cookie) 保护，
// 因此对所有来源开放是安全的——恶意站点即便跨域调用后台，也拿不到有效 token(存在受害者
// 另一个源的 localStorage 里，跨源读不到)，且无 Cookie 即无 CSRF 风险。
// 好处：前台无论来自 www.evergrowvest.com、localhost 还是本地 file://(origin=null) 都能取数，
// 也不会再因来源不在白名单而报 CORS / 500。
app.use(cors());

// 健康检查
app.get('/api/health', (req, res) => res.json({ ok: true }));

// 登录：账号密码 -> JWT
app.post('/api/auth/login', async (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!username || !password) return res.status(400).json({ error: req.t('error.enter_username_password') });
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE username=?', [username]);
    if (!rows.length) return res.status(401).json({ error: req.t('error.invalid_credentials') });
    const ok = await verifyPassword(password, rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: req.t('error.invalid_credentials') });
    const token = signToken(rows[0]);
    res.json({ token, username: rows[0].username });
  } catch (e) {
    console.error('[POST /api/auth/login]', e.message);
    res.status(500).json({ error: req.t('error.login_failed') });
  }
});

// 校验登录态
app.get('/api/auth/me', authRequired, (req, res) => {
  res.json({ username: req.user.username, uid: req.user.uid });
});

// 公开：商品列表（前台用）+ 招商申请提交
app.use('/api', products.publicRouter);
app.use('/api', partners.publicRouter);

// 后台：统一鉴权后挂商品 CRUD、用户管理、招商申请查看
app.use('/api/admin', authRequired, products.adminRouter);
app.use('/api/admin', authRequired, usersRouter);
app.use('/api/admin', authRequired, partners.adminRouter);
app.use('/api/admin', authRequired, uploadRouter);

// 托管后台管理页（与接口同源，后台请求无跨域）。server/ 单独部署时自带后台页。
app.use('/admin', express.static(path.join(__dirname, 'public', 'admin')));
app.get('/', (req, res) => res.redirect('/admin/'));

const PORT = Number(process.env.PORT || 8787);

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`VEST 后端已启动: http://localhost:${PORT}`);
      console.log(`  商品接口:  GET http://localhost:${PORT}/api/products`);
      console.log(`  管理后台:  http://localhost:${PORT}/admin/`);
    });
  })
  .catch((e) => {
    console.error('[启动失败] 无法初始化数据库:', e.message);
    console.error('请检查 .env 中的 MySQL 连接配置（DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME）。');
    process.exit(1);
  });
