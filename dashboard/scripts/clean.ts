#!/usr/bin/env node
/**
 * 安全清理构建缓存、发版暂存与旧日志。
 *
 * 运行：
 *   npm run clean
 *
 * 规则：
 *  - 只清理可随时重建的缓存与暂存目录：
 *      - apps/web/.next/cache
 *      - apps/web/.next-standalone
 *      - .zcode-site/stage
 *  - 绝不删除 apps/web/.next/server、apps/web/.next/static、data/、content/、backups/，
 *    以免影响正在运行的本机 Web / Collector 服务或丢失数据。
 *  - 对 logs/*.log 使用 truncate(0) 截断而非删除，避免影响 launchd 进程已打开的文件句柄。
 */
import {
  existsSync,
  lstatSync,
  readdirSync,
  rmSync,
  statSync,
  truncateSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(SCRIPT_DIR, "..");

function dirBytes(target: string): number {
  if (!existsSync(target)) return 0;
  const info = lstatSync(target);
  if (info.isSymbolicLink()) return 0;
  if (info.isFile()) return info.size;
  if (!info.isDirectory()) return 0;
  let total = 0;
  for (const entry of readdirSync(target)) {
    total += dirBytes(path.join(target, entry));
  }
  return total;
}

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const REMOVE_DIRS = [
  path.join(DASHBOARD_ROOT, "apps/web/.next/cache"),
  path.join(DASHBOARD_ROOT, "apps/web/.next-standalone"),
  path.join(DASHBOARD_ROOT, ".zcode-site/stage"),
];

let totalFreed = 0;

for (const dir of REMOVE_DIRS) {
  const rel = path.relative(DASHBOARD_ROOT, dir);
  if (!existsSync(dir)) {
    console.log(`  跳过 ${rel}（不存在）`);
    continue;
  }
  const bytes = dirBytes(dir);
  rmSync(dir, { recursive: true, force: true });
  totalFreed += bytes;
  console.log(`✓ 删除 ${rel}（释放 ${mb(bytes)}）`);
}

const logsDir = path.join(DASHBOARD_ROOT, "logs");
if (existsSync(logsDir)) {
  for (const entry of readdirSync(logsDir)) {
    if (!entry.endsWith(".log")) continue;
    const full = path.join(logsDir, entry);
    const st = statSync(full);
    if (!st.isFile() || st.size === 0) continue;
    truncateSync(full, 0);
    totalFreed += st.size;
    console.log(`✓ 截断 logs/${entry}（释放 ${mb(st.size)}）`);
  }
}

console.log(`\n清理完成，共释放 ${mb(totalFreed)}。`);
