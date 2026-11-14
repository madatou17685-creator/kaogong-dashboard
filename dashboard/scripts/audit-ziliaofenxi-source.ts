#!/usr/bin/env node
/**
 * 资料分析内容审计与 M33.2 补丁生成
 *
 * 用法：
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-source.ts
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-source.ts --emit-patches
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-source.ts --verify
 *   node --experimental-strip-types scripts/audit-ziliaofenxi-source.ts \
 *     --from-stage .zcode-site/stage/content/ziliaofenxi
 *
 * 默认：输出 297 行来源审计 CSV 到 docs/evidence/m33/
 * --emit-patches：按同一套分类生成 content-patches/ziliaofenxi/*.json + manifest，不写 CSV
 * --verify：校验 13 道比较题可 A/B 提交、百化分表/公式/重复题/来源修复结果
 * --from-stage：从 M33 前部署快照重建 old/new 对照 CSV（source/isReal/title/patch）
 *
 * 只读内容、只写证据与补丁文件；不请求网络、不读 cookie、不写数据库。
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  RawAccordionBlock,
  RawBlock,
  RawExampleRevealBlock,
  RawFormulaBlock,
  RawPage,
} from "../packages/tutorial/src/raw-types.ts";
import { isBlockOfType } from "../packages/tutorial/src/raw-types.ts";
import {
  emptyProgress,
  setAnswerInProgress,
  summarizePageLearning,
  type TutorialLearningBlock,
} from "../apps/web/src/lib/tutorial-learning.ts";

const DASHBOARD_ROOT = path.resolve(
  process.env.KG_DASHBOARD_ROOT ??
    path.join(path.dirname(fileURLToPath(import.meta.url)), ".."),
);
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "ziliaofenxi");
const PAGES_DIR = path.join(CONTENT_DIR, "pages");
const PATCH_DIR = path.join(DASHBOARD_ROOT, "content-patches", "ziliaofenxi");
const EVIDENCE_DIR = path.join(DASHBOARD_ROOT, "docs", "evidence", "m33");
const CSV_PATH = path.join(EVIDENCE_DIR, "ziliaofenxi-source-audit.csv");

const COMPARISON_ANSWERS = new Map<string, "A" | "B">([
  ["c19-p1-basic-different-side", "A"],
  ["c19-p1-direct-153-397", "B"],
  ["c19-p1-direct-simple-fractions", "A"],
  ["c19-p1-direct-513-36", "A"],
  ["c19-p2-horizontal-495", "B"],
  ["c19-p2-horizontal-340", "B"],
  ["c19-p2-scale-near", "A"],
  ["c19-p2-vertical-260", "A"],
  ["c19-p2-vertical-574", "A"],
  ["c19-p3-base-one-below", "B"],
  ["c19-p3-base-half", "B"],
  ["c19-p3-base-one-above", "A"],
  ["c19-p3-base-tenth", "A"],
]);

const COMPARISON_PAGES = [
  "ziliaofenxi-c19-p1",
  "ziliaofenxi-c19-p2",
  "ziliaofenxi-c19-p3",
] as const;

const SHARED_MEDIA_BLOCKS = new Set([
  "c6-q22-cross-border-gap",
  "c6-q23-b2c-growth",
]);

const YEAR_PATTERN = /(?:19|20)\d{2}/u;
const SHORT_YEAR_PATTERN = /[【\[（(]\s*\d{2}\s*[\u4e00-\u9fa5]/u;
const EXAM_PATTERN =
  /国考|省考|联考|事业单位|事业编|事业|选调|管综|多省|军队文职|公安|法检/u;
const REGION_PATTERN =
  /水利部|国家|北京|上海|天津|重庆|河北|河南|山东|山西|江苏|浙江|安徽|福建|江西|湖北|湖南|广东|广西|海南|四川|贵州|云南|陕西|甘肃|青海|宁夏|新疆|西藏|内蒙古|辽宁|吉林|黑龙江|深圳|广州/u;
const LOCATOR_PATTERN = /原稿|讲义|笔记|印\s*\d|p\.?\s*\d|pp\.?\s*\d/iu;
const BUCKET_PATTERN = /^(练习[一二三四五六七八九十]+|例题\s*\d+)/u;
const EXAM_TAG_LABEL =
  /国考|省考|联考|事业|选调|管综|多省|军队文职|公安|法检|水利部|国家|北京|上海|天津|重庆|河北|河南|山东|山西|江苏|浙江|安徽|福建|江西|湖北|湖南|广东|广西|海南|四川|贵州|云南|陕西|甘肃|青海|宁夏|新疆|西藏|内蒙古|辽宁|吉林|黑龙江|深圳|广州/u;

type Category =
  | "comparison-practice"
  | "already-false"
  | "stem-exam-tag"
  | "source-year-or-exam"
  | "source-locator"
  | "empty-source"
  | "bucket-name"
  | "no-locator";

type DuplicateRole = "" | "original" | "review" | "variant";

interface QuestionRow {
  pageId: string;
  pageOrder: number;
  blockOrder: number;
  block: RawExampleRevealBlock;
  stem: string;
  title: string;
  source: string;
  currentReal: boolean;
  stemTag: string | null;
  sourceYearOrExam: boolean;
  sourceLocator: boolean;
  category: Category;
  suggestedReal: boolean;
  suggestedSource: string;
  suggestedTitle: string;
  duplicateRole: DuplicateRole;
  counterpart: string;
  reason: string;
}

interface OutlineLike {
  pages: Array<{ id: string }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (!isRecord(value)) return "";
  if (typeof value.text === "string") return value.text;
  if (value.content !== undefined) return textOf(value.content);
  return "";
}

function richTextOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(richTextOf).join("");
  if (!isRecord(value)) return "";
  if (isRecord(value.fraction)) {
    return `(${richTextOf(value.fraction.numerator)}/${richTextOf(value.fraction.denominator)})`;
  }
  if (typeof value.text === "string") return value.text;
  if (value.content !== undefined) return richTextOf(value.content);
  return "";
}

function tableTextOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(tableTextOf).join("|");
  if (!isRecord(value)) return "";
  const parts: string[] = [];
  for (const key of ["columns", "headerRows", "rows"] as const) {
    if (value[key] !== undefined) parts.push(tableTextOf(value[key]));
  }
  if (Array.isArray(value.sections)) {
    for (const section of value.sections) parts.push(tableTextOf(section));
  }
  return parts.length > 0 ? parts.join("|") : richTextOf(value);
}

function normalizeStem(block: RawExampleRevealBlock): string {
  const table = block.stemTable ? tableTextOf(block.stemTable) : "";
  return `${richTextOf(block.stem)}|${table}`.replace(/\s+/gu, "");
}

function extractExamTag(stem: string): string | null {
  const matches = stem.matchAll(/[（(]\s*((?:19|20)\d{2})\s*([^）)]{0,16})[）)]/gu);
  for (const match of matches) {
    const year = match[1] ?? "";
    const label = (match[2] ?? "").replace(/\s+/gu, "").trim();
    if (!label || !EXAM_TAG_LABEL.test(label)) continue;
    return `${year}${label}`;
  }
  return null;
}

function hasYearOrExam(source: string): boolean {
  if (SHORT_YEAR_PATTERN.test(source)) return true;
  if (EXAM_PATTERN.test(source)) return true;
  return YEAR_PATTERN.test(source) && REGION_PATTERN.test(source);
}

function hasLocator(source: string): boolean {
  return LOCATOR_PATTERN.test(source);
}

function demoteTitle(title: string): string {
  return title.startsWith("真题：")
    ? `练习：${title.slice("真题：".length)}`
    : title;
}

function csvCell(value: string): string {
  return /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function loadPagesFrom(contentDir: string): RawPage[] {
  const outline = readJson<OutlineLike>(path.join(contentDir, "outline.json"));
  const order = new Map(outline.pages.map((page, index) => [page.id, index]));
  const pagesDir = path.join(contentDir, "pages");
  const files = readdirSync(pagesDir)
    .filter((file) => file.endsWith(".json"))
    .sort();
  const pages = files.map((file) =>
    readJson<RawPage>(path.join(pagesDir, file)),
  );
  return pages.sort(
    (left, right) =>
      (order.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
      (order.get(right.id) ?? Number.MAX_SAFE_INTEGER),
  );
}

function loadPages(): RawPage[] {
  return loadPagesFrom(CONTENT_DIR);
}

function buildRows(pages: RawPage[]): QuestionRow[] {
  const rows: QuestionRow[] = [];

  for (const [pageOrder, page] of pages.entries()) {
    for (const [blockOrder, block] of page.blocks.entries()) {
      if (!isBlockOfType(block, "example-reveal")) continue;
      const stem = richTextOf(block.stem);
      const title = typeof block.title === "string" ? block.title : "";
      const source =
        typeof block.source === "string" ? block.source.trim() : "";
      const currentReal = block.isRealQuestion === true;
      const stemTag = extractExamTag(stem);
      const sourceYearOrExam = hasYearOrExam(source);
      const sourceLocator = hasLocator(source);

      let category: Category;
      let suggestedReal: boolean;
      let suggestedSource: string;
      let suggestedTitle = title;
      let reason: string;

      if (COMPARISON_ANSWERS.has(block.id)) {
        category = "comparison-practice";
        suggestedReal = false;
        suggestedSource = "讲义练习·分数比较";
        reason = "分数比较练习；补 A/B 选项，按左边/右边映射答案";
      } else if (!currentReal) {
        category = "already-false";
        suggestedReal = false;
        suggestedSource = source || "练习题·来源待考";
        reason = source
          ? "原已标非真题；保留原 source"
          : "原已标非真题但 source 为空；补来源待考";
      } else if (stemTag) {
        category = "stem-exam-tag";
        suggestedReal = true;
        suggestedSource = `真题·${stemTag}`;
        reason = `题干含明确 (${stemTag.slice(0, 4)}…) 考试/地区标签，回写 source`;
      } else if (sourceYearOrExam) {
        category = "source-year-or-exam";
        suggestedReal = true;
        suggestedSource = source;
        reason = "source 已含年份/考试关键词，保留 true";
      } else if (sourceLocator) {
        category = "source-locator";
        suggestedReal = true;
        suggestedSource = source;
        reason = "source 有原稿/讲义/笔记/p. 定位；保留 true，TUT-22 记 warning";
      } else {
        suggestedReal = false;
        suggestedSource = "练习题·来源待考";
        if (!source) {
          category = "empty-source";
          reason = "source 为空，无法考证";
        } else if (BUCKET_PATTERN.test(source)) {
          category = "bucket-name";
          reason = "source 只有练习/例题桶名，无年份或定位";
        } else {
          category = "no-locator";
          reason = "source 只有描述，无年份/考试/原稿定位";
        }
        suggestedTitle = demoteTitle(title);
      }

      rows.push({
        pageId: page.id,
        pageOrder,
        blockOrder,
        block,
        stem,
        title,
        source,
        currentReal,
        stemTag,
        sourceYearOrExam,
        sourceLocator,
        category,
        suggestedReal,
        suggestedSource,
        suggestedTitle,
        duplicateRole: "",
        counterpart: "",
        reason,
      });
    }
  }

  return rows;
}

/**
 * 9 组重复题：先按题干+stemTable+stemMedia 归一化分组，再按页序/块序确定原题。
 * 同页重复记 variant，跨页重复记 review；近似题不进入本表。
 */
function annotateDuplicates(rows: QuestionRow[]): void {
  const groups = new Map<string, QuestionRow[]>();
  for (const row of rows) {
    const key = `${normalizeStem(row.block)}|${row.block.stemMedia?.src ?? ""}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort(
      (left, right) =>
        left.pageOrder - right.pageOrder || left.blockOrder - right.blockOrder,
    );
    const original = group[0];
    if (!original) continue;
    original.duplicateRole = "original";

    for (const row of group.slice(1)) {
      const samePage = row.pageId === original.pageId;
      row.duplicateRole = samePage ? "variant" : "review";
      row.counterpart = original.block.id;
      if (row.duplicateRole === "review" && row.suggestedTitle) {
        row.suggestedTitle = row.suggestedTitle.startsWith("复习题：")
          ? row.suggestedTitle
          : `复习题：${row.suggestedTitle}`;
      }
      if (
        row.duplicateRole === "variant" &&
        row.stemTag &&
        row.category === "already-false"
      ) {
        row.suggestedSource = `${row.stemTag}·定性变体`;
        row.reason = `${row.reason}；同页定性变体，source 记原考试标签`;
      }
    }
  }
}

function writeCsv(rows: QuestionRow[]): void {
  if (!existsSync(EVIDENCE_DIR)) mkdirSync(EVIDENCE_DIR, { recursive: true });
  const header = [
    "page",
    "blockId",
    "title",
    "currentSource",
    "currentIsRealQuestion",
    "stemExamTag",
    "sourceHasYearOrExam",
    "sourceHasLocator",
    "category",
    "suggestedIsRealQuestion",
    "suggestedSource",
    "suggestedTitle",
    "duplicateRole",
    "counterpart",
    "reason",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.pageId,
        row.block.id,
        row.title,
        row.source,
        String(row.currentReal),
        row.stemTag ?? "",
        String(row.sourceYearOrExam),
        String(row.sourceLocator),
        row.category,
        String(row.suggestedReal),
        row.suggestedSource,
        row.suggestedTitle,
        row.duplicateRole,
        row.counterpart,
        row.reason,
      ]
        .map((value) => csvCell(value))
        .join(","),
    );
  }
  writeFileSync(CSV_PATH, `${lines.join("\n")}\n`, "utf8");
}

function summarize(rows: QuestionRow[], csvWritten = true): void {
  const categories = new Map<string, number>();
  for (const row of rows) {
    categories.set(row.category, (categories.get(row.category) ?? 0) + 1);
  }
  const trueCount = rows.filter((row) => row.suggestedReal).length;
  const falseCount = rows.length - trueCount;
  const emptySource = rows.filter((row) => row.source.length === 0).length;
  const reviewCount = rows.filter((row) => row.duplicateRole === "review").length;
  const variantCount = rows.filter(
    (row) => row.duplicateRole === "variant",
  ).length;

  console.log(`[audit] 例题 ${rows.length} 道`);
  for (const [category, count] of [...categories.entries()].sort(
    (left, right) => right[1] - left[1],
  )) {
    console.log(`  ${category.padEnd(20)} ${count}`);
  }
  console.log(
    `[audit] 建议 true=${trueCount} / false=${falseCount}；原空 source=${emptySource}`,
  );
  console.log(
    `[audit] 重复：reviewOf=${reviewCount} / variantOf=${variantCount}`,
  );
  if (csvWritten) {
    console.log(`[audit] CSV → ${path.relative(DASHBOARD_ROOT, CSV_PATH)}`);
  }
}

interface PatchIndexEntry {
  file: string;
  fields: string[];
}

function buildPatchIndex(): Map<string, PatchIndexEntry> {
  const manifestPath = path.join(PATCH_DIR, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`缺少补丁清单：${manifestPath}`);
  }
  const files = readJson<string[]>(manifestPath);
  const index = new Map<string, PatchIndexEntry>();
  for (const file of files) {
    const patchFile = readJson<{
      pageId: string;
      patches: Array<{ blockId: string; set?: Record<string, unknown>; unset?: string[] }>;
    }>(path.join(PATCH_DIR, file));
    for (const patch of patchFile.patches) {
      const fields = [
        ...Object.keys(patch.set ?? {}),
        ...(patch.unset ?? []).map((field) => `-${field}`),
      ];
      index.set(`${patchFile.pageId}#${patch.blockId}`, { file, fields });
    }
  }
  return index;
}

/**
 * 从 M33 前部署快照重建审计 CSV：
 * - oldSource / oldIsRealQuestion / titleOld 来自 stage 快照；
 * - newSource / newIsRealQuestion / titleNew 来自当前 pages；
 * - patchFile / patchFields 来自 content-patches；
 * - 同时校验每个补丁目标在 before 快照与当前页面都存在。
 */
function writeRecoveryCsv(stageContentDir: string): void {
  const stagePages = loadPagesFrom(stageContentDir);
  const stageRows = buildRows(stagePages);
  const currentRows = buildRows(pages);
  const oldById = new Map(
    stageRows.map((row) => [`${row.pageId}#${row.block.id}`, row]),
  );
  const newById = new Map(
    currentRows.map((row) => [`${row.pageId}#${row.block.id}`, row]),
  );
  const patchIndex = buildPatchIndex();
  const stageBlockIds = new Set(
    stagePages.flatMap((page) =>
      page.blocks.map((block) => `${page.id}#${block.id}`),
    ),
  );
  const currentBlockIds = new Set(
    pages.flatMap((page) =>
      page.blocks.map((block) => `${page.id}#${block.id}`),
    ),
  );

  const lines = [
    [
      "page",
      "blockId",
      "titleOld",
      "titleNew",
      "oldSource",
      "newSource",
      "oldIsRealQuestion",
      "newIsRealQuestion",
      "category",
      "patchFile",
      "patchFields",
      "note",
    ].join(","),
  ];

  let missingOld = 0;
  let missingNew = 0;
  let noPatch = 0;
  for (const row of currentRows) {
    const key = `${row.pageId}#${row.block.id}`;
    const old = oldById.get(key);
    const current = newById.get(key);
    if (!old) missingOld += 1;
    if (!current) missingNew += 1;
    const patch = patchIndex.get(key);
    if (!patch) noPatch += 1;
    lines.push(
      [
        row.pageId,
        row.block.id,
        old?.title ?? "",
        row.title,
        old?.source ?? "",
        row.source,
        String(old?.currentReal ?? false),
        String(row.currentReal),
        old?.category ?? "missing-in-stage",
        patch?.file ?? "",
        patch?.fields.join("+") ?? "",
        old?.reason ?? "before 快照缺少此 block",
      ]
        .map((value) => csvCell(value))
        .join(","),
    );
  }

  let patchTargets = 0;
  let patchMissingInStage = 0;
  let patchMissingInCurrent = 0;
  for (const key of patchIndex.keys()) {
    patchTargets += 1;
    if (!stageBlockIds.has(key)) patchMissingInStage += 1;
    if (!currentBlockIds.has(key)) patchMissingInCurrent += 1;
  }

  if (!existsSync(EVIDENCE_DIR)) mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(CSV_PATH, `${lines.join("\n")}\n`, "utf8");

  console.log(
    `[recover] stage=${path.relative(DASHBOARD_ROOT, stageContentDir)}`,
  );
  console.log(
    `[recover] rows=${currentRows.length}；stage 命中 ${currentRows.length - missingOld} / ${currentRows.length}；无 patch=${noPatch}`,
  );
  console.log(
    `[recover] patch targets=${patchTargets}；stage 缺失=${patchMissingInStage}；current 缺失=${patchMissingInCurrent}`,
  );
  console.log(`[recover] CSV → ${path.relative(DASHBOARD_ROOT, CSV_PATH)}`);
  if (missingOld > 0 || missingNew > 0 || patchMissingInStage > 0) {
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------------------
// --emit-patches
// ---------------------------------------------------------------------------

type PatchFields = Record<string, unknown>;

function addFields(
  patches: Map<string, Map<string, PatchFields>>,
  pageId: string,
  blockId: string,
  fields: PatchFields,
): void {
  if (Object.keys(fields).length === 0) return;
  let pagePatches = patches.get(pageId);
  if (!pagePatches) {
    pagePatches = new Map();
    patches.set(pageId, pagePatches);
  }
  const existing = pagePatches.get(blockId) ?? {};
  Object.assign(existing, fields);
  pagePatches.set(blockId, existing);
}

function setIfChanged(
  fields: PatchFields,
  block: RawExampleRevealBlock,
  field: string,
  value: unknown,
): void {
  const current = (block as unknown as Record<string, unknown>)[field];
  if (JSON.stringify(current) === JSON.stringify(value)) return;
  fields[field] = value;
}

function buildQuestionPatches(rows: QuestionRow[]): Map<string, Map<string, PatchFields>> {
  const patches = new Map<string, Map<string, PatchFields>>();

  for (const row of rows) {
    // --emit-patches 必须生成“可独立重放”的完整补丁，不能只写当前页面的 diff：
    // 否则 import --all 覆盖 pages/ 后，之前已应用的字段会丢失。
    const fields: PatchFields = {
      isRealQuestion: row.suggestedReal,
      source: row.suggestedSource,
    };
    if (row.suggestedTitle) fields.title = row.suggestedTitle;

    if (row.duplicateRole === "review") {
      fields.reviewOf = row.counterpart;
    } else if (row.duplicateRole === "variant") {
      fields.variantOf = row.counterpart;
    }

    if (COMPARISON_ANSWERS.has(row.block.id)) {
      const answer = COMPARISON_ANSWERS.get(row.block.id);
      if (!answer) throw new Error(`缺少 ${row.block.id} 的 A/B 答案`);
      fields.options = [
        { key: "A", text: [{ text: "左边更大" }] },
        { key: "B", text: [{ text: "右边更大" }] },
      ];
      fields.answer = answer;
      fields.isRealQuestion = false;
      fields.source = "讲义练习·分数比较";
    }

    if (SHARED_MEDIA_BLOCKS.has(row.block.id)) {
      fields.sharedMedia = true;
    }

    addFields(patches, row.pageId, row.block.id, fields);
  }

  return patches;
}

function replaceTextDeep(value: unknown, from: string, to: string): number {
  if (Array.isArray(value)) {
    return value.reduce(
      (sum, item) => sum + replaceTextDeep(item, from, to),
      0,
    );
  }
  if (!isRecord(value)) return 0;
  let count = 0;
  if (typeof value.text === "string" && value.text.includes(from)) {
    value.text = value.text.replaceAll(from, to);
    count += 1;
  }
  for (const child of Object.values(value)) {
    count += replaceTextDeep(child, from, to);
  }
  return count;
}

function addStaticBlockPatches(
  pages: RawPage[],
  patches: Map<string, Map<string, PatchFields>>,
): void {
  const byId = new Map<string, RawBlock>();
  for (const page of pages) {
    for (const block of page.blocks) byId.set(block.id, block);
  }

  const c7p3 = byId.get("ziliaofenxi-c7-p3-fraction-table");
  if (!c7p3 || !isBlockOfType(c7p3, "table")) {
    throw new Error("缺少 ziliaofenxi-c7-p3-fraction-table");
  }
  const c7p3Rows = clone(c7p3.rows ?? []);
  const row = c7p3Rows[3];
  if (!row || row.length < 6) {
    throw new Error("c7-p3 百化分表第 4 行结构不符合预期");
  }
  row[3] = "22.2%";
  row[4] = "2/9";
  row[5] = "2/11";
  addFields(patches, "ziliaofenxi-c7-p3", c7p3.id, {
    columns: [
      "增速",
      "对应1/n",
      "增量占现期比例",
      "百分数",
      "对应1/n",
      "增量占现期比例",
    ],
    rows: c7p3Rows,
  });

  const c4p2Table = byId.get("c4-p2-fraction-table");
  if (!c4p2Table || !isBlockOfType(c4p2Table, "table")) {
    throw new Error("缺少 c4-p2-fraction-table");
  }
  const c4p2Rows = clone(c4p2Table.rows ?? []);
  const c4p2Row = c4p2Rows[4];
  if (!c4p2Row || c4p2Row.length < 4) {
    throw new Error("c4-p2 百化分表第 5 行结构不符合预期");
  }
  const fraction = c4p2Row[3];
  if (!Array.isArray(fraction)) {
    throw new Error("c4-p2 366 对应关系不是富文本数组");
  }
  const token = fraction[0];
  if (!isRecord(token) || !isRecord(token.fraction)) {
    throw new Error("c4-p2 366 对应关系缺少 fraction");
  }
  const fractionRecord = token.fraction as unknown as Record<string, unknown>;
  fractionRecord.denominator = "30";
  addFields(patches, "ziliaofenxi-c4-p2", c4p2Table.id, {
    rows: c4p2Rows,
  });

  const c4p2Examples = byId.get("c4-p2-fraction-examples");
  if (!c4p2Examples || !isBlockOfType(c4p2Examples, "accordion")) {
    throw new Error("缺少 c4-p2-fraction-examples");
  }
  const examples = clone(c4p2Examples as RawAccordionBlock);
  const replaced = replaceTextDeep(examples.items, "11/3", "11/30");
  if (replaced !== 1) {
    throw new Error(
      `c4-p2 例子中 11/3 替换次数异常：${replaced}（期望 1）`,
    );
  }
  addFields(patches, "ziliaofenxi-c4-p2", c4p2Examples.id, {
    items: examples.items,
  });

  const c11p2 = byId.get("ziliaofenxi-c11-p2-formula");
  if (!c11p2 || !isBlockOfType(c11p2, "formula")) {
    throw new Error("缺少 ziliaofenxi-c11-p2-formula");
  }
  const formula = clone(c11p2 as RawFormulaBlock);
  formula.items[2] = {
    label: "计算模型（文字类比）",
    formula:
      "\\text{平均数增长率}=\\frac{\\Delta}{1+r_2},\\quad \\Delta=r_1-r_2",
    note: [
      {
        text: "把 r₁-r₂ 当作增量 Δ，把 1+r₂ 当作基期倍数：平均数增长率 = 增量 ÷ 基期倍数。",
      },
      {
        text: "数值例：r₁=8%、r₂=5% 时，(8%-5%)/(1+5%)≈2.86%。",
      },
    ],
  };
  addFields(patches, "ziliaofenxi-c11-p2", c11p2.id, {
    items: formula.items,
  });
}

function emitPatches(rows: QuestionRow[], pages: RawPage[]): void {
  const patches = buildQuestionPatches(rows);
  addStaticBlockPatches(pages, patches);

  if (!existsSync(PATCH_DIR)) mkdirSync(PATCH_DIR, { recursive: true });

  const pageIds = pages
    .map((page) => page.id)
    .filter((pageId) => patches.has(pageId));
  const manifest = pageIds.map((pageId) => `${pageId}.json`);

  for (const pageId of pageIds) {
    const pagePatches = patches.get(pageId);
    if (!pagePatches) continue;
    const page = pages.find((item) => item.id === pageId);
    if (!page) throw new Error(`找不到页面 ${pageId}`);
    const blockOrder = new Map(
      page.blocks.map((block, index) => [block.id, index]),
    );
    const entries = [...pagePatches.entries()]
      .sort(
        (left, right) =>
          (blockOrder.get(left[0]) ?? Number.MAX_SAFE_INTEGER) -
          (blockOrder.get(right[0]) ?? Number.MAX_SAFE_INTEGER),
      )
      .map(([blockId, set]) => ({ blockId, set }));

    writeFileSync(
      path.join(PATCH_DIR, `${pageId}.json`),
      `${JSON.stringify({ pageId, patches: entries }, null, 2)}\n`,
      "utf8",
    );
  }

  writeFileSync(
    path.join(PATCH_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  const patchCount = [...patches.values()].reduce(
    (sum, pagePatches) => sum + pagePatches.size,
    0,
  );
  console.log(
    `[emit] ${pageIds.length} 个页面 / ${patchCount} 条 block 补丁 → ${path.relative(DASHBOARD_ROOT, PATCH_DIR)}`,
  );
  console.log(
    `[emit] manifest：${manifest.length} 个文件；下一步：npm run tutorial:patch -- --tutorial ziliaofenxi`,
  );
}

// ---------------------------------------------------------------------------
// --verify
// ---------------------------------------------------------------------------

interface FractionValue {
  numerator: string;
  denominator: string;
}

function parsePercent(value: unknown): number | null {
  const text = textOf(value).trim();
  if (!text.endsWith("%")) return null;
  const number = Number(text.slice(0, -1));
  return Number.isFinite(number) ? number / 100 : null;
}

function parseFraction(value: unknown): FractionValue | null {
  if (typeof value === "string") {
    const match = value.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/u);
    if (match?.[1] && match[2]) {
      return { numerator: match[1], denominator: match[2] };
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseFraction(item);
      if (parsed) return parsed;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  if (isRecord(value.fraction)) {
    const numerator = textOf(value.fraction.numerator);
    const denominator = textOf(value.fraction.denominator);
    if (numerator && denominator) return { numerator, denominator };
  }
  return null;
}

function fractionNumber(value: FractionValue): number {
  return Number(value.numerator) / Number(value.denominator);
}

function verifyC7p3Table(pages: RawPage[]): void {
  const page = pages.find((item) => item.id === "ziliaofenxi-c7-p3");
  if (!page) throw new Error("缺少 ziliaofenxi-c7-p3");
  const block = page.blocks.find(
    (item) => item.id === "ziliaofenxi-c7-p3-fraction-table",
  );
  if (!block || !isBlockOfType(block, "table")) {
    throw new Error("缺少 c7-p3 百化分表");
  }
  const rows = block.rows ?? [];
  let checked = 0;
  for (const [index, row] of rows.entries()) {
    for (const offset of [0, 3] as const) {
      const percent = parsePercent(row[offset]);
      if (percent === null) continue;
      const inc = parseFraction(row[offset + 2]);
      if (!inc) throw new Error(`c7-p3 第 ${index + 1} 行缺少增量占比`);
      const expected = percent / (1 + percent);
      const actual = fractionNumber(inc);
      if (Math.abs(expected - actual) > 0.001) {
        throw new Error(
          `c7-p3 第 ${index + 1} 行 r/(1+r) 不成立：${percent} → ${actual}（期望 ${expected.toFixed(4)}）`,
        );
      }
      checked += 1;
    }
  }
  console.log(`[verify] c7-p3 百化分表 ${checked}/${checked} 行 r/(1+r) 通过`);
}

function verifyC4p2Table(pages: RawPage[]): void {
  const page = pages.find((item) => item.id === "ziliaofenxi-c4-p2");
  if (!page) throw new Error("缺少 ziliaofenxi-c4-p2");
  const block = page.blocks.find((item) => item.id === "c4-p2-fraction-table");
  if (!block || !isBlockOfType(block, "table")) {
    throw new Error("缺少 c4-p2 百化分表");
  }
  const row = (block.rows ?? [])[4];
  if (!row) throw new Error("c4-p2 缺少第 5 行");
  const fraction = parseFraction(row[3]);
  if (!fraction) throw new Error("c4-p2 第 5 行缺少 11/30");
  if (fraction.numerator !== "11" || fraction.denominator !== "30") {
    throw new Error(
      `c4-p2 第 5 行应为 11/30，实际 ${fraction.numerator}/${fraction.denominator}`,
    );
  }

  const pageText = JSON.stringify(page);
  if (/11\/3(?!0)/u.test(pageText)) {
    throw new Error("c4-p2 仍残留 11/3");
  }
  if (!pageText.includes("11/30")) {
    throw new Error("c4-p2 例子未改为 11/30");
  }
  console.log("[verify] c4-p2 366 ↔ 11/30、例子 357→366 已修正（无 11/3 残留）");
}

function verifyC11p2Formula(pages: RawPage[]): void {
  const page = pages.find((item) => item.id === "ziliaofenxi-c11-p2");
  if (!page) throw new Error("缺少 ziliaofenxi-c11-p2");
  const block = page.blocks.find(
    (item) => item.id === "ziliaofenxi-c11-p2-formula",
  );
  if (!block || !isBlockOfType(block, "formula")) {
    throw new Error("缺少 c11-p2 公式块");
  }
  const item = block.items[2];
  if (!item) throw new Error("c11-p2 缺少计算模型项");
  if (item.formula.includes("现期") || item.formula.includes("\\approx")) {
    throw new Error(`c11-p2 计算模型仍含量纲错误：${item.formula}`);
  }
  const note = textOf(item.note);
  if (!note.includes("2.86%")) {
    throw new Error("c11-p2 计算模型缺少 2.86% 数值例");
  }
  console.log("[verify] c11-p2 计算模型无“现期/(1+r)”等式，数值例 2.86%");
}

function verifyDuplicates(pages: RawPage[]): void {
  const rows = buildRows(pages);
  annotateDuplicates(rows);
  const groups = new Map<string, QuestionRow[]>();
  for (const row of rows) {
    const key = `${normalizeStem(row.block)}|${row.block.stemMedia?.src ?? ""}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const duplicateGroups = [...groups.values()].filter(
    (group) => group.length > 1,
  );
  const reviews = rows.filter((row) => row.duplicateRole === "review").length;
  const variants = rows.filter(
    (row) => row.duplicateRole === "variant",
  ).length;
  for (const group of duplicateGroups) {
    const original = group.find((row) => row.duplicateRole === "original");
    if (!original) {
      throw new Error(
        `重复组缺少原题：${group.map((row) => row.block.id).join(" / ")}`,
      );
    }
    if (original.block.reviewOf || original.block.variantOf) {
      throw new Error(`原题不应带 reviewOf/variantOf：${original.block.id}`);
    }
    for (const row of group) {
      if (row === original) continue;
      if (row.duplicateRole !== "review" && row.duplicateRole !== "variant") {
        throw new Error(`重复题未标记：${row.pageId}#${row.block.id}`);
      }
      const expectedField =
        row.duplicateRole === "review" ? "reviewOf" : "variantOf";
      const actual =
        row.duplicateRole === "review"
          ? row.block.reviewOf
          : row.block.variantOf;
      if (actual !== original.block.id) {
        throw new Error(
          `${row.pageId}#${row.block.id} ${expectedField}=${String(actual)}，期望 ${original.block.id}`,
        );
      }
    }
  }
  if (duplicateGroups.length !== 9) {
    throw new Error(`重复组应为 9 组，实际 ${duplicateGroups.length}`);
  }
  console.log(
    `[verify] 重复题 ${duplicateGroups.length} 组：reviewOf=${reviews} / variantOf=${variants}`,
  );
}

function verifySource(rows: QuestionRow[]): void {
  const trueRows = rows.filter((row) => row.block.isRealQuestion === true);
  const falseRows = rows.filter((row) => row.block.isRealQuestion !== true);
  const untraceable = trueRows.filter((row) => {
    const source =
      typeof row.block.source === "string" ? row.block.source.trim() : "";
    return !hasYearOrExam(source);
  });
  const empty = rows.filter(
    (row) =>
      typeof row.block.source !== "string" || row.block.source.trim() === "",
  );
  if (rows.length !== 297) {
    throw new Error(`例题数应为 297，实际 ${rows.length}`);
  }
  if (untraceable.length > 0) {
    throw new Error(
      `仍有 ${untraceable.length} 道 true 来源不可追溯：${untraceable
        .slice(0, 5)
        .map((row) => `${row.pageId}#${row.block.id}`)
        .join("、")}`,
    );
  }
  if (empty.length > 0) {
    throw new Error(
      `仍有 ${empty.length} 道 source 为空：${empty
        .slice(0, 5)
        .map((row) => `${row.pageId}#${row.block.id}`)
        .join("、")}`,
    );
  }
  console.log(
    `[verify] 来源：297 题，true=${trueRows.length}（全部可追溯），false=${falseRows.length}，空 source=0`,
  );
}

function verifyComparison(pages: RawPage[]): void {
  const pageById = new Map(pages.map((page) => [page.id, page]));
  let progress = emptyProgress();
  const rows: string[] = [];

  for (const pageId of COMPARISON_PAGES) {
    const page = pageById.get(pageId);
    if (!page) throw new Error(`缺少页面 ${pageId}`);
    const pageBlocks: TutorialLearningBlock[] = page.blocks
      .filter((block) => block.type === "example-reveal")
      .map((block) => ({
        id: block.id,
        type: block.type,
        ...(typeof (block as RawExampleRevealBlock).title === "string"
          ? { title: (block as RawExampleRevealBlock).title }
          : {}),
        ...(typeof (block as RawExampleRevealBlock).source === "string"
          ? { source: (block as RawExampleRevealBlock).source }
          : {}),
      }));

    for (const block of page.blocks) {
      if (!isBlockOfType(block, "example-reveal")) continue;
      const expected = COMPARISON_ANSWERS.get(block.id);
      if (!expected) continue;

      const options = block.options ?? [];
      const keys = options.map((option) => option.key).join("");
      if (keys !== "AB") {
        throw new Error(`${block.id} options 不是 A/B：${keys || "<空>"}`);
      }
      if (block.answer !== expected) {
        throw new Error(
          `${block.id} answer=${block.answer}，期望 ${expected}`,
        );
      }
      if (block.isRealQuestion !== false) {
        throw new Error(`${block.id} isRealQuestion 应为 false`);
      }
      if (block.source !== "讲义练习·分数比较") {
        throw new Error(
          `${block.id} source=${String(block.source)}，期望 讲义练习·分数比较`,
        );
      }

      progress = setAnswerInProgress(progress, block.id, {
        choice: block.answer,
        correct: true,
        at: 1,
      });
      const answer = progress.answers[block.id];
      if (!answer || answer.correct !== true || answer.choice !== expected) {
        throw new Error(`${block.id} 提交后答案状态不正确`);
      }
      const attempts = progress.attempts[block.id] ?? [];
      if (attempts.length !== 1 || attempts[0]?.attempt !== 1) {
        throw new Error(`${block.id} attempt 记录不正确`);
      }

      rows.push(
        [
          pageId,
          block.id,
          block.answer,
          keys,
          answer.choice,
          String(answer.correct),
        ].join("\t"),
      );
    }

    const summary = summarizePageLearning(pageBlocks, progress);
    const expectedAnswered = page.blocks.filter(
      (block) =>
        isBlockOfType(block, "example-reveal") &&
        COMPARISON_ANSWERS.has(block.id),
    ).length;
    if (summary.answered !== expectedAnswered) {
      throw new Error(
        `${pageId} 已答 ${summary.answered}，期望 ${expectedAnswered}`,
      );
    }
    if (summary.wrong !== 0) {
      throw new Error(`${pageId} 出现 ${summary.wrong} 道错答`);
    }
  }

  console.log("[verify] 13 道比较题：");
  console.log("page\tblock\tanswer\toptions\tchoice\tcorrect");
  for (const row of rows) console.log(row);
  console.log("[verify] 13/13 可选 A/B、提交 correct=true、页内 answered 正确");
}

function verifySharedMedia(rows: QuestionRow[]): void {
  for (const blockId of SHARED_MEDIA_BLOCKS) {
    const row = rows.find((item) => item.block.id === blockId);
    if (!row) throw new Error(`缺少 sharedMedia 题 ${blockId}`);
    if (row.block.sharedMedia !== true) {
      throw new Error(`${blockId} 未标 sharedMedia`);
    }
  }
  console.log(
    `[verify] sharedMedia 白名单 ${SHARED_MEDIA_BLOCKS.size} 条：c6 q22/q23 共用同一材料图`,
  );
}

function runVerify(pages: RawPage[]): void {
  verifyC7p3Table(pages);
  verifyC4p2Table(pages);
  verifyC11p2Formula(pages);
  verifyDuplicates(pages);
  const rows = buildRows(pages);
  verifySource(rows);
  verifyComparison(pages);
  verifySharedMedia(rows);
  console.log("[verify] PASS");
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const pages = loadPages();
const rows = buildRows(pages);
annotateDuplicates(rows);

const stageIndex = args.indexOf("--from-stage");
if (stageIndex >= 0) {
  const stageDir = args[stageIndex + 1];
  if (!stageDir) {
    throw new Error("--from-stage 需要一个 M33 前内容目录（如 .zcode-site/stage/content/ziliaofenxi）");
  }
  writeRecoveryCsv(path.resolve(DASHBOARD_ROOT, stageDir));
} else if (args.includes("--verify")) {
  runVerify(pages);
} else if (args.includes("--emit-patches")) {
  // 只生成补丁，不回写审计 CSV：CSV 是“修复前”的证据，不能被后一次 emit 覆盖。
  summarize(rows, false);
  emitPatches(rows, pages);
} else {
  writeCsv(rows);
  summarize(rows);
}
