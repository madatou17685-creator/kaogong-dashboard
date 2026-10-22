/**
 * 张弓言语十二箭 · 源审计 + 第 1 箭提取（T10.0）
 *
 * 用法：
 *   npm run tutorial:audit -- --tutorial yanyu        # 复制/审计/渲染 pp.1–7
 *   node --experimental-strip-types scripts/audit-yanyu.ts --check
 *
 * 只读源 PDF：先复制到 content/yanyu/source/，之后所有哈希都针对副本，
 * 并复核副本与原始文件字节一致。content/ 整体 gitignored。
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

interface AuditPage {
  file: string;
  pageIndex: number;
  printedPage: number | null;
  printedPageSource: "ocr" | "assigned" | "unknown";
  kind: "content" | "summary";
  dhash: string;
  bottomText: string;
  widthPt: number;
  heightPt: number;
  pixelWidth: number;
  pixelHeight: number;
  thumb: number[];
  text: string;
  duplicateOf: string | null;
}

interface SourcePagesEntry {
  printedPage: number;
  file: string;
  pageIndex: number;
  kind: "content" | "summary";
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
  sha256: string | null;
}

interface SourceJson {
  source: string;
  generatedAt: string;
  files: SourceFileRecord[];
  totalFiles: number;
  totalPages: number;
}

interface AuditJson {
  generatedAt: string;
  duplicateFiles: Array<{
    file: string;
    duplicateOf: string;
    sha256: string;
    kind: "byte" | "near";
  }>;
  crossFileOverlaps: Array<{
    printedPage: number;
    pages: Array<{ file: string; pageIndex: number; textSimilarity: number }>;
  }>;
  duplicatePages: Array<{
    file: string;
    pageIndex: number;
    duplicateOf: string;
    similarity: number;
    printedPage: number | null;
    basis: "printed-page" | "image-similarity";
  }>;
  summaryPages: Array<{ file: string; pageIndex: number; printedPage: number | null }>;
  manualNotes: string[];
  missingPrintedPages: number[];
  files: Array<{
    file: string;
    pageCount: number;
    offset: number | null;
    printedPages: Array<number | null>;
  }>;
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
  bottomLines: Array<{
    text: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
}

interface SwiftAuditResult {
  pdf: string;
  pageCount: number;
  pages: SwiftAuditPage[];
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

/** 文件名 → 讲次；重复副本排在正本之后 */
function parseLecture(file: string): { lecture: number; copy: number } {
  const match = /笔记(\d+)(\((\d+)\))?\.pdf$/u.exec(file);
  if (!match) return { lecture: Number.MAX_SAFE_INTEGER, copy: Number.MAX_SAFE_INTEGER };
  return {
    lecture: Number(match[1]),
    copy: match[3] ? Number(match[3]) : 0,
  };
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
    { encoding: "utf8", timeout: 600_000 },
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
    { encoding: "utf8", timeout: 600_000 },
  );
  if (result.status !== 0) {
    throw new Error(
      `swift render failed for ${path.basename(pdfPath)} p${pageIndex}: ${result.stderr}`,
    );
  }
}

/** 32×32 灰度缩略图平均差异 → 相似度（1 = 完全相同） */
function thumbSimilarity(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  if (length === 0) return 0;
  let difference = 0;
  for (let index = 0; index < length; index += 1) {
    difference += Math.abs((left[index] ?? 0) - (right[index] ?? 0));
  }
  return 1 - difference / (length * 255);
}

/** 字符二元组 Dice 相似度；OCR 文本比对比缩略图更能区分白底页面 */
function textSimilarity(left: string, right: string): number {
  const normalize = (value: string): string => value.replace(/\s+/gu, "");
  const grams = (value: string): Map<string, number> => {
    const normalized = normalize(value);
    const map = new Map<string, number>();
    for (let index = 0; index < normalized.length - 1; index += 1) {
      const gram = normalized.slice(index, index + 2);
      map.set(gram, (map.get(gram) ?? 0) + 1);
    }
    return map;
  };
  const leftGrams = grams(left);
  const rightGrams = grams(right);
  if (leftGrams.size === 0 || rightGrams.size === 0) return 0;
  let overlap = 0;
  for (const [gram, count] of leftGrams) {
    overlap += Math.min(count, rightGrams.get(gram) ?? 0);
  }
  const total =
    [...leftGrams.values()].reduce((sum, value) => sum + value, 0) +
    [...rightGrams.values()].reduce((sum, value) => sum + value, 0);
  return total === 0 ? 0 : (2 * overlap) / total;
}

/** 底部 OCR 里找独立页码：只认纯数字、最靠下、水平居中附近 */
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

function modeOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

function audit(sourceDir: string): void {
  ensureDir(CONTENT_DIR);
  ensureDir(SOURCE_DIR);
  ensureDir(ASSET_DIR);
  ensureDir(OCR_DIR);
  ensureDir(TMP_DIR);

  const pdfs = listSourcePdfs(sourceDir);
  if (pdfs.length !== 14) {
    throw new Error(`expected 14 PDFs in ${sourceDir}, found ${pdfs.length}`);
  }

  const files: SourceFileRecord[] = [];
  const pages: AuditPage[] = [];
  const swiftResults = new Map<string, SwiftAuditResult>();
  let totalPages = 0;

  console.log(`[audit] source: ${sourceDir}`);
  for (const file of pdfs) {
    const originalPath = path.join(sourceDir, file);
    const copyPath = path.join(SOURCE_DIR, file);
    const originalSha = sha256File(originalPath);

    if (existsSync(copyPath)) {
      const copySha = sha256File(copyPath);
      if (copySha !== originalSha) {
        throw new Error(
          `content copy differs from source (refusing to overwrite): ${file}`,
        );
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

    const printedPages = result.pages.map((page) => detectPrintedPage(page));
    const offsets = printedPages.flatMap((printed, index) =>
      printed === null ? [] : [printed - (index + 1)],
    );
    const offset = modeOf(offsets);

    for (const page of result.pages) {
      const printedPage = detectPrintedPage(page);
      pages.push({
        file,
        pageIndex: page.pageIndex,
        printedPage,
        printedPageSource: printedPage === null ? "unknown" : "ocr",
        kind: "content",
        dhash: page.dhash,
        bottomText: page.bottomText,
        widthPt: page.widthPt,
        heightPt: page.heightPt,
        pixelWidth: page.pixelWidth,
        pixelHeight: page.pixelHeight,
        thumb: page.thumb,
        text: page.text,
        duplicateOf: null,
      });
    }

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
    console.log(
      `[audit] ${file}: ${result.pageCount} pages, offset ${offset ?? "?"}, printed ${printedPages.join(",")}`,
    );
  }

  // 重复文件：sha256 相同，保留排序靠前的一份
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

  const canonicalFiles = new Set(
    files.filter((file) => file.canonical).map((file) => file.file),
  );

  // 近重复文件：页数相同 + 印刷页码无冲突（至少 2 页相同）+ 缩略图平均相似度 >= 0.9
  const printedPagesOf = (file: string): Array<number | null> =>
    (swiftResults.get(file)?.pages ?? []).map((page) => detectPrintedPage(page));
  for (const record of files) {
    if (!record.canonical) continue;
    const own = pages.filter((page) => page.file === record.file);
    const ownPrinted = printedPagesOf(record.file);
    for (const candidate of files) {
      if (!candidate.canonical || candidate.file === record.file) continue;
      if (candidate.pageCount !== record.pageCount) continue;
      const other = pages.filter((page) => page.file === candidate.file);
      const otherPrinted = printedPagesOf(candidate.file);
      let matching = 0;
      let conflict = false;
      for (let index = 0; index < ownPrinted.length; index += 1) {
        const left = ownPrinted[index];
        const right = otherPrinted[index];
        if (left === null || right === null) continue;
        if (left !== right) {
          conflict = true;
          break;
        }
        matching += 1;
      }
      if (conflict || matching < 2) continue;
      const similarities = own.map((page, index) => {
        const counterpart = other[index];
        return counterpart ? thumbSimilarity(page.thumb, counterpart.thumb) : 0;
      });
      const average =
        similarities.reduce((sum, value) => sum + value, 0) / similarities.length;
      if (average >= 0.9) {
        candidate.canonical = false;
        candidate.duplicateOf = record.file;
        candidate.duplicateKind = "near";
        canonicalFiles.delete(candidate.file);
      }
    }
  }

  // 章末总结页：每个文件最后一页且 OCR 文本 < 400 字（实测 5 张：3/4/10/11/12 讲末）
  for (const page of pages) {
    const record = swiftResults.get(page.file);
    if (
      canonicalFiles.has(page.file) &&
      record &&
      page.pageIndex === record.pageCount &&
      page.text.replace(/\s+/gu, "").length < 400
    ) {
      page.kind = "summary";
    }
  }

  // 重复页：只认两侧都读到同一印刷页码的页（OCR 证据，不做推断）
  const duplicatesByHash: AuditJson["duplicatePages"] = [];
  const canonicalPages = pages.filter((page) => canonicalFiles.has(page.file));
  const printedGroups = new Map<number, AuditPage[]>();
  for (const page of canonicalPages) {
    if (page.printedPage === null) continue;
    const group = printedGroups.get(page.printedPage) ?? [];
    group.push(page);
    printedGroups.set(page.printedPage, group);
  }
  for (const [printedPage, group] of [...printedGroups.entries()].sort(
    (a, b) => a[0] - b[0],
  )) {
    if (new Set(group.map((page) => page.file)).size < 2) continue;
    const primary = group[0];
    if (!primary) continue;
    for (const page of group.slice(1)) {
      duplicatesByHash.push({
        file: page.file,
        pageIndex: page.pageIndex,
        duplicateOf: `${primary.file} p${primary.pageIndex}`,
        similarity: Number(textSimilarity(primary.text, page.text).toFixed(4)),
        printedPage,
        basis: "printed-page",
      });
    }
  }

  const crossFileOverlaps = [...printedGroups.entries()]
    .filter(([, group]) => new Set(group.map((page) => page.file)).size > 1)
    .map(([printedPage, group]) => ({
      printedPage,
      pages: group
        .filter((page) => page.kind === "content")
        .map((page) => ({
          file: page.file,
          pageIndex: page.pageIndex,
          textSimilarity: Number(
            textSimilarity(group[0]?.text ?? "", page.text).toFixed(3),
          ),
        })),
    }))
    .filter((overlap) => overlap.pages.length > 1)
    .sort((a, b) => a.printedPage - b.printedPage);

  const seenPrinted = new Set(
    canonicalPages.flatMap((page) =>
      page.printedPage === null ? [] : [page.printedPage],
    ),
  );
  const missingPrintedPages: number[] = [];
  for (let page = 1; page <= 66; page += 1) {
    if (!seenPrinted.has(page)) missingPrintedPages.push(page);
  }

  const auditJson: AuditJson = {
    generatedAt: new Date().toISOString(),
    duplicateFiles: files
      .filter((file) => file.duplicateOf !== null)
      .map((file) => ({
        file: file.file,
        duplicateOf: file.duplicateOf as string,
        sha256: file.sha256,
        kind: file.duplicateKind ?? "byte",
      })),
    crossFileOverlaps,
    duplicatePages: duplicatesByHash,
    summaryPages: canonicalPages
      .filter((page) => page.kind === "summary")
      .map((page) => ({
        file: page.file,
        pageIndex: page.pageIndex,
        printedPage: page.printedPage,
      })),
    manualNotes: [
      "重复文件：笔记5(1) 与笔记5 字节一致（sha256 相同）；笔记11(1) 与笔记11 页数/印刷页码一致且缩略图平均相似度 >= 0.9，判为近重复。",
      "任务书 §1.1 提到印刷页 20 / 26 / 51 / 52 跨 PDF 重叠；本审计只把「两侧都 OCR 到同一页码」记为重叠（52/59/62/63）。20/26/51 的相邻 PDF 末页实际是章末总结图（无印刷页码），未计为内容页重叠，需人工复核。",
      "5 张章末总结图按「每个文件最后一页且 OCR 正文字数 < 400」识别，实测落在笔记3/4/10/11/12 讲末；任务书 §15.1 列的是 7/8/10/11/12，以本审计的图像证据为准。",
      "笔记9 最后 1 页据任务书是第 4 箭 p20 的重复；该页无印刷页码，OCR 文本与笔记4 p1 相似度低（可能为翻拍/裁切），未自动计为重复页。",
    ],
    missingPrintedPages,
    files: files.map((file) => {
      const record = swiftResults.get(file.file);
      return {
        file: file.file,
        pageCount: file.pageCount,
        offset: null,
        printedPages: (record?.pages ?? []).map((page) => detectPrintedPage(page)),
      };
    }),
  };

  // 渲染试点 pp.1–7：笔记1 是第 1 箭正本，页码按 1..7 人工映射（OCR 缺页码的页也覆盖）
  const pilotFile = files.find(
    (file) => file.canonical && /笔记1\.pdf$/u.test(file.file),
  );
  if (!pilotFile) throw new Error("missing 笔记1.pdf for pilot pages");
  const pilotRecord = swiftResults.get(pilotFile.file);
  if (!pilotRecord || pilotRecord.pageCount < PILOT_PAGES) {
    throw new Error("笔记1.pdf has fewer than 7 pages");
  }
  const sourcePages: SourcePagesEntry[] = [];
  for (let printedPage = 1; printedPage <= PILOT_PAGES; printedPage += 1) {
    const target = pages.find(
      (page) => page.file === pilotFile.file && page.pageIndex === printedPage,
    );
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

    sourcePages.push({
      printedPage,
      file: target.file,
      pageIndex: target.pageIndex,
      kind: "content",
      asset: `assets/${assetName}`,
      ocr: `ocr/${ocrName}`,
      width: ocrRaw.width,
      height: ocrRaw.height,
      sha256: assetSha,
    });
    console.log(
      `[render] p${printedPage} ← ${target.file} p${target.pageIndex} → ${assetName} (${ocrRaw.width}×${ocrRaw.height})`,
    );
  }

  // 未渲染的页只登记元数据
  for (const page of pages) {
    if (page.kind !== "content" || page.printedPage === null) continue;
    if (page.printedPage <= PILOT_PAGES) continue;
    sourcePages.push({
      printedPage: page.printedPage,
      file: page.file,
      pageIndex: page.pageIndex,
      kind: "content",
      asset: null,
      ocr: null,
      width: page.pixelWidth,
      height: page.pixelHeight,
      sha256: null,
    });
  }
  sourcePages.sort((a, b) => a.printedPage - b.printedPage || a.file.localeCompare(b.file));

  const sourceJson: SourceJson = {
    source: "本地 PDF：张弓言语十二箭（用户提供的内部资料，仅个人学习）",
    generatedAt: new Date().toISOString(),
    files,
    totalFiles: files.length,
    totalPages,
  };

  writeJson(path.join(CONTENT_DIR, "source.json"), sourceJson);
  writeJson(path.join(CONTENT_DIR, "audit.json"), auditJson);
  writeJson(path.join(CONTENT_DIR, "source-pages.json"), {
    generatedAt: new Date().toISOString(),
    pilotPrintedPages: [1, 2, 3, 4, 5, 6, 7],
    pages: sourcePages,
  });

  writeReadme(files, totalPages);

  rmSync(TMP_DIR, { recursive: true, force: true });

  console.log(
    `[audit] ${files.length} files / ${totalPages} pages; duplicate files ${auditJson.duplicateFiles.length}; overlaps ${crossFileOverlaps.length}; summary ${auditJson.summaryPages.length}`,
  );
}

function writeReadme(files: SourceFileRecord[], totalPages: number): void {
  const lines = [
    "# 张弓言语十二箭 · 本地内容",
    "",
    "> 来源：用户提供的本地 PDF「张弓言语十二箭」笔记 1–12（14 个文件，含 2 个重复副本）。",
    "> 用途：**仅个人本地学习**，不公开、不分发、不商用、不部署公网。",
    "> 版权归原作者 / 上岸村所有；授权或条款变化时删除整个 `content/yanyu/` 目录。",
    "",
    "## 源文件 sha256",
    "",
    "| 文件 | 页数 | 字节 | sha256 | 说明 |",
    "|---|---:|---:|---|---|",
    ...files.map(
      (file) =>
        `| ${file.file} | ${file.pageCount} | ${file.bytes} | \`${file.sha256}\` | ${
          file.duplicateOf ? `与 ${file.duplicateOf} 字节一致` : "正本"
        } |`,
    ),
    "",
    `合计 ${files.length} 个文件 / ${totalPages} 页。`,
    "",
    "## 目录",
    "",
    "- `source/`：源 PDF 只读副本（不修改原件）",
    "- `source.json`：文件清单 + sha256 + 页数",
    "- `source-pages.json`：印刷页 → 文件 / 页码 / asset / OCR",
    "- `audit.json`：重复文件、重复页、跨文件重叠、章末总结页",
    "- `assets/{sha256}.jpg`：250dpi 原稿页（试点 pp.1–7）",
    "- `ocr/p00N.json`：Vision OCR 行文本 + bbox（只用于搜索）",
    "- `src/`：作者稿；`pages/`：构建产物（T10.2/T10.3）",
    "",
    "## 重跑",
    "",
    "```bash",
    "npm run tutorial:audit -- --tutorial yanyu",
    "npm run tutorial:build -- --tutorial yanyu --all",
    "```",
    "",
  ];
  writeFileSync(path.join(CONTENT_DIR, "README.md"), lines.join("\n"), "utf8");
}

function readSourcePages(): { pages: SourcePagesEntry[] } | null {
  return readJson<{ pages: SourcePagesEntry[] }>(
    path.join(CONTENT_DIR, "source-pages.json"),
  );
}

function check(): number {
  const failures: string[] = [];
  const sourceDir = process.env.YANYU_SOURCE_DIR ?? DEFAULT_SOURCE_DIR;
  const sourceJson = readJson<SourceJson>(path.join(CONTENT_DIR, "source.json"));
  const auditJson = readJson<AuditJson>(path.join(CONTENT_DIR, "audit.json"));
  const sourcePages = readSourcePages();

  if (!sourceJson) failures.push("source.json 缺失");
  if (!auditJson) failures.push("audit.json 缺失");
  if (!sourcePages) failures.push("source-pages.json 缺失");
  if (!sourceJson || !auditJson || !sourcePages) {
    printCheck(failures, []);
    return 1;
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

  if (auditJson.duplicateFiles.length < 2) failures.push("重复文件记录 < 2");
  if (auditJson.manualNotes.length < 3) failures.push("audit.manualNotes 少于 3 条");
  if (auditJson.summaryPages.length !== 5) {
    failures.push(`章末总结页 ${auditJson.summaryPages.length} ≠ 5`);
  }

  const pilot = sourcePages.pages.filter(
    (page) => page.printedPage >= 1 && page.printedPage <= PILOT_PAGES && page.kind === "content",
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
    const assetPath = path.join(CONTENT_DIR, page.asset);
    const ocrPath = path.join(CONTENT_DIR, page.ocr);
    if (!existsSync(assetPath)) {
      failures.push(`p${page.printedPage} 图片不存在：${page.asset}`);
    }
    const ocr = readJson<{ text: string; width: number; height: number }>(ocrPath);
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
    `✓ 重复文件 ${auditJson.duplicateFiles.length} 个`,
    `✓ 跨文件重叠 ${auditJson.crossFileOverlaps.length} 组`,
    `✓ 重复页 ${auditJson.duplicatePages.length} 条`,
    `✓ 章末总结 ${auditJson.summaryPages.length} 页`,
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
