#!/usr/bin/env node
/**
 * 薛睿判断推理 · 论证逻辑合集 · 源审计与内容提取（作者工具）
 *
 * 用法：
 *   npm run tutorial:audit -- --tutorial lunzheng
 *   npm run tutorial:audit:lunzheng -- --check
 *   npm run tutorial:audit:lunzheng -- --pdf "/path/to/源.pdf" --force --no-render
 *
 * 产出（content/lunzheng/，除 README/canonical-map/question-inventory.md 外全部 gitignored）：
 *   source/…pdf              源只读副本
 *   source.json              sha256 / 字节 / 213 页 / 范围 1–200 / 章节题数
 *   source-pages.json        每页：PDF 页、页脚页码、章、节、asset、像素
 *   lines.json               逐行印刷/手写文字（bbox / size / color / font）
 *   highlights.json          全部矢量 stroke（bbox / color / width / red）
 *   ocr/pNNN.json            逐页文字（搜索/无障碍用）
 *   assets/{sha256}.jpg      250dpi q60 原稿页（按内容哈希去重）
 *   question-inventory.json  题面切分 / 红笔候选 / 异常标记
 *   question-inventory.md    人工核对清单
 *   canonical-map.md         章 → 节 → PDF 页 → 题数
 *   README.md                首次生成，不覆盖人工修改
 *
 * 依赖：python3 + PyMuPDF（作者期工具；运行时不需要）
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LUNZHENG_CHAPTERS,
  buildPageMeta,
  countByChapter,
  detectHeadings,
  flattenHandLines,
  flattenPrintedLines,
  isRedHighlight,
  matchHighlights,
  parseQuestions,
  summarizeMarks,
} from "./lib/lunzheng-inventory.ts";
import type {
  ExtractedPage,
  InventoryQuestion,
  PageMeta,
} from "./lib/lunzheng-inventory.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "lunzheng");
const TMP_DIR = path.join(CONTENT_DIR, ".tmp");
const ASSET_DIR = path.join(CONTENT_DIR, "assets");
const OCR_DIR = path.join(CONTENT_DIR, "ocr");
const SOURCE_DIR = path.join(CONTENT_DIR, "source");
const PY_TOOL = path.join(ROOT, "scripts", "pdf", "extract-lunzheng.py");
const SOURCE_NAME = "薛睿判断推理 － 论证逻辑合集.pdf";
const EXTERNAL_PDF = `/Users/faust/Downloads/考公资料/${SOURCE_NAME}`;
const DEFAULT_PDF = existsSync(EXTERNAL_PDF)
  ? EXTERNAL_PDF
  : path.join(SOURCE_DIR, SOURCE_NAME);
const PAGE_RANGE = "1-200";
const SOURCE_PAGE_COUNT = 213;
const PAGE_COUNT = 200;

interface ExtractPayload {
  pdf: string;
  pageCount: number;
  sha256: string;
  bytes: number;
  dpi: number;
  quality: number;
  range: string;
  pages: ExtractedPage[];
}

interface SourcePagesEntry {
  pdfPage: number;
  printedPage: number | null;
  chapter: number | null;
  section: string | null;
  asset: string;
  width: number;
  height: number;
  hasText: boolean;
  imageOnly: boolean;
}

interface InventoryCounts {
  total: number;
  complete: number;
  withOptions: number;
  noOptions: number;
  answerSummary: number;
  pre2000: number;
  optionAnomalies: number;
  doubleLabels: number;
  multiCandidate: number;
  body20xx: {
    complete: number;
    withOptions: number;
    noOptions: number;
    candidates: number;
    noRed: number;
    multiCandidate: number;
  };
  guide20xx: {
    complete: number;
    withOptions: number;
    noOptions: number;
    candidates: number;
    noRed: number;
  };
}

interface InventoryFile extends InventoryCounts {
  generatedAt: string;
  questions: InventoryQuestion[];
}

interface Args {
  pdf: string;
  check: boolean;
  force: boolean;
  render: boolean;
  dpi: number;
  quality: number;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    pdf: DEFAULT_PDF,
    check: false,
    force: false,
    render: true,
    dpi: 250,
    quality: 60,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") args.check = true;
    else if (arg === "--force") args.force = true;
    else if (arg === "--no-render") args.render = false;
    else if (arg === "--pdf") {
      const value = argv[i + 1];
      if (!value) throw new Error("--pdf 需要一个路径");
      args.pdf = value;
      i += 1;
    } else if (arg === "--dpi") {
      const value = argv[i + 1];
      if (!value) throw new Error("--dpi 需要一个数字");
      args.dpi = Number(value);
      i += 1;
    } else if (arg === "--quality") {
      const value = argv[i + 1];
      if (!value) throw new Error("--quality 需要一个数字");
      args.quality = Number(value);
      i += 1;
    } else if (arg === "--tutorial") {
      const value = argv[i + 1];
      if (value !== "lunzheng") throw new Error(`未知教程：${value}`);
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run tutorial:audit -- --tutorial lunzheng [--check] [--force] [--no-render]",
          "      --pdf <path>  --dpi 250  --quality 60",
          "",
          "  --check       只校验 sha256 / 页数 / assets / 题单是否漂移，不写文件",
          "  --force       重新复制源 PDF 并重建 assets",
          "  --no-render   不重新渲染 JPEG（复用 assets）",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function writeJson(filePath: string, value: unknown): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 1)}\n`, "utf8");
}

function runPython(args: Args, outFile: string): void {
  const renderDir = path.join(TMP_DIR, "pages");
  if (args.render) {
    rmSync(renderDir, { recursive: true, force: true });
    mkdirSync(renderDir, { recursive: true });
  }
  const command = [
    PY_TOOL,
    "--pdf",
    args.pdf,
    "--out",
    outFile,
    "--dpi",
    String(args.dpi),
    "--quality",
    String(args.quality),
    "--pages",
    PAGE_RANGE,
    ...(args.render ? ["--render-dir", renderDir] : []),
  ];
  const result = spawnSync("python3", command, {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (result.error) {
    throw new Error(
      `无法执行 python3：${result.error.message}（作者工具需要 python3 + pymupdf）`,
    );
  }
  if (result.status !== 0) {
    throw new Error(`提取失败（exit ${result.status ?? "null"}）`);
  }
}

function assertFiles(): void {
  for (const file of [
    path.join(CONTENT_DIR, "source.json"),
    path.join(CONTENT_DIR, "source-pages.json"),
    path.join(CONTENT_DIR, "question-inventory.json"),
  ]) {
    if (!existsSync(file)) {
      throw new Error(`缺少 ${path.relative(ROOT, file)}，先跑完整审计（去掉 --check）`);
    }
  }
}

function loadExtract(): ExtractPayload {
  const file = path.join(TMP_DIR, "extract.json");
  if (!existsSync(file)) {
    throw new Error("缺少 .tmp/extract.json，先跑提取（去掉 --check）");
  }
  return readJson<ExtractPayload>(file);
}

function copySource(pdf: string, force: boolean): string {
  const name = path.basename(pdf);
  const target = path.join(SOURCE_DIR, name);
  mkdirSync(SOURCE_DIR, { recursive: true });
  if (path.resolve(pdf) === path.resolve(target)) return target;
  if (!existsSync(target) || force) {
    copyFileSync(pdf, target);
    console.log(`[audit] 复制源 PDF → ${path.relative(ROOT, target)}`);
  }
  return target;
}

/** 渲染页 → assets/{sha256}.jpg（内容哈希去重） */
function installAssets(
  dpi: number,
  render: boolean,
): { byPage: Map<number, string>; unique: number } {
  const renderDir = path.join(TMP_DIR, "pages");
  const byPage = new Map<number, string>();
  if (!render) {
    const previous = path.join(CONTENT_DIR, "source-pages.json");
    if (!existsSync(previous)) {
      throw new Error("--no-render 需要已有 source-pages.json 复用 assets");
    }
    const stored = readJson<{ pages: SourcePagesEntry[] }>(previous);
    for (const page of stored.pages) byPage.set(page.pdfPage, page.asset);
    return { byPage, unique: new Set(byPage.values()).size };
  }
  if (!existsSync(renderDir)) {
    throw new Error("提取没有产出 .tmp/pages，检查 python3 是否带 --render-dir 运行");
  }
  mkdirSync(ASSET_DIR, { recursive: true });

  const names = readdirSync(renderDir)
    .filter((name) => /^p\d{3}\.jpg$/u.test(name))
    .sort();
  const known = new Set<string>();

  for (const name of names) {
    const page = Number(name.slice(1, 4));
    const file = path.join(renderDir, name);
    const digest = sha256(readFileSync(file));
    const assetName = `${digest}.jpg`;
    const target = path.join(ASSET_DIR, assetName);
    if (!existsSync(target)) renameSync(file, target);
    else rmSync(file, { force: true });
    known.add(assetName);
    byPage.set(page, `assets/${assetName}`);
  }
  console.log(
    `[audit] assets：${byPage.size} 页 / ${known.size} 个唯一文件 / dpi ${dpi}`,
  );
  return { byPage, unique: known.size };
}

function writeOcr(pages: readonly ExtractedPage[]): void {
  mkdirSync(OCR_DIR, { recursive: true });
  for (const page of pages) {
    writeJson(path.join(OCR_DIR, `p${String(page.pdfPage).padStart(3, "0")}.json`), {
      pdfPage: page.pdfPage,
      printedPage: page.printedPage,
      text: page.text,
      lines: page.lines,
    });
  }
}

function computeCounts(questions: readonly InventoryQuestion[]): InventoryCounts {
  const complete = questions.filter((question) => !question.answerSummary);
  const withOptions = complete.filter((question) => question.hasOptions);
  const body20xx = complete.filter(
    (question) =>
      question.chapter !== null && question.chapter >= 2 && !question.pre2000,
  );
  const bodyWithOptions = body20xx.filter((question) => question.hasOptions);
  const guide20xx = complete.filter(
    (question) => question.chapter === 0 && !question.pre2000,
  );
  const guideWithOptions = guide20xx.filter((question) => question.hasOptions);

  return {
    total: questions.length,
    complete: complete.length,
    withOptions: withOptions.length,
    noOptions: complete.filter((question) => !question.hasOptions).length,
    answerSummary: questions.filter((question) => question.answerSummary).length,
    pre2000: complete.filter((question) => question.pre2000).length,
    optionAnomalies: complete.filter((question) => question.optionAnomaly).length,
    doubleLabels: complete.filter((question) => question.labels.length > 1).length,
    multiCandidate: withOptions.filter(
      (question) => question.candidates.length > 1,
    ).length,
    body20xx: {
      complete: body20xx.length,
      withOptions: bodyWithOptions.length,
      noOptions: body20xx.filter((question) => !question.hasOptions).length,
      candidates: bodyWithOptions.filter(
        (question) => question.candidates.length > 0,
      ).length,
      noRed: bodyWithOptions.filter(
        (question) => question.candidates.length === 0,
      ).length,
      multiCandidate: bodyWithOptions.filter(
        (question) => question.candidates.length > 1,
      ).length,
    },
    guide20xx: {
      complete: guide20xx.length,
      withOptions: guideWithOptions.length,
      noOptions: guide20xx.filter((question) => !question.hasOptions).length,
      candidates: guideWithOptions.filter(
        (question) => question.candidates.length > 0,
      ).length,
      noRed: guideWithOptions.filter(
        (question) => question.candidates.length === 0,
      ).length,
    },
  };
}

function formatPageRange(question: InventoryQuestion): string {
  return question.startPage === question.endPage
    ? `p${question.startPage}`
    : `pp.${question.startPage}–${question.endPage}`;
}

function escapeCell(value: string): string {
  return value.replace(/\|/gu, "\\|").replace(/\n/gu, " ");
}

function questionFlags(question: InventoryQuestion): string {
  const flags: string[] = [];
  if (question.pre2000) flags.push("pre2000");
  if (question.answerSummary) flags.push("answerSummary");
  if (question.optionAnomaly) flags.push("选项异常");
  if (question.labels.length > 1) flags.push("双标签");
  if (question.hasOptions && question.candidates.length === 0) {
    flags.push("无红笔");
  }
  if (question.candidates.length > 1) flags.push("多红笔");
  if (question.duplicateOf) flags.push(`重复→${question.duplicateOf}`);
  return flags.join("；");
}

function formatInventory(
  questions: readonly InventoryQuestion[],
  counts: InventoryCounts,
): string {
  const rows = questions.map((question) => {
    const options = question.hasOptions
      ? question.options.map((option) => option.key).join("")
      : "—";
    const mark = summarizeMarks(question);
    return `| ${question.id} | ${formatPageRange(question)} | ${escapeCell(question.labels.join(" / "))} | ${question.kind} | ${options} | ${mark} | ${escapeCell(questionFlags(question))} | ${escapeCell(question.preview)} |`;
  });

  return [
    "# 论证逻辑 · 题面清点（自动生成，勿手改）",
    "",
    "> 来源：`scripts/audit-lunzheng.ts`。候选列是红色系荧光笔命中的选项，",
    "> 仍需逐题逻辑复核；`answerVerified` 只在作者稿里写。",
    "",
    `共 ${counts.total} 个题首：完整题 ${counts.complete}（20xx/例题 ${counts.complete - counts.pre2000} + 1998/1999 ${counts.pre2000}）；` +
      `带选项 ${counts.withOptions}；无选项 ${counts.noOptions}；p5 答案汇总 ${counts.answerSummary}。`,
    "",
    `正文 20xx（第 2–10 章）：带选项 **${counts.body20xx.withOptions}**，红笔候选 **${counts.body20xx.candidates}**，` +
      `无红笔 **${counts.body20xx.noRed}**，无选项 ${counts.body20xx.noOptions}。`,
    "",
    `导学 20xx：完整 ${counts.guide20xx.complete}（有红笔 ${counts.guide20xx.candidates}，无红笔 ${counts.guide20xx.noRed}）。`,
    "",
    `选项异常 ${counts.optionAnomalies} 道；双标签 ${counts.doubleLabels} 道；多红笔候选 ${counts.multiCandidate} 道。`,
    "",
    "| id | 页码 | 标签 | 类型 | 选项 | 红笔候选 | 备注 | 题干开头 |",
    "|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}

function formatCanonicalMap(
  meta: readonly PageMeta[],
  questions: readonly InventoryQuestion[],
  counts: InventoryCounts,
  assets: ReadonlyMap<number, string>,
): string {
  const lines: string[] = [
    "# 论证逻辑合集 · 章节与页码事实表（自动生成）",
    "",
    "> 页码规则：**一律以 PDF 顺序页 1–200 为准**；页脚数字只在 `printedPage` 列。",
    "> p201–p213 是残缺的形式逻辑，不纳入本教程。",
    "",
    "## 章 → 页码范围 → 题数",
    "",
    "| 章 | 标题 | PDF 页 | 完整题 | 带选项 | 无选项 | 红笔候选 | 无红笔 | pre2000 | 答案汇总 |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|",
  ];
  for (const row of countByChapter(questions)) {
    const range = LUNZHENG_CHAPTERS.find(
      (entry) => entry.chapter === row.chapter,
    );
    lines.push(
      `| ${row.chapter} | ${row.title} | pp.${range?.startPage ?? "?"}–${range?.endPage ?? "?"} | ${row.complete} | ${row.withOptions} | ${row.noOptions} | ${row.candidates} | ${row.noRed} | ${row.pre2000} | ${row.summaries} |`,
    );
  }

  lines.push(
    "",
    `合计：完整题 ${counts.complete}（20xx/例题 ${counts.complete - counts.pre2000} + pre2000 ${counts.pre2000}）；` +
      `带选项 ${counts.withOptions}；无选项 ${counts.noOptions}；正文 20xx 红笔候选 ${counts.body20xx.candidates}，无红笔 ${counts.body20xx.noRed}。`,
    "",
    "## 节 → PDF 页 → 题数",
    "",
    "| 章 | 节 | PDF 页 | 题数 |",
    "|---|---|---|---:|",
  );

  const sectionMap = new Map<
    string,
    { chapter: number | null; section: string; pages: number[]; questions: number }
  >();
  for (const entry of meta) {
    const key = `${entry.chapter ?? "?"}|${entry.section ?? "—"}`;
    const row = sectionMap.get(key) ?? {
      chapter: entry.chapter,
      section: entry.section ?? "—",
      pages: [],
      questions: 0,
    };
    row.pages.push(entry.pdfPage);
    sectionMap.set(key, row);
  }
  const metaByPage = new Map(meta.map((entry) => [entry.pdfPage, entry]));
  for (const question of questions) {
    if (question.answerSummary || question.pre2000) continue;
    const entry = metaByPage.get(question.startPage);
    const key = `${entry?.chapter ?? "?"}|${entry?.section ?? "—"}`;
    const row = sectionMap.get(key);
    if (row) row.questions += 1;
  }
  for (const row of [...sectionMap.values()].sort(
    (a, b) =>
      (a.chapter ?? 99) - (b.chapter ?? 99) ||
      a.pages[0]! - b.pages[0]! ||
      a.section.localeCompare(b.section, "zh"),
  )) {
    const pages =
      row.pages.length === 1
        ? `p${row.pages[0]}`
        : `pp.${row.pages[0]}–${row.pages.at(-1)}`;
    lines.push(`| ${row.chapter ?? "—"} | ${row.section} | ${pages} | ${row.questions} |`);
  }

  lines.push(
    "",
    "## 逐页",
    "",
    "| PDF 页 | 页脚 | 章 | 节 | 原稿 | 图片页 | 本页题首 |",
    "|---:|---:|---:|---|---|---|---|",
  );
  const startsByPage = new Map<number, InventoryQuestion[]>();
  for (const question of questions) {
    const list = startsByPage.get(question.startPage) ?? [];
    list.push(question);
    startsByPage.set(question.startPage, list);
  }
  for (const entry of meta) {
    const starts = startsByPage.get(entry.pdfPage) ?? [];
    const labels = starts
      .map((question) => question.labels.join(" / "))
      .filter(Boolean)
      .join("；");
    lines.push(
      `| ${entry.pdfPage} | ${entry.printedPage ?? "—"} | ${entry.chapter ?? "—"} | ${entry.section ?? "—"} | ${assets.get(entry.pdfPage) ?? "—"} | ${entry.pdfPage === 77 || entry.pdfPage === 83 ? "是" : ""} | ${escapeCell(labels) || "—"} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function formatReadme(payload: {
  sha256: string;
  bytes: number;
  counts: InventoryCounts;
}): string {
  const { counts } = payload;
  return [
    "# 论证逻辑（薛睿）· 本地内容",
    "",
    `> 来源：\`${SOURCE_NAME}\`（BOOX 导出，213 页）。`,
    "> 用途：**仅个人本地学习**，不公开、不分发、不商用；版权归原作者 / 机构所有。",
    "> 本目录除 `src/`、`README.md`、`canonical-map.md`、`question-inventory.md` 外全部 gitignored。",
    "",
    "## 源文件",
    "",
    `- 文件：\`${SOURCE_NAME}\``,
    `- 页数：${SOURCE_PAGE_COUNT}`,
    `- 字节：${payload.bytes}`,
    `- sha256：\`${payload.sha256}\``,
    "",
    "## 内容范围",
    "",
    "- 教程范围：**PDF 顺序页 p1–p200**，导学 + 第 1–10 章。",
    "- p201–p213 是残缺的形式逻辑（仅 1.1–1.7），已有 `xingshi` 教程，本教程不纳入。",
    "- p77 / p83 是整页图片（`hasText: false`），保留 `pdf-page` 与人工转录说明，不从中猜题。",
    "",
    "## 页码规则（重要）",
    "",
    "- **一律以 PDF 顺序页 1–200 为准**；页脚数字只写进 `sourceLabel` / `printedPage`。",
    "- `pages[].pdfPage` 是 1 基 PDF 页；`source-pages.json` 是唯一映射表。",
    "",
    "## 题面计数（M12.0 实测）",
    "",
    `- 题首 ${counts.total}：完整题 **${counts.complete}**（20xx/例题 ${counts.complete - counts.pre2000} + 1998/1999 ${counts.pre2000}）；带选项 ${counts.withOptions}；无选项 ${counts.noOptions}；p5 答案汇总 ${counts.answerSummary}。`,
    `- 正文 20xx（第 2–10 章）：带选项 **${counts.body20xx.withOptions}**，红笔候选 **${counts.body20xx.candidates}**，无红笔 **${counts.body20xx.noRed}**。`,
    `- 导学 20xx：完整 **${counts.guide20xx.complete}**（有红笔 ${counts.guide20xx.candidates}，无红笔 ${counts.guide20xx.noRed}）。任务书 §1.4 的「4–6」是估计值，**实际 7**。`,
    `- 选项异常 ${counts.optionAnomalies} 道；双标签 ${counts.doubleLabels} 道；多红笔候选 ${counts.multiCandidate} 道（正文 20xx ${counts.body20xx.multiCandidate} 道）。`,
    "",
    "## 答案口径（硬规则）",
    "",
    "- PDF 没有 annotation；答案是**红色系矢量荧光笔 stroke**。",
    "- 白名单：`#e34040`、`#fe9090`、`#d76e6e`、`#e47f7f`、`#ff7474`、`#d23232`、`#de6c6c`，笔宽 ≥ 5。",
    "- 有效候选：stroke 的 bbox 扩张后**只与一个选项 key** 相交；同一 stroke 压中两个选项时视为批注，不计入答案。",
    "- 排除：11.6/13.2/13.3pt 红字批注（`#d13333` 等）、黄 `#e3d123`、紫 `#d1b9fc`/`#be9aff`、绿 `#94e462`/`#3db828`、粉 `#fdc4e8`、白 `#ffffff` 橡皮、蓝 `#4472c4` 1.5pt 边框。",
    "- 单红笔：以红笔为准；若与逻辑复核冲突，保留红笔答案并在解析写明疑点。",
    "- 多红笔：**不能套用「以红笔为准」**；以逻辑复核为准。",
    "  - 逻辑唯一且答案在红笔候选内 → `answerVerified: true`，`answerSource: \"highlight+logic\"`；",
    "  - 逻辑唯一但答案不在红笔候选内 → 标记冲突，不直接发布，交人工判断或降级静态；",
    "  - 逻辑不能唯一确定 → 静态 `accordion`，记 backlog，**不猜**。",
    "",
    "## 已知限制（M12.0 实测）",
    "",
    "- **正文 7 道无红笔**：p19、p49、p51、p98、p114、p117、p153。逐题逻辑复核；能确定才互动，否则静态。",
    "- **导学 p3 「2021.新疆」无红笔**：先逻辑复核，能确定才互动，否则静态。",
    "- **p63–p64 「2024.管综联考」选项异常**：原稿写作 `A 新能源…`（无点号），机器只识别到 B–C–D–E。先尝试补 A；补不出就静态，不猜。",
    "- **双标签题 2 道**：p55 `2016.省联考 / 2016.浙江`、p85 `2019.管综联考 / 2023.管综联考`，按一题计数，`source` 保留两个标签。",
    "- **1998/1999 标签题 3 道**（p32 `1999.10.17`、p147–148 `1998.管综联考`、p148 `1999.管综联考`）：任务书题首规则只覆盖 `20\\d\\d` / `【例题】`，这 3 道**不纳入 349/342/7 互动基线**；保留原稿，用静态 `accordion`/`prose` 呈现，原因记入 `docs/backlog.md`。不要为了凑 349 删除原稿。",
    "- **p5 答案汇总 5 条**：`【标签】+ 单个正确选项` 是老师对前面题目的答案汇总，不是完整题；标记 `answerSummary`，不计入题目，作为静态参考块。",
    "- **42 道正文多红笔候选题**：逐题逻辑复核；复核不了降级静态。互动题数允许少于 349，**不许用猜测答案凑数**。",
    "- **p77 / p83 纯图片页**：保留原稿；关键文字人工转录到 `pdf-page.ocrText`。",
    "",
    "## 目录",
    "",
    "- `source/` 源 PDF 只读副本（不提交）",
    "- `source.json` / `source-pages.json` 文件清单与逐页元信息（不提交）",
    "- `lines.json` / `highlights.json` 印刷行、手写行、矢量笔迹（不提交）",
    "- `ocr/pNNN.json` 逐页文字（只用于搜索/无障碍，不提交）",
    "- `assets/{sha256}.jpg` 250dpi 原稿页（不提交）",
    "- `question-inventory.json|md` 题面切分与红笔候选；`.md` 进 git",
    "- `canonical-map.md` 章节 / 页码 / 题数对照；进 git",
    "- `src/` 作者稿（进 git）；`pages/`、`outline.json`、`manifest.json` 构建产物（不提交）",
    "",
    "## 重跑",
    "",
    "```bash",
    "npm run tutorial:audit -- --tutorial lunzheng            # 提取 + 渲染 + 题单",
    "npm run tutorial:audit:lunzheng -- --check               # 只校验是否漂移",
    "npm run tutorial:build -- --tutorial lunzheng --all      # 作者稿 → pages/outline/manifest",
    "npm run tutorial:verify -- --tutorial lunzheng",
    "```",
    "",
    "作者工具需要 `python3` + `pymupdf`（仅作者期，运行时不需要）：",
    "",
    "```bash",
    "python3 -m pip install pymupdf",
    "```",
    "",
  ].join("\n");
}

function buildAll(args: Args): void {
  if (!existsSync(args.pdf)) {
    throw new Error(`源 PDF 不存在：${args.pdf}`);
  }
  mkdirSync(TMP_DIR, { recursive: true });

  const originalHash = sha256(readFileSync(args.pdf));
  const sourceCopy = copySource(args.pdf, args.force);
  const extractFile = path.join(TMP_DIR, "extract.json");
  runPython(args, extractFile);
  const extract = loadExtract();

  if (extract.sha256 !== originalHash) {
    throw new Error(
      `提取结果的 sha256 与源文件不一致：${extract.sha256} ≠ ${originalHash}`,
    );
  }
  if (extract.sha256 !== sha256(readFileSync(sourceCopy))) {
    throw new Error("source/ 副本与源文件不一致（用 --force 重新复制）");
  }
  if (extract.pageCount !== SOURCE_PAGE_COUNT) {
    throw new Error(
      `源页数 ${extract.pageCount} ≠ ${SOURCE_PAGE_COUNT}（任务书基线）`,
    );
  }
  if (extract.pages.length !== PAGE_COUNT) {
    throw new Error(`提取页数 ${extract.pages.length} ≠ ${PAGE_COUNT}`);
  }

  const assets = installAssets(args.dpi, args.render);
  const headings = detectHeadings(extract.pages);
  const meta = buildPageMeta(extract.pages, headings);
  const flatPrinted = flattenPrintedLines(extract.pages);
  const flatHand = flattenHandLines(extract.pages);
  const questions = matchHighlights(parseQuestions(flatPrinted), extract.pages);
  const counts = computeCounts(questions);

  const sourcePages: SourcePagesEntry[] = meta.map((entry) => {
    const extraction = extract.pages.find(
      (page) => page.pdfPage === entry.pdfPage,
    );
    const asset = assets.byPage.get(entry.pdfPage);
    if (!asset) {
      throw new Error(
        `缺少第 ${entry.pdfPage} 页的 JPEG；检查 python3 渲染（--no-render 时需已有 assets）`,
      );
    }
    return {
      pdfPage: entry.pdfPage,
      printedPage: entry.printedPage,
      chapter: entry.chapter,
      section: entry.section,
      asset,
      width: Math.round(((extraction?.widthPt ?? 0) * args.dpi) / 72),
      height: Math.round(((extraction?.heightPt ?? 0) * args.dpi) / 72),
      hasText: extraction?.hasText ?? false,
      imageOnly: extraction?.imageOnly ?? false,
    };
  });

  writeOcr(extract.pages);
  writeJson(path.join(CONTENT_DIR, "source.json"), {
    source: "本地 PDF：薛睿判断推理 － 论证逻辑合集（仅个人学习）",
    pdf: path.basename(args.pdf),
    sha256: extract.sha256,
    bytes: extract.bytes,
    sourcePageCount: extract.pageCount,
    pageCount: extract.pages.length,
    range: PAGE_RANGE,
    dpi: args.dpi,
    quality: args.quality,
    chapters: countByChapter(questions).map((row) => {
      const range = LUNZHENG_CHAPTERS.find(
        (entry) => entry.chapter === row.chapter,
      );
      return {
        chapter: row.chapter,
        title: row.title,
        startPage: range?.startPage ?? null,
        endPage: range?.endPage ?? null,
        questionCount: row.complete,
        withOptions: row.withOptions,
        noOptions: row.noOptions,
        candidates: row.candidates,
        noRed: row.noRed,
        pre2000: row.pre2000,
        answerSummary: row.summaries,
      };
    }),
    generatedAt: new Date().toISOString(),
  });
  writeJson(path.join(CONTENT_DIR, "source-pages.json"), {
    pdf: path.basename(args.pdf),
    pageCount: extract.pages.length,
    sourcePageCount: extract.pageCount,
    range: PAGE_RANGE,
    dpi: args.dpi,
    pages: sourcePages,
  });
  writeJson(path.join(CONTENT_DIR, "lines.json"), {
    printed: flatPrinted.map((line) => ({
      pdfPage: line.pdfPage,
      text: line.text,
      bbox: line.bbox,
      size: line.size,
      color: line.color,
    })),
    hand: flatHand.map((line) => ({
      pdfPage: line.pdfPage,
      text: line.text,
      bbox: line.bbox,
      size: line.size,
      color: line.color,
      font: line.font,
    })),
  });
  writeJson(path.join(CONTENT_DIR, "highlights.json"), {
    highlights: extract.pages.flatMap((page) =>
      page.strokes.map((stroke) => ({
        pdfPage: page.pdfPage,
        ...stroke,
        red: isRedHighlight(stroke),
      })),
    ),
  });
  writeJson(path.join(CONTENT_DIR, "question-inventory.json"), {
    generatedAt: new Date().toISOString(),
    ...counts,
    questions,
  });
  writeFileSync(
    path.join(CONTENT_DIR, "question-inventory.md"),
    formatInventory(questions, counts),
    "utf8",
  );
  writeFileSync(
    path.join(CONTENT_DIR, "canonical-map.md"),
    formatCanonicalMap(meta, questions, counts, assets.byPage),
    "utf8",
  );

  const readmePath = path.join(CONTENT_DIR, "README.md");
  if (!existsSync(readmePath)) {
    writeFileSync(
      readmePath,
      formatReadme({
        sha256: extract.sha256,
        bytes: extract.bytes,
        counts,
      }),
      "utf8",
    );
    console.log("[audit] 生成 README.md（后续不覆盖）");
  }

  console.log(
    `[audit] 完成：${extract.pageCount} 页 / ${extract.pages.length} 页提取 / ` +
      `印刷行 ${flatPrinted.length} / 手写行 ${flatHand.length} / ` +
      `题首 ${counts.total}（完整 ${counts.complete}，带选项 ${counts.withOptions}，无选项 ${counts.noOptions}）`,
  );
  console.log(
    `[audit] 正文 20xx：带选项 ${counts.body20xx.withOptions} / 红笔候选 ${counts.body20xx.candidates} / 无红笔 ${counts.body20xx.noRed}`,
  );
  console.log(
    `[audit] 导学 20xx：完整 ${counts.guide20xx.complete} / 候选 ${counts.guide20xx.candidates} / 无红笔 ${counts.guide20xx.noRed}；` +
      `pre2000 ${counts.pre2000}；answerSummary ${counts.answerSummary}`,
  );
  if (!args.render) {
    console.log(
      "[audit] --no-render：assets 复用已有文件（请确认 source-pages.json 的像素尺寸与 dpi 一致）",
    );
  }
}

function check(args: Args): void {
  assertFiles();
  const source = readJson<{
    sha256: string;
    bytes: number;
    sourcePageCount: number;
    pageCount: number;
    dpi: number;
  }>(path.join(CONTENT_DIR, "source.json"));
  const sourcePages = readJson<{
    pageCount: number;
    sourcePageCount: number;
    pages: SourcePagesEntry[];
  }>(path.join(CONTENT_DIR, "source-pages.json"));
  const inventory = readJson<InventoryFile>(
    path.join(CONTENT_DIR, "question-inventory.json"),
  );

  const problems: string[] = [];
  if (existsSync(args.pdf)) {
    const digest = sha256(readFileSync(args.pdf));
    if (digest !== source.sha256) {
      problems.push(`源 PDF sha256 漂移：${digest} ≠ ${source.sha256}`);
    }
    if (statSync(args.pdf).size !== source.bytes) {
      problems.push("源 PDF 字节数与 source.json 不一致");
    }
  }
  if (source.sourcePageCount !== SOURCE_PAGE_COUNT) {
    problems.push(
      `source.json sourcePageCount=${source.sourcePageCount} ≠ ${SOURCE_PAGE_COUNT}`,
    );
  }
  if (source.pageCount !== PAGE_COUNT) {
    problems.push(`source.json pageCount=${source.pageCount} ≠ ${PAGE_COUNT}`);
  }
  if (sourcePages.sourcePageCount !== SOURCE_PAGE_COUNT) {
    problems.push("source-pages.json sourcePageCount 与 213 不一致");
  }
  if (sourcePages.pageCount !== PAGE_COUNT) {
    problems.push("source-pages.json pageCount 与 200 不一致");
  }
  if (sourcePages.pages.length !== PAGE_COUNT) {
    problems.push(
      `source-pages.json 记录 ${sourcePages.pages.length} 页 ≠ ${PAGE_COUNT}`,
    );
  }
  const pageNumbers = new Set(sourcePages.pages.map((page) => page.pdfPage));
  for (let page = 1; page <= PAGE_COUNT; page += 1) {
    if (!pageNumbers.has(page)) problems.push(`source-pages.json 缺第 ${page} 页`);
  }
  for (const page of sourcePages.pages) {
    const file = path.join(CONTENT_DIR, page.asset);
    if (!existsSync(file)) {
      problems.push(`第 ${page.pdfPage} 页资产缺失：${page.asset}`);
      continue;
    }
    if (!(page.width > 2000 && page.height > 2800)) {
      problems.push(
        `第 ${page.pdfPage} 页尺寸过小：${page.width}×${page.height}`,
      );
    }
  }
  if (inventory.total !== inventory.questions.length) {
    problems.push("question-inventory.json 的 total 与 questions.length 不一致");
  }

  const expected: Array<[string, number, number]> = [
    ["完整题", inventory.complete, 378],
    ["带选项", inventory.withOptions, 359],
    ["无选项", inventory.noOptions, 19],
    ["answerSummary", inventory.answerSummary, 5],
    ["pre2000", inventory.pre2000, 3],
    ["选项异常", inventory.optionAnomalies, 1],
    ["双标签", inventory.doubleLabels, 2],
    ["多红笔候选（全部）", inventory.multiCandidate, 43],
    ["正文 20xx 带选项", inventory.body20xx.withOptions, 349],
    ["正文 20xx 红笔候选", inventory.body20xx.candidates, 342],
    ["正文 20xx 无红笔", inventory.body20xx.noRed, 7],
    ["正文 20xx 无选项", inventory.body20xx.noOptions, 7],
    ["导学 20xx 完整", inventory.guide20xx.complete, 7],
    ["导学 20xx 候选", inventory.guide20xx.candidates, 6],
    ["导学 20xx 无红笔", inventory.guide20xx.noRed, 1],
  ];
  for (const [label, actual, wanted] of expected) {
    if (actual !== wanted) {
      problems.push(`${label}=${actual} ≠ ${wanted}`);
    }
  }

  const noRedPages = new Set<number>();
  for (const question of inventory.questions) {
    if (
      question.answerSummary ||
      question.pre2000 ||
      question.chapter === 0 ||
      !question.hasOptions ||
      question.candidates.length > 0
    ) {
      continue;
    }
    noRedPages.add(question.startPage);
  }
  const wantedNoRed = [19, 49, 51, 98, 114, 117, 153];
  if (
    noRedPages.size !== wantedNoRed.length ||
    wantedNoRed.some((page) => !noRedPages.has(page))
  ) {
    problems.push(
      `正文无红笔页集合 ${[...noRedPages].sort((a, b) => a - b).join(",")} ≠ ${wantedNoRed.join(",")}`,
    );
  }

  const imageOnly = sourcePages.pages
    .filter((page) => page.imageOnly)
    .map((page) => page.pdfPage);
  if (imageOnly.join(",") !== "77,83") {
    problems.push(`图片页 ${imageOnly.join(",")} ≠ 77,83`);
  }

  if (problems.length > 0) {
    console.error("[check] 失败：");
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `[check] OK：${source.sourcePageCount} 页 / 提取 ${sourcePages.pages.length} / ` +
      `完整题 ${inventory.complete} / 正文 20xx 候选 ${inventory.body20xx.candidates} / ` +
      `无红笔 ${inventory.body20xx.noRed} / pre2000 ${inventory.pre2000} / dpi ${source.dpi}`,
  );
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.check) check(args);
  else buildAll(args);
} catch (error) {
  console.error(
    `[audit] 失败：${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
