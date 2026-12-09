import "server-only";

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openReader } from "@kg/db";

export class DbUnavailableError extends Error {
  readonly code = "DB_UNAVAILABLE";

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "DbUnavailableError";
  }
}

const g = globalThis as unknown as {
  __kgReader?: { path: string; ino: number; db: DatabaseSync };
  __kgResolvedPath?: string;
  __kgDashboardRoot?: string;
};

/**
 * 从 start 向上逐级查找 dashboard 根目录（package.json name=kaogong-dashboard）。
 * Next 的 cwd 是 apps/web，因此不能依赖 @kg/db 的 import.meta.url
 * （打包后可能指向 .next/server）。
 */
export function getDashboardRoot(start: string = process.cwd()): string {
  const isDefaultStart = start === process.cwd();
  if (isDefaultStart && g.__kgDashboardRoot) {
    return g.__kgDashboardRoot;
  }

  let dir = path.resolve(start);

  while (true) {
    const packageFile = path.join(dir, "package.json");

    if (existsSync(packageFile)) {
      try {
        const pkg = JSON.parse(readFileSync(packageFile, "utf8")) as {
          name?: unknown;
        };
        if (pkg.name === "kaogong-dashboard") {
          if (isDefaultStart) g.__kgDashboardRoot = dir;
          return dir;
        }
      } catch {
        // package.json 损坏时继续向上找
      }
    }

    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new DbUnavailableError("找不到 dashboard 根目录");
    }
    dir = parent;
  }
}

/**
 * 解析 DB_PATH 为绝对路径。
 * 进程内缓存；改 DB_PATH 需重启（进程生命周期内不会变）。
 */
export function resolveDbPath(): string {
  if (g.__kgResolvedPath) return g.__kgResolvedPath;

  const raw = process.env.DB_PATH ?? "data/fenbi.db";
  const resolved = path.isAbsolute(raw)
    ? raw
    : path.join(getDashboardRoot(), raw);

  g.__kgResolvedPath = resolved;
  return resolved;
}

/**
 * 懒加载只读单例。首次调用才打开；不在模块顶层连库，
 * 避免 next build 在没有数据库时失败。
 */
export function getReader(): DatabaseSync {
  const dbPath = resolveDbPath();

  if (!existsSync(dbPath)) {
    if (g.__kgReader) {
      try {
        g.__kgReader.db.close();
      } catch {
        // 旧连接关闭失败不影响报错
      }
      delete g.__kgReader;
    }
    throw new DbUnavailableError(`数据库不存在：${dbPath}`);
  }

  const currentIno = statSync(dbPath).ino;

  if (
    g.__kgReader &&
    (g.__kgReader.path !== dbPath || g.__kgReader.ino !== currentIno)
  ) {
    try {
      g.__kgReader.db.close();
    } catch {
      // 旧连接关闭失败不影响新连接
    }
    delete g.__kgReader;
  }

  if (g.__kgReader) return g.__kgReader.db;

  let db: DatabaseSync;
  try {
    db = openReader(dbPath);
  } catch (error) {
    throw new DbUnavailableError("数据库无法打开", { cause: error });
  }

  try {
    db.exec("PRAGMA query_only = ON");
  } catch {
    // openReader 已以 readonly 打开；query_only 是额外保险
  }

  g.__kgReader = { path: dbPath, ino: currentIno, db };
  return db;
}

export function withReader<T>(fn: (db: DatabaseSync) => T): T {
  return fn(getReader());
}
