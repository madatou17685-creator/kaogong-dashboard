import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  RawCalloutBlock,
  RawExampleRevealBlock,
  RawOutline,
  RawOutlinePage,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawSectionHeadingBlock,
  RawTableBlock,
  RawTableCell,
  RawTableData,
  RawTocNode,
  TutorialManifest,
} from "../raw-types.ts";
import { YITUOWU_LESSONS } from "./course.ts";
import type { YituowuLessonPlan } from "./helpers.ts";

const FORBIDDEN_TEXT_RE =
  /待复核|待核|待补充|TODO|FIXME|TBD|暂缺|来源待考|占位|aa\.a%|example-reveal|block\s*id|\b(?:qq\d+|q\d{2,3})\b|Wait|等等|等一下|？不行|？不对|重排：|试试 /iu;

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
  assertNoLeakedTokens(paragraphText(block.stem), `${loc}.stem`);
  assertNoLeakedTokens(paragraphsText(block.analysis), `${loc}.analysis`);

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

function validatePage(page: RawPage): {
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
      const b = block as RawExampleRevealBlock;
      validateExampleRevealBlock(b, page.id);
      if (b.stemTable) stemTables += 1;
    } else if (block.type === "prose") {
      const b = block as RawProseBlock;
      assertNoLeakedTokens(paragraphsText(b.paragraphs), `${page.id}#${b.id}`);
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

  for (const lesson of YITUOWU_LESSONS) {
    const page: RawPage = lesson.page;
    const stats = validatePage(page);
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
