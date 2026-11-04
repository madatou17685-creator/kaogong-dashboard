#!/usr/bin/env node
/**
 * 申论构建器（M18.1）
 *
 * 唯一输入：packages/tutorial/src/shenlun-bank/source/paper.json
 * 输出：content/shenlun/pages/*.json、outline.json、manifest.json
 *
 * 本脚本是 IO 薄壳：校验、投影、哈希与计数全部在 @kg/tutorial 的
 * shenlun-build.ts 里，便于 node:test 直接测试。
 *
 * 缺 paper.json 时给出中文引导并 exit 1；不生成示例卷。
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  aggregateTutorialCounts,
  buildShenlunOutline,
  buildShenlunPages,
  computeShenlunContentCounts,
  findShenlunPlaceholders,
  parseShenlunPaper,
} from "@kg/tutorial";
import type { TutorialManifest } from "@kg/tutorial";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "shenlun");
const PAPER_PATH = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-bank",
  "source",
  "paper.json",
);
const PAGES_DIR = path.join(CONTENT_DIR, "pages");
const MANIFEST_TUTORIAL_KEY = "shenlun/jiangsu-a-2025";

interface Args {
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--all") continue; // 兼容旧教程命令习惯；申论只有一套卷
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run tutorial:build:shenlun [-- --dry-run]\n" +
          "输入：packages/tutorial/src/shenlun-bank/source/paper.json；输出：pages/outline.json/manifest.json",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (!existsSync(PAPER_PATH)) {
    console.error(
      "缺少 packages/tutorial/src/shenlun-bank/source/paper.json。",
    );
    console.error(
      "本命令只从真实 paper.json 生成页面，不会创建示例卷或 mock 内容。",
    );
    console.error(
      "请先按 docs/shenlun-bank.md 整理唯一内容源，再运行：",
    );
    console.error("  npm run tutorial:build:shenlun");
    process.exitCode = 1;
    return;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(PAPER_PATH, "utf8"));
  } catch (error) {
    console.error(
      `paper.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
    return;
  }

  const parsed = parseShenlunPaper(raw);
  if (!parsed.ok || !parsed.paper) {
    console.error(`paper.json 校验失败（${parsed.errors.length} 项）：`);
    for (const error of parsed.errors) console.error(`  ✗ ${error}`);
    process.exitCode = 1;
    return;
  }

  const paper = parsed.paper;
  const placeholders = findShenlunPlaceholders(paper);
  if (placeholders.length > 0) {
    console.error(`paper.json 含 ${placeholders.length} 处占位内容，拒绝发布：`);
    for (const hit of placeholders) console.error(`  ✗ ${hit}`);
    process.exitCode = 1;
    return;
  }

  const pages = buildShenlunPages(paper);
  const outline = buildShenlunOutline(paper);
  const contentCounts = computeShenlunContentCounts(paper);
  const counts = aggregateTutorialCounts(pages);

  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pageJsonById = new Map(
    pages.map((page) => [page.id, `${JSON.stringify(page, null, 2)}\n`]),
  );
  const pagesHash = sha256(
    pages.map((page) => pageJsonById.get(page.id) ?? "").join("\n"),
  );

  const manifest: TutorialManifest = {
    source: `${paper.sourceName}；仅个人本地学习，不公开、不分发`,
    tutorialKey: MANIFEST_TUTORIAL_KEY,
    fetchedAt: new Date().toISOString(),
    outlinePageCount: pages.length,
    importedPageCount: pages.length,
    pages: pages.map((page) => page.id),
    counts,
    missingAssets: [],
    hashes: {
      outline: sha256(outlineJson),
      pages: pagesHash,
      assets: sha256(""),
    },
  };

  console.log(
    `[shenlun] paper.json：${paper.paperId} / ${paper.year} ${paper.examType} ${paper.paperCategory}`,
  );
  console.log(
    `[shenlun] 页面 ${pages.length} = ${paper.materials.length} 材料 + ${paper.questions.length} 题 × 3（方法/作答/复盘指引） + 2 导览/复盘`,
  );
  console.log(
    `[shenlun] 内容页 ${contentCounts.pages}（M+Q+2）/ 构建总页 ${contentCounts.totalPages}；块 ${counts.blocks}；材料 ${contentCounts.materials}；题目 ${contentCounts.questions}；参考答案 ${contentCounts.references}；评分点 ${contentCounts.rubricPoints}；同源组 ${contentCounts.referenceGroups}`,
  );

  if (args.dryRun) {
    console.log("[shenlun] --dry-run：未写文件");
    return;
  }

  mkdirSync(PAGES_DIR, { recursive: true });
  if (existsSync(PAGES_DIR)) {
    for (const name of readdirSync(PAGES_DIR)) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -".json".length);
      if (!pageJsonById.has(id)) {
        unlinkSync(path.join(PAGES_DIR, name));
        console.log(`[shenlun] 删除过期页面 ${name}`);
      }
    }
  }
  for (const page of pages) {
    writeFileSync(
      path.join(PAGES_DIR, `${page.id}.json`),
      pageJsonById.get(page.id) ?? "",
      "utf8",
    );
  }
  writeFileSync(path.join(CONTENT_DIR, "outline.json"), outlineJson, "utf8");
  writeFileSync(
    path.join(CONTENT_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log("[shenlun] 写入 pages/、outline.json、manifest.json");
}

try {
  main();
} catch (error) {
  console.error(`构建失败：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
