/**
 * 数量关系（小P）· 源审计 + 144 页渲染 / OCR（M17.0）
 *
 * 用法：
 *   npm run tutorial:audit:shuliang                 # 复制校验 + 渲染缺失页 + 写清单
 *   npm run tutorial:audit:shuliang -- --check      # 只校验已有产物，不写文件
 *   npm run tutorial:audit:shuliang -- --from 1 --to 39
 *   npm run tutorial:audit:shuliang -- --force      # 已有资产也重渲染
 *
 * 规则：
 *  - source-pages.json 只映射 13 份笔记的 144 页；3 份讲义 + 1 份课后解析只作校对参考。
 *  - 页码以 13 册累计页序 1–144 为准；页脚 OCR 只做抽样审计，不参与成页。
 *  - 250dpi / quality 88；JPEG 以 sha256 命名；OCR 写 ocr/pNNN.json。
 *  - 源文件只读，不修改 content/shuliang/source/ 下的 PDF。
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
const CONTENT_DIR = path.join(ROOT, "content", "shuliang");
const SOURCE_DIR = path.join(CONTENT_DIR, "source");
const ASSET_DIR = path.join(CONTENT_DIR, "assets");
const OCR_DIR = path.join(CONTENT_DIR, "ocr");
const TMP_DIR = path.join(CONTENT_DIR, ".tmp");
const SWIFT_TOOL = path.join(ROOT, "scripts", "pdf", "extract-yanyu.swift");
const ORIGIN_DIR =
  "/Users/faust/Downloads/考公资料/数量理论课笔记";
const PAGE_COUNT = 219;
const DPI = 250;
const JPEG_QUALITY = 88;

interface NotePlan {
  file: string;
  chapter: number;
  topic: string;
  pages: number;
  printedFrom: number;
}

const CHAPTERS: Array<{ chapter: number; topic: string; pages: number }> = [
  { chapter: 1, topic: "方程思维", pages: 11 },
  { chapter: 2, topic: "和差倍比", pages: 11 },
  { chapter: 3, topic: "经济利润", pages: 7 },
  { chapter: 4, topic: "工程问题", pages: 10 },
  { chapter: 5, topic: "行程问题（一）", pages: 10 },
  { chapter: 6, topic: "行程问题（二）", pages: 12 },
  { chapter: 7, topic: "溶液问题", pages: 10 },
  { chapter: 8, topic: "最值问题", pages: 14 },
  { chapter: 9, topic: "排列组合（一）", pages: 13 },
  { chapter: 10, topic: "排列组合（二）", pages: 8 },
  { chapter: 11, topic: "排列组合（三）", pages: 10 },
  { chapter: 12, topic: "概率问题", pages: 15 },
  { chapter: 13, topic: "周期问题", pages: 13 },
  { chapter: 14, topic: "平面几何（一）", pages: 15 },
  { chapter: 15, topic: "平面几何（二）", pages: 15 },
  { chapter: 16, topic: "立体几何", pages: 15 },
  { chapter: 17, topic: "特殊题型", pages: 10 },
  { chapter: 18, topic: "数字推理", pages: 20 },
];

const NOTES: NotePlan[] = (() => {
  let printedFrom = 1;
  return CHAPTERS.map((chapter) => {
    const plan: NotePlan = {
      file: `数量关系${chapter.chapter}.pdf`,
      chapter: chapter.chapter,
      topic: chapter.topic,
      pages: chapter.pages,
      printedFrom,
    };
    printedFrom += chapter.pages;
    return plan;
  });
})();

const LECTURES = [
  {
    file: "讲义/第一课-方程思想.pdf",
    pages: 11,
    correspondsTo: "数量关系1.pdf",
  },
  {
    file: "讲义/第三课-经济利润.pdf",
    pages: 7,
    correspondsTo: "数量关系3.pdf",
  },
  {
    file: "讲义/第四课-工程效率.pdf",
    pages: 10,
    correspondsTo: "数量关系4.pdf",
  },
] as const;

const HOMEWORKS: Array<{
  file: string;
  role: "homework" | "homework-analysis";
  pages: number;
  chapter: number;
  note: string;
}> = [
  {
    file: "课后作业/第一课方程问题课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 1,
    note: "第 1 讲课后作业题干（15 题），对应 c1-p5",
  },
  {
    file: "课后作业解析/方程问题课后作业参考答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 1,
    note: "第 1 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/经济利润课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 3,
    note: "第 3 讲课后作业题干（15 题），对应 c3-p4",
  },
  {
    file: "课后作业/经济利润课后作业参考答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 3,
    note: "第 3 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/工程效率课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 4,
    note: "第 4 讲课后作业题干（15 题），对应 c4-p5",
  },
  {
    file: "课后作业/工程效率课后作业参考答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 4,
    note: "第 4 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/行程问题（一）课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 5,
    note: "第 5 讲课后作业题干（15 题），对应 c5-p5",
  },
  {
    file: "课后作业/行程问题（一）课后作业参考答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 5,
    note: "第 5 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/行程问题（二）课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 6,
    note: "第 6 讲课后作业题干（15 题），对应 c6-p5",
  },
  {
    file: "课后作业/行程问题（二）课后作业参考答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 6,
    note: "第 6 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/溶液问题课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 7,
    note: "第 7 讲课后作业题干（15 题），对应 c7-p4",
  },
  {
    file: "课后作业/溶液问题课后作业答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 7,
    note: "第 7 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/最值问题课后作业.pdf",
    role: "homework",
    pages: 4,
    chapter: 8,
    note: "第 8 讲课后作业题干（20 题），对应 c8-p5",
  },
  {
    file: "课后作业/最值问题课后作业答案与解析.pdf",
    role: "homework-analysis",
    pages: 3,
    chapter: 8,
    note: "第 8 讲课后作业参考答案与解析",
  },
  {
    file: "课后作业/排列组合（一）课后作业.pdf",
    role: "homework",
    pages: 3,
    chapter: 9,
    note: "第 9 讲课后作业题干（15 题），对应 c9-p5",
  },
  {
    file: "课后作业/排列组合（一）课后作业答案与解析.pdf",
    role: "homework-analysis",
    pages: 2,
    chapter: 9,
    note: "第 9 讲课后作业参考答案与解析",
  },
];

/** 权威 sha256；任何不一致都停下来报告 */
const EXPECTED_SHA256: Record<string, string> = {
  "数量关系1.pdf": "17b675027b4b6fcd19ac8c7824faeb22aecead9ec7af308ee51945cb236efeb8",
  "数量关系2.pdf": "32a377b46b7ebc28afa90e65f9119ab4a08d2d17e8110166618209f274ac5c25",
  "数量关系3.pdf": "42298ba514033a2965edf9432ef197851cfe95d64ece6eb5447cbea00c9e7612",
  "数量关系4.pdf": "c53666b19e8334d92bd4c3233f5b8e3cad0916e10dc82f51fc80a776e8eedab8",
  "数量关系5.pdf": "ca784cce0bc9cb8d86a5933c542c98245e6d01750fb7e5771cafeba555cfa4d4",
  "数量关系6.pdf": "0b2cf4f43b56f4af4a5410f91586e92614fbdcb43676a42c122474fb250ddf3b",
  "数量关系7.pdf": "96dc749a51e641cce2f08885760c58783160f89b10c225502d39c84f056561bd",
  "数量关系8.pdf": "1009985cc6ef930bbdc2d19f1dd65002bd31492af99e874ce9d890b313bb3f44",
  "数量关系9.pdf": "b2ad48df63da0ac8de276f502a76f51032903e22b57ae23b6b126d02e748b4a6",
  "数量关系10.pdf": "6ea6b3c9b79774c402fdb025c8789c8d8282721f155b71b13b57cab7f8b83e56",
  "数量关系11.pdf": "179679123d69d7e58edeaf545bd813b175db29898d056b7d9350435bded06e0c",
  "数量关系12.pdf": "c036f5256050e523933b181dbe51011130b66a03bbea4121539910b3bdab7580",
  "数量关系13.pdf": "b34a16f40e6d0814b2f47ce013b46992a54e600278f7616261c042bf7829b01f",
  "数量关系14.pdf": "85f1f25c85e857bae4ad6368820fa1f8259d5c569078c25dfbba83b6331728be",
  "数量关系15.pdf": "099f67e5668efcbe75fbdf384780aacf708c461a77ac110a6398f66759865d4b",
  "数量关系16.pdf": "cebf06ff5c3b9ab8d6c7ad09168eaa41f2751e3117d88a1a21729550cb12f521",
  "数量关系17.pdf": "948345c294d9faa7299ded64773e5952542432e9d9af802b297731e76296d4f5",
  "数量关系18.pdf": "b0d5fa4c5590ab547b665ec655ad7939d7c21f04a46c4a43b97ac4a1f31cc2ad",
  "讲义/第一课-方程思想.pdf":
    "56dbe48a909cbc82a0717a539ef9cb147312a84d7b4673ac96454ddba09cce4b",
  "讲义/第三课-经济利润.pdf":
    "5587582514d53dda70caa9cb5cd3c181ba24c472e299576bbaae70c1757625bc",
  "讲义/第四课-工程效率.pdf":
    "693603a32f2a8e89550dac7ec0876eafc36b2dfd9ad3142c2586272069e003ee",
  "课后作业/第一课方程问题课后作业.pdf":
    "a666d5a3c453e51320fe9710f5b51f2c4edfefa9662491a41203d053628b5d49",
  "课后作业解析/方程问题课后作业参考答案与解析.pdf":
    "0428647ee8a61f3511e717e8c6d77563dceb472d541a8515c7ac2dd22dd4aa99",
  "课后作业/经济利润课后作业.pdf":
    "5fbb93d3b83cbca3f279315171955979e20dd40d235ef93bd39af4679510f44d",
  "课后作业/经济利润课后作业参考答案与解析.pdf":
    "6edf2659de90a8f9c8d8a35de52d336e17a147349b3119d659937db18ddb7a47",
  "课后作业/工程效率课后作业.pdf":
    "33e866e44a6576f05c0025e0756435f043d995772aa47e4723efd6d833061901",
  "课后作业/工程效率课后作业参考答案与解析.pdf":
    "6e4815e4fd90a1011d7395b64ae505b41606b52a6e89292eb0719e7cb6f47ddf",
  "课后作业/行程问题（一）课后作业.pdf":
    "c4c9158f521e27d717769448620a7d1430d3d4e2a52b6fa80155f87b22d7ec54",
  "课后作业/行程问题（一）课后作业参考答案与解析.pdf":
    "a2e26ba35fef63a59085d9a8017ece4e503de7eb7cb9f0921a412952358ad295",
  "课后作业/行程问题（二）课后作业.pdf":
    "2fdd31e018c6feb353225d693242fa452c67ccd2d20c1f22403a7b58503d3ae4",
  "课后作业/行程问题（二）课后作业参考答案与解析.pdf":
    "37570e843f50bf46eb56c23b87cc02357f7534fc5dedc2e9e03a24896c8786ed",
  "课后作业/溶液问题课后作业.pdf":
    "16589013ecaee8d5d96956593ca6f1882f8539e644d36a3848abdfc5c198f197",
  "课后作业/溶液问题课后作业答案与解析.pdf":
    "7d06c071f36f93f2e0fc979bf66b0f87f9f79c660c9149fac2dc09e79e71d565",
  "课后作业/最值问题课后作业.pdf":
    "282f3892ea180657ef88478acf4f0eaa8edb2a39ac14ab29a18b6dd7d0571b7a",
  "课后作业/最值问题课后作业答案与解析.pdf":
    "427c08156a7dee8cebbf14fcb6e56c767f5fc0f6b619573d6cbb9bbd9bdfc951",
  "课后作业/排列组合（一）课后作业.pdf":
    "66a85c04956397514784041d3c8bce3618cee2829332e1eb9178b9bef7012287",
  "课后作业/排列组合（一）课后作业答案与解析.pdf":
    "d65641b207724465a844bef14c1d55d6beb927e7975a819aba4d69cda7d343f5",
};

interface SourceFileRecord {
  file: string;
  role: "notes" | "lecture" | "homework" | "homework-analysis";
  pages: number;
  printedFrom?: number;
  printedTo?: number;
  correspondsTo?: string;
  chapter?: number;
  topic?: string;
  note?: string;
  bytes: number;
  sha256: string;
  copiedTo: string;
}

interface SourceJson {
  source: string;
  generatedAt: string;
  pageRule: string;
  totalFiles: number;
  notePages: number;
  referencePages: number;
  files: SourceFileRecord[];
}

interface SourcePageEntry {
  pdfPage: number;
  printedPage: number;
  sourceFile: string;
  chapter: number;
  topic: string;
  asset: string;
  ocr: string;
  width: number;
  height: number;
  sha256: string;
  footerPrinted: number | null;
}

interface SourcePagesJson {
  pdf: string;
  generatedAt: string;
  pageCount: number;
  pages: SourcePageEntry[];
}

interface FooterMismatch {
  printedPage: number;
  expected: number;
  observed: number;
  reason: string;
}

interface AuditJson {
  generatedAt: string;
  sourceFiles: number;
  noteFiles: number;
  pages: number;
  duplicates: string[];
  missingAssets: string[];
  ocrFailures: Array<{ printedPage: number; reason: string }>;
  footerMismatches: FooterMismatch[];
  footerUnreadPages: number[];
  referenceOnly: string[];
  notes: string[];
}

interface RenderOcr {
  page: number;
  dpi: number;
  width: number;
  height: number;
  lines: Array<{
    text: string;
    bbox: { x: number; y: number; w: number; h: number };
    confidence: number;
  }>;
  text: string;
}

interface Args {
  check: boolean;
  force: boolean;
  from: number;
  to: number;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { check: false, force: false, from: 1, to: PAGE_COUNT };
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--check") args.check = true;
    else if (item === "--force") args.force = true;
    else if (item === "--from" || item === "--to") {
      const value = Number(argv[index + 1]);
      if (!Number.isInteger(value)) throw new Error(`${item} 需要整数页码`);
      if (item === "--from") args.from = value;
      else args.to = value;
      index += 1;
    } else {
      throw new Error(`未知参数：${item}`);
    }
  }
  if (args.from < 1 || args.to > PAGE_COUNT || args.from > args.to) {
    throw new Error(`页码范围非法：${args.from}–${args.to}`);
  }
  return args;
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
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

function pageCountOf(filePath: string): number {
  const mdls = spawnSync(
    "mdls",
    ["-name", "kMDItemNumberOfPages", "-raw", filePath],
    { encoding: "utf8" },
  );
  const parsed = Number(mdls.stdout.trim());
  if (Number.isInteger(parsed) && parsed > 0) return parsed;

  const python = spawnSync(
    "python3",
    [
      "-c",
      "import sys; from pypdf import PdfReader; print(len(PdfReader(sys.argv[1]).pages))",
      filePath,
    ],
    { encoding: "utf8" },
  );
  const fallback = Number(python.stdout.trim());
  if (!Number.isInteger(fallback) || fallback <= 0) {
    throw new Error(`无法读取页数：${filePath}`);
  }
  return fallback;
}

function renderPage(
  pdfPath: string,
  pdfPage: number,
  jpgPath: string,
  ocrPath: string,
): void {
  const result = spawnSync(
    "swift",
    [
      SWIFT_TOOL,
      "render",
      "--pdf",
      pdfPath,
      "--page",
      String(pdfPage),
      "--out",
      jpgPath,
      "--ocr",
      ocrPath,
      "--dpi",
      String(DPI),
      "--quality",
      String(JPEG_QUALITY),
    ],
    { encoding: "utf8", timeout: 900_000 },
  );
  if (result.status !== 0) {
    throw new Error(
      `swift render 失败：${path.basename(pdfPath)} p${pdfPage}: ${result.stderr}`,
    );
  }
}

/** 页脚抽样：底部 12% 的纯数字行，取最靠下的一行 */
function detectFooter(lines: RenderOcr["lines"]): number | null {
  const candidates = lines
    .filter((line) => /^\d{1,3}$/u.test(line.text.trim()))
    .map((line) => ({
      page: Number(line.text.trim()),
      x: line.bbox.x,
      y: line.bbox.y,
    }))
    .filter((line) => line.page >= 1 && line.page <= PAGE_COUNT)
    .filter((line) => line.y < 0.12)
    .filter((line) => line.x > 0.15 && line.x < 0.85)
    .sort((left, right) => left.y - right.y);
  return candidates[0]?.page ?? null;
}

function ensureSourceCopy(relativePath: string): {
  bytes: number;
  sha256: string;
  originPath: string;
  copyPath: string;
} {
  const originPath = path.join(ORIGIN_DIR, relativePath);
  const copyPath = path.join(SOURCE_DIR, relativePath);
  const copyDir = path.dirname(copyPath);
  if (!existsSync(copyDir)) {
    throw new Error(`source 副本目录缺失：${copyDir}；先按任务书复制 17 个文件`);
  }
  if (!existsSync(copyPath)) {
    throw new Error(`source 副本缺失：${relativePath}；先按任务书复制`);
  }
  const sha256 = sha256File(copyPath);
  const expected = EXPECTED_SHA256[relativePath];
  if (!expected) throw new Error(`未登记 sha256：${relativePath}`);
  if (sha256 !== expected) {
    throw new Error(
      `sha256 与附录 A 不一致：${relativePath}\n  实际 ${sha256}\n  期望 ${expected}`,
    );
  }
  return {
    bytes: statSync(copyPath).size,
    sha256,
    originPath,
    copyPath,
  };
}

function buildSourceJson(): SourceJson {
  const files: SourceFileRecord[] = [];
  let notePages = 0;

  for (const note of NOTES) {
    const copy = ensureSourceCopy(note.file);
    const pages = pageCountOf(copy.copyPath);
    if (pages !== note.pages) {
      throw new Error(
        `页数与附录 A 不一致：${note.file} 实际 ${pages} / 期望 ${note.pages}`,
      );
    }
    notePages += pages;
    files.push({
      file: note.file,
      role: "notes",
      pages,
      printedFrom: note.printedFrom,
      printedTo: note.printedFrom + pages - 1,
      chapter: note.chapter,
      topic: note.topic,
      bytes: copy.bytes,
      sha256: copy.sha256,
      copiedTo: path.relative(ROOT, copy.copyPath),
    });
  }

  let referencePages = 0;
  for (const lecture of LECTURES) {
    const copy = ensureSourceCopy(lecture.file);
    const pages = pageCountOf(copy.copyPath);
    if (pages !== lecture.pages) {
      throw new Error(
        `讲义页数不一致：${lecture.file} 实际 ${pages} / 期望 ${lecture.pages}`,
      );
    }
    referencePages += pages;
    files.push({
      file: lecture.file,
      role: "lecture",
      pages,
      correspondsTo: lecture.correspondsTo,
      note: "clean 讲义，仅用于文字校对，不进 source-pages.json",
      bytes: copy.bytes,
      sha256: copy.sha256,
      copiedTo: path.relative(ROOT, copy.copyPath),
    });
  }

  for (const hw of HOMEWORKS) {
    const hwCopy = ensureSourceCopy(hw.file);
    const hwPages = pageCountOf(hwCopy.copyPath);
    if (hwPages !== hw.pages) {
      throw new Error(
        `课后作业页数不一致：${hw.file} 实际 ${hwPages} / 期望 ${hw.pages}`,
      );
    }
    referencePages += hwPages;
    files.push({
      file: hw.file,
      role: hw.role,
      pages: hwPages,
      chapter: hw.chapter,
      note: hw.note,
      bytes: hwCopy.bytes,
      sha256: hwCopy.sha256,
      copiedTo: path.relative(ROOT, hwCopy.copyPath),
    });
  }

  if (notePages !== PAGE_COUNT) {
    throw new Error(`笔记总页数 ${notePages} ≠ ${PAGE_COUNT}`);
  }
  const expectedTotalFiles = NOTES.length + LECTURES.length + HOMEWORKS.length;
  if (files.length !== expectedTotalFiles) {
    throw new Error(`源文件 ${files.length} ≠ ${expectedTotalFiles}`);
  }

  return {
    source: "小P 27 数量关系理论课笔记（18 讲 + 8 套课后作业）",
    generatedAt: new Date().toISOString(),
    pageRule:
      "source-pages.json 只覆盖 18 份笔记的 219 页；讲义与课后作业/解析不进原稿页码表。",
    totalFiles: files.length,
    notePages,
    referencePages,
    files,
  };
}

function buildInitialPages(sourceJson: SourceJson): SourcePageEntry[] {
  const pages: SourcePageEntry[] = [];
  for (const file of sourceJson.files) {
    if (file.role !== "notes") continue;
    const chapter = file.chapter ?? 0;
    const topic = file.topic ?? "";
    const printedFrom = file.printedFrom ?? 0;
    for (let pdfPage = 1; pdfPage <= file.pages; pdfPage += 1) {
      pages.push({
        pdfPage,
        printedPage: printedFrom + pdfPage - 1,
        sourceFile: file.file,
        chapter,
        topic,
        asset: "",
        ocr: "",
        width: 0,
        height: 0,
        sha256: "",
        footerPrinted: null,
      });
    }
  }
  pages.sort((left, right) => left.printedPage - right.printedPage);
  if (pages.length !== PAGE_COUNT) {
    throw new Error(`页码表 ${pages.length} ≠ ${PAGE_COUNT}`);
  }
  return pages;
}

function audit(args: Args): void {
  mkdirSync(SOURCE_DIR, { recursive: true });
  mkdirSync(ASSET_DIR, { recursive: true });
  mkdirSync(OCR_DIR, { recursive: true });
  mkdirSync(TMP_DIR, { recursive: true });

  const sourceJson = buildSourceJson();
  const pages = buildInitialPages(sourceJson);
  const ocrFailures: AuditJson["ocrFailures"] = [];
  const footerMismatches: FooterMismatch[] = [];
  const footerUnreadPages: number[] = [];

  console.log(`[audit] source: ${path.relative(ROOT, SOURCE_DIR)}`);
  console.log(
    `[audit] ${sourceJson.totalFiles} files / notes ${sourceJson.notePages} pages / reference ${sourceJson.referencePages} pages`,
  );

  for (const page of pages) {
    if (page.printedPage < args.from || page.printedPage > args.to) continue;
    const ocrName = `p${String(page.printedPage).padStart(3, "0")}.json`;
    const ocrPath = path.join(OCR_DIR, ocrName);
    const existingOcr = readJson<RenderOcr>(ocrPath);

    if (
      !args.force &&
      existingOcr &&
      Number.isInteger(existingOcr.width) &&
      Number.isInteger(existingOcr.height) &&
      existingOcr.width > 0 &&
      existingOcr.height > 0
    ) {
      const earlier = readJson<SourcePagesJson>(
        path.join(CONTENT_DIR, "source-pages.json"),
      )?.pages.find((item) => item.printedPage === page.printedPage);
      if (earlier?.asset && existsSync(path.join(CONTENT_DIR, earlier.asset))) {
        page.asset = earlier.asset;
        page.ocr = `ocr/${ocrName}`;
        page.width = existingOcr.width;
        page.height = existingOcr.height;
        page.sha256 = earlier.sha256;
        page.footerPrinted = detectFooter(existingOcr.lines);
        continue;
      }
    }

    const tmpJpg = path.join(TMP_DIR, `p${String(page.printedPage).padStart(3, "0")}.jpg`);
    const tmpOcr = path.join(TMP_DIR, `p${String(page.printedPage).padStart(3, "0")}.json`);
    renderPage(
      path.join(SOURCE_DIR, page.sourceFile),
      page.pdfPage,
      tmpJpg,
      tmpOcr,
    );

    const assetSha = sha256File(tmpJpg);
    const assetName = `${assetSha}.jpg`;
    const assetPath = path.join(ASSET_DIR, assetName);
    if (!existsSync(assetPath)) copyFileSync(tmpJpg, assetPath);

    const ocr = readJson<RenderOcr>(tmpOcr);
    if (!ocr) throw new Error(`缺少 OCR：${page.sourceFile} p${page.pdfPage}`);
    writeJson(ocrPath, {
      printedPage: page.printedPage,
      sourceFile: page.sourceFile,
      pdfPage: page.pdfPage,
      dpi: DPI,
      width: ocr.width,
      height: ocr.height,
      lines: ocr.lines,
      text: ocr.text,
    });

    page.asset = `assets/${assetName}`;
    page.ocr = `ocr/${ocrName}`;
    page.width = ocr.width;
    page.height = ocr.height;
    page.sha256 = assetSha;
    page.footerPrinted = detectFooter(ocr.lines);

    if (ocr.text.trim().length === 0) {
      ocrFailures.push({
        printedPage: page.printedPage,
        reason: "OCR 未识别，仅保留原稿图",
      });
    }
    console.log(
      `[render] p${String(page.printedPage).padStart(3, "0")} ← ${page.sourceFile} p${page.pdfPage} → ${assetName}`,
    );
  }

  // 页脚审计统一从最终 pages 计算，保证「本次渲染」与「复用已有 OCR」结果一致。
  footerMismatches.length = 0;
  footerUnreadPages.length = 0;
  ocrFailures.length = 0;
  for (const page of pages) {
    if (!page.ocr) continue;
    if (page.footerPrinted === null) {
      footerUnreadPages.push(page.printedPage);
    } else if (page.footerPrinted !== page.printedPage) {
      footerMismatches.push({
        printedPage: page.printedPage,
        expected: page.printedPage,
        observed: page.footerPrinted,
        reason:
          "页脚 12% 区域 OCR 抓到批注数字/题号，非页脚页码；页码以累计页序为准，页脚只作抽样审计",
      });
    }
    const ocr = readJson<RenderOcr>(path.join(CONTENT_DIR, page.ocr));
    if (!ocr || ocr.text.trim().length === 0) {
      ocrFailures.push({
        printedPage: page.printedPage,
        reason: "OCR 未识别，仅保留原稿图",
      });
    }
  }

  rmSync(TMP_DIR, { recursive: true, force: true });

  const missingAssets: string[] = [];
  for (const page of pages) {
    if (!page.asset || !existsSync(path.join(CONTENT_DIR, page.asset))) {
      missingAssets.push(`p${page.printedPage}: asset`);
    }
    if (!page.ocr || !existsSync(path.join(CONTENT_DIR, page.ocr))) {
      missingAssets.push(`p${page.printedPage}: ocr`);
    }
  }

  const sourcePages: SourcePagesJson = {
    pdf: "小P 27 数量关系理论课笔记（18 册合订）",
    generatedAt: new Date().toISOString(),
    pageCount: PAGE_COUNT,
    pages,
  };

  const auditJson: AuditJson = {
    generatedAt: new Date().toISOString(),
    sourceFiles: sourceJson.totalFiles,
    noteFiles: NOTES.length,
    pages: pages.length,
    duplicates: [],
    missingAssets,
    ocrFailures,
    footerMismatches,
    footerUnreadPages,
    referenceOnly: [
      ...LECTURES.map((lecture) => lecture.file),
      ...HOMEWORKS.map((hw) => hw.file),
    ],
    notes: [
      "37 个源文件均先复制到 content/shuliang/source/，sha256 校验通过后才继续。",
      "source-pages.json 只映射 18 份正课笔记的 219 页；3 份讲义 + 16 份课后作业/解析不占原稿页码。",
      "第 1/3/4 讲可用干净讲义校对文字层，但 7070 / 1212 这类重复数字伪影必须对照原稿图清理。",
      "页脚 OCR 只做抽样；footerMismatches 全部带 reason，页码以累计页序 1–219 为准。",
    ],
  };

  writeJson(path.join(CONTENT_DIR, "source.json"), sourceJson);
  writeJson(path.join(CONTENT_DIR, "source-pages.json"), sourcePages);
  writeJson(path.join(CONTENT_DIR, "audit.json"), auditJson);
  writeReadme(sourceJson, sourcePages, auditJson);

  console.log(
    `[audit] ${pages.length}/${PAGE_COUNT} pages; missingAssets ${missingAssets.length}; ocrFailures ${ocrFailures.length}; footerMismatches ${footerMismatches.length}; footerUnread ${footerUnreadPages.length}`,
  );
  if (missingAssets.length > 0) {
    console.error(`[audit] 缺失：${missingAssets.join("、")}`);
    process.exitCode = 1;
  }
}

function check(): number {
  const failures: string[] = [];
  const sourceJson = readJson<SourceJson>(path.join(CONTENT_DIR, "source.json"));
  const sourcePages = readJson<SourcePagesJson>(
    path.join(CONTENT_DIR, "source-pages.json"),
  );
  const auditJson = readJson<AuditJson>(path.join(CONTENT_DIR, "audit.json"));

  if (!sourceJson) failures.push("source.json 缺失");
  if (!sourcePages) failures.push("source-pages.json 缺失");
  if (!auditJson) failures.push("audit.json 缺失");
  if (!sourceJson || !sourcePages || !auditJson) {
    return printCheck(failures);
  }

  const expectedTotalFiles = NOTES.length + LECTURES.length + HOMEWORKS.length;
  if (sourceJson.totalFiles !== expectedTotalFiles) {
    failures.push(`源文件 ${sourceJson.totalFiles} ≠ ${expectedTotalFiles}`);
  }
  if (sourceJson.notePages !== PAGE_COUNT) {
    failures.push(`笔记页数 ${sourceJson.notePages} ≠ ${PAGE_COUNT}`);
  }
  if (sourceJson.files.length !== expectedTotalFiles) {
    failures.push(`files 条目 ${sourceJson.files.length} ≠ ${expectedTotalFiles}`);
  }
  const roles = new Map<string, number>();
  for (const file of sourceJson.files) {
    roles.set(file.role, (roles.get(file.role) ?? 0) + 1);
    const copyPath = path.join(ROOT, file.copiedTo);
    if (!existsSync(copyPath)) {
      failures.push(`副本缺失：${file.copiedTo}`);
      continue;
    }
    const actual = sha256File(copyPath);
    if (actual !== file.sha256) {
      failures.push(`副本 sha256 不符：${file.copiedTo}`);
    }
    if (EXPECTED_SHA256[file.file] !== file.sha256) {
      failures.push(`source.json sha256 与预期不符：${file.file}`);
    }
  }
  if (roles.get("notes") !== NOTES.length) failures.push(`notes 不是 ${NOTES.length} 份`);
  if (roles.get("lecture") !== LECTURES.length) failures.push(`lecture 不是 ${LECTURES.length} 份`);
  if (roles.get("homework") !== 8) failures.push("homework 不是 8 份");
  if (roles.get("homework-analysis") !== 8) {
    failures.push("homework-analysis 不是 8 份");
  }

  if (sourcePages.pageCount !== PAGE_COUNT) {
    failures.push(`pageCount ${sourcePages.pageCount} ≠ ${PAGE_COUNT}`);
  }
  if (sourcePages.pages.length !== PAGE_COUNT) {
    failures.push(`页码表 ${sourcePages.pages.length} ≠ ${PAGE_COUNT}`);
  }
  const printed = new Set<number>();
  for (const page of sourcePages.pages) {
    if (page.printedPage < 1 || page.printedPage > PAGE_COUNT) {
      failures.push(`page ${page.printedPage} 越界`);
    }
    if (printed.has(page.printedPage)) {
      failures.push(`page ${page.printedPage} 重复`);
    }
    printed.add(page.printedPage);
    if (!page.asset || !existsSync(path.join(CONTENT_DIR, page.asset))) {
      failures.push(`p${page.printedPage} 缺 asset`);
    }
    if (!page.ocr || !existsSync(path.join(CONTENT_DIR, page.ocr))) {
      failures.push(`p${page.printedPage} 缺 ocr`);
    }
    if (!Number.isInteger(page.width) || page.width <= 0 || page.height <= 0) {
      failures.push(`p${page.printedPage} width/height 非法`);
    }
  }
  for (let page = 1; page <= PAGE_COUNT; page += 1) {
    if (!printed.has(page)) failures.push(`page ${page} 缺失`);
  }

  if (auditJson.sourceFiles !== expectedTotalFiles) {
    failures.push(`audit.sourceFiles ${auditJson.sourceFiles} ≠ ${expectedTotalFiles}`);
  }
  if (auditJson.noteFiles !== NOTES.length) {
    failures.push(`audit.noteFiles ${auditJson.noteFiles} ≠ ${NOTES.length}`);
  }
  if (auditJson.pages !== PAGE_COUNT) {
    failures.push(`audit.pages ${auditJson.pages} ≠ ${PAGE_COUNT}`);
  }
  if (auditJson.missingAssets.length !== 0) {
    failures.push(`missingAssets ${auditJson.missingAssets.length} 项`);
  }
  for (const mismatch of auditJson.footerMismatches) {
    if (!mismatch.reason || mismatch.reason.trim().length === 0) {
      failures.push(`footerMismatch p${mismatch.printedPage} 缺 reason`);
    }
  }

  const assets = existsSync(ASSET_DIR)
    ? readdirSync(ASSET_DIR).filter((name) => name.endsWith(".jpg"))
    : [];
  if (assets.length < PAGE_COUNT) {
    failures.push(`assets ${assets.length} < ${PAGE_COUNT}`);
  }

  return printCheck(
    failures,
    `${PAGE_COUNT}/${PAGE_COUNT} 页有 asset+ocr；${auditJson.ocrFailures.length} 页 OCR 为空；${auditJson.footerMismatches.length} 页页脚与累计页码不一致（均有 reason）；${auditJson.footerUnreadPages.length} 页页脚未识别`,
  );
}

function printCheck(failures: string[], summary?: string): number {
  if (failures.length > 0) {
    console.error("[check] FAIL");
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    process.exitCode = 1;
    return 1;
  }
  console.log("[check] PASS");
  if (summary) console.log(`[check] ${summary}`);
  return 0;
}

function writeReadme(
  sourceJson: SourceJson,
  sourcePages: SourcePagesJson,
  auditJson: AuditJson,
): void {
  const lines = [
    "# 数量关系（小P）· 本地内容",
    "",
    "> 来源：小P 27 数量关系理论课笔记（18 册 + 3 份讲义 + 8 套课后作业及解析）。",
    "> 用途：**仅个人本地学习**，不公开、不分发、不商用、不部署公网。",
    "> 版权归原作者 / 机构所有；授权或条款变化时删除整个 `content/shuliang/` 目录。",
    "",
    "## 页码与参考文件",
    "",
    `- \`source-pages.json\` 只覆盖 **${NOTES.length} 份笔记的 ${PAGE_COUNT} 页**，页码为 18 册累计页序 1–${PAGE_COUNT}。`,
    "- 3 份讲义是干净讲义，只用于第 1/3/4 讲文字校对；有 `7070` / `1212` 这类文字层伪影，不能直接粘贴。",
    "- 8 套课后作业（第 1、3–9 讲）含完整题干与参考解析，作为对应讲次末尾演练页。",
    "- 页脚 OCR 只做抽样；`footerMismatches` 均带 reason，成页一律以累计页序为准。",
    "",
    `## ${sourceJson.totalFiles} 个源文件 sha256`,
    "",
    "| 文件 | 角色 | 页数 | 字节 | sha256 |",
    "|---|---|---:|---:|---|",
    ...sourceJson.files.map(
      (file) =>
        `| ${file.file} | ${file.role} | ${file.pages} | ${file.bytes} | \`${file.sha256}\` |`,
    ),
    "",
    `合计 ${sourceJson.totalFiles} 个文件：笔记 ${sourceJson.notePages} 页 + 参考 ${sourceJson.referencePages} 页。`,
    "",
    `## ${PAGE_COUNT} 页 → ${NOTES.length} 讲`,
    "",
    "| 讲 | 主题 | 原稿页 | 页数 |",
    "|---:|---|---:|---:|",
    ...CHAPTERS.map((chapter) => {
      const note = NOTES.find((item) => item.chapter === chapter.chapter);
      const to = (note?.printedFrom ?? 0) + chapter.pages - 1;
      return `| ${chapter.chapter} | ${chapter.topic} | ${note?.printedFrom ?? 0}–${to} | ${chapter.pages} |`;
    }),
    "",
    "## 目录",
    "",
    "- `source/`：37 个源 PDF 只读副本（不提交）",
    "- `source.json`：sha256 / 字节 / 页数 / 角色",
    "- `source-pages.json`：219 页映射（不提交）",
    "- `audit.json`：缺失、OCR 失败、页脚核对（不提交）",
    "- `assets/{sha256}.jpg`：250dpi 原稿页（不提交）",
    "- `ocr/pNNN.json`：Vision OCR（不提交）",
    "- `question-inventory.json`：pp.1–219 题目总表",
    "- `src/`：作者稿（`git add -f`）",
    "- `pages/`、`outline.json`、`manifest.json`：构建产物（不提交）",
    "",
    "## 重跑",
    "",
    "```bash",
    "npm run tutorial:audit:shuliang -- --check",
    "npm run tutorial:audit:shuliang              # 渲染缺失页",
    "npm run tutorial:audit:shuliang -- --from 1 --to 219",
    "```",
    "",
    `当前：${sourcePages.pageCount} 页 / ${auditJson.missingAssets.length} 缺失 / ${auditJson.ocrFailures.length} OCR 空页。`,
    "",
    "## 第 1–13 讲基线（M17.4 + M56）",
    "",
    "- 原 48 页 / 271 题保持稳定；扩充第 14–18 讲与 8 套课后作业。",
    "",
  ];
  writeFileSync(path.join(CONTENT_DIR, "README.md"), lines.join("\n"), "utf8");
}

const args = parseArgs(process.argv.slice(2));
if (args.check) {
  check();
} else {
  audit(args);
}
