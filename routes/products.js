// 商品接口：公开列表 + 后台增删改查。
const express = require('express');
const pool = require('../db');

const ALLOWED_CATS = ['bag', 'bottle', 'lunch', 'acc'];

// 把数据库行转成前台/后台使用的对象；images 从 JSON 文本解析成数组。
function rowToProduct(row) {
  let imgs = [];
  try {
    imgs = row.images ? JSON.parse(row.images) : [];
    if (!Array.isArray(imgs)) imgs = [];
  } catch (e) {
    imgs = [];
  }
  return {
    id: row.id,
    cat: row.cat,
    item: row.item,
    name: row.name,
    desc: row.description || '',
    imgs,
    sort_order: row.sort_order,
  };
}

// 校验并规整请求体，返回 { data } 或 { error }
function normalizeBody(body) {
  const cat = String(body.cat || '').trim();
  if (!ALLOWED_CATS.includes(cat)) {
    return { error: `分类必须是 ${ALLOWED_CATS.join(' / ')} 之一` };
  }
  const name = String(body.name || '').trim();
  if (!name) return { error: '名称不能为空' };

  const item = String(body.item || '').trim();
  const desc = typeof body.desc === 'string' ? body.desc : String(body.desc || '');

  // imgs 支持数组，或用换行/逗号分隔的字符串
  let imgs = body.imgs;
  if (typeof imgs === 'string') {
    imgs = imgs.split(/[\n,]+/);
  }
  if (!Array.isArray(imgs)) imgs = [];
  imgs = imgs.map((s) => String(s).trim()).filter(Boolean);

  const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;

  return { data: { cat, item, name, desc, imgs, sortOrder } };
}

// ---------- 公开：商品列表（前台用）----------
const publicRouter = express.Router();

publicRouter.get('/products', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, cat, item, name, description, images, sort_order FROM products ORDER BY sort_order ASC, id ASC'
    );
    res.json({ products: rows.map(rowToProduct) });
  } catch (e) {
    console.error('[GET /api/products]', e.message);
    res.status(500).json({ error: req.t('error.read_products_failed') });
  }
});

// ---------- 后台：增删改查（挂在 /api/admin 下，已过鉴权）----------
const adminRouter = express.Router();

adminRouter.get('/products', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, cat, item, name, description, images, sort_order FROM products ORDER BY sort_order ASC, id ASC'
    );
    res.json({ products: rows.map(rowToProduct) });
  } catch (e) {
    console.error('[GET /api/admin/products]', e.message);
    res.status(500).json({ error: req.t('error.read_products_failed') });
  }
});

adminRouter.post('/products', async (req, res) => {
  const { data, error } = normalizeBody(req.body || {});
  if (error) return res.status(400).json({ error });
  try {
    // 未指定排序时放到末尾
    let sortOrder = data.sortOrder;
    if (!sortOrder) {
      const [m] = await pool.query('SELECT COALESCE(MAX(sort_order),0)+1 AS next FROM products');
      sortOrder = m[0].next;
    }
    const [result] = await pool.query(
      'INSERT INTO products (cat, item, name, description, images, sort_order) VALUES (?,?,?,?,?,?)',
      [data.cat, data.item, data.name, data.desc, JSON.stringify(data.imgs), sortOrder]
    );
    const [rows] = await pool.query('SELECT * FROM products WHERE id=?', [result.insertId]);
    res.status(201).json({ product: rowToProduct(rows[0]) });
  } catch (e) {
    console.error('[POST /api/admin/products]', e.message);
    res.status(500).json({ error: req.t('error.create_product_failed') });
  }
});

adminRouter.put('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '无效的商品 ID' });
  const { data, error } = normalizeBody(req.body || {});
  if (error) return res.status(400).json({ error });
  try {
    const [result] = await pool.query(
      'UPDATE products SET cat=?, item=?, name=?, description=?, images=?, sort_order=? WHERE id=?',
      [data.cat, data.item, data.name, data.desc, JSON.stringify(data.imgs), data.sortOrder, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: '商品不存在' });
    const [rows] = await pool.query('SELECT * FROM products WHERE id=?', [id]);
    res.json({ product: rowToProduct(rows[0]) });
  } catch (e) {
    console.error('[PUT /api/admin/products/:id]', e.message);
    res.status(500).json({ error: req.t('error.update_product_failed') });
  }
});

adminRouter.delete('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '无效的商品 ID' });
  try {
    const [result] = await pool.query('DELETE FROM products WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: '商品不存在' });
    res.json({ ok: true });
  } catch (e) {
    console.error('[DELETE /api/admin/products/:id]', e.message);
    res.status(500).json({ error: req.t('error.delete_product_failed') });
  }
});

module.exports = { publicRouter, adminRouter, ALLOWED_CATS };
