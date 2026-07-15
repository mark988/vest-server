# VEST 后端服务镜像（Node + Express + MySQL 客户端）
# bcryptjs / mysql2 均为纯 JS，无需编译工具，用 alpine 即可，镜像小。
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=8787

WORKDIR /app

# 先装依赖（单独一层，利于缓存）；仅装生产依赖
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# 再拷源码（.dockerignore 已排除 node_modules / .env 等）
COPY . .

# 以非 root 用户运行
USER node

EXPOSE 8787

# 健康检查：命中 /api/health
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["node", "index.js"]
