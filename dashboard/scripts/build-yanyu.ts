/**
 * 张弓言语十二箭 · 作者稿构建（T10.2 / T10.3）
 *
 * 用法：
 *   npm run tutorial:build -- --tutorial yanyu --page yanyu-c1-p1
 *   npm run tutorial:build -- --tutorial yanyu --all
 *   npm run tutorial:build -- --tutorial yanyu --all --dry-run
 *
 * 输入：content/yanyu/src/*.json（作者稿，允许 answerVerified 字段）
 * 输出：content/yanyu/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 质量门禁：每道 example-reveal 必须有 answerVerified === true；
 * 答案必须 ∈ options；analysis 非空；pdf-page 的 src / pageNumber / ocrText 合法。
 * 不满足直接失败，不生成 pages 文件。
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aggregateTutorialCounts } from "@kg/tutorial";
import type {
  RawBlock,
  RawOutline,
  RawPage,
  RawTocNode,
  TutorialCounts,
  TutorialManifest,
} from "@kg/tutorial";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "yanyu");
const SRC_DIR = path.join(CONTENT_DIR, "src");
const PAGES_DIR = path.join(CONTENT_DIR, "pages");
const TUTORIAL_KEY = "yanyu/zhanggong12";

interface SourcePageEntry {
  printedPage: number;
  file: string;
  pageIndex: number;
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
}

interface Args {
  all: boolean;
  page: string | null;
  dryRun: boolean;
}

interface PlanChapter {
  title: string;
  pages: Array<{ id: string; title: string }>;
}

interface AuthoredPage extends RawPage {
  answerVerified?: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { all: false, page: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--all") args.all = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--page") {
      const value = argv[i + 1];
      if (!value) throw new Error("--page 需要页面 id");
      args.page = value;
      i += 1;
    } else if (arg === "--tutorial") {
      const value = argv[i + 1];
      if (value !== "yanyu") throw new Error(`未知教程：${value}`);
      i += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!args.all && !args.page) {
    throw new Error("需要 --page <id> 或 --all");
  }
  return args;
}

/** 12 箭 / 29 页计划（任务书 §15.2）；试点只导入 c1 的 3 页 */
const PLAN: PlanChapter[] = [
  {
    title: "第 1 箭 · 中心理解（一）",
    pages: [
      { id: "yanyu-c1-p1", title: "言语题型全景与中心理解“3 步走”" },
      { id: "yanyu-c1-p2", title: "找重点：关联词、行文脉络、主题词" },
      { id: "yanyu-c1-p3", title: "同义替换与选项排除" },
    ],
  },
  {
    title: "第 2 箭 · 中心理解（二）",
    pages: [
      { id: "yanyu-c2-p1", title: "首句提示与标题填入" },
      { id: "yanyu-c2-p2", title: "解释说明与细节判断引入" },
      { id: "yanyu-c2-p3", title: "中心理解综合练习" },
    ],
  },
  {
    title: "第 3 箭 · 对策类文段",
    pages: [
      { id: "yanyu-c3-p1", title: "三种对策模式" },
      { id: "yanyu-c3-p2", title: "选项择优与反套路" },
    ],
  },
  {
    title: "第 4 箭 · 转折与因果",
    pages: [
      { id: "yanyu-c4-p1", title: "转折之后是重点" },
      { id: "yanyu-c4-p2", title: "因果文段与倒装因果" },
    ],
  },
  {
    title: "第 5 箭 · 晦涩与细节",
    pages: [
      { id: "yanyu-c5-p1", title: "晦涩文段的主题词" },
      { id: "yanyu-c5-p2", title: "细节判断题" },
      { id: "yanyu-c5-p3", title: "选项特征与对比择优" },
    ],
  },
  {
    title: "第 6 箭 · 语句填空 / 接语",
    pages: [
      { id: "yanyu-c6-p1", title: "横线位置与话题一致" },
      { id: "yanyu-c6-p2", title: "衔接与接语选择" },
      { id: "yanyu-c6-p3", title: "语句填空综合练习" },
    ],
  },
  {
    title: "第 7 箭 · 语句排序",
    pages: [
      { id: "yanyu-c7-p1", title: "两大原则与排除法" },
      { id: "yanyu-c7-p2", title: "三步法与首尾句" },
      { id: "yanyu-c7-p3", title: "语句排序综合练习" },
    ],
  },
  {
    title: "第 8 箭 · 逻辑填空基础",
    pages: [
      { id: "yanyu-c8-p1", title: "语境分析与句内呼应" },
      { id: "yanyu-c8-p2", title: "词的辨析" },
    ],
  },
  {
    title: "第 9 箭 · 并列关系",
    pages: [
      { id: "yanyu-c9-p1", title: "近义 / 反义 / 相同句式并列" },
      { id: "yanyu-c9-p2", title: "局部与整体" },
    ],
  },
  {
    title: "第 10 箭 · 中心理解化 / 空与空",
    pages: [
      { id: "yanyu-c10-p1", title: "文段整体理解" },
      { id: "yanyu-c10-p2", title: "主题词与空与空关联" },
    ],
  },
  {
    title: "第 11 箭 · 词语相对性 / 多空",
    pages: [
      { id: "yanyu-c11-p1", title: "词语区别的相对性" },
      { id: "yanyu-c11-p2", title: "多空题入手与相似词" },
    ],
  },
  {
    title: "第 12 箭 · 选项设置 / 总复习",
    pages: [
      { id: "yanyu-c12-p1", title: "干扰项设置与选项共性" },
      { id: "yanyu-c12-p2", title: "十二箭总复习" },
    ],
  },
];

const PLAN_PAGES = PLAN.flatMap((chapter) => chapter.pages);

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

interface SourcePagesFile {
  pages: SourcePageEntry[];
  summaries?: Array<{ displayPageNumber: number }>;
}

function readSourcePages(): SourcePagesFile {
  const file = path.join(CONTENT_DIR, "source-pages.json");
  if (!existsSync(file)) {
    throw new Error("缺少 source-pages.json，先运行 npm run tutorial:audit -- --tutorial yanyu");
  }
  return readJson<SourcePagesFile>(file);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function collectSrcs(value: unknown, out: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSrcs(item, out);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "src" && typeof child === "string") out.push(child);
    collectSrcs(child, out);
  }
}

function validatePage(
  page: AuthoredPage,
  fileName: string,
  sourcePages: SourcePagesFile,
): string[] {
  const problems: string[] = [];
  const expectedId = fileName.replace(/\.json$/u, "");

  if (page.id !== expectedId) {
    problems.push(`page.id=${page.id} 与文件名 ${fileName} 不一致`);
  }
  if (!/^yanyu-c\d+-p\d+$/u.test(page.id)) {
    problems.push(`page.id 不符合 yanyu-c{章}-p{页}：${page.id}`);
  }
  if (!Array.isArray(page.blocks) || page.blocks.length === 0) {
    problems.push(`${page.id} blocks 为空`);
    return problems;
  }

  const blockIds = new Set(page.blocks.map((block) => block.id));
  const printedPages = new Set([
    ...sourcePages.pages.map((entry) => entry.printedPage),
    ...(sourcePages.summaries ?? []).map((summary) => summary.displayPageNumber),
  ]);

  const srcs: string[] = [];
  collectSrcs(page, srcs);
  for (const src of srcs) {
    if (/^https?:/iu.test(src)) problems.push(`${page.id} src 是 http 地址：${src}`);
    if (!src.startsWith("assets/")) {
      problems.push(`${page.id} src 未以 assets/ 开头：${src}`);
      continue;
    }
    if (!existsSync(path.join(CONTENT_DIR, src))) {
      problems.push(`${page.id} 资源不存在：${src}`);
    }
  }

  for (const block of page.blocks as Array<RawBlock & { answerVerified?: boolean }>) {
    if (block.type === "pdf-page") {
      const pdfBlock = block as unknown as {
        src?: unknown;
        alt?: unknown;
        pageNumber?: unknown;
        ocrText?: unknown;
        width?: unknown;
        height?: unknown;
      };
      if (typeof pdfBlock.src !== "string" || !pdfBlock.src.startsWith("assets/")) {
        problems.push(`${page.id}#${block.id} pdf-page.src 非法`);
      }
      if (typeof pdfBlock.alt !== "string" || pdfBlock.alt.trim().length === 0) {
        problems.push(`${page.id}#${block.id} pdf-page.alt 为空`);
      }
      if (
        typeof pdfBlock.pageNumber !== "number" ||
        !Number.isInteger(pdfBlock.pageNumber) ||
        pdfBlock.pageNumber <= 0
      ) {
        problems.push(`${page.id}#${block.id} pdf-page.pageNumber 非正整数`);
      } else if (!printedPages.has(pdfBlock.pageNumber)) {
        problems.push(
          `${page.id}#${block.id} pageNumber=${pdfBlock.pageNumber} 不在 source-pages.json`,
        );
      }
      if (
        typeof pdfBlock.ocrText !== "string" ||
        pdfBlock.ocrText.trim().length === 0
      ) {
        problems.push(`${page.id}#${block.id} pdf-page.ocrText 为空`);
      }
      if (
        typeof pdfBlock.width === "number" &&
        typeof pdfBlock.height === "number" &&
        pdfBlock.width > 0 &&
        pdfBlock.height > 0
      ) {
        // ok
      } else {
        problems.push(`${page.id}#${block.id} pdf-page.width/height 缺失或非法`);
      }
      continue;
    }

    if (block.type !== "example-reveal") continue;
    const question = block as unknown as {
      answer?: unknown;
      options?: Array<{ key?: unknown; note?: unknown; noteTone?: unknown }>;
      analysis?: unknown;
      answerVerified?: unknown;
    };

    if (block.answerVerified !== true) {
      problems.push(`${page.id}#${block.id} 缺少 answerVerified: true`);
    }
    const answer = typeof question.answer === "string" ? question.answer : "";
    const options = Array.isArray(question.options) ? question.options : [];
    const keys = options
      .map((option) => (typeof option.key === "string" ? option.key : ""))
      .filter(Boolean);
    if (keys.length > 0 && !keys.includes(answer)) {
      problems.push(
        `${page.id}#${block.id} answer=${answer} 不在 options[${keys.join("/")}]`,
      );
    }
    if (!Array.isArray(question.analysis) || question.analysis.length === 0) {
      problems.push(`${page.id}#${block.id} analysis 为空`);
    }
    for (const option of options) {
      if (option.note !== undefined && typeof option.note === "string" && option.note.trim().length === 0) {
        problems.push(`${page.id}#${block.id} 选项 ${String(option.key)} note 为空字符串`);
      }
      if (
        option.noteTone !== undefined &&
        option.noteTone !== "positive" &&
        option.noteTone !== "negative" &&
        option.noteTone !== "neutral"
      ) {
        problems.push(`${page.id}#${block.id} 选项 ${String(option.key)} noteTone 非法`);
      }
    }
  }

  if (page.sectionNav) {
    for (const item of page.sectionNav.items) {
      if (!blockIds.has(item.targetBlockId)) {
        problems.push(
          `${page.id} sectionNav ${item.id} → ${item.targetBlockId} 不存在`,
        );
      }
    }
  }

  return problems;
}

function stripAuthorFields(page: AuthoredPage): RawPage {
  const blocks = page.blocks.map((block) => {
    const record = { ...(block as unknown as Record<string, unknown>) };
    delete record.answerVerified;
    return record as unknown as RawBlock;
  });
  const pageRecord = { ...page, blocks } as unknown as Record<string, unknown>;
  delete pageRecord.answerVerified;
  return pageRecord as unknown as RawPage;
}

function buildOutline(importedIds: string[], defaultPageId: string): RawOutline {
  const toc: RawTocNode[] = PLAN.map((chapter, chapterIndex) => ({
    id: `yanyu-c${chapterIndex + 1}`,
    title: chapter.title,
    level: 1,
    children: chapter.pages.map((page) => ({
      id: page.id,
      title: page.title,
      level: 2,
      pageId: page.id,
      accessLevel: "free",
      accessible: true,
    })),
  }));

  return {
    tutorial: {
      id: 1,
      tutorialKey: TUTORIAL_KEY,
      title: "张弓言语十二箭",
      subtitle: "言语理解与表达 · 12 讲",
      description:
        "张弓言语十二箭笔记：结构化讲义 + 原稿批注 + 互动例题。",
      coverUrl: null,
      categoryCode: "yanyu",
      accessMode: "local",
    },
    product: null,
    unlocked: true,
    defaultPageId,
    toc,
    pages: PLAN_PAGES.map((page) => ({
      id: page.id,
      nodeId: `yanyu-${page.id}`,
      title: page.title,
      accessLevel: "free",
      accessible: importedIds.includes(page.id),
    })),
  };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages();

  const available = existsSync(SRC_DIR)
    ? readdirSync(SRC_DIR)
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.slice(0, -".json".length))
        .filter((id) => PLAN_PAGES.some((page) => page.id === id))
        .sort()
    : [];
  const targets = args.all
    ? available
    : [args.page].filter((value): value is string => typeof value === "string");

  if (targets.length === 0) {
    throw new Error(`src/ 下没有作者稿；先写 ${SRC_DIR}`);
  }

  const problems: string[] = [];
  const built: RawPage[] = [];

  for (const target of targets) {
    if (!/^[a-z0-9-]+$/u.test(target)) throw new Error(`非法页面 id：${target}`);
    if (!PLAN_PAGES.some((page) => page.id === target)) {
      throw new Error(`页面 ${target} 不在 29 页计划内`);
    }
    const fileName = `${target}.json`;
    const filePath = path.join(SRC_DIR, fileName);
    if (!existsSync(filePath)) {
      throw new Error(`作者稿不存在：${filePath}`);
    }
    const raw = readJson<AuthoredPage>(filePath);
    problems.push(...validatePage(raw, fileName, sourcePages));
    built.push(stripAuthorFields(raw));
  }

  if (problems.length > 0) {
    console.error("构建失败，作者稿未通过质量门禁：");
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }

  // 已构建页 = 磁盘上已有的 pages/*.json + 本次目标
  const existingIds = existsSync(PAGES_DIR)
    ? readdirSync(PAGES_DIR)
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.replace(/\.json$/u, ""))
        .filter((id) => PLAN_PAGES.some((page) => page.id === id))
    : [];
  const allImported = new Set([...existingIds, ...targets]);
  const importedIds = PLAN_PAGES.map((page) => page.id).filter((id) => allImported.has(id));

  const pagesForCounts: RawPage[] = [];
  for (const id of importedIds) {
    const fromBuilt = built.find((page) => page.id === id);
    if (fromBuilt) {
      pagesForCounts.push(fromBuilt);
      continue;
    }
    const diskPath = path.join(PAGES_DIR, `${id}.json`);
    if (existsSync(diskPath)) pagesForCounts.push(readJson<RawPage>(diskPath));
  }

  const counts: TutorialCounts = aggregateTutorialCounts(pagesForCounts);
  const outline = buildOutline(importedIds, "yanyu-c1-p1");
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;

  const pageJsonById = new Map(
    pagesForCounts.map((page) => [page.id, `${JSON.stringify(page, null, 2)}\n`]),
  );
  const pagesHash = sha256(
    importedIds
      .map((id) => pageJsonById.get(id) ?? "")
      .join("\n"),
  );
  const assets = existsSync(path.join(CONTENT_DIR, "assets"))
    ? readdirSync(path.join(CONTENT_DIR, "assets")).sort()
    : [];
  const assetsHash = sha256(assets.map((name) => `${name}:${sha256(name)}`).join("\n"));

  const manifest: TutorialManifest = {
    source: "本地 PDF：张弓言语十二箭（内部资料，仅个人学习）",
    tutorialKey: TUTORIAL_KEY,
    fetchedAt: new Date().toISOString(),
    outlinePageCount: PLAN_PAGES.length,
    importedPageCount: importedIds.length,
    pages: importedIds,
    counts,
    missingAssets: [],
    hashes: {
      outline: sha256(outlineJson),
      pages: pagesHash,
      assets: assetsHash,
    },
  };

  console.log(
    `[build] ${importedIds.length}/${PLAN_PAGES.length} 页；块 ${counts.blocks}；例题 ${counts.questions}；原稿 ${counts.pdfPages ?? 0}`,
  );
  for (const id of importedIds) {
    const page = pagesForCounts.find((item) => item.id === id);
    console.log(`[build] ${id}: ${page?.blocks.length ?? 0} blocks`);
  }

  if (args.dryRun) {
    console.log("[build] --dry-run：未写文件");
    return;
  }

  for (const page of built) {
    const pagePath = path.join(PAGES_DIR, `${page.id}.json`);
    writeFileSync(pagePath, `${JSON.stringify(page, null, 2)}\n`, "utf8");
  }
  writeFileSync(path.join(CONTENT_DIR, "outline.json"), outlineJson, "utf8");
  writeFileSync(
    path.join(CONTENT_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log("[build] 写入 pages/、outline.json、manifest.json");
}

main();
