#!/usr/bin/env bash
# 一键部署：把 server/ 同步到远程服务器，删掉同名旧容器/旧镜像，再重新构建并运行。
# 用法：  bash server/deploy.sh
# 依赖：  本机能 ssh 到服务器；服务器上装好 docker。
set -euo pipefail

# ===== 配置（按需改，或用同名环境变量覆盖）=====
SSH_USER="${SSH_USER:-root}"                 # SSH 用户
SSH_HOST="${SSH_HOST:-8.219.63.22}"          # 服务器 IP 或域名（别名也行，如 oz）
SSH_TARGET="$SSH_USER@$SSH_HOST"             # 组合成 user@host 一起用
REMOTE_DIR="${REMOTE_DIR:-/data/app/vest-server}"
IMAGE_NAME="${IMAGE_NAME:-vest-api}"
CONTAINER_NAME="${CONTAINER_NAME:-vest-api}"
PORT="${PORT:-8787}"
# 脚本所在目录 = server/（要部署的目录）
LOCAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> 本地目录: $LOCAL_DIR"
echo "==> 目标:     $SSH_TARGET:$REMOTE_DIR"
echo "==> 镜像/容器: $IMAGE_NAME / $CONTAINER_NAME    端口: $PORT"

# 0) 本地必须有 .env（含 DB 密码、JWT_SECRET），否则容器起不来
if [ ! -f "$LOCAL_DIR/.env" ]; then
  echo "!! 缺少 $LOCAL_DIR/.env —— 先 'cp server/.env.example server/.env' 并填好 DB 密码/JWT_SECRET 再部署。"
  exit 1
fi

# 1) 建远程目录
echo "==> [1/3] 创建远程目录"
ssh "$SSH_TARGET" "mkdir -p '$REMOTE_DIR'"

# 2) 同步代码到服务器（含 .env，以本地为准每次覆盖远程；.env 不进镜像，仅供 compose 运行时读）
echo "==> [2/3] 同步代码到服务器"
rsync -avz --delete \
  --exclude 'node_modules' \
  --exclude '.git' \
  --exclude '*.log' \
  "$LOCAL_DIR"/  "$SSH_TARGET:$REMOTE_DIR"/

# 3) 远程：删同名旧容器 + 同名旧镜像 → 重新构建并运行
#    用「引号 heredoc」——脚本内容原样发到远程，变量在远程用（通过下面的环境变量前缀传入），
#    避免本地展开引发的各种坑（如 unbound variable）。
echo "==> [3/3] 远程构建并运行"
ssh "$SSH_TARGET" \
  "REMOTE_DIR='$REMOTE_DIR' IMAGE_NAME='$IMAGE_NAME' CONTAINER_NAME='$CONTAINER_NAME' PORT='$PORT' bash -s" <<'REMOTE'
set -euo pipefail
cd "$REMOTE_DIR"

# 3.1 有同名容器 → 停并删
if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  echo "  发现同名容器 $CONTAINER_NAME，删除中..."
  docker rm -f "$CONTAINER_NAME" || true
fi

# 3.2 有同名镜像 → 删
if docker image inspect "$IMAGE_NAME:latest" >/dev/null 2>&1; then
  echo "  发现同名镜像 $IMAGE_NAME:latest，删除中..."
  docker rmi -f "$IMAGE_NAME:latest" || true
fi

# 3.3 构建并启动（优先 docker compose，没有则退回 build + run）
if docker compose version >/dev/null 2>&1; then
  echo "  用 docker compose 构建并启动..."
  docker compose up -d --build
elif command -v docker-compose >/dev/null 2>&1; then
  echo "  用 docker-compose 构建并启动..."
  docker-compose up -d --build
else
  echo "  未装 compose，用 docker build + run..."
  docker build -t "$IMAGE_NAME:latest" .
  docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
    --env-file .env -p "$PORT:$PORT" "$IMAGE_NAME:latest"
fi

echo "  等待启动..."
n=0
while [ "$n" -lt 15 ]; do
  if docker exec "$CONTAINER_NAME" wget -qO- "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "  健康检查通过 ✅"; break
  fi
  n=$((n + 1)); sleep 2
done

echo "----- 容器状态 -----"
docker ps --filter "name=$CONTAINER_NAME"
echo "----- 最近日志 -----"
docker logs --tail 40 "$CONTAINER_NAME" 2>&1 || true
REMOTE

echo ""
echo "==> 部署完成。"
echo "    在服务器上验证：curl http://127.0.0.1:$PORT/api/products | head -c 200"
echo "    后台：http://$SSH_HOST:$PORT/admin/   （上线记得给接口加 HTTPS 后再改前台 API_BASE）"
