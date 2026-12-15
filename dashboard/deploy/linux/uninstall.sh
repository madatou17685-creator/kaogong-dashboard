#!/bin/bash
#
# 停止并卸载 Linux systemd 服务（不动数据库、cookie 与日志）。
#
set -euo pipefail

SYSTEMD_DIR="/etc/systemd/system"
SERVICES=("kaogong-web.service" "kaogong-collector.service")

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  SUDO="sudo"
fi

for svc in "${SERVICES[@]}"; do
  $SUDO systemctl disable --now "$svc" 2>/dev/null || true
  $SUDO rm -f "$SYSTEMD_DIR/$svc"
done

$SUDO systemctl daemon-reload
printf '✓ 已卸载：kaogong-web.service、kaogong-collector.service\n'
