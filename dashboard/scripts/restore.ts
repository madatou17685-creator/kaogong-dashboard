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
  closeSync,
  constants,
  copyFileSync,
  existsSync,
  fsyncSync,
  openSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  dbPath as resolveDbPath,
  learningDbPath,
  openReader,
} from "@kg/db";

const USAGE =
  "用法：npm run restore -- <备份文件> [--target=fenbi|learning] [--force]\n" +
  "  恢复前先停止 web/collector；恢复后重启 web。";

type RestoreTarget = "fenbi" | "learning";

interface MigrationRow {
  id: string;
}

function tableExists(db: DatabaseSync, name: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name);
  return row !== undefined;
}

function parseTargetFlag(argv: readonly string[]): RestoreTarget | null {
  const flag = argv.find((arg) => arg.startsWith("--target="));
  if (!flag) return null;
  const val = flag.slice("--target=".length);
  if (val === "fenbi" || val === "learning") return val;
  throw new Error(`非法 --target 参数：${val}（仅支持 fenbi 或 learning）`);
}

function detectRestoreTarget(
  source: string,
  sourceDb: DatabaseSync,
  explicit: RestoreTarget | null,
): RestoreTarget {
  if (explicit) return explicit;
  if (/^learning-\d{8}-\d{6}\.db$/.test(path.basename(source))) {
    return "learning";
  }
  if (!tableExists(sourceDb, "schema_migrations") && tableExists(sourceDb, "schema_meta")) {
    return "learning";
  }
  return "fenbi";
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
  const shmFile = `${target}-shm`;
  if (existsSync(shmFile)) {
    // 主库已通过 renameSync 原子替换，旧 WAL-index (-shm) 必须无条件清除，避免与新库冲突。
    unlinkSync(shmFile);
  }
  const walFile = `${target}-wal`;
  if (existsSync(walFile)) {
    const size = statSync(walFile).size;
    if (force || size === 0) {
      unlinkSync(walFile);
    } else {
      // 默认模式不删非空文件；-wal 非空已在前面拒绝。
      console.warn(`  保留非空 ${walFile}（${size} bytes）`);
    }
  }
}

function main(): void {
  const argv = process.argv.slice(2);
  const force = argv.includes("--force");
  const explicitTarget = parseTargetFlag(argv);
  const sourceArg = argv.find((arg) => !arg.startsWith("--"));

  if (!sourceArg) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const source = path.resolve(sourceArg);

  if (!existsSync(source)) {
    throw new Error(`备份文件不存在：${source}`);
  }

  const sourceStat = statSync(source);
  if (!sourceStat.isFile()) {
    throw new Error(`备份路径不是文件：${source}`);
  }
  accessSync(source, constants.R_OK);

  const sourceDb = openReader(source);
  let restoreTarget: RestoreTarget;
  let migrationCount = 0;
  let latestMigration = "(none)";
  let sourceSessions = 0;
  let learningSchemaVersion = "(none)";

  try {
    const integrity = integrityCheck(sourceDb);
    if (integrity !== "ok") {
      throw new Error(`备份 integrity_check 失败：${integrity}`);
    }

    restoreTarget = detectRestoreTarget(source, sourceDb, explicitTarget);

    if (restoreTarget === "learning") {
      if (!tableExists(sourceDb, "schema_meta")) {
        throw new Error("learning 备份缺少 schema_meta 表");
      }
      const metaRow = sourceDb
        .prepare("SELECT value FROM schema_meta WHERE key = 'schema_version'")
        .get() as { value?: string } | undefined;
      learningSchemaVersion = metaRow?.value ?? "";
      if (!/^[1-9]\d*$/.test(learningSchemaVersion)) {
        throw new Error(
          `learning 备份 schema_version 非法：${learningSchemaVersion || "(missing)"}`,
        );
      }
    } else {
      if (!tableExists(sourceDb, "schema_migrations")) {
        throw new Error("备份缺少 schema_migrations 表");
      }

      const countRow = sourceDb
        .prepare("SELECT COUNT(*) AS n FROM schema_migrations")
        .get() as { n: number } | undefined;
      migrationCount = Number(countRow?.n ?? 0);
      if (migrationCount < 8) {
        throw new Error(`schema_migrations 只有 ${migrationCount} 条，少于 8 条`);
      }

      const latest = sourceDb
        .prepare("SELECT id FROM schema_migrations ORDER BY id DESC LIMIT 1")
        .get() as MigrationRow | undefined;
      latestMigration = latest?.id ?? "(none)";
      sourceSessions = countSessions(sourceDb);
    }
  } finally {
    sourceDb.close();
  }

  const target = restoreTarget === "learning" ? learningDbPath() : resolveDbPath();
  if (realOrResolved(source) === realOrResolved(target)) {
    throw new Error(`来源与目标相同，拒绝恢复：${source}`);
  }

  console.log(`source:            ${source}`);
  console.log(`restore_target:    ${restoreTarget}`);
  console.log(`integrity_check:   ok`);
  if (restoreTarget === "learning") {
    console.log(`schema_version:    ${learningSchemaVersion}`);
  } else {
    console.log(`schema_migrations: ${migrationCount} 条，最新 ${latestMigration}`);
    console.log(`sessions:          ${sourceSessions}`);
  }

  const wal = `${target}-wal`;
  if (existsSync(wal) && statSync(wal).size > 0 && !force) {
    throw new Error(
      `目标库存在非空 -wal（${wal}）。先停止 web/collector，或加 --force`,
    );
  }

  const temp = `${target}.restore-tmp`;

  try {
    copyFileSync(source, temp);
    const fd = openSync(temp, "r+");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    removeSidecars(target, force);
    renameSync(temp, target);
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
  let sessions: number | null = null;

  try {
    integrity = integrityCheck(targetDb);
    if (integrity !== "ok") {
      throw new Error(`恢复后 integrity_check 失败：${integrity}`);
    }
    if (restoreTarget === "fenbi") {
      sessions = countSessions(targetDb);
    }
  } finally {
    targetDb.close();
  }

  console.log(`target:            ${target}`);
  if (sessions !== null) {
    console.log(`sessions:          ${sessions}`);
  }
  console.log(`integrity_check:   ${integrity}`);
  console.log(
    restoreTarget === "learning"
      ? "恢复完成；若 web 正在运行，请重启 web 避免长连接/内存态残留"
      : "恢复完成；请重启 web（cacheLife(\"max\") 不会自动失效）；若备份早于 0006，先 npm run db:migrate",
  );
}

try {
  main();
} catch (error) {
  console.error(`✗ restore failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
