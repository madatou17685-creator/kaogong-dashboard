#!/usr/bin/env node
/**
 * 把线上站点 /api/learning?mode=export 的学习数据拉回本机 learning.db。
 *
 * 背景：ZCode Sites 的 /app 只读，学习记录写在实例的 $DATA_DIR（临时）。
 * 重新部署会换实例，因此在每次重建 stage 前先把线上进度拉回本机：
 *
 *   npm run site:pull            # 拉取并合并到 data/learning.db
 *   npm run site:pull -- --dry-run
 *   npm run site:pull -- --url https://kaogong-dashboard-4igr.zai-ai.site
 *
 * 拉取前会先跑 npm run backup，避免覆盖时没有本地快照。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  importAllLearningData,
  learningDbPath,
  openLearningWriter,
} from "@kg/db";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const SITE_CONFIG = path.join(DASHBOARD_ROOT, ".zcode-site.json");
const FETCH_TIMEOUT_MS = 30_000;

/** 导出 JSON 的数组表；core 必须有，shenlun/suansuan 旧版本可能缺省。 */
export const CORE_BACKUP_KEYS = [
  "courseMeta",
  "lessonProgress",
  "questionStates",
  "questionAttempts",
  "userNotes",
  "userAnnotations",
  "drillRuns",
] as const;

export const OPTIONAL_BACKUP_KEYS = [
  "suansuanRuns",
  "suansuanState",
  "shenlunAttempts",
  "shenlunReviews",
  "shenlunAnnotations",
  "shenlunPaperSessions",
  "shenlunPrefs",
  "shenlunEssayWork",
  "shenlunEssayAssets",
  "shenlunSmallWork",
  "shenlunMicroDrills",
] as const;

const ALL_BACKUP_KEYS = [...CORE_BACKUP_KEYS, ...OPTIONAL_BACKUP_KEYS] as const;

export interface ParsedLearningExport {
  payload: Record<string, unknown>;
  schemaVersion: number;
  exportedAt: string;
  counts: Record<string, number>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 校验线上导出载荷，并把缺省的可选表补成空数组。 */
export function parseLearningExport(raw: unknown): ParsedLearningExport {
  const payload = asRecord(raw);
  if (!payload) throw new Error("线上导出不是 JSON 对象");

  const schemaVersion = Number(payload.schemaVersion);
  if (!Number.isFinite(schemaVersion) || schemaVersion < 1) {
    throw new Error("线上导出缺少有效的 schemaVersion");
  }

  const counts: Record<string, number> = {};
  for (const key of CORE_BACKUP_KEYS) {
    const value = payload[key];
    if (!Array.isArray(value)) {
      throw new Error(`线上导出字段 ${key} 必须是数组`);
    }
    counts[key] = value.length;
  }
  for (const key of OPTIONAL_BACKUP_KEYS) {
    const value = payload[key];
    if (value === undefined) {
      payload[key] = [];
      counts[key] = 0;
      continue;
    }
    if (!Array.isArray(value)) {
      throw new Error(`线上导出字段 ${key} 必须是数组`);
    }
    counts[key] = value.length;
  }

  return {
    payload,
    schemaVersion,
    exportedAt:
      typeof payload.exportedAt === "string" ? payload.exportedAt : "",
    counts,
  };
}

/** 从 .zcode-site.json 的 domainLabel 推导站点地址。 */
export function deriveSiteUrl(domainLabel: string): string {
  if (!/^[a-z0-9-]{4,63}$/i.test(domainLabel)) {
    throw new Error(`domainLabel 不合法：${domainLabel}`);
  }
  return `https://${domainLabel}.zai-ai.site`;
}

function siteUrl(): string {
  const fromEnv = process.env.SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (!existsSync(SITE_CONFIG)) {
    throw new Error("找不到 .zcode-site.json；请用 --url 指定站点地址");
  }
  const config = JSON.parse(readFileSync(SITE_CONFIG, "utf8")) as {
    domainLabel?: unknown;
  };
  if (typeof config.domainLabel !== "string") {
    throw new Error(".zcode-site.json 缺少 domainLabel；请用 --url 指定站点地址");
  }
  return deriveSiteUrl(config.domainLabel);
}

function argValue(args: readonly string[], name: string): string | null {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${name} 需要一个值`);
  }
  return value;
}

async function fetchExport(url: string): Promise<unknown> {
  const res = await fetch(`${url}/api/learning?mode=export`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`拉取失败：HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(`拉取失败：响应不是 JSON（${contentType || "未知类型"}）`);
  }
  return res.json();
}

function printCounts(label: string, counts: Record<string, number>): void {
  console.log(`  ${label}:`);
  for (const key of ALL_BACKUP_KEYS) {
    console.log(`    ${key.padEnd(22)} ${counts[key] ?? 0}`);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const url = (argValue(args, "--url") ?? siteUrl()).replace(/\/+$/, "");
  const dryRun = args.includes("--dry-run");
  const noBackup = args.includes("--no-backup");

  console.log(`[site:pull] ${url}`);
  const raw = await fetchExport(url);
  const parsed = parseLearningExport(raw);
  console.log(
    `  schemaVersion=${parsed.schemaVersion} exportedAt=${parsed.exportedAt || "(未提供)"}`,
  );
  printCounts("线上导出", parsed.counts);

  if (dryRun) {
    console.log("\n[site:pull] --dry-run：未写入本机 learning.db");
    return;
  }

  if (!noBackup) {
    console.log("\n[site:pull] 先备份本机数据库 …");
    execFileSync("npm", ["run", "backup"], {
      cwd: DASHBOARD_ROOT,
      stdio: "inherit",
    });
  }

  const db = openLearningWriter();
  try {
    const result = importAllLearningData(db, parsed.payload);
    console.log("\n[site:pull] 已合并到本机 learning.db：");
    console.log(`  file: ${learningDbPath()}`);
    console.log(`  imported: ${JSON.stringify(result.imported)}`);
  } finally {
    db.close();
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  main().catch((error) => {
    console.error(
      `\n[site:pull] 失败：${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
