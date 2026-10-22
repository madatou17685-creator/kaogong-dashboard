/**
 * 张弓言语十二箭 · 源审计 + canonical 页码表（T10.0 / T10.4）
 *
 * 用法：
 *   npm run tutorial:audit -- --tutorial yanyu        # 复制/审计/渲染 pp.1–7
 *   node --experimental-strip-types scripts/audit-yanyu.ts --check
 *
 * 页码规则（T10.4 人工看图校对）：
 *  - 66 个正文页 1–66 各一条，正文页不重复；
 *  - 章末总结页单独进 summaries（kind=summary），笔记5 p7 / 笔记7 p8
 *    同时是正文 p32 / p46，字段 alsoContentPage 显式标注；
 *  - 无页码的续页 / 误印页进 supplements，attachedTo 指向所属印刷页；
 *  - 5(1)、11(1) 不算正文页，只在 duplicateFiles 记录；
 *  - 页脚 OCR 只做辅助，页码/题干/总结判断一律看图。
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "yanyu");
const SOURCE_DIR = path.join(CONTENT_DIR, "source");
const ASSET_DIR = path.join(CONTENT_DIR, "assets");
const OCR_DIR = path.join(CONTENT_DIR, "ocr");
const TMP_DIR = path.join(CONTENT_DIR, ".tmp");
const SWIFT_TOOL = path.join(ROOT, "scripts", "pdf", "extract-yanyu.swift");
const DEFAULT_SOURCE_DIR = "/Users/faust/Downloads/考公资料/版本一";
const PILOT_PAGES = 7;

const fileOf = (lecture: number): string => `张弓言语“十二箭”笔记${lecture}.pdf`;

interface ChapterPlan {
  chapter: number;
  start: number;
  /** PDF 页码（1-based），顺序即印刷页顺序；不连续表示有续页/误印页 */
  pageIndexes: number[];
}

const CHAPTERS: ChapterPlan[] = [
  { chapter: 1, start: 1, pageIndexes: [1, 2, 3, 4, 5, 6, 7] },
  { chapter: 2, start: 8, pageIndexes: [1, 3, 4, 5, 6, 7] },
  { chapter: 3, start: 14, pageIndexes: [1, 2, 3, 4, 5, 6] },
  { chapter: 4, start: 20, pageIndexes: [1, 2, 3, 4, 5, 6] },
  { chapter: 5, start: 26, pageIndexes: [1, 2, 3, 4, 5, 6, 7] },
  { chapter: 6, start: 33, pageIndexes: [1, 2, 3, 4, 5, 6, 7] },
  { chapter: 7, start: 40, pageIndexes: [1, 3, 4, 5, 6, 7, 8] },
  { chapter: 8, start: 47, pageIndexes: [1, 2, 4, 5] },
  { chapter: 9, start: 51, pageIndexes: [1, 2, 3, 4] },
  { chapter: 10, start: 55, pageIndexes: [1, 2, 3, 4] },
  { chapter: 11, start: 59, pageIndexes: [1, 2, 3, 4] },
  { chapter: 12, start: 63, pageIndexes: [2, 3, 4, 5] },
];

interface SummaryPlan {
  id: string;
  chapter: number;
  file: string;
  pageIndex: number;
  title: string;
  hasExamples: boolean;
  alsoContentPage: number | null;
  displayPageNumber: number;
}

const SUMMARIES: SummaryPlan[] = [
  {
    id: "s03",
    chapter: 3,
    file: fileOf(3),
    pageIndex: 7,
    title: "第 3 箭 · 对策文段总结",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 19,
  },
  {
    id: "s04",
    chapter: 4,
    file: fileOf(4),
    pageIndex: 7,
    title: "第 4 箭 · 转折与因果总结",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 25,
  },
  {
    id: "s05",
    chapter: 5,
    file: fileOf(5),
    pageIndex: 7,
    title: "第 5 箭 · 细节判断与晦涩文段总结",
    hasExamples: true,
    alsoContentPage: 32,
    displayPageNumber: 32,
  },
  {
    id: "s07",
    chapter: 7,
    file: fileOf(7),
    pageIndex: 8,
    title: "第 7 箭 · 语句排序总结",
    hasExamples: true,
    alsoContentPage: 46,
    displayPageNumber: 46,
  },
  {
    id: "s08",
    chapter: 8,
    file: fileOf(8),
    pageIndex: 6,
    title: "第 8 箭 · 逻辑填空思维导图",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 50,
  },
  {
    id: "s09",
    chapter: 9,
    file: fileOf(9),
    pageIndex: 5,
    title: "第 9 箭 · 并列关系总结",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 54,
  },
  {
    id: "s10",
    chapter: 10,
    file: fileOf(10),
    pageIndex: 5,
    title: "第 10 箭 · 逻辑填空知识点总结（省流版）",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 58,
  },
  {
    id: "s11",
    chapter: 11,
    file: fileOf(11),
    pageIndex: 5,
    title: "第 11 箭 · 词语相对性 / 多空总结（省流版）",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 62,
  },
  {
    id: "s12",
    chapter: 12,
    file: fileOf(12),
    pageIndex: 6,
    title: "第 12 箭 · 选项设置总结",
    hasExamples: false,
    alsoContentPage: null,
    displayPageNumber: 66,
  },
];

interface SupplementPlan {
  file: string;
  pageIndex: number;
  attachedTo: number;
  reason: string;
}

const SUPPLEMENTS: SupplementPlan[] = [
  {
    file: fileOf(2),
    pageIndex: 2,
    attachedTo: 8,
    reason: "无页码；例 2.1 后的“思维提升”续页，归入正文 p8",
  },
  {
    file: fileOf(7),
    pageIndex: 2,
    attachedTo: 40,
    reason: "无页码；排序“三步法”续页，归入正文 p40",
  },
  {
    file: fileOf(8),
    pageIndex: 3,
    attachedTo: 48,
    reason: "页脚误印 48；内容为词语辨析（3）（4），归入正文 p48",
  },
  {
    file: fileOf(12),
    pageIndex: 1,
    attachedTo: 63,
    reason: "无页码；第 12 讲标题页 / 选项设置开篇，归入正文 p63",
  },
];

interface SourceFileRecord {
  file: string;
  sha256: string;
  bytes: number;
  pageCount: number;
  canonical: boolean;
  duplicateOf: string | null;
  duplicateKind: "byte" | "near" | null;
  copiedTo: string;
}

interface SwiftAuditPage {
  pageIndex: number;
  label: string;
  widthPt: number;
  heightPt: number;
  pixelWidth: number;
  pixelHeight: number;
  dhash: string;
  thumb: number[];
  text: string;
  bottomText: string;
  bottomLines: Array<{ text: string; x: number; y: number; w: number; h: number }>;
}

interface SwiftAuditResult {
  pdf: string;
  pageCount: number;
  pages: SwiftAuditPage[];
}

interface ContentPage {
  printedPage: number;
  chapter: number;
  file: string;
  pageIndex: number;
  footerPrinted: number | null;
  kind: "content";
  /** 同一 PDF 页同时是总结页时，指向 summary id */
  alsoSummary: string | null;
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
  sha256: string | null;
}

interface SummaryEntry {
  id: string;
  chapter: number;
  title: string;
  file: string;
  pageIndex: number;
  printedPage: number | null;
  kind: "summary";
  hasExamples: boolean;
  alsoContentPage: number | null;
  displayPageNumber: number;
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
}

interface SupplementEntry {
  file: string;
  pageIndex: number;
  attachedTo: number;
  reason: string;
  kind: "supplement";
}

interface SourcePagesJson {
  generatedAt: string;
  canonicalVersion: 2;
  pilotPrintedPages: number[];
  pages: ContentPage[];
  summaries: SummaryEntry[];
  supplements: SupplementEntry[];
}

interface AuditJson {
  generatedAt: string;
  canonicalVersion: 2;
  duplicateFiles: Array<{
    file: string;
    duplicateOf: string;
    sha256: string;
    kind: "byte" | "near";
  }>;
  crossFileOverlaps: Array<{
    printedPage: number;
    pages: Array<{ file: string; pageIndex: number }>;
  }>;
  footerUnreadPages: number[];
  unmappedPages: Array<{ file: string; pageIndex: number }>;
  summaryPages: Array<{
    id: string;
    chapter: number;
    title: string;
    file: string;
    pageIndex: number;
    hasExamples: boolean;
    alsoContentPage: number | null;
  }>;
  supplements: SupplementEntry[];
  files: Array<{ file: string; pageCount: number; sha256: string }>;
  notes: string[];
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}

function readJson<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function writeJson(filePath: string, value: unknown): void {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function parseLecture(file: string): { lecture: number; copy: number } {
  const match = /笔记(\d+)(\((\d+)\))?\.pdf$/u.exec(file);
  if (!match) return { lecture: Number.MAX_SAFE_INTEGER, copy: Number.MAX_SAFE_INTEGER };
  return { lecture: Number(match[1]), copy: match[3] ? Number(match[3]) : 0 };
}

function listSourcePdfs(sourceDir: string): string[] {
  return readdirSync(sourceDir)
    .filter((name) => name.toLowerCase().endsWith(".pdf"))
    .sort((a, b) => {
      const left = parseLecture(a);
      const right = parseLecture(b);
      return left.lecture - right.lecture || left.copy - right.copy || a.localeCompare(b);
    });
}

function runSwiftAudit(pdfPath: string, outPath: string): SwiftAuditResult {
  const result = spawnSync(
    "swift",
    [SWIFT_TOOL, "audit", "--pdf", pdfPath, "--out", outPath],
    { encoding: "utf8", timeout: 900_000 },
  );
  if (result.status !== 0) {
    throw new Error(
      `swift audit failed for ${path.basename(pdfPath)}: ${result.stderr || result.stdout}`,
    );
  }
  const parsed = readJson<SwiftAuditResult>(outPath);
  if (!parsed) throw new Error(`swift audit produced no JSON: ${outPath}`);
  return parsed;
}

function renderPage(
  pdfPath: string,
  pageIndex: number,
  jpgPath: string,
  ocrPath: string,
  quality: number,
): void {
  const result = spawnSync(
    "swift",
    [
      SWIFT_TOOL,
      "render",
      "--pdf",
      pdfPath,
      "--page",
      String(pageIndex),
      "--out",
      jpgPath,
      "--ocr",
      ocrPath,
      "--dpi",
      "250",
      "--quality",
      String(quality),
    ],
    { encoding: "utf8", timeout: 900_000 },
  );
  if (result.status !== 0) {
    throw new Error(
      `swift render failed for ${path.basename(pdfPath)} p${pageIndex}: ${result.stderr}`,
    );
  }
}

/** 只认底部 14% 的独立数字，用于 footerUnreadPages，不参与 canonical 决策 */
function detectPrintedPage(page: SwiftAuditPage): number | null {
  const candidates = page.bottomLines
    .map((line) => ({ text: line.text.trim(), x: line.x, y: line.y }))
    .filter((line) => /^\d{1,2}$/u.test(line.text))
    .map((line) => ({ page: Number(line.text), x: line.x, y: line.y }))
    .filter((line) => line.page >= 1 && line.page <= 99)
    .filter((line) => line.y < 0.14)
    .filter((line) => line.x > 0.2 && line.x < 0.8)
    .sort((a, b) => a.y - b.y || Math.abs(a.x - 0.5) - Math.abs(b.x - 0.5));
  return candidates[0]?.page ?? null;
}

function thumbSimilarity(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  if (length === 0) return 0;
  let difference = 0;
  for (let index = 0; index < length; index += 1) {
    difference += Math.abs((left[index] ?? 0) - (right[index] ?? 0));
  }
  return 1 - difference / (length * 255);
}

function audit(sourceDir: string): void {
  ensureDir(CONTENT_DIR);
  ensureDir(SOURCE_DIR);
  ensureDir(ASSET_DIR);
  ensureDir(OCR_DIR);
  ensureDir(TMP_DIR);

  const previous = readJson<SourcePagesJson>(path.join(CONTENT_DIR, "source-pages.json"));
  const previousPages = new Map(
    (previous?.pages ?? []).map((page) => [`${page.file}#${page.pageIndex}`, page]),
  );
  const previousSummaries = new Map(
    (previous?.summaries ?? []).map((summary) => [summary.id, summary]),
  );

  const pdfs = listSourcePdfs(sourceDir);
  if (pdfs.length !== 14) {
    throw new Error(`expected 14 PDFs in ${sourceDir}, found ${pdfs.length}`);
  }

  const files: SourceFileRecord[] = [];
  const swiftResults = new Map<string, SwiftAuditResult>();
  let totalPages = 0;

  console.log(`[audit] source: ${sourceDir}`);
  for (const file of pdfs) {
    const originalPath = path.join(sourceDir, file);
    const copyPath = path.join(SOURCE_DIR, file);
    const originalSha = sha256File(originalPath);

    if (existsSync(copyPath)) {
      if (sha256File(copyPath) !== originalSha) {
        throw new Error(`content copy differs from source (refusing to overwrite): ${file}`);
      }
    } else {
      copyFileSync(originalPath, copyPath);
    }
    if (sha256File(copyPath) !== originalSha) {
      throw new Error(`copy verification failed: ${file}`);
    }

    const tempAuditPath = path.join(TMP_DIR, `${file}.audit.json`);
    const result = runSwiftAudit(copyPath, tempAuditPath);
    swiftResults.set(file, result);
    totalPages += result.pageCount;
    rmSync(tempAuditPath, { force: true });

    files.push({
      file,
      sha256: originalSha,
      bytes: statSync(originalPath).size,
      pageCount: result.pageCount,
      canonical: true,
      duplicateOf: null,
      duplicateKind: null,
      copiedTo: path.relative(ROOT, copyPath),
    });
    console.log(`[audit] ${file}: ${result.pageCount} pages`);
  }

  // 重复文件：sha256 相同（笔记5(1)）；近重复（笔记11(1)）按页数 + 页脚序列 + 缩略图判定
  const bySha = new Map<string, SourceFileRecord>();
  for (const record of files) {
    const existing = bySha.get(record.sha256);
    if (existing) {
      record.canonical = false;
      record.duplicateOf = existing.file;
      record.duplicateKind = "byte";
    } else {
      bySha.set(record.sha256, record);
    }
  }

  const footerOf = (file: string): Array<number | null> =>
    (swiftResults.get(file)?.pages ?? []).map((page) => detectPrintedPage(page));

  for (const record of files) {
    if (!record.canonical) continue;
    const ownFooter = footerOf(record.file);
    for (const candidate of files) {
      if (!candidate.canonical || candidate.file === record.file) continue;
      if (candidate.pageCount !== record.pageCount) continue;
      const otherFooter = footerOf(candidate.file);
      let matching = 0;
      let conflict = false;
      for (let index = 0; index < ownFooter.length; index += 1) {
        const left = ownFooter[index];
        const right = otherFooter[index];
        if (left === null || right === null) continue;
        if (left !== right) {
          conflict = true;
          break;
        }
        matching += 1;
      }
      if (conflict || matching < 2) continue;
      const ownPages = swiftResults.get(record.file)?.pages ?? [];
      const otherPages = swiftResults.get(candidate.file)?.pages ?? [];
      const average =
        ownPages.reduce((sum, page, index) => {
          const counterpart = otherPages[index];
          return sum + (counterpart ? thumbSimilarity(page.thumb, counterpart.thumb) : 0);
        }, 0) / Math.max(1, ownPages.length);
      if (average >= 0.9) {
        candidate.canonical = false;
        candidate.duplicateOf = record.file;
        candidate.duplicateKind = "near";
      }
    }
  }

  const canonicalFiles = new Set(
    files.filter((file) => file.canonical).map((file) => file.file),
  );
  if (canonicalFiles.size !== 12) {
    throw new Error(`expected 12 canonical PDFs, got ${canonicalFiles.size}`);
  }

  const pageRecord = (file: string, pageIndex: number): SwiftAuditPage => {
    const record = swiftResults.get(file)?.pages.find((page) => page.pageIndex === pageIndex);
    if (!record) throw new Error(`missing PDF page ${file} p${pageIndex}`);
    return record;
  };

  // 66 个正文页：从人工校对的分章 pageIndexes 生成
  const pages: ContentPage[] = [];
  for (const chapter of CHAPTERS) {
    chapter.pageIndexes.forEach((pageIndex, offset) => {
      const printedPage = chapter.start + offset;
      const file = fileOf(chapter.chapter);
      if (!canonicalFiles.has(file)) throw new Error(`canonical file missing: ${file}`);
      const record = pageRecord(file, pageIndex);
      pages.push({
        printedPage,
        chapter: chapter.chapter,
        file,
        pageIndex,
        footerPrinted: detectPrintedPage(record),
        kind: "content",
        alsoSummary: null,
        asset: previousPages.get(`${file}#${pageIndex}`)?.asset ?? null,
        ocr: previousPages.get(`${file}#${pageIndex}`)?.ocr ?? null,
        width: previousPages.get(`${file}#${pageIndex}`)?.width ?? record.pixelWidth,
        height: previousPages.get(`${file}#${pageIndex}`)?.height ?? record.pixelHeight,
        sha256: previousPages.get(`${file}#${pageIndex}`)?.sha256 ?? null,
      });
    });
  }

  pages.sort((a, b) => a.printedPage - b.printedPage);
  if (pages.length !== 66) throw new Error(`content pages ${pages.length} != 66`);
  for (let printedPage = 1; printedPage <= 66; printedPage += 1) {
    const matches = pages.filter((page) => page.printedPage === printedPage);
    if (matches.length !== 1) {
      throw new Error(`printed page ${printedPage} has ${matches.length} canonical rows`);
    }
  }

  const summaries: SummaryEntry[] = SUMMARIES.map((summary) => {
    const record = pageRecord(summary.file, summary.pageIndex);
    return {
      id: summary.id,
      chapter: summary.chapter,
      title: summary.title,
      file: summary.file,
      pageIndex: summary.pageIndex,
      printedPage:
        summary.alsoContentPage ??
        detectPrintedPage(record),
      kind: "summary",
      hasExamples: summary.hasExamples,
      alsoContentPage: summary.alsoContentPage,
      displayPageNumber: summary.displayPageNumber,
      asset: previousSummaries.get(summary.id)?.asset ?? null,
      ocr: previousSummaries.get(summary.id)?.ocr ?? null,
      width: previousSummaries.get(summary.id)?.width ?? record.pixelWidth,
      height: previousSummaries.get(summary.id)?.height ?? record.pixelHeight,
    };
  });

  for (const summary of summaries) {
    if (summary.alsoContentPage !== null) {
      const content = pages.find((page) => page.printedPage === summary.alsoContentPage);
      if (!content) throw new Error(`summary ${summary.id} points to missing content page`);
      content.alsoSummary = summary.id;
    }
  }

  const supplements: SupplementEntry[] = SUPPLEMENTS.map((supplement) => ({
    ...supplement,
    kind: "supplement",
  }));

  // unmapped：canonical PDF 的每一页必须落在 content / summary / supplement
  const mappedKeys = new Set<string>();
  for (const page of pages) mappedKeys.add(`${page.file}#${page.pageIndex}`);
  for (const summary of summaries) mappedKeys.add(`${summary.file}#${summary.pageIndex}`);
  for (const supplement of supplements) mappedKeys.add(`${supplement.file}#${supplement.pageIndex}`);

  const unmappedPages: Array<{ file: string; pageIndex: number }> = [];
  for (const file of canonicalFiles) {
    const count = swiftResults.get(file)?.pageCount ?? 0;
    for (let pageIndex = 1; pageIndex <= count; pageIndex += 1) {
      if (!mappedKeys.has(`${file}#${pageIndex}`)) {
        unmappedPages.push({ file, pageIndex });
      }
    }
  }

  const footerUnreadPages = pages
    .filter((page) => page.footerPrinted === null)
    .map((page) => page.printedPage);

  // 试点 pp.1–7：图 + OCR
  for (let printedPage = 1; printedPage <= PILOT_PAGES; printedPage += 1) {
    const target = pages.find((page) => page.printedPage === printedPage);
    if (!target) throw new Error(`missing pilot page ${printedPage}`);

    const tmpJpg = path.join(TMP_DIR, `p${String(printedPage).padStart(3, "0")}.jpg`);
    const tmpOcr = path.join(TMP_DIR, `p${String(printedPage).padStart(3, "0")}.json`);
    renderPage(
      path.join(SOURCE_DIR, target.file),
      target.pageIndex,
      tmpJpg,
      tmpOcr,
      Number(process.env.YANYU_JPEG_QUALITY ?? 60),
    );
    const assetSha = sha256File(tmpJpg);
    const assetName = `${assetSha}.jpg`;
    const assetPath = path.join(ASSET_DIR, assetName);
    if (!existsSync(assetPath)) copyFileSync(tmpJpg, assetPath);

    const ocrRaw = readJson<{
      page: number;
      width: number;
      height: number;
      lines: unknown[];
      text: string;
    }>(tmpOcr);
    if (!ocrRaw) throw new Error(`missing OCR for printed p${printedPage}`);
    const ocrName = `p${String(printedPage).padStart(3, "0")}.json`;
    writeJson(path.join(OCR_DIR, ocrName), {
      printedPage,
      sourceFile: target.file,
      sourcePageIndex: target.pageIndex,
      dpi: 250,
      width: ocrRaw.width,
      height: ocrRaw.height,
      lines: ocrRaw.lines,
      text: ocrRaw.text,
    });

    target.asset = `assets/${assetName}`;
    target.ocr = `ocr/${ocrName}`;
    target.sha256 = assetSha;
    target.width = ocrRaw.width;
    target.height = ocrRaw.height;
    console.log(
      `[render] p${printedPage} ← ${target.file} p${target.pageIndex} → ${assetName}`,
    );
  }

  const sourceJson = {
    source: "本地 PDF：张弓言语十二箭（用户提供的内部资料，仅个人学习）",
    generatedAt: new Date().toISOString(),
    files,
    totalFiles: files.length,
    totalPages,
  };

  const sourcePages: SourcePagesJson = {
    generatedAt: new Date().toISOString(),
    canonicalVersion: 2,
    pilotPrintedPages: [1, 2, 3, 4, 5, 6, 7],
    pages,
    summaries,
    supplements,
  };

  const auditJson: AuditJson = {
    generatedAt: new Date().toISOString(),
    canonicalVersion: 2,
    duplicateFiles: files
      .filter((file) => file.duplicateOf !== null)
      .map((file) => ({
        file: file.file,
        duplicateOf: file.duplicateOf as string,
        sha256: file.sha256,
        kind: file.duplicateKind ?? "byte",
      })),
    crossFileOverlaps: [],
    footerUnreadPages,
    unmappedPages,
    summaryPages: summaries.map((summary) => ({
      id: summary.id,
      chapter: summary.chapter,
      title: summary.title,
      file: summary.file,
      pageIndex: summary.pageIndex,
      printedPage: summary.printedPage,
      hasExamples: summary.hasExamples,
      alsoContentPage: summary.alsoContentPage,
      displayPageNumber: summary.displayPageNumber,
    })),
    supplements,
    files: files.map((file) => ({
      file: file.file,
      pageCount: file.pageCount,
      sha256: file.sha256,
    })),
    notes: [
      "页码/题干/总结判断一律以图片为准；PDF 内嵌文字层不可信。笔记9 p5 的文字层写“第 4 箭 p20”，图片实际是“并列关系总结”。",
      "5(1) 与 11(1) 不是独立正文页：5(1) 与 5 字节一致；11(1) 与 11 页数/页脚一致且缩略图近似。",
      "笔记5 p7 同时是正文 p32 与总结 s05（带例题）；笔记7 p8 同时是正文 p46 与总结 s07（带例题）。",
      "supplements 是 4 个无页码续页/误印页：笔记2 p2、笔记7 p2、笔记8 p3、笔记12 p1；不计入 66 个正文页。",
      "footerUnreadPages 只表示页脚 OCR 没读到数字，不代表缺页；真实缺口看 unmappedPages（必须为空）。",
    ],
  };

  writeJson(path.join(CONTENT_DIR, "source.json"), sourceJson);
  writeJson(path.join(CONTENT_DIR, "audit.json"), auditJson);
  writeJson(path.join(CONTENT_DIR, "source-pages.json"), sourcePages);
  writeCanonicalMap(pages, summaries, supplements, footerUnreadPages);
  writeReadme(files, totalPages, summaries, supplements);

  rmSync(TMP_DIR, { recursive: true, force: true });

  console.log(
    `[audit] 66 content / ${summaries.length} summaries / ${supplements.length} supplements; footer-unread ${footerUnreadPages.length}; unmapped ${unmappedPages.length}`,
  );
  if (unmappedPages.length > 0) {
    throw new Error(`unmapped pages: ${JSON.stringify(unmappedPages)}`);
  }
}

function writeCanonicalMap(
  pages: ContentPage[],
  summaries: SummaryEntry[],
  supplements: SupplementEntry[],
  footerUnreadPages: number[],
): void {
  const lines = [
    "# 张弓言语十二箭 · canonical 页码表（T10.4）",
    "",
    "> 以图片为准，不以 PDF 内嵌文字层为准。66 个正文页 1–66 各一条；",
    "> 章末总结页单独列出；无页码续页/误印页进 supplements。",
    "",
    "## 正文页 1–66",
    "",
    "| 印刷页 | 文件 | PDF 页 | kind | 有例题 | 备注 |",
    "|---:|---|---:|---|---|---|",
    ...pages.map((page) => {
      const summary = summaries.find((item) => item.id === page.alsoSummary);
      return `| ${page.printedPage} | ${page.file} | ${page.pageIndex} | content | — | ${summary ? `同时是总结 ${summary.id}（${summary.title}）` : ""} |`;
    }),
    "",
    "## 章末总结页",
    "",
    "| id | 印刷页 | 文件 | PDF 页 | 有例题 | 同时是正文页 | 标题 |",
    "|---|---:|---|---:|---|---:|---|",
    ...summaries.map(
      (summary) =>
        `| ${summary.id} | ${summary.printedPage ?? "—"} | ${summary.file} | ${summary.pageIndex} | ${
          summary.hasExamples ? "是" : "否"
        } | ${summary.alsoContentPage ?? "—"} | ${summary.title} |`,
    ),
    "",
    "## supplements（不计入 66 个正文页）",
    "",
    "| 文件 | PDF 页 | 归入印刷页 | 理由 |",
    "|---|---:|---:|---|",
    ...supplements.map(
      (supplement) =>
        `| ${supplement.file} | ${supplement.pageIndex} | ${supplement.attachedTo} | ${supplement.reason} |`,
    ),
    "",
    "## 页脚 OCR 未读到的正文页",
    "",
    footerUnreadPages.length > 0
      ? `footerUnreadPages：${footerUnreadPages.join(", ")}。这些页的页码由分章顺序与图片内容确认，不代表缺页。`
      : "footerUnreadPages：无。",
    "",
    "## 重复文件",
    "",
    "- 笔记5(1) 与 笔记5 字节一致（sha256 相同），不进入 canonical。",
    "- 笔记11(1) 与 笔记11 页数/页脚一致、缩略图近似，不进入 canonical。",
    "",
    "## 反例：PDF 文字层不可信",
    "",
    "笔记9 p5 的 PDF 内嵌文字层写的是“第 4 箭 p20”，但图片实际是“并列关系总结”。",
    "因此页码、题干、总结判断全部以图片为准；OCR 只做搜索层。",
    "",
  ];
  writeFileSync(path.join(CONTENT_DIR, "canonical-map.md"), lines.join("\n"), "utf8");
  writeFileSync(
    path.join(ROOT, "docs", "evidence", "t10", "canonical-map.md"),
    lines.join("\n"),
    "utf8",
  );
}

function writeReadme(
  files: SourceFileRecord[],
  totalPages: number,
  summaries: SummaryEntry[],
  supplements: SupplementEntry[],
): void {
  const lines = [
    "# 张弓言语十二箭 · 本地内容",
    "",
    "> 来源：用户提供的本地 PDF「张弓言语十二箭」笔记 1–12（14 个文件，含 2 个重复副本）。",
    "> 用途：**仅个人本地学习**，不公开、不分发、不商用、不部署公网。",
    "> 版权归原作者 / 上岸村所有；授权或条款变化时删除整个 `content/yanyu/` 目录。",
    "",
    "## 页码规则（重要）",
    "",
    "- **以图片为准，不以 PDF 内嵌文字层为准**。笔记9 p5 的文字层写“第 4 箭 p20”，",
    "  图片实际是“并列关系总结”。",
    "- 66 个正文页 1–66 各一条，见 `canonical-map.md`。",
    "- 5(1)、11(1) 是重复副本，不是独立正文页。",
    "- 无页码续页/误印页见 `canonical-map.md` 的 supplements，不计入 66。",
    "",
    "## 源文件 sha256",
    "",
    "| 文件 | 页数 | 字节 | sha256 | 说明 |",
    "|---|---:|---:|---|---|",
    ...files.map(
      (file) =>
        `| ${file.file} | ${file.pageCount} | ${file.bytes} | \`${file.sha256}\` | ${
          file.duplicateOf ? `与 ${file.duplicateOf} 重复（${file.duplicateKind}）` : "正本"
        } |`,
    ),
    "",
    `合计 ${files.length} 个文件 / ${totalPages} 页；canonical 正文 66 页、总结 ${summaries.length} 页、supplements ${supplements.length} 页。`,
    "",
    "## 目录",
    "",
    "- `source/`：源 PDF 只读副本（不修改原件）",
    "- `source.json`：文件清单 + sha256 + 页数",
    "- `source-pages.json`：66 正文页 + 9 总结页 + 4 supplements",
    "- `audit.json`：重复文件、footerUnreadPages、unmappedPages、总结表",
    "- `canonical-map.md`：人工校对后的页码表",
    "- `assets/{sha256}.jpg`：250dpi 原稿页（试点 pp.1–7）",
    "- `ocr/p00N.json`：Vision OCR 行文本 + bbox（只用于搜索）",
    "- `src/`：作者稿；`pages/`：构建产物",
    "",
    "## 重跑",
    "",
    "```bash",
    "npm run tutorial:audit -- --tutorial yanyu",
    "npm run tutorial:render -- --from 1 --to 66",
    "npm run tutorial:build -- --tutorial yanyu --all",
    "```",
    "",
  ];
  writeFileSync(path.join(CONTENT_DIR, "README.md"), lines.join("\n"), "utf8");
}

function check(): number {
  const failures: string[] = [];
  const sourceDir = process.env.YANYU_SOURCE_DIR ?? DEFAULT_SOURCE_DIR;
  const sourceJson = readJson<{
    files: SourceFileRecord[];
    totalFiles: number;
    totalPages: number;
  }>(path.join(CONTENT_DIR, "source.json"));
  const auditJson = readJson<AuditJson>(path.join(CONTENT_DIR, "audit.json"));
  const sourcePages = readJson<SourcePagesJson>(
    path.join(CONTENT_DIR, "source-pages.json"),
  );

  if (!sourceJson) failures.push("source.json 缺失");
  if (!auditJson) failures.push("audit.json 缺失");
  if (!sourcePages) failures.push("source-pages.json 缺失");
  if (!sourceJson || !auditJson || !sourcePages) {
    return printCheck(failures, []);
  }

  if (sourceJson.totalFiles !== 14) failures.push(`文件数 ${sourceJson.totalFiles} ≠ 14`);
  if (sourceJson.totalPages !== 89) failures.push(`总页数 ${sourceJson.totalPages} ≠ 89`);

  for (const file of sourceJson.files) {
    const originalPath = path.join(sourceDir, file.file);
    const copyPath = path.join(ROOT, file.copiedTo);
    if (!existsSync(originalPath)) {
      failures.push(`原始文件缺失：${file.file}`);
      continue;
    }
    if (!existsSync(copyPath)) {
      failures.push(`副本缺失：${file.copiedTo}`);
      continue;
    }
    if (sha256File(originalPath) !== file.sha256) {
      failures.push(`原始文件 sha256 变化：${file.file}`);
    }
    if (sha256File(copyPath) !== file.sha256) {
      failures.push(`副本 sha256 不符：${file.copiedTo}`);
    }
  }

  if (sourcePages.canonicalVersion !== 2) failures.push("source-pages 不是 canonical v2");
  if (sourcePages.pages.length !== 66) {
    failures.push(`正文页 ${sourcePages.pages.length} ≠ 66`);
  }
  const printed = new Set<number>();
  for (const page of sourcePages.pages) {
    if (page.printedPage < 1 || page.printedPage > 66) {
      failures.push(`正文页越界：${page.printedPage}`);
    }
    if (printed.has(page.printedPage)) {
      failures.push(`正文页重复：${page.printedPage}`);
    }
    printed.add(page.printedPage);
  }
  for (let page = 1; page <= 66; page += 1) {
    if (!printed.has(page)) failures.push(`正文页缺失：${page}`);
  }

  if (sourcePages.summaries.length !== 9) {
    failures.push(`总结页 ${sourcePages.summaries.length} ≠ 9`);
  }
  if (!sourcePages.summaries.some((summary) => summary.hasExamples)) {
    failures.push("总结页没有任何 hasExamples=true");
  }
  for (const summary of sourcePages.summaries) {
    if (summary.alsoContentPage !== null) {
      const content = sourcePages.pages.find(
        (page) => page.printedPage === summary.alsoContentPage,
      );
      if (!content || content.alsoSummary !== summary.id) {
        failures.push(`总结 ${summary.id} 与正文页 ${summary.alsoContentPage} 双向不一致`);
      }
    }
  }

  if (sourcePages.supplements.length !== 4) {
    failures.push(`supplements ${sourcePages.supplements.length} ≠ 4`);
  }
  for (const supplement of sourcePages.supplements) {
    if (!printed.has(supplement.attachedTo)) {
      failures.push(`supplement ${supplement.file} p${supplement.pageIndex} 归入不存在的正文页 ${supplement.attachedTo}`);
    }
  }

  if (auditJson.unmappedPages.length !== 0) {
    failures.push(`unmappedPages ${auditJson.unmappedPages.length} 个（必须为 0）`);
  }
  if (auditJson.duplicateFiles.length !== 2) {
    failures.push(`重复文件 ${auditJson.duplicateFiles.length} ≠ 2`);
  }

  const pilot = sourcePages.pages.filter(
    (page) => page.printedPage >= 1 && page.printedPage <= PILOT_PAGES,
  );
  if (pilot.length !== PILOT_PAGES) failures.push(`试点页 ${pilot.length} ≠ 7`);

  let firstPageText = "";
  for (const page of pilot) {
    if (!page.asset) {
      failures.push(`p${page.printedPage} 缺 asset`);
      continue;
    }
    if (!page.ocr) {
      failures.push(`p${page.printedPage} 缺 OCR`);
      continue;
    }
    if (!existsSync(path.join(CONTENT_DIR, page.asset))) {
      failures.push(`p${page.printedPage} 图片不存在：${page.asset}`);
    }
    const ocr = readJson<{ text: string; width: number; height: number }>(
      path.join(CONTENT_DIR, page.ocr),
    );
    if (!ocr) {
      failures.push(`p${page.printedPage} OCR 无法解析`);
      continue;
    }
    if (ocr.text.trim().length === 0) failures.push(`p${page.printedPage} OCR 为空`);
    if (ocr.width <= 1500 || ocr.height <= 2000) {
      failures.push(`p${page.printedPage} 尺寸 ${ocr.width}×${ocr.height} ≤ 1500×2000`);
    }
    if (page.printedPage === 1) firstPageText = ocr.text;
  }
  if (!firstPageText.includes("中心理解题")) {
    failures.push("p1 OCR 未包含「中心理解题」");
  }

  const lines = [
    `✓ 文件 ${sourceJson.totalFiles} 个 / 页数 ${sourceJson.totalPages}`,
    `✓ 正文页 1–66 各一条（${sourcePages.pages.length}）`,
    `✓ 总结页 ${sourcePages.summaries.length}（hasExamples ${sourcePages.summaries.filter((summary) => summary.hasExamples).length}）`,
    `✓ supplements ${sourcePages.supplements.length}`,
    `✓ unmappedPages ${auditJson.unmappedPages.length}`,
    `✓ 重复文件 ${auditJson.duplicateFiles.length} 个`,
    `✓ footerUnreadPages ${auditJson.footerUnreadPages.length} 页（不代表缺页）`,
    `✓ 试点 pp.1–7 图片 + OCR ${pilot.length}/7`,
    `✓ p1 OCR 含「中心理解题」`,
    `✓ 源文件 sha256 前后一致（只读复制）`,
  ];
  return printCheck(failures, lines);
}

function printCheck(failures: string[], lines: string[]): number {
  if (failures.length > 0) {
    console.error("YAN audit --check 失败：");
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    return 1;
  }
  for (const line of lines) console.log(line);
  console.log("\nYAN audit 校验通过");
  return 0;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    process.exitCode = check();
    return;
  }
  const tutorialIndex = args.indexOf("--tutorial");
  const tutorial = tutorialIndex >= 0 ? args[tutorialIndex + 1] : "yanyu";
  if (tutorial !== "yanyu") {
    console.error(`unknown tutorial: ${tutorial}`);
    process.exitCode = 1;
    return;
  }
  const sourceDir = process.env.YANYU_SOURCE_DIR ?? DEFAULT_SOURCE_DIR;
  audit(sourceDir);
}

main();
