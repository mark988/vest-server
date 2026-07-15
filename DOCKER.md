# 用 Docker 把 server 部署到远程服务器 oz

镜像内容：Node 22 + `server/` 的 Express 服务（商品接口 / 招商接口 / 后台页 `/admin/`），
连接你的外部 MySQL（`www.ozhousemm.com:3306` 的 `vest` 库）。数据库账号等**不打进镜像**，
运行时通过 `.env` 提供。

> 前提：oz 上已装好 Docker（含 `docker compose`）。

---

## 方式一：直接在 oz 上构建运行（推荐，最简单）

```bash
# 1) 把 server/ 目录传到 oz（任选其一）
rsync -avz --exclude node_modules --exclude .env \
  /Users/maxiaoguang/Desktop/gemini-vest/server/  oz:/opt/vest-api/
#   或： scp -r server oz:/opt/vest-api

# 2) 在 oz 上准备 .env（含 DB 密码、JWT_SECRET）
ssh oz
cd /opt/vest-api
cp .env.example .env      # 然后编辑 .env：DB_PASSWORD、JWT_SECRET 改成真实值

# 3) 构建并后台运行
docker compose up -d --build

# 4) 看日志确认启动成功
docker compose logs -f      # 应看到「建表完成… VEST 后端已启动」，Ctrl+C 退出看日志
```

## 方式二：本地构建，打包成 tar 传到 oz（oz 不方便联网拉依赖时用）

```bash
# 本地（你的 Mac）
cd /Users/maxiaoguang/Desktop/gemini-vest/server
docker build -t vest-api:latest .
docker save vest-api:latest | gzip > vest-api.tar.gz
scp vest-api.tar.gz oz:/opt/vest-api/

# oz 上
ssh oz
cd /opt/vest-api
docker load < vest-api.tar.gz
# 准备好 .env 后运行：
docker run -d --name vest-api --restart unless-stopped \
  --env-file .env -p 8787:8787 vest-api:latest
```

---

## 验证

```bash
# 在 oz 上
curl -s http://127.0.0.1:8787/api/health          # {"ok":true}
curl -s http://127.0.0.1:8787/api/products | head -c 200   # 37 条商品
```
浏览器（oz 的接口地址）访问 `/admin/`，用 `admin/123456` 登录。

## 常用运维

```bash
docker compose restart          # 重启
docker compose down             # 停止并删除容器
docker compose up -d --build    # 改了代码后重新构建并启动
docker compose logs -f          # 实时日志
```

---

## 两个要点

1. **接口要走 HTTPS**：Cloudflare 上的前台是 https，必须调 https 接口。容器只监听 8787(http)，
   上线要在它前面加 HTTPS：给 oz 挂一个子域名走 Cloudflare 橙云，或用 Nginx/Caddy 反代 `127.0.0.1:8787` 并配证书。
   然后把 `public/index.html` 里的 `API_BASE` 改成该 https 地址，重新 `wrangler deploy`。

2. **数据库连通性**：容器默认 bridge 网络，用 `.env` 里的 `DB_HOST=www.ozhousemm.com` 连库。
   若数据库就在 oz 本机、公网域名连不通（hairpin NAT），按 `docker-compose.yml` 里的注释改用
   `network_mode: host` + `DB_HOST=127.0.0.1`。你现在能从 Mac 远程连该库，说明它接受远程连接，
   容器多半也能直接连通。

> 说明：镜像已用非 root 用户运行、带 `/api/health` 健康检查、生产依赖精简安装；
> `.env` 和 `node_modules` 都不会被打进镜像（见 `.dockerignore`）。
