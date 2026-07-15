// 图片上传接口：接收 multipart 文件 → 传到阿里云 OSS → 返回公网 URL。
// 挂在 /api/admin 下，已过登录鉴权。
const express = require('express');
const multer = require('multer');
const { uploadToOSS } = require('../oss');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 单张最大 10MB
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('只允许上传图片文件'));
  },
});

// POST /api/admin/upload  字段名 file，可一次多张（最多 20）
router.post('/upload', (req, res) => {
  upload.array('file', 20)(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.files || !req.files.length) return res.status(400).json({ error: '没有收到文件' });
    try {
      const urls = [];
      for (const f of req.files) {
        urls.push(await uploadToOSS(f.buffer, f.originalname, f.mimetype));
      }
      res.json({ urls });
    } catch (e) {
      console.error('[POST /api/admin/upload]', e.message);
      res.status(500).json({ error: '上传失败：' + e.message });
    }
  });
});

module.exports = router;
