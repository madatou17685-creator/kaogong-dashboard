/**
 * ZCode Sites 的 start.sh 模板（纯函数，供构建与 verify 共用）。
 *
 * 只读快照的 /app 不可写，且平台限制单文件 ≤ 25MB：
 *  - fenbi.db 以 gzip 打包，启动时解压到可写运行时目录；
 *  - learning.db 首次启动从包内快照复制到同一目录；
 *  - 目录不可写时学习记录回退只读，并打印明确日志而不是静默 500。
 */
export function renderSiteStartSh(entryRel: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# ZCode Sites：stage 根目录在云端会挂到 /app
cd "$(dirname "$0")"
ROOT="$(pwd)"

export NODE_ENV=production
export TZ=Asia/Shanghai
export HOSTNAME=0.0.0.0
export PORT="\${PORT:-3000}"
export KG_DASHBOARD_ROOT="$ROOT"

# 可写运行时目录：优先平台 $DATA_DIR（/data），它随实例存在、重启会清空。
RUNTIME_DIR="\${DATA_DIR:-/data}"
if ! mkdir -p "$RUNTIME_DIR" 2>/dev/null || [ ! -w "$RUNTIME_DIR" ]; then
  if [ -z "\${DATA_DIR:-}" ] && [ -w "$ROOT/data" ]; then
    RUNTIME_DIR="$ROOT/data"
  else
    RUNTIME_DIR=""
  fi
fi

if [ -z "$RUNTIME_DIR" ]; then
  echo "[start] 找不到可写的运行时目录，无法解压 fenbi.db" >&2
  exit 1
fi

# fenbi.db 不在包内明文存放（>25MB），每次实例启动解压一份。
export DB_PATH="$RUNTIME_DIR/fenbi.db"
if [ ! -f "$RUNTIME_DIR/fenbi.db" ]; then
  node -e "const fs=require('node:fs'),z=require('node:zlib');fs.writeFileSync(process.argv[2],z.gunzipSync(fs.readFileSync(process.argv[1])))" "$ROOT/data/fenbi.db.gz" "$RUNTIME_DIR/fenbi.db" || {
    echo "[start] 解压 fenbi.db 失败" >&2
    exit 1
  }
fi

export KG_READONLY_SITE=1
export KG_ALLOW_LEARNING_WRITES=0
export KG_LEARNING_DB_PATH="$ROOT/data/learning.db"

if [ ! -f "$RUNTIME_DIR/learning.db" ]; then
  if cp "$ROOT/data/learning.db" "$RUNTIME_DIR/learning.db" 2>/dev/null; then
    export KG_ALLOW_LEARNING_WRITES=1
  else
    echo "[start] 无法从包内快照初始化 $RUNTIME_DIR/learning.db，学习记录保持只读" >&2
  fi
else
  export KG_ALLOW_LEARNING_WRITES=1
fi

if [ "$KG_ALLOW_LEARNING_WRITES" = "1" ]; then
  export KG_LEARNING_DB_PATH="$RUNTIME_DIR/learning.db"
fi

echo "[start] fenbi.db=$DB_PATH learning.db=$KG_LEARNING_DB_PATH writable=$KG_ALLOW_LEARNING_WRITES"

exec node ${entryRel}
`;
}
