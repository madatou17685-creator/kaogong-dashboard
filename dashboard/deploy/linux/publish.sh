#!/bin/bash
#
# 从开发机（Mac）一键发布最新代码到 Linux 云服务器。
#
# 用法：
#   ./deploy/linux/publish.sh ubuntu@你的服务器IP
#   KG_DEPLOY_HOST=ubuntu@你的服务器IP ./deploy/linux/publish.sh
#   ./deploy/linux/publish.sh ubuntu@你的服务器IP --skip-npm-ci   # 未改依赖时跳过 npm ci，更快
#
# 保护边界：
#   - 严禁覆盖/删除云端 data/、.secrets/、.env、backups/、logs/
#   - 发布前自动在云端做一次 SQLite 快照备份（npm run backup）
#   - 自动在云端执行 db:migrate、强制重新 build 并平滑重启 systemd 服务
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
REMOTE_DIR="${KG_DEPLOY_DIR:-~/apps/dashboard}"
TARGET=""
SKIP_NPM_CI=0

for arg in "$@"; do
  case "$arg" in
    --skip-npm-ci) SKIP_NPM_CI=1 ;;
    -*)
      printf '未知参数：%s\n' "$arg" >&2
      exit 2
      ;;
    *)
      if [ -z "$TARGET" ]; then
        TARGET="$arg"
      else
        printf '多余的位置参数：%s\n' "$arg" >&2
        exit 2
      fi
      ;;
  esac
done

if [ -z "$TARGET" ] && [ -n "${KG_DEPLOY_HOST:-}" ]; then
  TARGET="$KG_DEPLOY_HOST"
fi

if [ -z "$TARGET" ] && [ -f "$ROOT/.env" ]; then
  TARGET="$(grep -E '^KG_DEPLOY_HOST=' "$ROOT/.env" | tail -n 1 | cut -d= -f2- | tr -d '"' | tr -d "'" | xargs || true)"
fi

if [ -z "$TARGET" ]; then
  printf '用法：%s ubuntu@<服务器IP> [--skip-npm-ci]\n' "$0" >&2
  printf '或在 .env 中设置 KG_DEPLOY_HOST=ubuntu@<服务器IP>\n' >&2
  exit 2
fi

log() { printf '\n==> %s\n' "$*"; }

log "1/4 本地类型检查（tsc --noEmit）"
(cd "$ROOT" && npm run typecheck)

log "2/4 同步代码到 ${TARGET}:${REMOTE_DIR}（严格保留云端数据库、凭据与备份）"
rsync -avz --delete \
  --filter='P /data/***' \
  --filter='P /.secrets/***' \
  --filter='P /.env' \
  --filter='P /backups/***' \
  --filter='P /logs/***' \
  --filter='P /node_modules/***' \
  --filter='P /apps/web/.next/***' \
  --exclude='/.git/' \
  --exclude='/data/' \
  --exclude='/.secrets/' \
  --exclude='/.env' \
  --exclude='/backups/' \
  --exclude='/logs/' \
  --exclude='/node_modules/' \
  --exclude='/apps/web/.next/' \
  --exclude='.DS_Store' \
  "$ROOT/" "${TARGET}:${REMOTE_DIR}/"

log "3/4 云端备份数据库、安装依赖、迁移并重新构建重启服务"
INSTALL_DEPS_CMD="npm ci"
if [ "$SKIP_NPM_CI" -eq 1 ]; then
  INSTALL_DEPS_CMD="echo '(跳过 npm ci)'"
fi

ssh "$TARGET" "set -euo pipefail
  cd ${REMOTE_DIR}
  npm run backup
  ${INSTALL_DEPS_CMD}
  npm run db:migrate
  ./deploy/linux/install.sh --build
"

log "4/4 远端健康检查"
ssh "$TARGET" "curl -fsS http://127.0.0.1:3108/api/health && echo ''"
printf '\n✓ 云端更新完成！\n'
