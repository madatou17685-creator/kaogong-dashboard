#!/bin/bash
#
# 在 Linux (Ubuntu/Debian) 上安装并启动两个 systemd 服务（web + collector），
# 自动识别 Tailscale MagicDNS 域名并写入 KG_ALLOWED_HOSTS。
#
# 用法：
#   ./deploy/linux/install.sh
#   ./deploy/linux/install.sh --build          # 强制重新构建 .next（更新代码后使用）
#   KG_ALLOWED_HOSTS=kaogong.tailxxxx.ts.net ./deploy/linux/install.sh
#   ./deploy/linux/install.sh --no-build
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SYSTEMD_DIR="/etc/systemd/system"
SERVICES=("kaogong-web.service" "kaogong-collector.service")
RUN_USER="${SUDO_USER:-$(id -un)}"
FORCE_BUILD=0
NO_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --build) FORCE_BUILD=1 ;;
    --no-build) NO_BUILD=1 ;;
    *) printf '未知参数：%s\n' "$arg" >&2; exit 2 ;;
  esac
done

if [ "$FORCE_BUILD" -eq 1 ] && [ "$NO_BUILD" -eq 1 ]; then
  printf '✗ --build 与 --no-build 不能同时使用\n' >&2
  exit 2
fi

log() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  command -v sudo >/dev/null 2>&1 || die "需要 root 或 sudo 权限写入 /etc/systemd/system"
  SUDO="sudo"
fi

# ── 环境检查 ────────────────────────────────────────────────────────────
[ "$(uname -s)" = "Linux" ] || die "只支持 Linux（当前 $(uname -s)）"
command -v systemctl >/dev/null 2>&1 || die "找不到 systemctl（需要 systemd）"

command -v node >/dev/null 2>&1 || die "找不到 node；请先安装 Node 24"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 24 ] || die "需要 Node >= 24（当前 $(node -v)）"

command -v npm >/dev/null 2>&1 || die "找不到 npm"
NPM="$(command -v npm)"
NPM_BIN_DIR="$(dirname "$NPM")"

[ -f "$ROOT/data/fenbi.db" ] || die "未找到 data/fenbi.db；请先拷贝数据库或执行 npm run db:migrate"
[ -f "$ROOT/.secrets/cookie.txt" ] || log "⚠ 未找到 .secrets/cookie.txt：web 可启动，但同步会报登录失效"

# ── 确定 KG_ALLOWED_HOSTS（环境变量 > .env > tailscale 自动检测）────────
ALLOWED_HOSTS="${KG_ALLOWED_HOSTS:-}"

if [ -z "$ALLOWED_HOSTS" ] && [ -f "$ROOT/.env" ]; then
  ALLOWED_HOSTS="$(grep -E '^KG_ALLOWED_HOSTS=' "$ROOT/.env" | tail -n 1 | cut -d= -f2- | tr -d '"' | tr -d "'" | xargs || true)"
fi

if [ -z "$ALLOWED_HOSTS" ] && command -v tailscale >/dev/null 2>&1; then
  TS_DNS="$(tailscale status --json 2>/dev/null | node -e '
    const fs = require("node:fs");
    try {
      const data = JSON.parse(fs.readFileSync(0, "utf8"));
      const name = String(data?.Self?.DNSName || "").replace(/\.$/, "");
      process.stdout.write(name);
    } catch {}
  ' || true)"
  if [ -n "$TS_DNS" ]; then
    ALLOWED_HOSTS="$TS_DNS"
    log "✓ 自动检测到 Tailscale MagicDNS 域名：$ALLOWED_HOSTS"
  fi
fi

log "仓库根：$ROOT"
log "运行用户：$RUN_USER"
log "npm：${NPM}（node $(node -v)）"
log "KG_ALLOWED_HOSTS：${ALLOWED_HOSTS:-（仅本机 127.0.0.1 / localhost）}"

# ── 如需要，带 KG_ALLOWED_HOSTS 构建 apps/web ───────────────────────────
NEED_BUILD="$FORCE_BUILD"
if [ ! -d "$ROOT/apps/web/.next" ]; then
  NEED_BUILD=1
elif [ "$NEED_BUILD" -eq 0 ] && [ -n "$ALLOWED_HOSTS" ]; then
  FIRST_HOST="${ALLOWED_HOSTS%%,*}"
  if ! grep -Fq "$FIRST_HOST" "$ROOT/apps/web/.next/required-server-files.json" 2>/dev/null; then
    NEED_BUILD=1
    log "ℹ 检测到 .next 尚未包含 $FIRST_HOST，将重新构建以生效 Server Actions 白名单…"
  fi
fi

if [ "$NEED_BUILD" -eq 1 ]; then
  if [ "$NO_BUILD" -eq 1 ]; then
    die "apps/web/.next 缺失或未包含 $ALLOWED_HOSTS；请去掉 --no-build 或先带 KG_ALLOWED_HOSTS 执行 npm run build"
  fi
  (
    cd "$ROOT"
    KG_ALLOWED_HOSTS="$ALLOWED_HOSTS" NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=1536}" "$NPM" run build
  )
fi

# ── 渲染并安装 systemd unit ─────────────────────────────────────────────
mkdir -p "$ROOT/logs"

render_unit() {
  local src="$1"
  local dest="$2"
  local tmp
  tmp="$(mktemp)"

  sed -e "s|__DASHBOARD_ROOT__|${ROOT}|g" \
      -e "s|__NPM__|${NPM}|g" \
      -e "s|__NPM_BIN_DIR__|${NPM_BIN_DIR}|g" \
      -e "s|__RUN_USER__|${RUN_USER}|g" \
      -e "s|__KG_ALLOWED_HOSTS__|${ALLOWED_HOSTS}|g" \
      "$src" > "$tmp"

  $SUDO install -m 0644 "$tmp" "$dest"
  rm -f "$tmp"
  log "✓ $dest"
}

for svc in "${SERVICES[@]}"; do
  render_unit "$SCRIPT_DIR/$svc" "$SYSTEMD_DIR/$svc"
done

$SUDO systemctl daemon-reload
$SUDO systemctl enable "${SERVICES[@]}"
$SUDO systemctl restart "${SERVICES[@]}"

# ── 等 web 健康检查 ─────────────────────────────────────────────────────
healthy=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:3108/api/health >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done

if [ "$healthy" -ne 1 ]; then
  log "✗ 30 秒内 /api/health 未返回 200，排查："
  $SUDO systemctl status kaogong-web.service --no-pager -l | head -n 30 || true
  log "日志：$ROOT/logs/web.err.log"
  exit 1
fi

log ""
log "✓ 已安装并启动：kaogong-web.service、kaogong-collector.service"
log "健康检查：http://127.0.0.1:3108/api/health"
if [ -n "$ALLOWED_HOSTS" ]; then
  log ""
  log "如使用 Tailscale Serve 对你的手机/iPad/电脑提供 HTTPS 访问，请执行："
  log "  sudo tailscale serve --bg 3108"
  log "然后打开：https://${ALLOWED_HOSTS%%,*}"
fi
log ""
log "查看日志：tail -f $ROOT/logs/web.log $ROOT/logs/collector.log"
log "卸载服务：$SCRIPT_DIR/uninstall.sh"
