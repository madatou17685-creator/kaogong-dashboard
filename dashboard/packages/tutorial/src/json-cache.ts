/**
 * 带 `mtimeMs + size` 校验的内存 JSON 缓存（仅服务端）。
 *
 * 使用 node:fs，不得从 `packages/tutorial/src/index.ts` re-export，
 * 避免客户端 bundle 引入 fs。
 */
import { readFileSync, statSync } from "node:fs";

export type CachedJsonValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export type CachedJsonReadResult<T> =
  | { kind: "missing" }
  | { kind: "ok"; value: T; mtimeMs: number; size: number }
  | { kind: "error"; error: string };

interface CacheEntry {
  mtimeMs: number;
  size: number;
  value: unknown;
}

const validatedJsonCache = new Map<string, CacheEntry>();

export function clearJsonCache(): void {
  validatedJsonCache.clear();
}

export function readValidatedJsonCached<T>(
  filePath: string,
  validate: (raw: unknown) => CachedJsonValidationResult<T>,
): CachedJsonReadResult<T> {
  const stat = statSync(filePath, { throwIfNoEntry: false });
  if (!stat) {
    validatedJsonCache.delete(filePath);
    return { kind: "missing" };
  }

  const cached = validatedJsonCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return {
      kind: "ok",
      value: cached.value as T,
      mtimeMs: cached.mtimeMs,
      size: cached.size,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    validatedJsonCache.delete(filePath);
    return {
      kind: "error",
      error: error instanceof Error ? error.message : String(error),
    };
  }

  const validated = validate(parsed);
  if (!validated.ok) {
    validatedJsonCache.delete(filePath);
    return { kind: "error", error: validated.error };
  }

  validatedJsonCache.set(filePath, {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    value: validated.value,
  });
  return {
    kind: "ok",
    value: validated.value,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
  };
}

export function readJsonCached(filePath: string): unknown {
  const result = readValidatedJsonCached<unknown>(filePath, (raw) => ({
    ok: true,
    value: raw,
  }));
  return result.kind === "ok" ? result.value : null;
}
