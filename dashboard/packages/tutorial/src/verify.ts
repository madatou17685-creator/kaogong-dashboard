/**
 * 教程内容校验（T9.2 骨架）
 *
 * 原则：
 *  - 以 manifest 为准，但**不写死 42**：部分导入时校验实际页数
 *  - 只读文件，不写数据库、不发网络请求
 *  - 失败返回可复现的 detail（文件 + 字段）
 */
import { existsSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_CONTENT_DIR,
  loadTutorialIndex,
  loadTutorialPage,
  readManifest,
  readOutline,
} from "./loader.ts";
import { aggregateTutorialCounts } from "./stats.ts";
import type { RawBlock, RawPage, TutorialCounts } from "./raw-types.ts";
import { isBlockOfType } from "./raw-types.ts";

export interface TutorialVerifyCheck {
  id: string;
  ok: boolean;
  detail: string;
}

export interface TutorialVerifyResult {
  ok: boolean;
  checks: TutorialVerifyCheck[];
  counts: TutorialCounts;
  importedPages: number;
  outlinePages: number;
  missingAssets: number;
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function walkSrcValues(value: unknown, out: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) walkSrcValues(item, out);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "src" && typeof child === "string") out.push(child);
    walkSrcValues(child, out);
  }
}

function collectMarkerIds(page: RawPage): {
  markers: Set<string>;
  controls: Set<string>;
} {
  const markers = new Set<string>();
  const controls = new Set<string>();

  for (const block of page.blocks) {
    if (!isBlockOfType(block, "material-highlight")) continue;
    for (const paragraph of block.paragraphs) {
      for (const token of paragraph.content) {
        if (token.markerId) markers.add(token.markerId);
      }
    }
    for (const control of block.controls) controls.add(control.id);
  }

  return { markers, controls };
}

function blockIds(page: RawPage): Set<string> {
  return new Set(page.blocks.map((block) => block.id));
}

function checkTables(page: RawPage): string[] {
  const problems: string[] = [];

  const isCellObject = (value: unknown): value is Record<string, unknown> =>
    isRecord(value) && !Array.isArray(value);

  const inspect = (table: unknown, label: string): void => {
    if (!isRecord(table)) return;

    const sections = table.sections;
    if (Array.isArray(sections)) {
      for (const [index, section] of sections.entries()) {
        inspect(section, `${label}.sections[${index}]`);
      }
    }

    const columns = table.columns;
    const rows = table.rows;
    if (!Array.isArray(columns) || !Array.isArray(rows)) return;

    const remaining = new Array<number>(columns.length).fill(0);

    for (const [rowIndex, row] of rows.entries()) {
      if (!Array.isArray(row)) {
        problems.push(`${page.id} ${label} 第 ${rowIndex + 1} 行不是数组`);
        continue;
      }

      const occupied = remaining.map((count) => count > 0);
      const newSpans = new Array<number>(columns.length).fill(0);
      let cursor = 0;
      let overflow = false;

      for (const [cellIndex, cell] of row.entries()) {
        const object = isCellObject(cell) ? cell : undefined;
        if (object?.hidden) continue;

        while (cursor < columns.length && occupied[cursor]) cursor += 1;

        let span =
          object && typeof object.colSpan === "number" ? object.colSpan : 1;

        // 首格对象隐式合并剩余列（如“同比增长（%）”占两列）
        if (
          cellIndex === 0 &&
          row.length < columns.length &&
          object &&
          typeof object.colSpan !== "number" &&
          cursor === 0
        ) {
          span += columns.length - row.length;
        }

        if (cursor + span > columns.length) {
          overflow = true;
          break;
        }

        for (let offset = 0; offset < span; offset += 1) {
          occupied[cursor + offset] = true;
          if (object && typeof object.rowSpan === "number" && object.rowSpan > 1) {
            newSpans[cursor + offset] = object.rowSpan - 1;
          }
        }
        cursor += span;
      }

      if (overflow || !occupied.every(Boolean)) {
        problems.push(
          `${page.id} ${label} 第 ${rowIndex + 1} 行未铺满 ${columns.length} 列`,
        );
      }

      for (let index = 0; index < columns.length; index += 1) {
        const next = newSpans[index] ?? 0;
        remaining[index] =
          next > 0 ? next : Math.max(0, (remaining[index] ?? 0) - 1);
      }
    }
  };

  for (const block of page.blocks) {
    if (block.type === "table") inspect(block, block.id);
    if (isBlockOfType(block, "example-reveal")) {
      inspect(block.stemTable, `${block.id}.stemTable`);
    }
  }

  return problems;
}

function checkQuestions(page: RawPage): string[] {
  const problems: string[] = [];
  for (const block of page.blocks) {
    if (!isBlockOfType(block, "example-reveal")) continue;
    const options = block.options ?? [];
    const keys = options.map((option) => option.key);
    if (keys.length > 0 && !keys.includes(block.answer)) {
      problems.push(
        `${page.id}#${block.id} answer=${block.answer} 不在 options[${keys.join("/")}]`,
      );
    }
  }
  return problems;
}

function checkBlockIds(page: RawPage): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const block of page.blocks as RawBlock[]) {
    if (seen.has(block.id)) duplicates.push(block.id);
    seen.add(block.id);
  }
  return duplicates.map((id) => `${page.id}#${id} 块 id 重复`);
}

export interface TutorialVerifyOptions {
  contentDir?: string;
  /**
   * KaTeX 渲染校验器：返回 null 表示通过，返回字符串表示错误信息。
   * 由 CLI 注入，避免让内容包硬依赖 KaTeX。
   */
  checkFormula?: (latex: string) => string | null;
}

export function verifyTutorial(
  input: string | TutorialVerifyOptions = {},
): TutorialVerifyResult {
  const options = typeof input === "string" ? { contentDir: input } : input;
  const contentDir = options.contentDir ?? DEFAULT_CONTENT_DIR;
  const checks: TutorialVerifyCheck[] = [];
  const warnings: string[] = [];
  const add = (id: string, ok: boolean, detail: string): void => {
    checks.push({ id, ok, detail });
  };

  const outline = readOutline(contentDir);
  const manifest = readManifest(contentDir);
  const index = loadTutorialIndex(contentDir);

  add(
    "TUT-01",
    outline !== null,
    outline
      ? `outline.json：${outline.pages.length} 页 / ${outline.tutorial.title}`
      : `缺少 outline.json（${contentDir}）；请先运行 npm run tutorial:import`,
  );
  add(
    "TUT-02",
    manifest !== null,
    manifest
      ? `manifest.json：抓取于 ${manifest.fetchedAt}`
      : "缺少 manifest.json；请先运行 npm run tutorial:import",
  );

  if (!outline || !index || !manifest) {
    return {
      ok: false,
      checks,
      counts: aggregateTutorialCounts([]),
      importedPages: 0,
      outlinePages: outline?.pages.length ?? 0,
      missingAssets: 0,
      warnings,
    };
  }

  const pageIds = index.pages.map((page) => page.id);
  const pages: RawPage[] = [];
  for (const pageId of pageIds) {
    const page = loadTutorialPage(pageId, contentDir);
    if (page) pages.push(page);
  }

  add(
    "TUT-03",
    pages.length === pageIds.length && pages.length > 0,
    `加载页面：${pages.length}/${pageIds.length}（outline ${index.totalOutlinePages} 页）`,
  );

  const counts = aggregateTutorialCounts(pages);

  // 兼容旧 manifest：pdfPages 缺失按 0 处理，避免 TUT-04 把 undefined 误报为不一致
  const manifestCounts: TutorialCounts = {
    ...manifest.counts,
    pdfPages: manifest.counts.pdfPages ?? 0,
    shenlunMaterials: manifest.counts.shenlunMaterials ?? 0,
    shenlunQuestions: manifest.counts.shenlunQuestions ?? 0,
    shenlunReferences: manifest.counts.shenlunReferences ?? 0,
    shenlunRubricPoints: manifest.counts.shenlunRubricPoints ?? 0,
    shenlunGuides: manifest.counts.shenlunGuides ?? 0,
  };

  // manifest 计数必须与复算一致（允许部分导入，但数字必须真实）
  const mismatches: string[] = [];
  for (const key of Object.keys(counts) as Array<keyof TutorialCounts>) {
    if (counts[key] !== manifestCounts[key]) {
      mismatches.push(`${key}: 实际 ${counts[key]} / manifest ${manifestCounts[key]}`);
    }
  }
  add(
    "TUT-04",
    mismatches.length === 0,
    mismatches.length === 0
      ? `manifest 计数一致：${JSON.stringify(counts)}`
      : `manifest 计数不一致：${mismatches.join("；")}`,
  );

  const manifestPages = manifest.pages;
  add(
    "TUT-05",
    Array.isArray(manifestPages)
      ? manifestPages.length === pageIds.length &&
          manifestPages.every((id, i) => id === pageIds[i])
      : manifest.counts.pages === pages.length,
    Array.isArray(manifestPages)
      ? `manifest.pages ${manifestPages.length} 项，与磁盘/页序${manifestPages.join(",") === pageIds.join(",") ? "一致" : "不一致"}`
      : `manifest.counts.pages=${manifest.counts.pages}，磁盘 ${pages.length}`,
  );

  const idProblems: string[] = [];
  const unknownOutlinePages: string[] = [];
  const outlineIds = new Set(outline.pages.map((page) => page.id));

  for (const page of pages) {
    if (page.id !== page.id.toLowerCase()) {
      idProblems.push(`${page.id} 不是小写 id`);
    }
    if (!outlineIds.has(page.id)) unknownOutlinePages.push(page.id);
  }

  add(
    "TUT-06",
    idProblems.length === 0 && unknownOutlinePages.length === 0,
    idProblems.length === 0 && unknownOutlinePages.length === 0
      ? `${pages.length} 页 id 与文件名 / outline 一致`
      : [...idProblems, ...unknownOutlinePages.map((id) => `${id} 不在 outline`)]
          .join("；"),
  );

  const duplicateProblems = pages.flatMap((page) => checkBlockIds(page));
  add(
    "TUT-07",
    duplicateProblems.length === 0,
    duplicateProblems.length === 0
      ? `块 id 页内唯一（${counts.blocks} 块）`
      : duplicateProblems.join("；"),
  );

  const answerProblems = pages.flatMap((page) => checkQuestions(page));
  const choiceQuestionCount = pages.reduce(
    (sum, page) =>
      sum +
      page.blocks.filter(
        (block) =>
          isBlockOfType(block, "example-reveal") &&
          (block.options?.length ?? 0) > 0,
      ).length,
    0,
  );
  add(
    "TUT-08",
    answerProblems.length === 0,
    answerProblems.length === 0
      ? `${choiceQuestionCount}/${counts.questions} 道选择题 answer ∈ options[].key；${counts.questions - choiceQuestionCount} 道无选项直接作答`
      : answerProblems.join("；"),
  );

  const tableProblems = pages.flatMap((page) => checkTables(page));
  add(
    "TUT-09",
    tableProblems.length === 0,
    tableProblems.length === 0
      ? `${counts.tables} 个表格块 + ${counts.stemTables} 个题干表列数一致`
      : tableProblems.join("；"),
  );

  const formulaItems = pages.flatMap((page) =>
    page.blocks.flatMap((block) => {
      if (!isBlockOfType(block, "formula")) return [];
      return block.items.map((item, index) => ({
        pageId: page.id,
        blockId: block.id,
        index,
        latex: item.formula,
      }));
    }),
  );

  const formulaProblems = formulaItems.flatMap((item) => {
    const label = `${item.pageId}#${item.blockId} 第 ${item.index + 1} 项`;
    if (item.latex.trim().length === 0) return [`${label} 公式为空`];
    if (!options.checkFormula) return [];
    const error = options.checkFormula(item.latex);
    return error ? [`${label} KaTeX 渲染失败：${error}`] : [];
  });

  add(
    "TUT-10",
    formulaProblems.length === 0,
    formulaProblems.length === 0
      ? options.checkFormula
        ? `${counts.formulas} 个公式块 / ${formulaItems.length} 项 KaTeX 渲染通过`
        : `${counts.formulas} 个公式块非空（未注入 KaTeX 校验器）`
      : formulaProblems.join("；"),
  );

  const assetProblems: string[] = [];
  const httpProblems: string[] = [];
  const uniqueAssets = new Set<string>();
  for (const page of pages) {
    const srcs: string[] = [];
    walkSrcValues(page, srcs);
    for (const src of srcs) {
      if (/^https?:/i.test(src)) httpProblems.push(`${page.id} ${src}`);
      if (!src.startsWith("assets/")) {
        assetProblems.push(`${page.id} src 未重写：${src}`);
        continue;
      }
      const fileName = src.slice("assets/".length);
      uniqueAssets.add(fileName);
      if (!existsSync(path.join(contentDir, "assets", fileName))) {
        assetProblems.push(`${page.id} 资源缺失：${src}`);
      }
    }

    for (const block of page.blocks) {
      if (!isBlockOfType(block, "pdf-page")) continue;
      if (typeof block.alt !== "string" || block.alt.trim().length === 0) {
        assetProblems.push(`${page.id}#${block.id} pdf-page.alt 为空`);
      }
      if (
        typeof block.pageNumber !== "number" ||
        !Number.isInteger(block.pageNumber) ||
        block.pageNumber <= 0
      ) {
        assetProblems.push(
          `${page.id}#${block.id} pdf-page.pageNumber 不是正整数：${String(block.pageNumber)}`,
        );
      }
      if (typeof block.ocrText !== "string" || block.ocrText.trim().length === 0) {
        assetProblems.push(`${page.id}#${block.id} pdf-page.ocrText 为空`);
      }
      if (
        block.width !== undefined &&
        (!Number.isFinite(block.width) || block.width <= 0)
      ) {
        assetProblems.push(`${page.id}#${block.id} pdf-page.width 非法`);
      }
      if (
        block.height !== undefined &&
        (!Number.isFinite(block.height) || block.height <= 0)
      ) {
        assetProblems.push(`${page.id}#${block.id} pdf-page.height 非法`);
      }
    }
  }
  add(
    "TUT-11",
    assetProblems.length === 0,
    assetProblems.length === 0
      ? `${counts.images} 处图片引用（${uniqueAssets.size} 个唯一文件）均在 assets/ 下`
      : assetProblems.join("；"),
  );
  add(
    "TUT-12",
    httpProblems.length === 0,
    httpProblems.length === 0
      ? "页面 JSON 无 http(s) 图片地址"
      : httpProblems.join("；"),
  );

  const navProblems: string[] = [];
  let navTotal = 0;
  for (const page of pages) {
    if (!page.sectionNav) continue;
    const ids = blockIds(page);
    for (const item of page.sectionNav.items) {
      navTotal += 1;
      if (!ids.has(item.targetBlockId)) {
        navProblems.push(
          `${page.id} sectionNav ${item.id} → ${item.targetBlockId}`,
        );
      }
    }
  }
  if (navProblems.length > 0) {
    warnings.push(`sectionNav.targetBlockId 缺失 ${navProblems.length} 项`);
  }
  add(
    "TUT-13",
    navProblems.length === 0,
    navProblems.length === 0
      ? `${navTotal}/${navTotal} 项 sectionNav.targetBlockId 存在`
      : navProblems.join("；"),
  );

  const ctaProblems: string[] = [];
  for (const page of pages) {
    for (const block of page.blocks) {
      if (!isBlockOfType(block, "cta-panel")) continue;
      for (const action of block.actions) {
        if (!outlineIds.has(action.targetPageId)) {
          ctaProblems.push(
            `${page.id}#${block.id} → ${action.targetPageId} 不在 outline`,
          );
        }
      }
    }
  }
  add(
    "TUT-14",
    ctaProblems.length === 0,
    ctaProblems.length === 0
      ? "cta-panel 目标页全部存在"
      : ctaProblems.join("；"),
  );

  const markerProblems: string[] = [];
  for (const page of pages) {
    const { markers, controls } = collectMarkerIds(page);
    for (const marker of markers) {
      if (!controls.has(marker)) {
        markerProblems.push(`${page.id} marker ${marker} 无对应 control`);
      }
    }
    for (const control of controls) {
      if (!markers.has(control)) {
        markerProblems.push(`${page.id} control ${control} 无对应 marker`);
      }
    }
  }
  add(
    "TUT-15",
    markerProblems.length === 0,
    markerProblems.length === 0
      ? "material-highlight marker / control 双向匹配"
      : markerProblems.join("；"),
  );

  add(
    "TUT-16",
    counts.unknownBlocks === 0,
    counts.unknownBlocks === 0
      ? "未知块 0"
      : `${counts.unknownBlocks} 个未知块（渲染会走兜底）`,
  );

  const missingAssets = Array.isArray(manifest.missingAssets)
    ? manifest.missingAssets.length
    : 0;
  add(
    "TUT-17",
    missingAssets === 0,
    missingAssets === 0
      ? "manifest.missingAssets 为空"
      : `manifest.missingAssets ${missingAssets} 个`,
  );

  const partial = pages.length < outline.pages.length;
  if (partial) {
    warnings.push(
      `部分导入：${pages.length}/${outline.pages.length} 页；补齐方式见 content/${path.basename(contentDir ?? DEFAULT_CONTENT_DIR)}/README.md`,
    );
  }

  return {
    ok: checks.every((check) => check.ok),
    checks,
    counts,
    importedPages: pages.length,
    outlinePages: outline.pages.length,
    missingAssets,
    warnings,
  };
}

export function formatTutorialVerify(result: TutorialVerifyResult): string {
  const lines = result.checks.map((check) =>
    `${check.ok ? "✓" : "✗"} ${check.id.padEnd(6)} ${check.detail}`,
  );

  const manifest = result.counts;
  lines.push("");
  lines.push(
    `✓ pages         ${String(result.importedPages).padStart(4)} / ${result.outlinePages}${result.importedPages < result.outlinePages ? "（部分导入）" : ""}`,
  );
  for (const [label, value] of [
    ["blocks", manifest.blocks],
    ["questions", manifest.questions],
    ["tables", manifest.tables],
    ["formulas", manifest.formulas],
    ["fractions", manifest.fractions],
    ["hintTerms", manifest.hintTerms],
    ["images", manifest.images],
    ["material", manifest.materialHighlights],
    ["pdf pages", manifest.pdfPages ?? 0],
    ["missing assets", result.missingAssets],
    ["unknown blocks", manifest.unknownBlocks],
  ] as const) {
    lines.push(`✓ ${label.padEnd(14)} ${String(value).padStart(4)}`);
  }

  // 申论独立计数只在有内容时打印，旧教程输出保持原样
  for (const [label, value] of [
    ["申论材料", manifest.shenlunMaterials ?? 0],
    ["申论题目", manifest.shenlunQuestions ?? 0],
    ["申论答案", manifest.shenlunReferences ?? 0],
    ["申论评分点", manifest.shenlunRubricPoints ?? 0],
  ] as const) {
    if (value > 0) {
      lines.push(`✓ ${label.padEnd(12)} ${String(value).padStart(4)}`);
    }
  }

  for (const warning of result.warnings) {
    lines.push(`! ${warning}`);
  }

  lines.push("");
  lines.push(
    result.ok
      ? `TUT 校验通过：${result.checks.length}/${result.checks.length}`
      : `TUT 校验失败：${result.checks.filter((check) => !check.ok).length} 条未通过`,
  );

  return lines.join("\n");
}
