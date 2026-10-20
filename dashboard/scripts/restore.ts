#!/usr/bin/env node
/**
 * 数据库恢复（T5.5）
 *
 * 运行：
 *   npm run restore -- /abs/path/fenbi-YYYYMMDD-HHmmss.db
 *   npm run restore -- /abs/path/backup.db --force
 *
 * 规则：
 *  - 只读校验来源：integrity_check、schema_migrations 表、迁移数 >= 5
 *  - 目标是当前 DB_PATH；来源与目标 realpath 相同直接拒绝
 *  - 目标存在非空 -wal 时默认拒绝，提示先停 web/collector 或加 --force
 *  - copyFileSync 到 *.restore-tmp → renameSync 原子替换
 *  - 恢复后再次 integrity_check，不写任何业务表
 */
import {
  accessSync,
  constants,
  copyFileSync,
  existsSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  dbPath as resolveDbPath,
  openReader,
} from "@kg/db";

const USAGE =
  "用法：npm run restore -- <备份文件> [--force]\n" +
  "  恢复前先停止 web/collector；恢复后重启 web。";

interface MigrationRow {
  id: string;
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

function realOrResolved(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

function removeSidecars(target: string, force: boolean): void {
  for (const suffix of ["-wal", "-shm"]) {
    const file = `${target}${suffix}`;
    if (!existsSync(file)) continue;

    const size = statSync(file).size;
    if (force || size === 0) {
      unlinkSync(file);
    } else {
      // 默认模式不删非空文件；-wal 非空已在前面拒绝。
      console.warn(`  保留非空 ${file}（${size} bytes）`);
    }
  }
}

function main(): void {
  const argv = process.argv.slice(2);
  const force = argv.includes("--force");
  const sourceArg = argv.find((arg) => !arg.startsWith("--"));

  if (!sourceArg) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const source = path.resolve(sourceArg);
  const target = resolveDbPath();

  if (!existsSync(source)) {
    throw new Error(`备份文件不存在：${source}`);
  }

  const sourceStat = statSync(source);
  if (!sourceStat.isFile()) {
    throw new Error(`备份路径不是文件：${source}`);
  }
  accessSync(source, constants.R_OK);

  if (realOrResolved(source) === realOrResolved(target)) {
    throw new Error(`来源与目标相同，拒绝恢复：${source}`);
  }

  const sourceDb = openReader(source);
  let migrationCount: number;
  let latestMigration: string;
  let sourceSessions: number;

  try {
    const integrity = integrityCheck(sourceDb);
    if (integrity !== "ok") {
      throw new Error(`备份 integrity_check 失败：${integrity}`);
    }

    const ledger = sourceDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'",
      )
      .get();
    if (!ledger) {
      throw new Error("备份缺少 schema_migrations 表");
    }

    const countRow = sourceDb
      .prepare("SELECT COUNT(*) AS n FROM schema_migrations")
      .get() as { n: number } | undefined;
    migrationCount = Number(countRow?.n ?? 0);
    if (migrationCount < 5) {
      throw new Error(`schema_migrations 只有 ${migrationCount} 条，少于 5 条`);
    }

    const latest = sourceDb
      .prepare("SELECT id FROM schema_migrations ORDER BY id DESC LIMIT 1")
      .get() as MigrationRow | undefined;
    latestMigration = latest?.id ?? "(none)";
    sourceSessions = countSessions(sourceDb);
  } finally {
    sourceDb.close();
  }

  console.log(`source:           ${source}`);
  console.log(`integrity_check:  ok`);
  console.log(`schema_migrations: ${migrationCount} 条，最新 ${latestMigration}`);
  console.log(`sessions:         ${sourceSessions}`);

  const wal = `${target}-wal`;
  if (existsSync(wal) && statSync(wal).size > 0 && !force) {
    throw new Error(
      `目标库存在非空 -wal（${wal}）。先停止 web/collector，或加 --force`,
    );
  }

  const temp = `${target}.restore-tmp`;

  try {
    copyFileSync(source, temp);
    renameSync(temp, target);
    removeSidecars(target, force);
  } catch (error) {
    if (existsSync(temp)) {
      try {
        unlinkSync(temp);
      } catch {
        // 清理失败不掩盖原始错误
      }
    }
    throw error;
  }

  const targetDb = openReader(target);
  let integrity: string;
  let sessions: number;

  try {
    integrity = integrityCheck(targetDb);
    if (integrity !== "ok") {
      throw new Error(`恢复后 integrity_check 失败：${integrity}`);
    }
    sessions = countSessions(targetDb);
  } finally {
    targetDb.close();
  }

  console.log(`target:           ${target}`);
  console.log(`sessions:         ${sessions}`);
  console.log(`integrity_check:  ${integrity}`);
  console.log(
    "恢复完成；请重启 web（cacheLife(\"max\") 不会自动失效）；若备份早于 0006，先 npm run db:migrate",
  );
}

try {
  main();
} catch (error) {
  console.error(`✗ restore failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
