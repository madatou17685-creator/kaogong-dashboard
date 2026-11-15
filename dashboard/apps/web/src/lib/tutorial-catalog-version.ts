/**
 * 教程目录缓存键（M38.2）
 *
 * 纯 Node 模块：不 import server-only / React / Next，可直接被 node --test 引用。
 * 版本键优先 manifest 的 outline/pages hash，缺失时退回 outline mtime + pages 条目数。
 * 缓存命中路径只读 manifest / stat / readdir，不读 305 个页面 JSON。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { TutorialDefinition } from "@kg/tutorial";

export interface CatalogCacheOptions<T> {
  build: (definitions: readonly TutorialDefinition[]) => T;
  versionOf: (definitions: readonly TutorialDefinition[]) => string;
}

interface CacheEntry<T> {
  version: string;
  value: T;
}

function envFlag(name: string): boolean {
  return process.env[name] === "1";
}

function readMtimeMs(filePath: string): string {
  try {
    return String(Math.trunc(statSync(filePath).mtimeMs));
  } catch {
    return "missing";
  }
}

function countDirEntries(dirPath: string): string {
  try {
    return String(readdirSync(dirPath).length);
  } catch {
    return "missing";
  }
}

interface ManifestHashes {
  outline?: unknown;
  pages?: unknown;
}

function readManifestHashes(
  manifestPath: string,
): { outline: string; pages: string } | null {
  try {
    const raw = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      hashes?: ManifestHashes;
    };
    const outline = raw.hashes?.outline;
    const pages = raw.hashes?.pages;
    if (typeof outline === "string" && typeof pages === "string") {
      return { outline, pages };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 单个教程内容目录的版本键。
 *
 * 优先 `manifest.hashes.outline + hashes.pages`；同时带上 manifest mtime、
 * outline mtime 与 pages 条目数，覆盖「manifest 没重建但文件被手动替换」的情况。
 */
export function readTutorialCatalogVersion(contentDir: string): string {
  const manifestPath = path.join(contentDir, "manifest.json");
  const outlinePath = path.join(contentDir, "outline.json");
  const pagesDir = path.join(contentDir, "pages");

  const manifestMtime = readMtimeMs(manifestPath);
  const outlineMtime = readMtimeMs(outlinePath);
  const pagesCount = countDirEntries(pagesDir);
  const hashes = readManifestHashes(manifestPath);

  if (hashes) {
    return [
      "hash",
      hashes.outline,
      hashes.pages,
      "manifest",
      manifestMtime,
      "outline",
      outlineMtime,
      "pages",
      pagesCount,
    ].join(":");
  }

  return ["fallback", "outline", outlineMtime, "pages", pagesCount].join(":");
}

/** 按页面实际消费的教程 key 选定义；保持 registry 顺序，未知 key 忽略。 */
export function selectTutorialDefinitions(
  definitions: readonly TutorialDefinition[],
  keys?: readonly string[],
): readonly TutorialDefinition[] {
  if (!keys) return definitions;
  const wanted = new Set(keys);
  return definitions.filter((definition) => wanted.has(definition.key));
}

/** 缓存键只取决于 key 集合，与传入顺序无关。 */
export function catalogCacheKey(
  definitions: readonly TutorialDefinition[],
): string {
  return definitions
    .map((definition) => definition.key)
    .sort()
    .join(",");
}

/**
 * 模块级缓存工厂。
 *
 * - `KG_DISABLE_CATALOG_CACHE=1` 时每次都 build，且不写缓存；
 * - `KG_CATALOG_VERBOSE=1` 时打印 `[catalog] keys=... hit|miss`。
 */
export function createTutorialCatalogCache<T>(
  options: CatalogCacheOptions<T>,
): (definitions: readonly TutorialDefinition[]) => T {
  const cache = new Map<string, CacheEntry<T>>();

  return (definitions) => {
    const key = catalogCacheKey(definitions);
    const version = options.versionOf(definitions);
    const disabled = envFlag("KG_DISABLE_CATALOG_CACHE");
    const verbose = envFlag("KG_CATALOG_VERBOSE");

    if (!disabled) {
      const hit = cache.get(key);
      if (hit && hit.version === version) {
        if (verbose) console.log(`[catalog] keys=${key} hit`);
        return hit.value;
      }
    }

    if (verbose) console.log(`[catalog] keys=${key} miss`);
    const value = options.build(definitions);
    if (!disabled) cache.set(key, { version, value });
    return value;
  };
}
