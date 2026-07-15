// 用户管理 + 修改密码（挂在 /api/admin 下，已过鉴权）。
const express = require('express');
const pool = require('../db');
const { hashPassword, verifyPassword } = require('../auth');

const router = express.Router();

// 用户列表（不返回密码哈希）
router.get('/users', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, created_at FROM users ORDER BY id ASC'
    );
    res.json({ users: rows });
  } catch (e) {
    console.error('[GET /api/admin/users]', e.message);
    res.status(500).json({ error: '读取用户失败' });
  }
});

// 新增用户
router.post('/users', async (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!username) return res.status(400).json({ error: '用户名不能为空' });
  if (password.length < 4) return res.status(400).json({ error: '密码至少 4 位' });
  try {
    const hash = await hashPassword(password);
    const [result] = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES (?, ?)',
      [username, hash]
    );
    res.status(201).json({ user: { id: result.insertId, username } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: '用户名已存在' });
    console.error('[POST /api/admin/users]', e.message);
    res.status(500).json({ error: '新增用户失败' });
  }
});

// 删除用户（不允许删除自己，也不允许删到一个不剩）
router.delete('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '无效的用户 ID' });
  if (id === Number(req.user.uid)) {
    return res.status(400).json({ error: '不能删除当前登录的自己' });
  }
  try {
    const [cntRows] = await pool.query('SELECT COUNT(*) AS n FROM users');
    if (cntRows[0].n <= 1) return res.status(400).json({ error: '至少保留一个用户' });
    const [result] = await pool.query('DELETE FROM users WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: '用户不存在' });
    res.json({ ok: true });
  } catch (e) {
    console.error('[DELETE /api/admin/users/:id]', e.message);
    res.status(500).json({ error: '删除用户失败' });
  }
});

// 修改当前登录用户的密码
router.post('/change-password', async (req, res) => {
  const oldPassword = String((req.body && req.body.oldPassword) || '');
  const newPassword = String((req.body && req.body.newPassword) || '');
  if (newPassword.length < 4) return res.status(400).json({ error: '新密码至少 4 位' });
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [req.user.uid]);
    if (!rows.length) return res.status(404).json({ error: '用户不存在' });
    const ok = await verifyPassword(oldPassword, rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: '原密码不正确' });
    const hash = await hashPassword(newPassword);
    await pool.query('UPDATE users SET password_hash=? WHERE id=?', [hash, req.user.uid]);
    res.json({ ok: true });
  } catch (e) {
    console.error('[POST /api/admin/change-password]', e.message);
    res.status(500).json({ error: '修改密码失败' });
  }
});

module.exports = router;
