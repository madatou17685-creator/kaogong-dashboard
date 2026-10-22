/**
 * 批量渲染原稿页 + OCR（T10.5）
 *
 * 用法：
 *   node --experimental-strip-types scripts/render-yanyu.ts --from 8 --to 32
 *   node --experimental-strip-types scripts/render-yanyu.ts --from 8 --to 32 --force
 *
 * 只按 source-pages.json 的 canonical 映射渲染，不再推断页码。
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

interface ContentPage {
  printedPage: number;
  file: string;
  pageIndex: number;
  asset: string | null;
  ocr: string | null;
  width: number;
  height: number;
  sha256: string | null;
}

interface SourcePages {
  pages: ContentPage[];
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
for (const page of sourcePages.pages) {
  if (page.printedPage < from || page.printedPage > to) continue;
  if (!force && page.asset && page.ocr && existsSync(path.join(CONTENT_DIR, page.asset))) {
    skipped += 1;
    continue;
  }

  const tmpJpg = path.join(TMP_DIR, `p${String(page.printedPage).padStart(3, "0")}.jpg`);
  const tmpOcr = path.join(TMP_DIR, `p${String(page.printedPage).padStart(3, "0")}.json`);
  const result = spawnSync(
    "swift",
    [
      SWIFT_TOOL,
      "render",
      "--pdf",
      path.join(SOURCE_DIR, page.file),
      "--page",
      String(page.pageIndex),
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
    throw new Error(`render failed p${page.printedPage}: ${result.stderr}`);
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
  const ocrName = `p${String(page.printedPage).padStart(3, "0")}.json`;
  writeFileSync(
    path.join(OCR_DIR, ocrName),
    `${JSON.stringify(
      {
        printedPage: page.printedPage,
        sourceFile: page.file,
        sourcePageIndex: page.pageIndex,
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

  page.asset = `assets/${assetName}`;
  page.ocr = `ocr/${ocrName}`;
  page.width = ocrRaw.width;
  page.height = ocrRaw.height;
  page.sha256 = assetSha;
  rendered += 1;
  console.log(`[render] p${page.printedPage} ← ${page.file} p${page.pageIndex}`);
}

writeFileSync(sourcePath, `${JSON.stringify(sourcePages, null, 2)}\n`, "utf8");
rmSync(TMP_DIR, { recursive: true, force: true });
console.log(`[render] rendered ${rendered}, skipped ${skipped} (${from}–${to})`);
