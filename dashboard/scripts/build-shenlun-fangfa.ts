#!/usr/bin/env node
/**
 * 申论方法论 · 构建脚本（M18.5a）
 *
 * 用法：
 *   npm run tutorial:build:shenlun-fangfa
 *   npm run tutorial:build:shenlun-fangfa -- --dry-run
 *   npm run tutorial:build:shenlun-fangfa -- --help
 *
 * 输入：@kg/tutorial/shenlun-fangfa 的 buildShenlunFangfaContent()
 * 输出：content/shenlun-fangfa/pages/*.json、outline.json、manifest.json
 *
 * 本脚本只做 IO：内容与校验都在 packages/tutorial/src/shenlun-fangfa/。
 * 校验失败或内容为空时给中文提示并 exit 1，不生成示例页 / mock。
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aggregateTutorialCounts } from "@kg/tutorial";
import {
  SHENLUN_FANGFA_PLAN,
  buildShenlunFangfaContent,
  validateShenlunFangfaContent,
} from "@kg/tutorial/shenlun-fangfa";
import {
  SHENLUN_GUIDES,
  buildShenlunGuideBankIndex,
  isShenlunGuideAvailable,
  parseShenlunQuestionKey,
  validateShenlunGuides,
  type ShenlunGuideBankSnapshot,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  readShenlunBankPaper,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";
import type { TutorialManifest } from "@kg/tutorial";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "shenlun-fangfa");
const PAGES_DIR = path.join(CONTENT_DIR, "pages");
const MANIFEST_TUTORIAL_KEY = "shenlun-fangfa";
const SOURCE_LABEL =
  "整理自本地申论训练方法笔记（小马哥／白鹭／袁东体系），仅个人学习使用，不替代真题答案。";

interface Args {
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run tutorial:build:shenlun-fangfa [-- --dry-run]\n" +
          "输入：packages/tutorial/src/shenlun-fangfa/course.ts\n" +
          "输出：content/shenlun-fangfa/pages/、outline.json、manifest.json",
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

/**
 * 带做的题库引用校验：questionKey / paragraphId / pointId / criterionId
 * 必须真实存在。只读题库构建产物，不请求粉笔、不写库。
 */
function collectGuideBankProblems(): string[] {
  const problems: string[] = [];
  const snapshots: ShenlunGuideBankSnapshot[] = [];
  const paperCache = new Map<string, ReturnType<typeof readShenlunBankPaper>>();

  for (const guide of SHENLUN_GUIDES) {
    if (!isShenlunGuideAvailable(guide)) continue;
    const parsed = parseShenlunQuestionKey(guide.questionKey);
    if (!parsed) continue; // 结构校验会报 questionKey
    let paperResult = paperCache.get(parsed.paperId);
    if (!paperResult) {
      paperResult = readShenlunBankPaper(parsed.paperId);
      paperCache.set(parsed.paperId, paperResult);
    }
    if (paperResult.data === null) {
      problems.push(
        `带做 ${guide.guideId} 读取题库失败：${paperResult.error ?? "未知错误"}`,
      );
      continue;
    }
    const entryResult = readShenlunBankQuestion(parsed.paperId, parsed.questionId);
    if (entryResult.data === null) {
      problems.push(
        `带做 ${guide.guideId} 读取题目失败：${entryResult.error ?? "未知错误"}`,
      );
      continue;
    }
    snapshots.push({ paper: paperResult.data, entry: entryResult.data });
  }

  if (snapshots.length > 0) {
    problems.push(
      ...validateShenlunGuides(
        SHENLUN_GUIDES,
        buildShenlunGuideBankIndex(snapshots),
      ),
    );
  }
  return problems;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  const content = buildShenlunFangfaContent();
  if (content.pages.length === 0) {
    console.error("course.ts 还没有任何页面。");
    console.error("本命令只从真实内容源生成页面，不会创建示例页或 mock 内容。");
    console.error("请先在 packages/tutorial/src/shenlun-fangfa/course.ts 写内容。");
    process.exitCode = 1;
    return;
  }

  const problems = validateShenlunFangfaContent(content);
  if (problems.length > 0) {
    console.error(`内容校验失败（${problems.length} 项）：`);
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }

  const guideProblems = collectGuideBankProblems();
  if (guideProblems.length > 0) {
    console.error(`带做题库引用校验失败（${guideProblems.length} 项）：`);
    for (const problem of guideProblems) console.error(`  ✗ ${problem}`);
    if (guideProblems.some((problem) => problem.includes("读取题库失败"))) {
      console.error("  提示：先运行 npm run shenlun:bank:build 生成题库产物。");
    }
    process.exitCode = 1;
    return;
  }

  const { pages, outline } = content;
  const counts = aggregateTutorialCounts(pages);

  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pageJsonById = new Map(
    pages.map((page) => [page.id, `${JSON.stringify(page, null, 2)}\n`]),
  );
  const pagesHash = sha256(
    pages.map((page) => pageJsonById.get(page.id) ?? "").join("\n"),
  );

  const manifest: TutorialManifest = {
    source: SOURCE_LABEL,
    tutorialKey: MANIFEST_TUTORIAL_KEY,
    fetchedAt: new Date().toISOString(),
    outlinePageCount: outline.pages.length,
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

  const planPages = SHENLUN_FANGFA_PLAN.flatMap((chapter) => chapter.pages);
  const authoredIds = new Set(pages.map((page) => page.id));
  const authoredChapters = SHENLUN_FANGFA_PLAN.filter((chapter) =>
    chapter.pages.some((page) => authoredIds.has(page.id)),
  ).length;

  console.log(
    `[shenlun-fangfa] ${pages.length} 页 / ${authoredChapters} 章 / ${counts.blocks} 块 / ${counts.questions} 道自测（计划 ${planPages.length} 页 / ${SHENLUN_FANGFA_PLAN.length} 章）`,
  );
  console.log(
    `[shenlun-fangfa] 默认页 ${outline.defaultPageId}；未知块 ${counts.unknownBlocks}；缺失资源 ${manifest.missingAssets.length}`,
  );

  if (args.dryRun) {
    console.log("[shenlun-fangfa] --dry-run：未写文件");
    return;
  }

  mkdirSync(PAGES_DIR, { recursive: true });
  for (const name of readdirSync(PAGES_DIR)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -".json".length);
    if (!pageJsonById.has(id)) {
      unlinkSync(path.join(PAGES_DIR, name));
      console.log(`[shenlun-fangfa] 删除过期页面 ${name}`);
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
  console.log(
    "[shenlun-fangfa] 写入 content/shenlun-fangfa/（pages、outline.json、manifest.json）",
  );
}

try {
  main();
} catch (error) {
  console.error(
    `构建失败：${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
