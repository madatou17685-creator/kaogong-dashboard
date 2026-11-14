#!/usr/bin/env node
/**
 * 内容补丁层（M33.1）
 *
 * 资料分析是远程导入链路：`tutorial:import --all` 会重写 pages/，
 * 任何直接手改 pages 的修复都会在下次导入时被覆盖。本脚本把修复集中到
 * `content-patches/{tutorial}/`，导入完成后自动重放，且补丁本身可审、可回退。
 *
 * 用法：
 *   npm run tutorial:patch -- --tutorial ziliaofenxi --check
 *   npm run tutorial:patch -- --tutorial ziliaofenxi --dry-run
 *   npm run tutorial:patch -- --tutorial ziliaofenxi
 *
 * 规则：
 *  - `manifest.json` 是页面补丁文件名的数组，按数组顺序应用
 *  - 一页一个补丁文件：{ pageId, patches: [{ blockId, set?, unset? }] }
 *  - `set` 按顶层字段整体替换（options/analysis/items/rows 等都是整组替换）
 *  - `unset` 是字段名数组
 *  - 目标 block 不存在直接失败，不静默跳过
 *  - 先校验全部补丁，再一次性写盘；重复应用结果一致（幂等）
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { RawPage } from "../packages/tutorial/src/raw-types.ts";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export interface ContentPatchEntry {
  blockId: string;
  set?: Record<string, unknown>;
  unset?: string[];
}

export interface ContentPatchFile {
  pageId: string;
  patches: ContentPatchEntry[];
}

export interface ApplyContentPatchesOptions {
  /** 教程 key，如 ziliaofenxi */
  key: string;
  /** 仓库 dashboard/ 根目录；测试可注入临时目录 */
  dashboardRoot?: string;
  /** 只校验目标与格式，不写盘 */
  check?: boolean;
  /** 打印将改的字段，不写盘 */
  dryRun?: boolean;
  log?: (message: string) => void;
}

export interface ApplyContentPatchesResult {
  /** 补丁文件数 */
  files: number;
  /** 补丁条目数（block 级） */
  patches: number;
  /** 被改动的顶层字段，格式 pageId#blockId.field */
  changedFields: string[];
  /** 是否实际写盘 */
  written: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJsonFile(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function parsePatchFile(raw: unknown, filePath: string): ContentPatchFile {
  if (!isRecord(raw)) {
    throw new Error(`${filePath} 不是对象`);
  }
  if (typeof raw.pageId !== "string" || raw.pageId.trim().length === 0) {
    throw new Error(`${filePath} 缺少非空 pageId`);
  }
  if (!Array.isArray(raw.patches)) {
    throw new Error(`${filePath} 缺少 patches 数组`);
  }

  const patches: ContentPatchEntry[] = raw.patches.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`${filePath} patches[${index}] 不是对象`);
    }
    if (typeof entry.blockId !== "string" || entry.blockId.trim().length === 0) {
      throw new Error(`${filePath} patches[${index}] 缺少非空 blockId`);
    }
    if (entry.set !== undefined && !isRecord(entry.set)) {
      throw new Error(`${filePath} patches[${index}].set 不是对象`);
    }
    if (
      entry.unset !== undefined &&
      (!Array.isArray(entry.unset) ||
        entry.unset.some((field) => typeof field !== "string"))
    ) {
      throw new Error(`${filePath} patches[${index}].unset 不是字符串数组`);
    }
    return {
      blockId: entry.blockId,
      ...(entry.set !== undefined ? { set: entry.set } : {}),
      ...(entry.unset !== undefined
        ? { unset: entry.unset as string[] }
        : {}),
    };
  });

  return { pageId: raw.pageId, patches };
}

function applyPatchFile(
  page: RawPage,
  patchFile: ContentPatchFile,
  sourceFile: string,
): string[] {
  const blocks = new Map<string, Record<string, unknown>>();
  for (const block of page.blocks) {
    blocks.set(block.id, block as unknown as Record<string, unknown>);
  }

  const changed: string[] = [];

  for (const entry of patchFile.patches) {
    const block = blocks.get(entry.blockId);
    if (!block) {
      throw new Error(
        `${sourceFile}: 目标 block 不存在 ${page.id}#${entry.blockId}`,
      );
    }

    if (entry.set) {
      for (const [field, value] of Object.entries(entry.set)) {
        block[field] = value;
        changed.push(`${page.id}#${entry.blockId}.${field}`);
      }
    }

    if (entry.unset) {
      for (const field of entry.unset) {
        delete block[field];
        changed.push(`${page.id}#${entry.blockId}.-${field}`);
      }
    }
  }

  return changed;
}

function updateManifestPagesHash(contentDir: string, pagesDir: string): void {
  const manifestPath = path.join(contentDir, "manifest.json");
  if (!existsSync(manifestPath)) return;

  const raw = readJsonFile(manifestPath);
  if (!isRecord(raw) || !isRecord(raw.hashes)) return;

  const files = readdirSync(pagesDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  const parts = files.map((file) => {
    const bytes = readFileSync(path.join(pagesDir, file));
    return `${file}:${sha256(bytes)}`;
  });
  raw.hashes.pages = sha256(parts.join("\n"));
  writeFileSync(manifestPath, `${JSON.stringify(raw)}\n`, "utf8");
}

/**
 * 按 content-patches/{key}/manifest.json 应用补丁。
 *
 * 校验阶段只读；全部通过后才写盘，避免半套补丁落盘。
 */
export function applyContentPatches(
  options: ApplyContentPatchesOptions,
): ApplyContentPatchesResult {
  const log = options.log ?? ((message: string) => console.log(message));
  const dashboardRoot = options.dashboardRoot ?? DASHBOARD_ROOT;
  const contentDir = path.join(dashboardRoot, "content", options.key);
  const pagesDir = path.join(contentDir, "pages");
  const patchDir = path.join(dashboardRoot, "content-patches", options.key);
  const manifestPath = path.join(patchDir, "manifest.json");

  if (!existsSync(manifestPath)) {
    throw new Error(
      `缺少补丁清单：${path.relative(dashboardRoot, manifestPath)}（先运行 npm run tutorial:import -- --all，或确认 content-patches 已跟踪）`,
    );
  }

  const rawManifest = readJsonFile(manifestPath);
  if (
    !Array.isArray(rawManifest) ||
    rawManifest.some((file) => typeof file !== "string")
  ) {
    throw new Error(
      `${path.relative(dashboardRoot, manifestPath)} 必须是补丁文件名字符串数组`,
    );
  }
  const patchFiles = rawManifest as string[];

  if (patchFiles.length === 0) {
    log(`[patch] ${options.key}: 清单为空，no-op`);
    return { files: 0, patches: 0, changedFields: [], written: false };
  }

  const prepared: Array<{
    pagePath: string;
    before: string;
    after: string;
    changed: string[];
  }> = [];
  let patchCount = 0;

  for (const file of patchFiles) {
    const patchPath = path.join(patchDir, file);
    if (!existsSync(patchPath)) {
      throw new Error(
        `补丁文件不存在：${path.relative(dashboardRoot, patchPath)}`,
      );
    }
    const patchFile = parsePatchFile(readJsonFile(patchPath), patchPath);
    if (path.basename(file, ".json") !== patchFile.pageId) {
      throw new Error(
        `${path.relative(dashboardRoot, patchPath)} 的 pageId=${patchFile.pageId} 与文件名不一致`,
      );
    }

    const pagePath = path.join(pagesDir, `${patchFile.pageId}.json`);
    if (!existsSync(pagePath)) {
      throw new Error(
        `目标页面不存在：${path.relative(dashboardRoot, pagePath)}`,
      );
    }

    const page = readJsonFile(pagePath) as RawPage;
    if (page.id !== patchFile.pageId) {
      throw new Error(
        `${path.relative(dashboardRoot, pagePath)} 内 id=${page.id} 与补丁 pageId=${patchFile.pageId} 不一致`,
      );
    }

    const before = JSON.stringify(page);
    const changed = applyPatchFile(page, patchFile, file);
    const after = JSON.stringify(page);
    patchCount += patchFile.patches.length;
    prepared.push({ pagePath, before, after, changed });
  }

  const changed = prepared.filter((item) => item.before !== item.after);
  const changedFields = changed.flatMap((item) => item.changed);

  if (options.check) {
    log(
      `[patch] ${options.key}: ${patchFiles.length} 个文件 / ${patchCount} 条补丁，目标全部存在（--check 未写盘）`,
    );
    return {
      files: patchFiles.length,
      patches: patchCount,
      changedFields,
      written: false,
    };
  }

  if (options.dryRun) {
    log(
      `[patch] ${options.key}: ${changed.length}/${patchFiles.length} 个页面将变化，共 ${changedFields.length} 个字段（--dry-run 未写盘）`,
    );
    for (const field of changedFields) log(`  ~ ${field}`);
    return {
      files: patchFiles.length,
      patches: patchCount,
      changedFields,
      written: false,
    };
  }

  if (changed.length > 0) {
    if (!existsSync(pagesDir)) mkdirSync(pagesDir, { recursive: true });
    for (const item of changed) {
      writeFileSync(item.pagePath, `${item.after}\n`, "utf8");
    }
    updateManifestPagesHash(contentDir, pagesDir);
  }

  log(
    `[patch] ${options.key}: ${patchFiles.length} 个文件 / ${patchCount} 条补丁；写入 ${changed.length} 个页面`,
  );
  return {
    files: patchFiles.length,
    patches: patchCount,
    changedFields,
    written: changed.length > 0,
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface CliArgs {
  tutorial: string;
  check: boolean;
  dryRun: boolean;
}

const HELP = [
  "用法：npm run tutorial:patch -- --tutorial <key> [--check] [--dry-run]",
  "",
  "  --tutorial <key>  必填，如 ziliaofenxi",
  "  --check           只校验补丁目标与格式，不写盘",
  "  --dry-run         打印将改的字段，不写盘",
  "",
  "补丁目录：dashboard/content-patches/<key>/",
].join("\n");

function parseArgs(argv: string[]): CliArgs {
  let tutorial: string | null = null;
  let check = false;
  let dryRun = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === "--tutorial") {
      const value = argv[index + 1];
      if (!value) throw new Error("--tutorial 需要一个教程 key");
      tutorial = value;
      index += 1;
    } else if (arg.startsWith("--tutorial=")) {
      tutorial = arg.slice("--tutorial=".length);
    } else if (arg === "--check") {
      check = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      logHelp();
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  if (!tutorial) {
    throw new Error(`必须指定 --tutorial\n\n${HELP}`);
  }
  return { tutorial, check, dryRun };
}

function logHelp(): void {
  console.log(HELP);
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  applyContentPatches({
    key: args.tutorial,
    check: args.check,
    dryRun: args.dryRun,
  });
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  try {
    main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\n✗ ${message}`);
    process.exit(1);
  }
}
