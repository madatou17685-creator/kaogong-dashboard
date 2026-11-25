import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  RawCalloutBlock,
  RawExampleRevealBlock,
  RawMaterialGroup,
  RawOutline,
  RawOutlinePage,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawSectionHeadingBlock,
  RawSudokuSpec,
  RawTableBlock,
  RawTableCell,
  RawTableData,
  RawTocNode,
  TutorialManifest,
} from "../raw-types.ts";
import { YITUOWU_LESSONS } from "./course.ts";
import type { YituowuLessonPlan } from "./helpers.ts";

const FORBIDDEN_TEXT_RE =
  /待复核|待核|待补充|TODO|FIXME|TBD|暂缺|来源待考|占位|aa\.a%|example-reveal|block\s*id|\b(?:qq\d+|q\d{2,3})\b|Wait|等等|等一下|？不行|\?不行|？不对|\?不对|\? 不|？不[，,]|[(（]不[，,]|等下[：:]|话——|手误|温馨提示|手写整理|纠错核验|共同题干同上|偶把|误印|重排：|试试 /iu;

const FORBIDDEN_SOURCE_SPOILER_RE =
  /绑定|推矛盾|占格|排他|顺推|逆否|满额|隔离|大跨度|相交|对称|圆桌|标准分组|交集|组空间|分情况|前件假|分类分组|双层分组|伴随|一一对应|直言命题|两难|全管型|至多至少|代入排除|直推|纯顺序|队列练习|分组练习|队列\+分组练习/u;

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function paragraphText(input: string | RawRichParagraph | undefined): string {
  if (!input) return "";
  if (typeof input === "string") return input;
  return input.map((r) => r.text).join("");
}

function paragraphsText(paragraphs: RawRichParagraphs): string {
  return paragraphs.map((runs) => runs.map((r) => r.text).join("")).join("\n");
}

function cellText(cell: RawTableCell): string {
  if (typeof cell === "string") return cell;
  if (Array.isArray(cell)) return cell.map((r) => r.text).join("");
  return paragraphText(cell.content);
}

function assertTableIntegrity(table: RawTableData, location: string): void {
  const columns = table.columns ?? [];
  const rows = table.rows ?? [];
  const colCount = columns.length;
  if (colCount === 0) {
    throw new Error(`${location}: table has 0 columns`);
  }
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.length !== colCount) {
      throw new Error(
        `${location}: row ${i} has ${row?.length ?? 0} cells, expected ${colCount}`,
      );
    }
    for (const cell of row) {
      const text = cellText(cell);
      if (FORBIDDEN_TEXT_RE.test(text)) {
        throw new Error(`${location}: forbidden token in table cell: ${text}`);
      }
    }
  }
}

function assertNoLeakedTokens(text: string, location: string): void {
  const match = text.match(FORBIDDEN_TEXT_RE);
  if (match) {
    throw new Error(
      `${location}: forbidden placeholder/id token "${match[0]}" found`,
    );
  }
}

const SKIP_SCAN_KEYS = new Set([
  "id",
  "type",
  "variant",
  "layout",
  "tone",
  "rootTone",
  "targetPageId",
  "targetBlockId",
  "defaultMode",
  "sourceQuestionId",
  "kind",
  "status",
  "checks",
  "optionKey",
  "answer",
  "isAnswer",
]);

function scanBlockText(node: unknown, location: string): void {
  if (typeof node === "string") {
    assertNoLeakedTokens(node, location);
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      scanBlockText(node[i], `${location}[${i}]`);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_SCAN_KEYS.has(key)) continue;
      scanBlockText(value, `${location}.${key}`);
    }
  }
}

function validateMaterialGroup(mg: RawMaterialGroup, loc: string): void {
  if (!mg.id.trim() || !mg.title.trim()) {
    throw new Error(`${loc}.materialGroup: missing id or title`);
  }
  const stemText = paragraphText(mg.stem).trim();
  if (stemText.length === 0) {
    throw new Error(`${loc}.materialGroup: empty stem`);
  }
  assertNoLeakedTokens(mg.title, `${loc}.materialGroup.title`);
  assertNoLeakedTokens(stemText, `${loc}.materialGroup.stem`);
  if (
    !Number.isInteger(mg.questionIndex) ||
    !Number.isInteger(mg.totalInGroup) ||
    mg.questionIndex < 1 ||
    mg.questionIndex > mg.totalInGroup
  ) {
    throw new Error(
      `${loc}.materialGroup: invalid questionIndex ${mg.questionIndex}/${mg.totalInGroup}`,
    );
  }
  if (mg.stemTable) {
    assertTableIntegrity(mg.stemTable, `${loc}.materialGroup.stemTable`);
  }
}

function validateSudokuSpec(spec: RawSudokuSpec, loc: string): void {
  const { size, symbols, cells, regions } = spec;
  if (size !== 4 && size !== 5 && size !== 6) {
    throw new Error(`${loc}.sudokuSpec: invalid size ${size}`);
  }
  if (symbols.length !== size) {
    throw new Error(
      `${loc}.sudokuSpec: symbols.length=${symbols.length} != size=${size}`,
    );
  }
  if (cells.length !== size || cells.some((r) => r.length !== size)) {
    throw new Error(`${loc}.sudokuSpec: cells matrix must be ${size}x${size}`);
  }
  if (regions) {
    if (regions.length !== size || regions.some((r) => r.length !== size)) {
      throw new Error(
        `${loc}.sudokuSpec: regions matrix must be ${size}x${size}`,
      );
    }
    const counts = new Map<number, number>();
    for (const row of regions) {
      for (const id of row) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const [rid, cnt] of counts) {
      if (cnt !== size) {
        throw new Error(
          `${loc}.sudokuSpec: region ${rid} has ${cnt} cells, expected ${size}`,
        );
      }
    }
  }
}

function validateExampleRevealBlock(
  block: RawExampleRevealBlock,
  pageId: string,
): void {
  const loc = `${pageId}#${block.id}`;
  const options = block.options ?? [];
  if (options.length !== 4 && options.length !== 5) {
    throw new Error(
      `${loc}: expected 4 or 5 options, got ${options.length}`,
    );
  }
  const keys = new Set(options.map((opt) => opt.key));
  if (!keys.has(block.answer)) {
    throw new Error(`${loc}: answer "${block.answer}" not in option keys`);
  }
  const analysisLen = paragraphsText(block.analysis).trim().length;
  if (analysisLen < 80) {
    throw new Error(
      `${loc}: analysis length ${analysisLen} is shorter than 80 chars`,
    );
  }
  assertNoLeakedTokens(block.title ?? "", `${loc}.title`);
  assertNoLeakedTokens(block.source ?? "", `${loc}.source`);
  const srcMatch = (block.source ?? "").match(FORBIDDEN_SOURCE_SPOILER_RE);
  if (srcMatch) {
    throw new Error(
      `${loc}.source: method spoiler "${srcMatch[0]}" found in source="${block.source}"`,
    );
  }
  assertNoLeakedTokens(paragraphText(block.stem), `${loc}.stem`);
  assertNoLeakedTokens(paragraphsText(block.analysis), `${loc}.analysis`);

  if (block.materialGroup) {
    validateMaterialGroup(block.materialGroup, loc);
  }
  if (block.sudokuSpec) {
    validateSudokuSpec(block.sudokuSpec, loc);
  }

  for (const opt of options) {
    const noteStr = paragraphText(opt.note);
    if (noteStr.trim().length === 0) {
      throw new Error(`${loc}: option ${opt.key} missing note`);
    }
    assertNoLeakedTokens(paragraphText(opt.text), `${loc}.opt(${opt.key}).text`);
    assertNoLeakedTokens(noteStr, `${loc}.opt(${opt.key}).note`);
    const expectedTone = opt.key === block.answer ? "positive" : "negative";
    if (opt.noteTone !== expectedTone) {
      throw new Error(
        `${loc}: option ${opt.key} noteTone="${opt.noteTone}", expected "${expectedTone}"`,
      );
    }
  }

  if (block.stemTable) {
    assertTableIntegrity(block.stemTable, `${loc}.stemTable`);
  }
}

function validatePage(
  page: RawPage,
  knownPageIds: ReadonlySet<string>,
): {
  blocks: number;
  questions: number;
  tables: number;
  stemTables: number;
} {
  let questions = 0;
  let tables = 0;
  let stemTables = 0;

  assertNoLeakedTokens(page.title, `${page.id}.title`);
  assertNoLeakedTokens(page.subtitle ?? "", `${page.id}.subtitle`);
  assertNoLeakedTokens(paragraphText(page.intro), `${page.id}.intro`);

  const questionIds = new Set<string>();
  const workedExamples: Array<{
    id: string;
    sourceQuestionId?: string;
    steps?: unknown[];
    takeaway?: string;
  }> = [];

  for (const block of page.blocks) {
    if (block.type === "section-heading") {
      const b = block as RawSectionHeadingBlock;
      assertNoLeakedTokens(b.title ?? "", `${page.id}#${b.id}.title`);
      assertNoLeakedTokens(b.subtitle ?? "", `${page.id}#${b.id}.subtitle`);
    } else if (block.type === "callout") {
      const b = block as RawCalloutBlock;
      assertNoLeakedTokens(b.title ?? "", `${page.id}#${b.id}.title`);
      assertNoLeakedTokens(
        paragraphsText(b.content),
        `${page.id}#${b.id}.content`,
      );
    } else if (block.type === "table") {
      tables += 1;
      assertTableIntegrity(block as RawTableBlock, `${page.id}#${block.id}`);
    } else if (block.type === "example-reveal") {
      questions += 1;
      questionIds.add(block.id);
      const b = block as RawExampleRevealBlock;
      validateExampleRevealBlock(b, page.id);
      if (b.stemTable) stemTables += 1;
    } else if (block.type === "prose") {
      const b = block as RawProseBlock;
      assertNoLeakedTokens(paragraphsText(b.paragraphs), `${page.id}#${b.id}`);
    } else {
      scanBlockText(block, `${page.id}#${block.id}`);
      if (block.type === "worked-example") {
        workedExamples.push(
          block as {
            id: string;
            sourceQuestionId?: string;
            steps?: unknown[];
            takeaway?: string;
          },
        );
      } else if (block.type === "mind-map") {
        const b = block as { branches?: unknown[] };
        if (!Array.isArray(b.branches) || b.branches.length === 0) {
          throw new Error(`${page.id}#${block.id}: mind-map branches empty`);
        }
      } else if (block.type === "checklist") {
        const b = block as { items?: unknown[] };
        if (!Array.isArray(b.items) || b.items.length === 0) {
          throw new Error(`${page.id}#${block.id}: checklist items empty`);
        }
      } else if (block.type === "cta-panel") {
        const b = block as {
          actions?: Array<{ label?: string; targetPageId?: string }>;
        };
        for (const action of b.actions ?? []) {
          if (!action.targetPageId || !knownPageIds.has(action.targetPageId)) {
            throw new Error(
              `${page.id}#${block.id}: invalid cta targetPageId "${action.targetPageId ?? ""}"`,
            );
          }
        }
      }
    }
  }

  for (const we of workedExamples) {
    if (!we.sourceQuestionId || !questionIds.has(we.sourceQuestionId)) {
      throw new Error(
        `${page.id}#${we.id}: worked-example sourceQuestionId="${we.sourceQuestionId ?? ""}" not found in page questions`,
      );
    }
    if (!Array.isArray(we.steps) || we.steps.length < 2) {
      throw new Error(`${page.id}#${we.id}: worked-example needs >= 2 steps`);
    }
    if (!we.takeaway || we.takeaway.trim().length === 0) {
      throw new Error(`${page.id}#${we.id}: worked-example takeaway empty`);
    }
  }

  return {
    blocks: page.blocks.length,
    questions,
    tables,
    stemTables,
  };
}

function buildOutline(lessons: readonly YituowuLessonPlan[]): RawOutline {
  const toc: RawTocNode[] = [];
  const pages: RawOutlinePage[] = [];

  const chapterIndexMap = new Map<string, number>();
  for (const lesson of lessons) {
    let chapIdx = chapterIndexMap.get(lesson.chapterTitle);
    if (chapIdx === undefined) {
      chapIdx = toc.length + 1;
      chapterIndexMap.set(lesson.chapterTitle, chapIdx);
      toc.push({
        id: `yituowu-chap-${chapIdx}`,
        title: lesson.chapterTitle,
        level: 0,
        children: [],
      });
    }
    const parent = toc[chapIdx - 1];
    if (!parent?.children) {
      throw new Error(
        `Missing chapter children container for ${lesson.chapterTitle}`,
      );
    }
    parent.children.push({
      id: lesson.id,
      title: lesson.title,
      level: 1,
      pageId: lesson.id,
      accessLevel: "full",
      accessible: true,
    });
    pages.push({
      id: lesson.id,
      nodeId: lesson.id,
      title: lesson.title,
      accessLevel: "full",
      accessible: true,
    });
  }

  return {
    tutorial: {
      id: 9002,
      tutorialKey: "yituowu",
      title: "一拖五（薛睿）· 国考组合排列突破（8 章 26 讲）",
      subtitle: "判断推理 · 队列、分组、混合、数独与 17 套真题模拟演练",
      description:
        "基于薛睿 2027 国考一拖五系统理论课讲义、课堂笔记及 17 套精选练习题库编制，覆盖前置逻辑、队列型、分组型、队列+分组混合型、数独变体及全套 75 问真题实战。",
      categoryCode: "xingce-panduan-yituowu",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: lessons[0]?.id ?? "yituowu-c1-p1",
    toc,
    pages,
  };
}

export interface BuildYituowuResult {
  outDir: string;
  pageCount: number;
  questionCount: number;
  tableCount: number;
  stemTableCount: number;
}

export function buildYituowuTutorial(outDir: string): BuildYituowuResult {
  const pagesDir = path.join(outDir, "pages");
  fs.mkdirSync(pagesDir, { recursive: true });

  for (const existing of fs.readdirSync(pagesDir)) {
    if (existing.endsWith(".json")) {
      fs.unlinkSync(path.join(pagesDir, existing));
    }
  }

  const outline = buildOutline(YITUOWU_LESSONS);
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  fs.writeFileSync(path.join(outDir, "outline.json"), outlineJson, "utf8");

  let totalBlocks = 0;
  let totalQuestions = 0;
  let totalTables = 0;
  let totalStemTables = 0;
  const pageHashes: string[] = [];

  const knownPageIds = new Set(YITUOWU_LESSONS.map((l) => l.id));

  for (const lesson of YITUOWU_LESSONS) {
    const page: RawPage = lesson.page;
    const stats = validatePage(page, knownPageIds);
    totalBlocks += stats.blocks;
    totalQuestions += stats.questions;
    totalTables += stats.tables;
    totalStemTables += stats.stemTables;

    const pageJson = `${JSON.stringify(page, null, 2)}\n`;
    pageHashes.push(`${lesson.id}:${sha256(pageJson)}`);
    fs.writeFileSync(
      path.join(pagesDir, `${lesson.id}.json`),
      pageJson,
      "utf8",
    );
  }

  const manifest: TutorialManifest = {
    source: "packages/tutorial/src/yituowu/course.ts",
    tutorialKey: "yituowu",
    fetchedAt: new Date().toISOString(),
    outlinePageCount: outline.pages.length,
    importedPageCount: YITUOWU_LESSONS.length,
    pages: YITUOWU_LESSONS.map((l) => l.id),
    counts: {
      pages: YITUOWU_LESSONS.length,
      blocks: totalBlocks,
      questions: totalQuestions,
      tables: totalTables,
      stemTables: totalStemTables,
      formulas: 0,
      fractions: 0,
      hintTerms: 0,
      images: 0,
      materialHighlights: 0,
      pdfPages: 0,
      shenlunMaterials: 0,
      shenlunQuestions: 0,
      shenlunReferences: 0,
      shenlunRubricPoints: 0,
      shenlunGuides: 0,
      unknownBlocks: 0,
    },
    missingAssets: [],
    hashes: {
      outline: sha256(outlineJson),
      pages: sha256(pageHashes.join("\n")),
      assets: sha256(""),
    },
  };

  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  return {
    outDir,
    pageCount: YITUOWU_LESSONS.length,
    questionCount: totalQuestions,
    tableCount: totalTables,
    stemTableCount: totalStemTables,
  };
}
