#!/usr/bin/env node
/**
 * 资料分析内容审计（M51-ZLX）
 *
 * 只读扫描 content/ziliaofenxi/pages/*.json，回答三个问题：
 *   1. 42 页的题量、选项数、选项解析覆盖、短解析分布；
 *   2. 297 题的来源分层（真题 / 分数比较 / 具体练习 / 待考）；
 *   3. 哪些页面值得优先做内容增强。
 *
 * 输出：
 *   docs/evidence/m51-ziliaofenxi-enhancement/ziliaofenxi-content-audit.md
 *   docs/evidence/m51-ziliaofenxi-enhancement/ziliaofenxi-content-audit.csv
 *
 * 用法：
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-content.ts
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-content.ts --out-dir docs/evidence/m51-ziliaofenxi-enhancement
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getTutorialDefinition,
  isBlockOfType,
  tutorialContentDir,
  type RawOutline,
  type RawPage,
  type RawTocNode,
} from "@kg/tutorial";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const SHORT_ANALYSIS_CHARS = 80;

interface PageAudit {
  pageId: string;
  chapter: string;
  title: string;
  blocks: number;
  questions: number;
  options: number;
  optionNotes: number;
  shortAnalyses: number;
  realQuestions: number;
  comparisonPractice: number;
  namedPractice: number;
  pendingSource: number;
  analysisChars: number;
}

interface Summary {
  pages: number;
  blocks: number;
  questions: number;
  options: number;
  optionNotes: number;
  shortAnalyses: number;
  realQuestions: number;
  comparisonPractice: number;
  namedPractice: number;
  pendingSource: number;
  analysisChars: number;
  fetchedAt: string | null;
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 只取可见文字（text/content），不把 style 等字段算进解析长度 */
function plainText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(plainText).join("");
  if (!isRecord(value)) return "";
  if (typeof value.text === "string") return value.text;
  if (value.content !== undefined) return plainText(value.content);
  return "";
}

function parseArgs(argv: string[]): { outDir: string } {
  let outDir = path.join(
    DASHBOARD_ROOT,
    "docs",
    "evidence",
    "m51-ziliaofenxi-enhancement",
  );
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === "--out-dir") {
      const value = argv[index + 1];
      if (!value) throw new Error("--out-dir 需要一个目录");
      outDir = path.resolve(DASHBOARD_ROOT, value);
      index += 1;
    } else if (arg.startsWith("--out-dir=")) {
      outDir = path.resolve(DASHBOARD_ROOT, arg.slice("--out-dir=".length));
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：node --experimental-strip-types scripts/audit-ziliaofenxi-content.ts [--out-dir <dir>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return { outDir };
}

function collectChapterMap(nodes: readonly RawTocNode[]): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (items: readonly RawTocNode[], parentTitle: string | null): void => {
    for (const node of items) {
      if (node.children && node.children.length > 0) {
        walk(node.children, node.title);
      } else if (node.pageId) {
        map.set(node.pageId, parentTitle ?? node.title);
      }
    }
  };
  walk(nodes, null);
  return map;
}

function auditPage(
  page: RawPage,
  chapter: string,
): PageAudit {
  let questions = 0;
  let options = 0;
  let optionNotes = 0;
  let shortAnalyses = 0;
  let realQuestions = 0;
  let comparisonPractice = 0;
  let namedPractice = 0;
  let pendingSource = 0;
  let analysisChars = 0;

  for (const block of page.blocks) {
    if (!isBlockOfType(block, "example-reveal")) continue;
    questions += 1;
    const blockOptions = block.options ?? [];
    options += blockOptions.length;
    for (const option of blockOptions) {
      if (option.note !== undefined && plainText(option.note).length > 0) {
        optionNotes += 1;
      }
    }
    const analysis = plainText(block.analysis).replace(/\s+/gu, "");
    analysisChars += analysis.length;
    if (analysis.length < SHORT_ANALYSIS_CHARS) shortAnalyses += 1;

    const source = block.source ?? "";
    if (block.isRealQuestion === true) {
      realQuestions += 1;
    } else if (source.includes("分数比较")) {
      comparisonPractice += 1;
    } else if (source.includes("待考") || source.trim().length === 0) {
      pendingSource += 1;
    } else {
      namedPractice += 1;
    }
  }

  return {
    pageId: page.id,
    chapter,
    title: page.title,
    blocks: page.blocks.length,
    questions,
    options,
    optionNotes,
    shortAnalyses,
    realQuestions,
    comparisonPractice,
    namedPractice,
    pendingSource,
    analysisChars,
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
}

function buildSummary(audits: readonly PageAudit[]): Summary {
  const sum = (pick: (item: PageAudit) => number): number =>
    audits.reduce((total, item) => total + pick(item), 0);
  return {
    pages: audits.length,
    blocks: sum((item) => item.blocks),
    questions: sum((item) => item.questions),
    options: sum((item) => item.options),
    optionNotes: sum((item) => item.optionNotes),
    shortAnalyses: sum((item) => item.shortAnalyses),
    realQuestions: sum((item) => item.realQuestions),
    comparisonPractice: sum((item) => item.comparisonPractice),
    namedPractice: sum((item) => item.namedPractice),
    pendingSource: sum((item) => item.pendingSource),
    analysisChars: sum((item) => item.analysisChars),
    fetchedAt: null,
  };
}

function renderMarkdown(
  audits: readonly PageAudit[],
  summary: Summary,
  fetchedAt: string | null,
): string {
  const lines: string[] = [];
  lines.push("# 资料分析（小P）内容审计");
  lines.push("");
  lines.push(`- 生成时间：${new Date().toISOString()}`);
  lines.push(`- 内容快照：${fetchedAt ?? "未知"}`);
  lines.push(
    `- 总量：${summary.pages} 页 / ${summary.blocks} 块 / ${summary.questions} 题 / ${summary.options} 个选项`,
  );
  lines.push(
    `- 选项解析：${summary.optionNotes}/${summary.options}（${(
      (summary.optionNotes / Math.max(summary.options, 1)) *
      100
    ).toFixed(1)}%）`,
  );
  lines.push(
    `- 短解析（<${SHORT_ANALYSIS_CHARS} 字）：${summary.shortAnalyses} 道`,
  );
  lines.push(
    `- 来源分层：真题 ${summary.realQuestions} / 分数比较 ${summary.comparisonPractice} / 具体练习 ${summary.namedPractice} / 待考 ${summary.pendingSource}`,
  );
  lines.push("");
  lines.push("## 逐页");
  lines.push("");
  lines.push(
    "| 页面 | 章节 | 标题 | 块 | 题 | 选项 | 选项解析 | 短解析 | 真题 | 分数比较 | 具体练习 | 待考 | 平均解析字数 |",
  );
  lines.push(
    "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const item of audits) {
    const avg = item.questions > 0 ? Math.round(item.analysisChars / item.questions) : 0;
    lines.push(
      `| ${item.pageId} | ${item.chapter} | ${item.title} | ${item.blocks} | ${item.questions} | ${item.options} | ${item.optionNotes} | ${item.shortAnalyses} | ${item.realQuestions} | ${item.comparisonPractice} | ${item.namedPractice} | ${item.pendingSource} | ${avg} |`,
    );
  }
  lines.push("");
  lines.push("## 结论");
  lines.push("");
  lines.push(
    "- 选项解析是最大空白：当前只在提交后显示选项 note，但内容库几乎没写。",
  );
  lines.push(
    "- 短解析集中在少数页面，优先在方法页扩写；综合页真题解析相对完整。",
  );
  lines.push(
    "- 「待考」不是缺题，而是原稿没给年份/考区；可练方法，不能当真题年份背。",
  );
  return `${lines.join("\n")}\n`;
}

function renderCsv(audits: readonly PageAudit[]): string {
  const header = [
    "pageId",
    "chapter",
    "title",
    "blocks",
    "questions",
    "options",
    "optionNotes",
    "shortAnalyses",
    "realQuestions",
    "comparisonPractice",
    "namedPractice",
    "pendingSource",
    "avgAnalysisChars",
  ];
  const rows = audits.map((item) =>
    [
      item.pageId,
      item.chapter,
      item.title,
      item.blocks,
      item.questions,
      item.options,
      item.optionNotes,
      item.shortAnalyses,
      item.realQuestions,
      item.comparisonPractice,
      item.namedPractice,
      item.pendingSource,
      item.questions > 0 ? Math.round(item.analysisChars / item.questions) : 0,
    ]
      .map(csvCell)
      .join(","),
  );
  return `${header.join(",")}\n${rows.join("\n")}\n`;
}

function main(): void {
  const { outDir } = parseArgs(process.argv.slice(2));
  const definition = getTutorialDefinition("ziliaofenxi");
  if (!definition) throw new Error("registry 里没有 ziliaofenxi");
  const contentDir = tutorialContentDir(definition);
  const outline = readJson(path.join(contentDir, "outline.json")) as RawOutline;
  const manifest = readJson(path.join(contentDir, "manifest.json")) as {
    fetchedAt?: string;
  };
  const chapterMap = collectChapterMap(outline.toc ?? []);

  const audits: PageAudit[] = outline.pages
    .map((page) => path.join(contentDir, "pages", `${page.id}.json`))
    .filter((file) => {
      try {
        readFileSync(file);
        return true;
      } catch {
        return false;
      }
    })
    .map((file) => {
      const page = readJson(file) as RawPage;
      return auditPage(page, chapterMap.get(page.id) ?? "未分组");
    });

  const summary = buildSummary(audits);
  summary.fetchedAt = manifest.fetchedAt ?? null;

  mkdirSync(outDir, { recursive: true });
  const markdownPath = path.join(outDir, "ziliaofenxi-content-audit.md");
  const csvPath = path.join(outDir, "ziliaofenxi-content-audit.csv");
  writeFileSync(
    markdownPath,
    renderMarkdown(audits, summary, summary.fetchedAt),
    "utf8",
  );
  writeFileSync(csvPath, renderCsv(audits), "utf8");

  console.log(
    `✓ ${summary.pages} 页 / ${summary.questions} 题 / ` +
      `${summary.optionNotes}/${summary.options} 选项解析 / ` +
      `${summary.shortAnalyses} 道短解析`,
  );
  console.log(
    `  来源：真题 ${summary.realQuestions} / 分数比较 ${summary.comparisonPractice} / ` +
      `具体练习 ${summary.namedPractice} / 待考 ${summary.pendingSource}`,
  );
  console.log(`  ${path.relative(DASHBOARD_ROOT, markdownPath)}`);
  console.log(`  ${path.relative(DASHBOARD_ROOT, csvPath)}`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n✗ ${message}`);
  process.exit(1);
}
