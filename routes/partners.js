// 招商申请接口：前台公开提交 + 后台查看/删除。
const express = require('express');
const pool = require('../db');

function rowToPartner(row) {
  return {
    id: row.id,
    shop: row.shop,
    name: row.name,
    phone: row.phone,
    city: row.city,
    lang: row.lang,
    created_at: row.created_at,
  };
}

// ---------- 公开：提交招商申请（前台表单用）----------
const publicRouter = express.Router();

publicRouter.post('/partners', async (req, res) => {
  const body = req.body || {};

  // 蜜罐：website 字段被填 = 机器人，假装成功但不入库
  if (body.website) return res.json({ ok: true });

  const shop = String(body.shop || '').trim().slice(0, 255);
  const name = String(body.name || '').trim().slice(0, 255);
  const phone = String(body.phone || '').trim().slice(0, 64);
  const city = String(body.city || '').trim().slice(0, 128);
  const lang = String(body.lang || '').trim().slice(0, 8);

  if (!shop || !name || !phone || !city) {
    return res.status(400).json({ error: req.t('error.partner_fields_required') });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO partners (shop, name, phone, city, lang) VALUES (?,?,?,?,?)',
      [shop, name, phone, city, lang]
    );
    res.status(201).json({ ok: true, id: result.insertId });
  } catch (e) {
    console.error('[POST /api/partners]', e.message);
    res.status(500).json({ error: req.t('error.submit_failed') });
  }
});

// ---------- 后台：查看 / 删除（挂在 /api/admin 下，已过鉴权）----------
const adminRouter = express.Router();

adminRouter.get('/partners', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, shop, name, phone, city, lang, created_at FROM partners ORDER BY created_at DESC, id DESC'
    );
    res.json({ partners: rows.map(rowToPartner) });
  } catch (e) {
    console.error('[GET /api/admin/partners]', e.message);
    res.status(500).json({ error: req.t('error.read_partners_failed') });
  }
});

adminRouter.delete('/partners/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '无效的 ID' });
  try {
    const [result] = await pool.query('DELETE FROM partners WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: '记录不存在' });
    res.json({ ok: true });
  } catch (e) {
    console.error('[DELETE /api/admin/partners/:id]', e.message);
    res.status(500).json({ error: req.t('error.delete_failed') });
  }
});

module.exports = { publicRouter, adminRouter };
