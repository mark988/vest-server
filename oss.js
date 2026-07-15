// 阿里云 OSS 上传：AccessKey 只在服务端使用，浏览器不接触。
const crypto = require('crypto');
const path = require('path');
const OSS = require('ali-oss');

const REGION = process.env.OSS_REGION || 'oss-ap-southeast-1';
const BUCKET = process.env.OSS_BUCKET || 'ozhouse';
// 上传目录前缀（现有商品图在 vest/ 下，这里默认放 vest/uploads/）
const PREFIX = (process.env.OSS_PREFIX || 'vest/uploads/').replace(/^\/+/, '');
// 返回给前台用的公网访问基址（默认 https://<bucket>.<region>.aliyuncs.com，和现有图片一致）
const PUBLIC_BASE = (process.env.OSS_PUBLIC_BASE || `https://${BUCKET}.${REGION}.aliyuncs.com`).replace(/\/+$/, '');

function getClient() {
  const opts = {
    region: REGION,
    accessKeyId: process.env.OSS_ACCESS_KEY_ID,
    accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    bucket: BUCKET,
    secure: true,
  };
  // 可选：服务器和 OSS 同区时，用内网 endpoint 上传更快、免公网流量费
  if (process.env.OSS_ENDPOINT) opts.endpoint = process.env.OSS_ENDPOINT;
  return new OSS(opts);
}

const MIME_EXT = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png',
  'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif',
};

function pad(n) { return String(n).padStart(2, '0'); }
function dateFolder() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

// 上传一个 Buffer，返回公网 URL
async function uploadToOSS(buffer, originalName, mimetype) {
  if (!process.env.OSS_ACCESS_KEY_ID || !process.env.OSS_ACCESS_KEY_SECRET) {
    throw new Error('未配置 OSS 密钥（OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET）');
  }
  const ext = (path.extname(originalName || '').toLowerCase()) || MIME_EXT[mimetype] || '.jpg';
  const key = `${PREFIX}${dateFolder()}/${crypto.randomUUID()}${ext}`;
  const client = getClient();
  await client.put(key, buffer, {
    mime: mimetype,
    headers: { 'Cache-Control': 'public, max-age=31536000' },
  });
  return `${PUBLIC_BASE}/${key}`;
}

module.exports = { uploadToOSS };
