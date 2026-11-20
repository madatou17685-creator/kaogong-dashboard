/**
 * 教程作者稿通用构建（M11.1 从 build-yanyu.ts 抽取）
 *
 * yanyu（张弓言语十二箭）与 xingshi（形式逻辑）共用同一套质量门禁：
 *  - page.id 与文件名一致、符合教程的页面 id 规则
 *  - 每道 example-reveal 必须 answerVerified === true，answer ∈ options，analysis 非空
 *  - pdf-page 的 src / pageNumber / ocrText / width / height 合法，资源文件存在
 *  - sectionNav.targetBlockId 必须存在
 *  - 页面 JSON 不出现 http 图片地址
 *
 * 不满足直接失败，不写任何 pages/outline/manifest。
 * 本文件不读 process.argv；参数由各教程的入口脚本解析后传入，便于测试。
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
import { aggregateTutorialCounts } from "@kg/tutorial";
import {
  validateArgumentSortBlock,
  validateArgumentStructureBlock,
} from "@kg/tutorial/argument-blocks";
import {
  validateCalcInputBlock,
  validateSourceCompareBlock,
  validateStepDrillBlock,
} from "@kg/tutorial/interactive-blocks";
import type {
  RawBlock,
  RawCalcInputBlock,
  RawOutline,
  RawPage,
  RawSourceCompareBlock,
  RawStepDrillBlock,
  RawTocNode,
  TutorialCounts,
  TutorialManifest,
} from "@kg/tutorial";
import {
  applyEnhancementsToPage,
  readEnhancementFiles,
} from "./tutorial-enhancements.ts";
import type { EnhancementFile } from "./tutorial-enhancements.ts";

/**
 * 选项串题检查：选项正文里若再次出现 A.–E. 标记，说明上/下一题的选项
 * 被并入了本项（M12.2b q158/q167 的 p85–86、p91–92 就是这种情况）。
 * 返回第一个可疑标记；干净文本返回 null。
 */
export function findOptionSpillover(text: string): string | null {
  // 只认 A. / A． 这种选项点号；不要把「A、B 至少有一个为真」误判为串题。
  const match = text.match(/(?:^|[\s。；;、])([A-E])\s*[.．]/u);
  return match?.[1] ?? null;
}

function optionTextToString(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((token) => {
      if (!token || typeof token !== "object") return "";
      const text = (token as { text?: unknown }).text;
      return typeof text === "string" ? text : "";
    })
    .join("");
}

export interface SourcePageEntry {
  /** 页脚印刷页码；可能重排，可能为 null */
  printedPage?: number | null;
  /** PDF 顺序页（形式逻辑用它做 pdf-page.pageNumber） */
  pdfPage?: number;
  [key: string]: unknown;
}

export interface SourcePagesFile {
  pages: SourcePageEntry[];
  summaries?: Array<{ displayPageNumber: number }>;
}

export interface BuildPlanPage {
  id: string;
  title: string;
}

export interface BuildPlanChapter {
  title: string;
  pages: BuildPlanPage[];
}

export interface TutorialMeta {
  id: number;
  tutorialKey: string;
  title: string;
  subtitle: string | null;
  description: string;
  categoryCode: string;
}

export interface TutorialBuildConfig {
  /** dashboard/content/{教程} 的绝对路径 */
  contentDir: string;
  /** 页面 id 规则，如 /^yanyu-c\d+-p\d+$/ */
  idPattern: RegExp;
  plan: readonly BuildPlanChapter[];
  meta: TutorialMeta;
  /** manifest.source 文案 */
  sourceLabel: string;
  /** manifest.tutorialKey（与 outline.tutorial.tutorialKey 分开） */
  manifestTutorialKey: string;
  defaultPageId: string;
  /** pdf-page.pageNumber 的合法集合（资料/言语=印刷页码；形式逻辑=PDF 顺序页） */
  pageNumbers: ReadonlySet<number>;
  /** 例：`yanyu-c{章}-p{页}`，用于错误提示 */
  idHint: string;
  /** 教程 key，用于报错与 skip 文案 */
  tutorialKey: string;
  /**
   * 构建时内容增强层目录（M41）。
   * 不存在或未配置时零影响；只对 src/ 已存在的页面生效。
   */
  enhancementsDir?: string;
}

export interface BuildOptions {
  all: boolean;
  page: string | null;
  dryRun: boolean;
}

interface AuthoredPage extends RawPage {
  answerVerified?: boolean;
  answerSource?: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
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

/** 读取并校验 source-pages.json，返回合法的印刷页码集合 */
export function readSourcePages(contentDir: string): SourcePagesFile {
  const file = path.join(contentDir, "source-pages.json");
  if (!existsSync(file)) {
    throw new Error("缺少 source-pages.json，先运行 npm run tutorial:audit -- --tutorial <key>");
  }
  return readJson<SourcePagesFile>(file);
}

export function printedPageSet(sourcePages: SourcePagesFile): Set<number> {
  const pages = sourcePages.pages
    .map((entry) => entry.printedPage)
    .filter((value): value is number => typeof value === "number");
  return new Set([
    ...pages,
    ...(sourcePages.summaries ?? []).map((summary) => summary.displayPageNumber),
  ]);
}

/** 形式逻辑：pdf-page.pageNumber = PDF 顺序页 1..80 */
export function pdfPageSet(sourcePages: SourcePagesFile): Set<number> {
  return new Set(
    sourcePages.pages
      .map((entry) => entry.pdfPage)
      .filter((value): value is number => typeof value === "number"),
  );
}

export function validatePage(
  page: AuthoredPage,
  fileName: string,
  config: TutorialBuildConfig,
  contentDir: string,
): string[] {
  const problems: string[] = [];
  const expectedId = fileName.replace(/\.json$/u, "");

  if (page.id !== expectedId) {
    problems.push(`page.id=${page.id} 与文件名 ${fileName} 不一致`);
  }
  if (!config.idPattern.test(page.id)) {
    problems.push(`page.id 不符合 ${config.idHint}：${page.id}`);
  }
  if (!Array.isArray(page.blocks) || page.blocks.length === 0) {
    problems.push(`${page.id} blocks 为空`);
    return problems;
  }

  const blockIds = new Set(page.blocks.map((block) => block.id));
  const srcs: string[] = [];
  collectSrcs(page, srcs);
  for (const src of srcs) {
    if (/^https?:/iu.test(src)) problems.push(`${page.id} src 是 http 地址：${src}`);
    if (!src.startsWith("assets/")) {
      problems.push(`${page.id} src 未以 assets/ 开头：${src}`);
      continue;
    }
    if (!existsSync(path.join(contentDir, src))) {
      problems.push(`${page.id} 资源不存在：${src}`);
    }
  }

  for (const block of page.blocks as Array<RawBlock & { answerVerified?: boolean }>) {
    if (block.type === "checklist") {
      const checklist = block as unknown as {
        items?: unknown;
      };
      if (!Array.isArray(checklist.items) || checklist.items.length === 0) {
        problems.push(`${page.id}#${block.id} checklist.items 为空`);
      } else {
        checklist.items.forEach((item, index) => {
          const record =
            typeof item === "object" && item !== null
              ? (item as { content?: unknown })
              : null;
          if (!record || !Array.isArray(record.content) || record.content.length === 0) {
            problems.push(`${page.id}#${block.id} checklist.items[${index}] 缺 content`);
          }
        });
      }
    }

    if (block.type === "mind-map") {
      const mindMap = block as unknown as {
        rootTitle?: unknown;
        branches?: unknown;
      };
      if (typeof mindMap.rootTitle !== "string" || mindMap.rootTitle.trim().length === 0) {
        problems.push(`${page.id}#${block.id} mind-map.rootTitle 为空`);
      }
      if (!Array.isArray(mindMap.branches) || mindMap.branches.length === 0) {
        problems.push(`${page.id}#${block.id} mind-map.branches 为空`);
      } else {
        mindMap.branches.forEach((branch, index) => {
          const record =
            typeof branch === "object" && branch !== null
              ? (branch as { title?: unknown })
              : null;
          if (!record || typeof record.title !== "string" || record.title.trim().length === 0) {
            problems.push(`${page.id}#${block.id} mind-map.branches[${index}] 缺 title`);
          }
        });
      }
    }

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
      } else if (!config.pageNumbers.has(pdfBlock.pageNumber)) {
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

    if (block.type === "argument-structure") {
      problems.push(
        ...validateArgumentStructureBlock(block).map(
          (problem) => `${page.id}#${block.id} ${problem}`,
        ),
      );
      continue;
    }

    if (block.type === "argument-sort") {
      problems.push(
        ...validateArgumentSortBlock(block).map(
          (problem) => `${page.id}#${block.id} ${problem}`,
        ),
      );
      continue;
    }

    if (block.type === "source-compare") {
      const compare = block as unknown as RawSourceCompareBlock;
      problems.push(
        ...validateSourceCompareBlock(compare, {
          pageNumbers: config.pageNumbers,
        }).map((problem) => `${page.id}#${block.id} ${problem}`),
      );
      if (compare.sourceBlockId !== undefined) {
        const target = page.blocks.find(
          (candidate) => candidate.id === compare.sourceBlockId,
        );
        if (!target) {
          problems.push(
            `${page.id}#${block.id} sourceBlockId 不存在：${compare.sourceBlockId}`,
          );
        } else if (target.type !== "pdf-page") {
          problems.push(
            `${page.id}#${block.id} sourceBlockId 必须指向 pdf-page：${compare.sourceBlockId}`,
          );
        }
      }
      continue;
    }

    if (block.type === "step-drill") {
      problems.push(
        ...validateStepDrillBlock(block as unknown as RawStepDrillBlock).map(
          (problem) => `${page.id}#${block.id} ${problem}`,
        ),
      );
      continue;
    }

    if (block.type === "calc-input") {
      problems.push(
        ...validateCalcInputBlock(block as unknown as RawCalcInputBlock).map(
          (problem) => `${page.id}#${block.id} ${problem}`,
        ),
      );
      continue;
    }

    if (block.type !== "example-reveal") continue;
    const question = block as unknown as {
      answer?: unknown;
      options?: Array<{
        key?: unknown;
        text?: unknown;
        note?: unknown;
        noteTone?: unknown;
      }>;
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
      const spillover = findOptionSpillover(optionTextToString(option.text));
      if (spillover) {
        problems.push(
          `${page.id}#${block.id} 选项 ${String(option.key)} 文本包含其他选项标记 ${spillover}（疑似串题）`,
        );
      }
      if (
        option.note !== undefined &&
        typeof option.note === "string" &&
        option.note.trim().length === 0
      ) {
        problems.push(
          `${page.id}#${block.id} 选项 ${String(option.key)} note 为空字符串`,
        );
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

/** 剥离作者字段（answerVerified / answerSource / answerNote） */
export function stripAuthorFields(page: AuthoredPage): RawPage {
  const blocks = page.blocks.map((block) => {
    const record = { ...(block as unknown as Record<string, unknown>) };
    delete record.answerVerified;
    delete record.answerSource;
    delete record.answerNote;
    return record as unknown as RawBlock;
  });
  const pageRecord = { ...page, blocks } as unknown as Record<string, unknown>;
  delete pageRecord.answerVerified;
  delete pageRecord.answerSource;
  delete pageRecord.answerNote;
  return pageRecord as unknown as RawPage;
}

export function buildOutline(
  config: TutorialBuildConfig,
  importedIds: readonly string[],
  defaultPageId: string,
): RawOutline {
  const toc: RawTocNode[] = config.plan.map((chapter, chapterIndex) => ({
    id: `${config.tutorialKey}-c${chapterIndex + 1}`,
    title: chapter.title,
    level: 1,
    children: chapter.pages.map((page) => ({
      id: page.id,
      title: page.title,
      level: 2,
      pageId: page.id,
      accessLevel: "free",
      accessible: importedIds.includes(page.id),
    })),
  }));

  return {
    tutorial: {
      id: config.meta.id,
      // 与 manifest.tutorialKey 保持一致：这是内容包 key（如 yanyu/zhanggong12），
      // 不是 registry 的 URL key；旧 yanyu 构建就是这样写的。
      tutorialKey: config.manifestTutorialKey,
      title: config.meta.title,
      subtitle: config.meta.subtitle,
      description: config.meta.description,
      coverUrl: null,
      categoryCode: config.meta.categoryCode,
      accessMode: "local",
    },
    product: null,
    unlocked: true,
    defaultPageId,
    toc,
    pages: config.plan.flatMap((chapter) =>
      chapter.pages.map((page) => ({
        id: page.id,
        nodeId: `${config.tutorialKey}-${page.id}`,
        title: page.title,
        accessLevel: "free",
        accessible: importedIds.includes(page.id),
      })),
    ),
  };
}

/** 返回构建摘要；--dry-run 时只打印不落盘 */
export function runTutorialBuild(
  config: TutorialBuildConfig,
  args: BuildOptions,
): {
  importedPages: number;
  outlinePages: number;
  counts: TutorialCounts;
  targets: string[];
} {
  const srcDir = path.join(config.contentDir, "src");
  const pagesDir = path.join(config.contentDir, "pages");
  const planPages = config.plan.flatMap((chapter) => chapter.pages);
  const planIds = new Set(planPages.map((page) => page.id));

  const available = existsSync(srcDir)
    ? readdirSync(srcDir)
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.slice(0, -".json".length))
        .filter((id) => planIds.has(id))
        .sort()
    : [];
  const targets = args.all
    ? available
    : [args.page].filter((value): value is string => typeof value === "string");

  if (targets.length === 0) {
    throw new Error(`src/ 下没有作者稿；先写 ${srcDir}`);
  }

  const enhancements: Map<string, EnhancementFile> = config.enhancementsDir
    ? readEnhancementFiles(config.enhancementsDir)
    : new Map();
  for (const pageId of enhancements.keys()) {
    if (!planIds.has(pageId)) {
      throw new Error(
        `增强文件 ${pageId} 不在 ${config.tutorialKey} 的 ${planPages.length} 页计划内`,
      );
    }
    if (!available.includes(pageId)) {
      throw new Error(
        `增强文件 ${pageId} 缺少 src/ 作者稿；增强层不能单独创建页面`,
      );
    }
  }

  const problems: string[] = [];
  const built: RawPage[] = [];
  let enhancedCount = 0;

  for (const target of targets) {
    if (!/^[a-z0-9-]+$/u.test(target)) throw new Error(`非法页面 id：${target}`);
    if (!planIds.has(target)) {
      throw new Error(`页面 ${target} 不在 ${config.tutorialKey} 的 ${planPages.length} 页计划内`);
    }
    const fileName = `${target}.json`;
    const filePath = path.join(srcDir, fileName);
    if (!existsSync(filePath)) {
      throw new Error(`作者稿不存在：${filePath}`);
    }
    const authored = readJson<AuthoredPage>(filePath);
    const enhancement = enhancements.get(target);
    const raw = enhancement
      ? applyEnhancementsToPage(authored, enhancement)
      : authored;
    if (enhancement) enhancedCount += 1;
    problems.push(...validatePage(raw, fileName, config, config.contentDir));
    built.push(stripAuthorFields(raw));
  }

  if (enhancedCount > 0) {
    console.log(`[build] 应用内容增强 ${enhancedCount} 页`);
  }

  if (problems.length > 0) {
    throw new BuildFailedError(problems);
  }

  const existingIds = existsSync(pagesDir)
    ? readdirSync(pagesDir)
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.replace(/\.json$/u, ""))
        .filter((id) => planIds.has(id))
    : [];
  const allImported = new Set([...existingIds, ...targets]);
  const importedIds = planPages.map((page) => page.id).filter((id) => allImported.has(id));

  const pagesForCounts: RawPage[] = [];
  for (const id of importedIds) {
    const fromBuilt = built.find((page) => page.id === id);
    if (fromBuilt) {
      pagesForCounts.push(fromBuilt);
      continue;
    }
    const diskPath = path.join(pagesDir, `${id}.json`);
    if (existsSync(diskPath)) pagesForCounts.push(readJson<RawPage>(diskPath));
  }

  const counts: TutorialCounts = aggregateTutorialCounts(pagesForCounts);
  const outline = buildOutline(config, importedIds, config.defaultPageId);
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;

  const pageJsonById = new Map(
    pagesForCounts.map((page) => [page.id, `${JSON.stringify(page, null, 2)}\n`]),
  );
  const pagesHash = sha256(
    importedIds.map((id) => pageJsonById.get(id) ?? "").join("\n"),
  );
  const assetsDir = path.join(config.contentDir, "assets");
  const assets = existsSync(assetsDir)
    ? readdirSync(assetsDir).sort()
    : [];
  const assetsHash = sha256(assets.map((name) => `${name}:${sha256(name)}`).join("\n"));

  const manifest: TutorialManifest = {
    source: config.sourceLabel,
    tutorialKey: config.manifestTutorialKey,
    fetchedAt: new Date().toISOString(),
    outlinePageCount: planPages.length,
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
    `[build] ${importedIds.length}/${planPages.length} 页；块 ${counts.blocks}；例题 ${counts.questions}；原稿 ${counts.pdfPages ?? 0}`,
  );
  for (const id of importedIds) {
    const page = pagesForCounts.find((item) => item.id === id);
    console.log(`[build] ${id}: ${page?.blocks.length ?? 0} blocks`);
  }

  if (args.dryRun) {
    console.log("[build] --dry-run：未写文件");
    return {
      importedPages: importedIds.length,
      outlinePages: planPages.length,
      counts,
      targets,
    };
  }

  mkdirSync(pagesDir, { recursive: true });
  for (const page of built) {
    writeFileSync(
      path.join(pagesDir, `${page.id}.json`),
      `${JSON.stringify(page, null, 2)}\n`,
      "utf8",
    );
  }
  writeFileSync(
    path.join(config.contentDir, "outline.json"),
    outlineJson,
    "utf8",
  );
  writeFileSync(
    path.join(config.contentDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log("[build] 写入 pages/、outline.json、manifest.json");

  return {
    importedPages: importedIds.length,
    outlinePages: planPages.length,
    counts,
    targets,
  };
}

export class BuildFailedError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`作者稿未通过质量门禁（${problems.length} 项）`);
    this.name = "BuildFailedError";
    this.problems = problems;
  }
}
