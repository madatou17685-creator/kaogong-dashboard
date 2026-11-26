#!/bin/bash
#
# 安装两个 launchd 用户级 agent（web + collector）。
#
#   ./deploy/install.sh
#
# - 只写 ~/Library/LaunchAgents，不加 sudo、不重启 Mac
# - 模板占位符：__DASHBOARD_ROOT__ / __NPM__ / __NPM_BIN_DIR__，写盘前逐份 plutil -lint
# - 先 bootout 旧 agent（不存在则忽略），再 bootstrap（RunAtLoad=true 自动拉起）
# - 轮询 /api/health，最多 30 次（约 30 秒）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TPL_DIR="$SCRIPT_DIR/launchd"
LA_DIR="$HOME/Library/LaunchAgents"
DOMAIN="gui/$(id -u)"
LABELS=("com.kaogong.dashboard.web" "com.kaogong.dashboard.collector")

log() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

# ── 环境检查 ────────────────────────────────────────────────────────────
[ "$(uname -s)" = "Darwin" ] || die "只支持 macOS（当前 $(uname -s)）"

command -v node >/dev/null 2>&1 || die "找不到 node；请先安装 Node 24"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 24 ] || die "需要 Node >= 24（当前 $(node -v)）"

command -v npm >/dev/null 2>&1 || die "找不到 npm"
NPM="$(command -v npm)"
NPM_BIN_DIR="$(dirname "$NPM")"

[ -d "$ROOT/apps/web/.next" ] || die "未找到 apps/web/.next；先执行 npm run build"
[ -f "$ROOT/data/fenbi.db" ] || die "未找到 data/fenbi.db；先执行 npm run db:migrate"
[ -f "$ROOT/.secrets/cookie.txt" ] || log "⚠ 未找到 .secrets/cookie.txt：web 可启动，但同步会报登录失效"

log "仓库根：$ROOT"
log "npm：${NPM}（node $(node -v)）"

# ── 目录与 plist ────────────────────────────────────────────────────────
mkdir -p "$ROOT/logs" "$LA_DIR"

render_plist() {
  local src="$1"
  local dest="$2"
  local tmp
  tmp="$(mktemp "${dest}.XXXXXX")"

  sed -e "s|__DASHBOARD_ROOT__|${ROOT}|g" \
      -e "s|__NPM__|${NPM}|g" \
      -e "s|__NPM_BIN_DIR__|${NPM_BIN_DIR}|g" \
      "$src" > "$tmp"

  if ! plutil -lint "$tmp"; then
    rm -f "$tmp"
    die "plist 校验失败：$src"
  fi

  mv "$tmp" "$dest"
  log "✓ $dest"
}

for label in "${LABELS[@]}"; do
  render_plist "$TPL_DIR/$label.plist" "$LA_DIR/$label.plist"
done

# ── 卸载旧的，再加载新的 ────────────────────────────────────────────────
for label in "${LABELS[@]}"; do
  launchctl bootout "$DOMAIN/$label" 2>/dev/null || true
done

for label in "${LABELS[@]}"; do
  launchctl bootstrap "$DOMAIN" "$LA_DIR/$label.plist"
done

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
  launchctl print "$DOMAIN/com.kaogong.dashboard.web" 2>&1 | head -40 || true
  log "日志：$ROOT/logs/web.err.log"
  exit 1
fi

log ""
log "✓ 已安装并启动："
launchctl list | grep com.kaogong || true
log ""
log "健康检查：http://127.0.0.1:3108/api/health"
log "日志：$ROOT/logs/web.log  $ROOT/logs/web.err.log"
log "      $ROOT/logs/collector.log  $ROOT/logs/collector.err.log"
log "卸载：$SCRIPT_DIR/uninstall.sh"
