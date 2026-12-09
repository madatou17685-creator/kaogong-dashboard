#!/usr/bin/env node
/**
 * 数据库备份（T5.5）
 *
 * 运行：
 *   npm run backup
 *   BACKUP_DIR=/abs/path npm run backup
 *   DB_PATH=/abs/drill.db BACKUP_DIR=/abs/drill-backups npm run backup
 *
 * 规则：
 *  - 用 VACUUM INTO 生成一致性快照（会包含 WAL 中已提交的数据）
 *  - 只读打开源库；不写任何业务表
 *  - 文件名固定为 fenbi-YYYYMMDD-HHmmss.db（Asia/Shanghai）
 *  - 同一秒重复备份直接报错，不覆盖已有文件
 *  - 只保留最近 KEEP 份；非匹配文件一律不碰
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  PROJECT_ROOT,
  dbPath as resolveDbPath,
  learningDbPath,
  openReader,
} from "@kg/db";

export const KEEP = 14;
export const BACKUP_FILE_RE = /^fenbi-\d{8}-\d{6}\.db$/;
export const LEARNING_BACKUP_FILE_RE = /^learning-\d{8}-\d{6}\.db$/;

const SHANGHAI_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Asia/Shanghai 时间戳，严格 YYYYMMDD-HHmmss */
export function shanghaiStamp(date: Date = new Date()): string {
  const parts = SHANGHAI_FORMAT.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}${get("second")}`;
}

/**
 * 纯函数：从文件名列表里挑出应删除的备份（最旧的在前）。
 * 默认只认 fenbi-YYYYMMDD-HHmmss.db；传入 pattern 时可匹配 learning-* 等其它备份。
 */
export function selectBackupsToDelete(
  files: readonly string[],
  keep: number = KEEP,
  pattern: RegExp = BACKUP_FILE_RE,
): string[] {
  const matched = files
    .filter((file) => pattern.test(file))
    .sort((a, b) => a.localeCompare(b));
  const excess = Math.max(0, matched.length - Math.max(0, keep));
  return matched.slice(0, excess);
}

function backupDir(): string {
  const raw = process.env.BACKUP_DIR ?? path.join(PROJECT_ROOT, "backups");
  return path.isAbsolute(raw) ? raw : path.join(PROJECT_ROOT, raw);
}

function integrityCheck(db: DatabaseSync): string {
  const row = db.prepare("PRAGMA integrity_check").get() as
    | Record<string, unknown>
    | undefined;
  return String(row ? Object.values(row)[0] : "");
}

function countSessions(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as
    | { n: number }
    | undefined;
  return Number(row?.n ?? 0);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  const mib = bytes / (1024 * 1024);
  return `${bytes.toLocaleString("en-US")} bytes (${mib.toFixed(2)} MiB)`;
}

function vacuumBackup(source: string, target: string): { size: number; integrity: string } {
  // VACUUM INTO 只需读源库；路径不能参数绑定，单引号按 SQL 规则双写。
  const quotedTarget = target.replace(/'/g, "''");
  const sourceDb = openReader(source);

  try {
    // openReader 默认 PRAGMA query_only=ON（供 Web 查询缓存识别只读连接）；
    // SQLite 把 VACUUM INTO 视为写操作，会被 query_only 拒绝。
    // 连接本身仍是 readOnly，这里只放行「写目标文件」，源库不会被写。
    sourceDb.exec("PRAGMA query_only = OFF");
    sourceDb.exec(`VACUUM INTO '${quotedTarget}'`);
  } finally {
    sourceDb.close();
  }

  if (!existsSync(target)) {
    throw new Error(`VACUUM INTO 未生成备份文件：${target}`);
  }

  const size = statSync(target).size;
  let targetDb: DatabaseSync | null = null;
  let verified = false;
  try {
    targetDb = openReader(target);
    const integrity = integrityCheck(targetDb);
    if (integrity !== "ok") {
      throw new Error(`备份 integrity_check 失败：${integrity}`);
    }
    verified = true;
    return { size, integrity };
  } finally {
    if (targetDb) {
      try {
        targetDb.close();
      } catch {
        // 忽略关闭失败
      }
    }
    if (!verified && existsSync(target)) {
      try {
        unlinkSync(target);
      } catch {
        // 清理坏文件失败不掩盖原始错误
      }
    }
  }
}

function pruneBackups(dir: string, pattern: RegExp): { kept: number; deleted: number } {
  const matching = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
  const toDelete = selectBackupsToDelete(matching, KEEP, pattern);

  for (const name of toDelete) {
    unlinkSync(path.join(dir, name));
    // 正常 VACUUM INTO 不会产生伴随文件；若历史遗留则一并清掉。
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = path.join(dir, `${name}${suffix}`);
      if (existsSync(sidecar)) unlinkSync(sidecar);
    }
  }

  const kept = matching.filter((name) => pattern.test(name)).length - toDelete.length;
  return { kept, deleted: toDelete.length };
}

function main(): void {
  const source = resolveDbPath();
  const dir = backupDir();

  if (!existsSync(source)) {
    throw new Error(`数据库不存在：${source}；先跑 npm run db:migrate + npm run sync`);
  }

  mkdirSync(dir, { recursive: true });

  const stamp = shanghaiStamp();
  const target = path.join(dir, `fenbi-${stamp}.db`);

  if (existsSync(target)) {
    throw new Error(`目标备份已存在，拒绝覆盖：${target}（同一秒重复备份）`);
  }

  const { size, integrity } = vacuumBackup(source, target);
  const targetDb = openReader(target);
  let sessions: number;
  try {
    sessions = countSessions(targetDb);
  } finally {
    targetDb.close();
  }
  const { kept, deleted } = pruneBackups(dir, BACKUP_FILE_RE);

  console.log("✓ backup 完成");
  console.log(`  file:            ${target}`);
  console.log(`  size:            ${formatBytes(size)}`);
  console.log(`  sessions:        ${sessions}`);
  console.log(`  integrity_check: ${integrity}`);
  console.log(`  kept:            ${kept}`);
  console.log(`  deleted:         ${deleted}`);

  const learningSource = learningDbPath();
  if (!existsSync(learningSource)) {
    console.log("  learning_db:     (未创建，跳过)");
    return;
  }

  const learningTarget = path.join(dir, `learning-${stamp}.db`);
  if (existsSync(learningTarget)) {
    throw new Error(`目标备份已存在，拒绝覆盖：${learningTarget}（同一秒重复备份）`);
  }

  const learningRes = vacuumBackup(learningSource, learningTarget);
  const learningPrune = pruneBackups(dir, LEARNING_BACKUP_FILE_RE);
  console.log(`  learning_file:      ${learningTarget}`);
  console.log(`  learning_size:      ${formatBytes(learningRes.size)}`);
  console.log(`  learning_integrity: ${learningRes.integrity}`);
  console.log(`  learning_kept:      ${learningPrune.kept}`);
  console.log(`  learning_deleted:   ${learningPrune.deleted}`);
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  try {
    main();
  } catch (error) {
    console.error(`✗ backup failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
