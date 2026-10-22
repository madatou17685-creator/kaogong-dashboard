/**
 * 批量渲染原稿页 + OCR（T10.5）
 *
 * 用法：
 *   npm run tutorial:render -- --from 33 --to 66
 *   npm run tutorial:render -- --from 33 --to 66 --force
 *
 * 只按 source-pages.json 的 canonical 映射渲染，不再推断页码。
 * 正文页写 ocr/pNNN.json；总结页写 ocr/sNN.json，并回写 summaries[].asset/ocr。
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "yanyu");
const SOURCE_DIR = path.join(CONTENT_DIR, "source");
const ASSET_DIR = path.join(CONTENT_DIR, "assets");
const OCR_DIR = path.join(CONTENT_DIR, "ocr");
const TMP_DIR = path.join(CONTENT_DIR, ".tmp-render");
const SWIFT_TOOL = path.join(ROOT, "scripts", "pdf", "extract-yanyu.swift");

interface Renderable {
  file: string;
  pageIndex: number;
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
  sha256?: string | null;
}

interface ContentPage extends Renderable {
  printedPage: number;
}

interface SummaryPage extends Renderable {
  id: string;
  displayPageNumber: number;
}

interface SourcePages {
  pages: ContentPage[];
  summaries?: SummaryPage[];
  [key: string]: unknown;
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function arg(name: string, fallback: number | null): number | null {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = Number(process.argv[index + 1]);
  return Number.isFinite(value) ? value : fallback;
}

const from = arg("--from", 1) ?? 1;
const to = arg("--to", 66) ?? 66;
const force = process.argv.includes("--force");

mkdirSync(ASSET_DIR, { recursive: true });
mkdirSync(OCR_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });

const sourcePath = path.join(CONTENT_DIR, "source-pages.json");
const sourcePages = JSON.parse(readFileSync(sourcePath, "utf8")) as SourcePages;

let rendered = 0;
let skipped = 0;

function renderEntry(entry: Renderable, name: string, label: string): void {
  if (!force && entry.asset && entry.ocr && existsSync(path.join(CONTENT_DIR, entry.asset))) {
    skipped += 1;
    return;
  }

  const tmpJpg = path.join(TMP_DIR, `${name}.jpg`);
  const tmpOcr = path.join(TMP_DIR, `${name}.json`);
  const result = spawnSync(
    "swift",
    [
      SWIFT_TOOL,
      "render",
      "--pdf",
      path.join(SOURCE_DIR, entry.file),
      "--page",
      String(entry.pageIndex),
      "--out",
      tmpJpg,
      "--ocr",
      tmpOcr,
      "--dpi",
      "250",
      "--quality",
      String(process.env.YANYU_JPEG_QUALITY ?? 60),
    ],
    { encoding: "utf8", timeout: 900_000 },
  );
  if (result.status !== 0) {
    throw new Error(`render failed ${label}: ${result.stderr}`);
  }

  const assetSha = sha256File(tmpJpg);
  const assetName = `${assetSha}.jpg`;
  const assetPath = path.join(ASSET_DIR, assetName);
  if (!existsSync(assetPath)) copyFileSync(tmpJpg, assetPath);

  const ocrRaw = JSON.parse(readFileSync(tmpOcr, "utf8")) as {
    width: number;
    height: number;
    lines: unknown[];
    text: string;
  };
  const ocrName = `${name}.json`;
  writeFileSync(
    path.join(OCR_DIR, ocrName),
    `${JSON.stringify(
      {
        printedPage: label,
        sourceFile: entry.file,
        sourcePageIndex: entry.pageIndex,
        dpi: 250,
        width: ocrRaw.width,
        height: ocrRaw.height,
        lines: ocrRaw.lines,
        text: ocrRaw.text,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  entry.asset = `assets/${assetName}`;
  entry.ocr = `ocr/${ocrName}`;
  entry.width = ocrRaw.width;
  entry.height = ocrRaw.height;
  entry.sha256 = assetSha;
  rendered += 1;
  console.log(`[render] ${label} ← ${entry.file} p${entry.pageIndex}`);
}

for (const page of sourcePages.pages) {
  if (page.printedPage < from || page.printedPage > to) continue;
  renderEntry(page, `p${String(page.printedPage).padStart(3, "0")}`, `p${page.printedPage}`);
}

for (const summary of sourcePages.summaries ?? []) {
  if (summary.displayPageNumber < from || summary.displayPageNumber > to) continue;
  renderEntry(summary, summary.id, `summary ${summary.id}`);
}

writeFileSync(sourcePath, `${JSON.stringify(sourcePages, null, 2)}\n`, "utf8");
rmSync(TMP_DIR, { recursive: true, force: true });
console.log(`[render] rendered ${rendered}, skipped ${skipped} (${from}–${to})`);
