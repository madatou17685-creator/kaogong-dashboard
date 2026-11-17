#!/usr/bin/env node
/**
 * 教程内容增强层应用器（M51-ZLX）
 *
 * 为什么需要这一层：
 *   - 资料分析正文是远端快照（content/ziliaofenxi/pages/*.json，gitignored）；
 *   - 直接手改会被下一次 import 覆盖；
 *   - content-patches 只能改已有 block 的字段，不能插入新 block。
 *
 * 本脚本把 content-enhancements/{key}/*.json 里的操作应用到快照页面上，
 * 并在 import 结束后自动重放，保证「可跟踪的增强文件」是唯一事实来源。
 *
 * 幂等规则：
 *   - insertAfter / insertBefore / navInsert 声明的 id 先移除再重新插入；
 *   - update / replace 本身幂等；
 *   - 快照教程不支持 remove（重复回放会找不到目标）。
 *
 * 用法：
 *   npm run tutorial:enhance -- --tutorial ziliaofenxi
 *   npm run tutorial:enhance -- --tutorial ziliaofenxi --check
 *   npm run tutorial:enhance -- --tutorial ziliaofenxi --dry-run
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  aggregateTutorialCounts,
  getTutorialDefinition,
  tutorialContentDir,
  type RawPage,
  type TutorialCounts,
} from "@kg/tutorial";
import {
  applyEnhancementsToPage,
  insertedBlockIds,
  insertedNavIds,
  readEnhancementFiles,
  stripEnhancementsFromPage,
  type EnhancementFile,
} from "./lib/tutorial-enhancements.ts";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export interface ApplyEnhancementsOptions {
  key: string;
  /** 只校验，不写盘 */
  check?: boolean;
  /** 打印将变更的页面，不写盘 */
  dryRun?: boolean;
  log?: (message: string) => void;
}

export interface ApplyEnhancementsResult {
  files: number;
  pages: number;
  insertedBlocks: number;
  insertedNavItems: number;
  written: boolean;
}

interface EnhancementManifest {
  counts?: TutorialCounts;
  hashes?: { pages?: string };
  importedPageCount?: number;
  [key: string]: unknown;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function writeJson(filePath: string, value: unknown): void {
  writeFileSync(filePath, JSON.stringify(value), "utf8");
}

function assertNoRemove(file: EnhancementFile): void {
  const remove = file.operations.find((operation) => operation.op === "remove");
  if (remove && remove.op === "remove") {
    throw new Error(
      `${file.pageId}: 快照教程增强不支持 remove（${remove.blockId}）；` +
        "幂等回放会找不到目标，请改用 update 或 replace",
    );
  }
}

function readPage(filePath: string): RawPage {
  const raw = readJson(filePath);
  if (
    typeof raw !== "object" ||
    raw === null ||
    typeof (raw as RawPage).id !== "string" ||
    !Array.isArray((raw as RawPage).blocks)
  ) {
    throw new Error(`${filePath}: 不是合法页面 JSON`);
  }
  return raw as RawPage;
}

function listPageFiles(pagesDir: string): string[] {
  return readdirSync(pagesDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

/**
 * 应用一个教程的全部增强文件。
 *
 * - 目录不存在：返回 0，不报错（旧教程零影响）
 * - `check`：只验证操作能应用、插入 id 不冲突，不写盘
 * - `dryRun`：与 check 相同，但打印每个页面的变更
 */
export function applyTutorialEnhancements(
  options: ApplyEnhancementsOptions,
): ApplyEnhancementsResult {
  const log = options.log ?? (() => {});
  const definition = getTutorialDefinition(options.key);
  if (!definition) {
    throw new Error(`registry 里没有教程 ${options.key}`);
  }
  const contentDir = tutorialContentDir(definition);
  const pagesDir = path.join(contentDir, "pages");
  const manifestPath = path.join(contentDir, "manifest.json");
  const enhancementDir = path.join(
    DASHBOARD_ROOT,
    "content-enhancements",
    options.key,
  );

  if (!existsSync(pagesDir)) {
    throw new Error(`页面目录不存在：${pagesDir}`);
  }
  if (!existsSync(enhancementDir)) {
    log(`skip: ${options.key} 没有内容增强层（${enhancementDir}）`);
    return {
      files: 0,
      pages: 0,
      insertedBlocks: 0,
      insertedNavItems: 0,
      written: false,
    };
  }

  const files = readEnhancementFiles(enhancementDir);
  if (files.size === 0) {
    log(`skip: ${options.key} 增强清单为空`);
    return {
      files: 0,
      pages: 0,
      insertedBlocks: 0,
      insertedNavItems: 0,
      written: false,
    };
  }

  let insertedBlocks = 0;
  let insertedNavItems = 0;
  let changedPages = 0;
  const pageFiles = listPageFiles(pagesDir);

  for (const [pageId, file] of files) {
    assertNoRemove(file);

    const pagePath = path.join(pagesDir, `${pageId}.json`);
    if (!existsSync(pagePath)) {
      throw new Error(`${pageId}: 页面文件不存在（${pagePath}）`);
    }

    const current = readPage(pagePath);
    if (current.id !== pageId) {
      throw new Error(`${pagePath}: 页面 id=${current.id} 与文件名不一致`);
    }

    const base = stripEnhancementsFromPage(current, file);
    const enhanced = applyEnhancementsToPage(base, file);

    const blockIds = insertedBlockIds(file);
    for (const blockId of blockIds) {
      if (base.blocks.some((block) => block.id === blockId)) {
        throw new Error(
          `${pageId}: 插入 block id 与页面原有 block 冲突：${blockId}`,
        );
      }
    }

    insertedBlocks += blockIds.length;
    insertedNavItems += insertedNavIds(file).length;

    const before = JSON.stringify(current);
    const after = JSON.stringify(enhanced);
    if (before !== after) {
      changedPages += 1;
      log(
        `${pageId}: ${current.blocks.length} → ${enhanced.blocks.length} 块` +
          `（+${blockIds.length} 插入 / +${insertedNavIds(file).length} 导航）`,
      );
      if (!options.check && !options.dryRun) {
        writeJson(pagePath, enhanced);
      }
    }
  }

  const written = changedPages > 0 && !options.check && !options.dryRun;

  if (written) {
    // manifest：以磁盘上实际页面为准复算 counts/hashes（与 import 同口径）
    if (existsSync(manifestPath)) {
      const pages = pageFiles.map((file) =>
        readPage(path.join(pagesDir, file)),
      );
      const counts = aggregateTutorialCounts(pages);
      const pagesHash = sha256(
        pageFiles
          .map((file) => {
            const raw = readFileSync(path.join(pagesDir, file));
            return `${file}:${sha256(raw.toString("utf8"))}`;
          })
          .join("\n"),
      );
      const manifest = readJson(manifestPath) as EnhancementManifest;
      manifest.importedPageCount = pages.length;
      manifest.counts = counts;
      manifest.hashes = { ...(manifest.hashes ?? {}), pages: pagesHash };
      writeJson(manifestPath, manifest);
      log(
        `manifest: blocks=${counts.blocks} questions=${counts.questions} ` +
          `（哈希已更新）`,
      );
    } else {
      log(`! manifest 不存在，跳过 counts/hashes 更新：${manifestPath}`);
    }
  }

  return {
    files: files.size,
    pages: changedPages,
    insertedBlocks,
    insertedNavItems,
    written,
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
  "用法：npm run tutorial:enhance -- --tutorial <key> [--check] [--dry-run]",
  "",
  "  --tutorial <key>  必填，如 ziliaofenxi",
  "  --check           只校验增强文件能应用，不写盘",
  "  --dry-run         打印将变更的页面，不写盘",
  "",
  "增强目录：dashboard/content-enhancements/<key>/",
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
      console.log(HELP);
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  if (!tutorial) throw new Error(`必须指定 --tutorial\n\n${HELP}`);
  return { tutorial, check, dryRun };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const result = applyTutorialEnhancements({
    key: args.tutorial,
    check: args.check,
    dryRun: args.dryRun,
    log: (message) => console.log(message),
  });
  console.log(
    `\n${result.written ? "✓ 已写入" : "· 未写入"}：` +
      `${result.files} 个增强文件 / ${result.pages} 页变更 / ` +
      `${result.insertedBlocks} 个插入块 / ${result.insertedNavItems} 个导航项`,
  );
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
