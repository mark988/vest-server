# VEST 后端服务（商品接口 + 管理后台）

给前台站点（`index.html`）提供动态商品数据，并提供一个中文管理后台（增删改查商品、用户管理、修改密码）。
技术栈：Node.js + Express + MySQL（`mysql2`）。数据存在你自己的 MySQL（库 `vest`）。

## 目录

```
server/
├─ index.js            服务入口（接口 + 托管后台页）
├─ db.js               MySQL 连接池
├─ auth.js             登录令牌(JWT) + 密码加密(bcrypt)
├─ init.js             首启自动建表 + 播种商品/默认管理员
├─ build-seed.js       从 ../index.html 生成 seed-data.json
├─ seed-data.json      37 个初始商品（自动生成）
├─ routes/
│  ├─ products.js      商品接口（公开列表 + 后台 CRUD）
│  └─ users.js         用户管理 + 修改密码
└─ public/admin/index.html   中文管理后台单页
```

## 本地启动

```bash
cd server
npm install
cp .env.example .env       # 然后编辑 .env 填 MySQL 密码、JWT_SECRET
npm start
```

启动后：
- 商品接口：`GET http://localhost:8787/api/products`
- 管理后台：`http://localhost:8787/admin/`（默认 `admin` / `123456`）

首次启动会自动在库 `vest` 中建 `products`、`users` 两张表，并把当前 37 个商品和默认管理员写入。已有数据则跳过。

> 若 MySQL 连接报 `caching_sha2_password` / 公钥相关错误，在 `.env` 里把 `DB_SSL=true`。

## 接口一览

| 方法 | 路径 | 说明 | 鉴权 |
|---|---|---|---|
| GET | `/api/products` | 商品列表（前台用） | 否 |
| POST | `/api/auth/login` | 登录，返回 token | 否 |
| GET | `/api/auth/me` | 校验登录态 | 是 |
| GET/POST | `/api/admin/products` | 列表 / 新增 | 是 |
| PUT/DELETE | `/api/admin/products/:id` | 修改 / 删除 | 是 |
| GET/POST | `/api/admin/users` | 用户列表 / 新增 | 是 |
| DELETE | `/api/admin/users/:id` | 删除用户 | 是 |
| POST | `/api/admin/change-password` | 改当前用户密码 | 是 |

鉴权方式：请求头 `Authorization: Bearer <token>`。

## 上线部署（重要）

前台是 `https://www.evergrowvest.com`，浏览器**禁止 https 页面调用 http 接口**。所以本服务**必须以 HTTPS 对外提供**，否则前台取不到商品。两种常见做法：

1. **子域名挂 Cloudflare（推荐）**：把本服务跑在你的服务器上（如 `:8787`），用一个子域名（如 `api.evergrowvest.com`）解析到该服务器并开启 Cloudflare 橙云代理，自动获得 HTTPS。
2. **反向代理加证书**：用 Nginx/Caddy 反代到 `127.0.0.1:8787`，配好 TLS 证书。

然后：
- `.env` 里 `CORS_ORIGIN` 填前台域名：`https://www.evergrowvest.com,https://evergrowvest.com`
- 前台 `index.html` 顶部把 `API_BASE` 设成该 HTTPS 地址（如 `https://api.evergrowvest.com`），重新部署前台。
- 后台访问 `https://api.evergrowvest.com/admin/`。

建议用 `pm2` 常驻：`pm2 start index.js --name vest-api`。

## 安全提示
- `.env` 不会进 git（见 `.gitignore`）。上线务必改 `JWT_SECRET` 为随机长串。
- 登录后请在「修改密码」里改掉默认的 `123456`。
# vest-server
