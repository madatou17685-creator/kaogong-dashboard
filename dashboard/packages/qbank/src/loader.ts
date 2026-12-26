/**
 * Node 端题库 JSON 加载器（带 mtime 缓存）
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { padSetNo } from "./client.ts";
import { getQbankDefinition } from "./registry.ts";
import type {
  QbankManifest,
  QbankMaterial,
  QbankQuestion,
  QbankSetData,
} from "./types.ts";

const PACKAGE_DIR = path.dirname(fileURLToPath(import.meta.url));
/** dashboard/ 目录 */
export const DASHBOARD_ROOT = path.resolve(PACKAGE_DIR, "../../..");

interface CacheEntry<T> {
  mtimeMs: number;
  data: T;
}

const jsonCache = new Map<string, CacheEntry<unknown>>();

function readJsonCached<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  const stat = statSync(filePath);
  const cached = jsonCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.data as T;
  }
  const raw = readFileSync(filePath, "utf8");
  const data = JSON.parse(raw) as T;
  jsonCache.set(filePath, { mtimeMs: stat.mtimeMs, data });
  return data;
}

export function clearQbankLoaderCache(): void {
  jsonCache.clear();
}

export function qbankContentDir(bankKey: string): string | null {
  const def = getQbankDefinition(bankKey);
  if (!def) return null;
  return path.join(DASHBOARD_ROOT, "content", "qbank", def.contentSubdir);
}

export function loadQbankManifest(
  bankKey: string,
  overrideDir?: string,
): QbankManifest | null {
  const dir = overrideDir ?? qbankContentDir(bankKey);
  if (!dir) return null;
  return readJsonCached<QbankManifest>(path.join(dir, "manifest.json"));
}

export function loadQbankSet(
  bankKey: string,
  setNo: number,
  overrideDir?: string,
): QbankSetData | null {
  if (!Number.isInteger(setNo) || setNo < 1) return null;
  const dir = overrideDir ?? qbankContentDir(bankKey);
  if (!dir) return null;
  return readJsonCached<QbankSetData>(
    path.join(dir, "sets", `set-${padSetNo(setNo)}.json`),
  );
}

export function loadAllReadyQbankSets(
  bankKey: string,
  overrideDir?: string,
): QbankSetData[] {
  const manifest = loadQbankManifest(bankKey, overrideDir);
  if (!manifest) return [];
  const sets: QbankSetData[] = [];
  for (const summary of manifest.sets) {
    if (summary.status !== "ready") continue;
    const data = loadQbankSet(bankKey, summary.setNo, overrideDir);
    if (data) sets.push(data);
  }
  return sets;
}

export function findQbankQuestion(
  bankKey: string,
  questionId: string,
  overrideDir?: string,
): {
  set: QbankSetData;
  material: QbankMaterial;
  question: QbankQuestion;
} | null {
  const sets = loadAllReadyQbankSets(bankKey, overrideDir);
  for (const set of sets) {
    for (const material of set.materials) {
      for (const question of material.questions) {
        if (question.id === questionId) {
          return { set, material, question };
        }
      }
    }
  }
  return null;
}
