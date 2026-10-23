#!/usr/bin/env node
/**
 * 薛睿判断推理 · 形式逻辑合集版 · 源审计与内容提取（作者工具）
 *
 * 用法：
 *   npm run tutorial:audit -- --tutorial xingshi
 *   npm run tutorial:audit:xingshi -- --check
 *   npm run tutorial:audit:xingshi -- --pdf "/path/to/源.pdf" --force --no-render
 *
 * 产出（content/xingshi/，除 src/ 外全部 gitignored）：
 *   source/…pdf              源只读副本
 *   source.json              sha256 / 字节 / 页数 / 分册 / 章节
 *   source-pages.json        每页：PDF 页、页脚页码、分册、章、节、asset、像素
 *   lines.json               摊平后的印刷行 + 手写行（含 bbox / 颜色 / 字体）
 *   highlights.json          荧光笔笔迹（供答案定位与复核）
 *   ocr/pNNN.json            逐页文字（搜索/无障碍用）
 *   assets/{sha256}.jpg      250dpi 原稿页（按内容哈希去重）
 *   question-inventory.json  题面切分结果（题干/选项/荧光笔候选/重复题）
 *   question-inventory.md    人工核对用清单
 *   canonical-map.md         章节 → PDF 页 → 页脚页码 → 题数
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
  buildChapterRanges,
  buildPageMeta,
  detectHeadings,
  flattenHandLines,
  flattenPrintedLines,
  matchHighlights,
  parseQuestions,
  summarizeMarks,
} from "./lib/xingshi-inventory.ts";
import type {
  ExtractedPage,
  InventoryQuestion,
} from "./lib/xingshi-inventory.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "xingshi");
const TMP_DIR = path.join(CONTENT_DIR, ".tmp");
const ASSET_DIR = path.join(CONTENT_DIR, "assets");
const OCR_DIR = path.join(CONTENT_DIR, "ocr");
const SOURCE_DIR = path.join(CONTENT_DIR, "source");
const PY_TOOL = path.join(ROOT, "scripts", "pdf", "extract-xingshi.py");
const DEFAULT_PDF =
  "/Users/faust/Downloads/考公资料/薛睿判断推理 － 形式逻辑合集版.pdf";

interface ExtractPayload {
  pdf: string;
  pageCount: number;
  sha256: string;
  bytes: number;
  dpi: number;
  quality: number;
  pages: ExtractedPage[];
}

interface Args {
  pdf: string;
  check: boolean;
  force: boolean;
  render: boolean;
  dpi: number;
  quality: number;
}

interface SourcePagesEntry {
  pdfPage: number;
  printedPage: number | null;
  part: number;
  chapter: number | null;
  section: string | null;
  asset: string;
  width: number;
  height: number;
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
      if (value !== "xingshi") throw new Error(`未知教程：${value}`);
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run tutorial:audit -- --tutorial xingshi [--check] [--force] [--no-render]",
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
  if (!existsSync(target) || force) {
    copyFileSync(pdf, target);
    console.log(`[audit] 复制源 PDF → ${path.relative(ROOT, target)}`);
  }
  return target;
}

/**
 * 渲染页 → assets/{sha256}.jpg（内容哈希去重）
 * PyMuPDF 输出的文件名是 pNNN.jpg。
 */
function installAssets(dpi: number, render: boolean): Map<number, string> {
  const renderDir = path.join(TMP_DIR, "pages");
  const byPage = new Map<number, string>();
  if (!render) {
    const previous = path.join(CONTENT_DIR, "source-pages.json");
    if (!existsSync(previous)) {
      throw new Error("--no-render 需要已有 source-pages.json 复用 assets");
    }
    const stored = readJson<{ pages: SourcePagesEntry[] }>(previous);
    for (const page of stored.pages) byPage.set(page.pdfPage, page.asset);
    return byPage;
  }
  if (!existsSync(renderDir)) {
    throw new Error("提取没有产出 .tmp/pages，检查 python3 是否带 --render-dir 运行");
  }
  mkdirSync(ASSET_DIR, { recursive: true });

  const names = readdirSync(renderDir)
    .filter((name) => /^p\d{3}\.jpg$/u.test(name))
    .sort();
  const known = new Map<string, string>();

  for (const name of names) {
    const page = Number(name.slice(1, 4));
    const file = path.join(renderDir, name);
    const digest = sha256(readFileSync(file));
    const assetName = `${digest}.jpg`;
    const target = path.join(ASSET_DIR, assetName);
    if (!existsSync(target)) renameSync(file, target);
    else rmSync(file, { force: true });
    known.set(assetName, assetName);
    byPage.set(page, `assets/${assetName}`);
  }
  console.log(
    `[audit] assets：${byPage.size} 页 / ${known.size} 个唯一文件 / dpi ${dpi}`,
  );
  return byPage;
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

function formatInventory(questions: readonly InventoryQuestion[]): string {
  const rows = questions.map((question) => {
    const pages =
      question.startPage === question.endPage
        ? `p${question.startPage}`
        : `pp.${question.startPage}–${question.endPage}`;
    const options = question.hasOptions
      ? question.options.map((option) => option.key).join("")
      : "—";
    const mark = summarizeMarks(question);
    const flags = [
      question.duplicateOf ? `重复→${question.duplicateOf}` : "",
      question.hasOptions ? "" : "无选项",
    ]
      .filter(Boolean)
      .join("；");
    return `| ${question.id} | ${pages} | ${question.kind} | ${question.label} | ${options} | ${mark} | ${question.preview} | ${flags} |`;
  });

  return [
    "# 形式逻辑 · 题面清点（自动生成，勿手改）",
    "",
    "> 来源：`scripts/audit-xingshi.ts`。候选列是荧光笔命中的选项，仍需对照原稿与逻辑复核；",
    "> `answerVerified` 只在作者稿里写。",
    "",
    `共 ${questions.length} 道；带选项 ${questions.filter((q) => q.hasOptions).length} 道；` +
      `荧光笔候选 ${questions.filter((q) => q.candidates.length > 0).length} 道；` +
      `重复 ${questions.filter((q) => q.duplicateOf).length} 道。`,
    "",
    "| id | 页码 | 类型 | 标签 | 选项 | 荧光笔候选 | 题干开头 | 备注 |",
    "|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}

function formatCanonicalMap(
  pages: readonly ExtractedPage[],
  meta: ReturnType<typeof buildPageMeta>,
  ranges: ReturnType<typeof buildChapterRanges>,
): string {
  const lines: string[] = [
    "# 形式逻辑合集版 · 页码与章节事实表（自动生成）",
    "",
    "> 页码规则：**以 PDF 顺序页为准**。本册是三个分册合并，页脚页码各自重排：",
  ];
  const parts = new Map<
    number,
    { start: number; end: number; printedFirst: number | null; printedLast: number | null }
  >();
  for (const entry of meta) {
    const current = parts.get(entry.part);
    if (!current) {
      parts.set(entry.part, {
        start: entry.pdfPage,
        end: entry.pdfPage,
        printedFirst: entry.printedPage,
        printedLast: entry.printedPage,
      });
    } else {
      current.end = entry.pdfPage;
      if (entry.printedPage !== null) current.printedLast = entry.printedPage;
    }
  }
  for (const [part, info] of [...parts.entries()].sort((a, b) => a[0] - b[0])) {
    const first = info.printedFirst ?? "?";
    const last = info.printedLast ?? "?";
    lines.push(
      `- 第 ${part} 册：PDF pp.${info.start}–${info.end}，页脚 ${first}–${last}`,
    );
  }
  lines.push("", "## 章节 → 页面", "");
  lines.push("| 章 | 标题 | PDF 页 | 做题数 | 小节 |");
  lines.push("|---|---|---|---:|---|");
  for (const range of ranges) {
    const sections =
      range.sections.length > 0
        ? range.sections
            .map(
              (section) =>
                `${section.section} ${section.title}（p${section.pages.join("/p")}）`,
            )
            .join("；")
        : "—";
    lines.push(
      `| 第 ${range.chapter} 章 | ${range.title} | pp.${range.startPage}–${range.endPage} | ${range.questionCount} | ${sections} |`,
    );
  }
  lines.push("", "## 逐页", "");
  lines.push("| PDF 页 | 页脚 | 册 | 章 | 节 | 荧光笔 |");
  lines.push("|---:|---:|---:|---:|---|---:|");
  const highlightByPage = new Map(
    pages.map((page) => [page.pdfPage, page.highlights.length]),
  );
  for (const entry of meta) {
    lines.push(
      `| ${entry.pdfPage} | ${entry.printedPage ?? "—"} | ${entry.part} | ${entry.chapter ?? "—"} | ${entry.section ?? "—"} | ${highlightByPage.get(entry.pdfPage) ?? 0} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function formatReadme(payload: { sha256: string; bytes: number }): string {
  return [
    "# 形式逻辑（薛睿）· 本地内容",
    "",
    "> 来源：`薛睿判断推理 － 形式逻辑合集版.pdf`（BOOX 导出，80 页）。",
    "> 用途：**仅个人本地学习**，不公开、不分发、不商用；版权归原作者 / 机构所有。",
    "> 本目录除 `src/`（作者稿）外全部 gitignored。",
    "",
    "## 源文件",
    "",
    `- 文件：\`薛睿判断推理 － 形式逻辑合集版.pdf\``,
    `- 页数：80（三个分册合并；页脚页码各自重排）`,
    `- 字节：${payload.bytes}`,
    `- sha256：\`${payload.sha256}\``,
    "",
    "## 内容范围",
    "",
    "- 本册含**第 2–8 章**正文（第 1 章「形式逻辑基础知识」只在目录页出现，原稿未含）。",
    "- 章节与页码事实表见 `canonical-map.md`；题面清点见 `question-inventory.md`。",
    "",
    "## 页码规则（重要）",
    "",
    "- **一律以 PDF 顺序页 1–80 为准**；页脚数字只在 `sourceLabel` 里标注。",
    "- 印刷页脚重排：pp.1–28 印 1–28；pp.29–43 印 1–15；pp.44–80 印 1–37。",
    "- `pages[].pdfPage` 是 1 基 PDF 页；`source-pages.json` 是唯一映射表。",
    "",
    "## 目录",
    "",
    "- `source/` 源 PDF 只读副本",
    "- `source.json` / `source-pages.json` 文件清单与逐页元信息",
    "- `canonical-map.md` 章节 / 页码 / 页脚对照",
    "- `question-inventory.json|md` 题面切分与荧光笔候选",
    "- `lines.json` / `highlights.json` 印刷行、手写行、荧光笔笔迹",
    "- `ocr/pNNN.json` 逐页文字（只用于搜索/无障碍）",
    "- `assets/{sha256}.jpg` 250dpi 原稿页",
    "- `src/` 作者稿（进 git）；`pages/`、`outline.json`、`manifest.json` 构建产物",
    "",
    "## 重跑",
    "",
    "```bash",
    "npm run tutorial:audit -- --tutorial xingshi            # 提取 + 渲染 + 题单",
    "npm run tutorial:audit:xingshi -- --check               # 只校验是否漂移",
    "npm run tutorial:build -- --tutorial xingshi --all      # 作者稿 → pages/outline/manifest",
    "npm run tutorial:verify -- --tutorial xingshi",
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

  const assets = installAssets(args.dpi, args.render);
  const headings = detectHeadings(extract.pages);
  const meta = buildPageMeta(extract.pages, headings);
  const flatPrinted = flattenPrintedLines(extract.pages);
  const flatHand = flattenHandLines(extract.pages);
  const parsed = parseQuestions(flatPrinted);
  const questions = matchHighlights(parsed, extract.pages);
  const ranges = buildChapterRanges(extract.pages, questions, headings);

  const pages: SourcePagesEntry[] = meta.map((entry) => {
    const extraction = extract.pages.find(
      (page) => page.pdfPage === entry.pdfPage,
    );
    const asset = assets.get(entry.pdfPage);
    if (!asset) {
      throw new Error(
        `缺少第 ${entry.pdfPage} 页的 JPEG；检查 python3 渲染（--no-render 时需已有 assets）`,
      );
    }
    return {
      pdfPage: entry.pdfPage,
      printedPage: entry.printedPage,
      part: entry.part,
      chapter: entry.chapter,
      section: entry.section,
      asset,
      width: Math.round(((extraction?.widthPt ?? 0) * args.dpi) / 72),
      height: Math.round(((extraction?.heightPt ?? 0) * args.dpi) / 72),
    };
  });

  writeOcr(extract.pages);
  writeJson(path.join(CONTENT_DIR, "source.json"), {
    source: "本地 PDF：薛睿判断推理 － 形式逻辑合集版（仅个人学习）",
    pdf: path.basename(args.pdf),
    sha256: extract.sha256,
    bytes: extract.bytes,
    pageCount: extract.pageCount,
    dpi: args.dpi,
    quality: args.quality,
    parts: [...new Set(meta.map((entry) => entry.part))].length,
    chapters: ranges.map((range) => ({
      chapter: range.chapter,
      title: range.title,
      startPage: range.startPage,
      endPage: range.endPage,
      questionCount: range.questionCount,
    })),
    generatedAt: new Date().toISOString(),
  });
  writeJson(path.join(CONTENT_DIR, "source-pages.json"), {
    pdf: path.basename(args.pdf),
    pageCount: extract.pageCount,
    pages,
  });
  writeJson(path.join(CONTENT_DIR, "lines.json"), {
    printed: flatPrinted.map((line) => ({
      pdfPage: line.pdfPage,
      text: line.text,
      bbox: line.bbox,
      size: line.size,
    })),
    hand: flatHand.map((line) => ({
      pdfPage: line.pdfPage,
      text: line.text,
      bbox: line.bbox,
      color: line.color,
    })),
  });
  writeJson(path.join(CONTENT_DIR, "highlights.json"), {
    highlights: extract.pages.flatMap((page) =>
      page.highlights.map((highlight) => ({
        pdfPage: page.pdfPage,
        ...highlight,
      })),
    ),
  });
  writeJson(path.join(CONTENT_DIR, "question-inventory.json"), {
    generatedAt: new Date().toISOString(),
    total: questions.length,
    withOptions: questions.filter((question) => question.hasOptions).length,
    withCandidates: questions.filter(
      (question) => question.candidates.length > 0,
    ).length,
    duplicates: questions.filter((question) => question.duplicateOf).length,
    questions,
  });
  writeFileSync(
    path.join(CONTENT_DIR, "question-inventory.md"),
    formatInventory(questions),
    "utf8",
  );
  writeFileSync(
    path.join(CONTENT_DIR, "canonical-map.md"),
    formatCanonicalMap(extract.pages, meta, ranges),
    "utf8",
  );

  const readmePath = path.join(CONTENT_DIR, "README.md");
  if (!existsSync(readmePath)) {
    writeFileSync(
      readmePath,
      formatReadme({ sha256: extract.sha256, bytes: extract.bytes }),
      "utf8",
    );
    console.log("[audit] 生成 README.md（后续不覆盖）");
  }

  console.log(
    `[audit] 完成：${extract.pageCount} 页 / ${extract.pages.length} 页提取 / ` +
      `印刷行 ${flatPrinted.length} / 手写行 ${flatHand.length} / ` +
      `题 ${questions.length}（带选项 ${questions.filter((q) => q.hasOptions).length}，` +
      `荧光笔候选 ${questions.filter((q) => q.candidates.length > 0).length}）`,
  );
  for (const range of ranges) {
    console.log(
      `[audit] 第 ${range.chapter} 章 pp.${range.startPage}–${range.endPage}：${range.title} / 题 ${range.questionCount}`,
    );
  }
  if (!args.render) {
    console.log("[audit] --no-render：assets 复用已有文件（请确认 source-pages.json 的 pixel 尺寸与 dpi 一致）");
  }
}

function check(args: Args): void {
  assertFiles();
  const source = readJson<{
    sha256: string;
    bytes: number;
    pageCount: number;
    dpi: number;
  }>(path.join(CONTENT_DIR, "source.json"));
  const sourcePages = readJson<{
    pageCount: number;
    pages: SourcePagesEntry[];
  }>(path.join(CONTENT_DIR, "source-pages.json"));
  const inventory = readJson<{
    total: number;
    withOptions: number;
    questions: InventoryQuestion[];
  }>(path.join(CONTENT_DIR, "question-inventory.json"));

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
  if (sourcePages.pageCount !== source.pageCount) {
    problems.push("source-pages.json 页数与 source.json 不一致");
  }
  if (sourcePages.pages.length !== source.pageCount) {
    problems.push(
      `source-pages.json 记录 ${sourcePages.pages.length} 页 ≠ ${source.pageCount}`,
    );
  }
  for (const page of sourcePages.pages) {
    const file = path.join(CONTENT_DIR, page.asset);
    if (!existsSync(file)) {
      problems.push(`第 ${page.pdfPage} 页资产缺失：${page.asset}`);
    }
  }
  const missingPrinted = sourcePages.pages.filter(
    (page) => page.printedPage === null,
  );
  if (missingPrinted.length > 0) {
    problems.push(
      `页脚页码缺失：${missingPrinted.map((page) => page.pdfPage).join(",")}`,
    );
  }
  if (inventory.total !== inventory.questions.length) {
    problems.push("question-inventory.json 的 total 与 questions.length 不一致");
  }
  const duplicates = inventory.questions.filter(
    (question) => question.duplicateOf,
  );
  if (duplicates.length > 0) {
    console.log(
      `[check] 重复题 ${duplicates.length} 道：${duplicates
        .map((question) => `${question.id}→${question.duplicateOf}`)
        .join(" ")}`,
    );
  }
  if (problems.length > 0) {
    console.error("[check] 失败：");
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `[check] OK：${source.pageCount} 页 / 资产 ${sourcePages.pages.length} / ` +
      `题 ${inventory.total}（带选项 ${inventory.withOptions}）/ dpi ${source.dpi}`,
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
