// 从前台 index.html 中解析 products / productImages，生成后端播种数据。
// 既可作为脚本运行（node build-seed.js 生成 seed-data.json），
// 也被 init.js 在缺少 seed-data.json 时作为兜底直接调用。
const fs = require('fs');
const path = require('path');

function extractSeed(indexHtmlPath) {
  const src = fs.readFileSync(indexHtmlPath, 'utf8');

  // 用正则定位声明（兼容 const/let/var），再从开括号切到第一个结束符。
  const pm = src.match(/(?:const|let|var)\s+products\s*=\s*\[/);
  if (!pm) throw new Error('在 index.html 中找不到 products 数组');
  const pOpen = pm.index + pm[0].length - 1; // '[' 的位置
  const pEnd = src.indexOf('];', pOpen);
  const productsLiteral = src.slice(pOpen, pEnd + 1);

  const im = src.match(/(?:const|let|var)\s+productImages\s*=\s*\{/);
  if (!im) throw new Error('在 index.html 中找不到 productImages 对象');
  const iOpen = im.index + im[0].length - 1; // '{' 的位置
  const iEnd = src.indexOf('};', iOpen);
  const imagesLiteral = src.slice(iOpen, iEnd + 1);

  // 这两段是可信的本地文件内容，直接按 JS 字面量求值（会自动跳过 // 注释掉的下架商品）
  // eslint-disable-next-line no-eval
  const products = eval('(' + productsLiteral + ')');
  // eslint-disable-next-line no-eval
  const productImages = eval('(' + imagesLiteral + ')');

  return products.map((p, idx) => ({
    cat: p.cat,
    item: p.item,
    name: p.name,
    desc: p.desc,
    images: productImages[p.id] || [],
    sort_order: idx + 1,
  }));
}

if (require.main === module) {
  const indexPath = path.join(__dirname, '..', 'index.html');
  const outPath = path.join(__dirname, 'seed-data.json');
  const seed = extractSeed(indexPath);
  fs.writeFileSync(outPath, JSON.stringify(seed, null, 2));
  const cats = [...new Set(seed.map((s) => s.cat))].sort().join(', ');
  const noImg = seed.filter((s) => !s.images.length).map((s) => s.item);
  console.log(`已解析 ${seed.length} 个商品 -> ${outPath}`);
  console.log(`分类: ${cats}`);
  console.log(`无图片: ${noImg.length ? noImg.join(', ') : '无'}`);
}

module.exports = { extractSeed };
