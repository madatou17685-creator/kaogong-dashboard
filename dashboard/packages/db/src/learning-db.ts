import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { resolveFromRoot, withTransaction } from "./db.ts";
import { hasColumn } from "./learning-common.ts";
import {
  LEARNING_SCHEMA_SQL,
  LEARNING_SCHEMA_VERSION,
} from "./learning-schema.ts";

const initializedFileKeys = new Set<string>();

/**
 * 个人教程学习数据库路径（默认 data/learning.db，可用 KG_LEARNING_DB_PATH 覆盖）。
 * 与 data/fenbi.db 严格物理隔离。
 */
export function learningDbPath(): string {
  return resolveFromRoot(
    process.env.KG_LEARNING_DB_PATH ?? "data/learning.db",
  );
}

export function ensureLearningSchema(db: DatabaseSync): void {
  withTransaction(db, () => {
    db.exec(LEARNING_SCHEMA_SQL);
    if (!hasColumn(db, "question_states", "fsrs_state_json")) {
      db.exec("ALTER TABLE question_states ADD COLUMN fsrs_state_json TEXT");
    }
    if (!hasColumn(db, "question_states", "lapses")) {
      db.exec(
        "ALTER TABLE question_states ADD COLUMN lapses INTEGER NOT NULL DEFAULT 0",
      );
    }
    if (!hasColumn(db, "question_states", "leech")) {
      db.exec(
        "ALTER TABLE question_states ADD COLUMN leech INTEGER NOT NULL DEFAULT 0",
      );
    }
    db.exec(
      `CREATE INDEX IF NOT EXISTS idx_question_states_leech
         ON question_states (course_key, leech)
         WHERE leech = 1`,
    );
    db.prepare(
      `INSERT INTO schema_meta (key, value) VALUES ('schema_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(String(LEARNING_SCHEMA_VERSION));
  });
}

/**
 * 打开个人学习数据库写连接（自动建库并初始化表结构）。
 */
export function openLearningWriter(
  file: string = learningDbPath(),
): DatabaseSync {
  const dir = path.dirname(file);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(file, {
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA foreign_keys = ON");

  if (file === ":memory:") {
    ensureLearningSchema(db);
    return db;
  }

  const resolved = path.resolve(file);
  const existingIno = existsSync(resolved) ? statSync(resolved).ino : null;
  const cacheKey =
    existingIno !== null
      ? `${resolved}:${existingIno}:${LEARNING_SCHEMA_VERSION}`
      : null;

  if (!cacheKey || !initializedFileKeys.has(cacheKey)) {
    ensureLearningSchema(db);
    const currentIno = existsSync(resolved) ? statSync(resolved).ino : null;
    if (currentIno !== null) {
      initializedFileKeys.add(
        `${resolved}:${currentIno}:${LEARNING_SCHEMA_VERSION}`,
      );
    }
  }
  return db;
}

/**
 * 只读打开个人学习数据库；文件尚不存在时返回 null（不创建空库）。
 */
export function openLearningReadonly(
  file: string = learningDbPath(),
): DatabaseSync | null {
  if (!existsSync(file)) return null;
  const db = new DatabaseSync(file, {
    readOnly: true,
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA query_only = ON");
  return db;
}
