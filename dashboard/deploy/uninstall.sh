#!/bin/bash
#
# 卸载 launchd 用户级 agent（web + collector）。
#
#   ./deploy/uninstall.sh
#
# 只删 ~/Library/LaunchAgents 下的两个 plist；
# data/、backups/、logs/ 一律保留。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
LA_DIR="$HOME/Library/LaunchAgents"
DOMAIN="gui/$(id -u)"
LABELS=("com.kaogong.dashboard.web" "com.kaogong.dashboard.collector")

log() { printf '%s\n' "$*"; }

for label in "${LABELS[@]}"; do
  launchctl bootout "$DOMAIN/$label" 2>/dev/null || true
  rm -f "$LA_DIR/$label.plist"
  log "✓ 已卸载 $label"
done

log ""
log "保留：$ROOT/data/、$ROOT/backups/、$ROOT/logs/"
log "（日志未删除，需要时手动清理）"
