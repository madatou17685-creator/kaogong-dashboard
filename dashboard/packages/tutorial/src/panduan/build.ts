import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { richTextToPlain } from "../interactive-blocks.ts";
import { isBlockOfType } from "../raw-types.ts";
import type {
  RawOutline,
  RawPage,
  RawTocNode,
  TutorialManifest,
} from "../raw-types.ts";
import { aggregateTutorialCounts } from "../stats.ts";
import { PANDUAN_SVG_ASSETS } from "./assets.ts";
import { PANDUAN_LESSONS } from "./course.ts";

export interface PanduanBuildSummary {
  contentDir: string;
  pagesWritten: number;
  questionCount: number;
  optionNoteCount: number;
  recognitionTaggedCount: number;
  examYearCount: number;
  guangdongExamCount: number;
  stepDrillCount: number;
  argBlockCount: number;
  assetCount: number;
  dryRun: boolean;
}

const MUNICIPALITY_PROVINCE_TYPO_RE =
  /(?:北京|上海|天津|重庆|广州|深圳)省考/u;
const FOOTER_FLOW_DUP_NUM_RE = /^\d+[\.、\s]/u;

function validateSudokuSpec(
  spec: {
    size: number;
    cells: string[][];
    regions?: number[][];
  },
  loc: string,
): void {
  if (spec.cells.length !== spec.size) {
    throw new Error(`${loc}: sudokuSpec 行数 ${spec.cells.length} ≠ size(${spec.size})`);
  }
  for (let r = 0; r < spec.size; r += 1) {
    if (spec.cells[r]?.length !== spec.size) {
      throw new Error(`${loc}: sudokuSpec 第 ${r + 1} 行列数 ≠ size(${spec.size})`);
    }
  }
  if (!spec.regions) return;
  if (spec.regions.length !== spec.size) {
    throw new Error(`${loc}: sudokuSpec.regions 行数 ≠ size(${spec.size})`);
  }
  const byRegion = new Map<number, Array<[number, number]>>();
  for (let r = 0; r < spec.size; r += 1) {
    if (spec.regions[r]?.length !== spec.size) {
      throw new Error(`${loc}: sudokuSpec.regions 第 ${r + 1} 行列数 ≠ size(${spec.size})`);
    }
    for (let c = 0; c < spec.size; c += 1) {
      const rid = spec.regions[r]![c]!;
      const list = byRegion.get(rid) ?? [];
      list.push([r, c]);
      byRegion.set(rid, list);
    }
  }
  for (const [rid, coords] of byRegion.entries()) {
    if (coords.length !== spec.size) {
      throw new Error(
        `${loc}: sudokuSpec 宫 ${rid} 含 ${coords.length} 格，应为 ${spec.size} 格`,
      );
    }
    // 校验每宫四连通
    const coordSet = new Set(coords.map(([r, c]) => `${r},${c}`));
    const visited = new Set<string>();
    const queue: Array<[number, number]> = [coords[0]!];
    visited.add(`${coords[0]![0]},${coords[0]![1]}`);
    while (queue.length > 0) {
      const [cr, cc] = queue.shift()!;
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const key = `${cr + dr},${cc + dc}`;
        if (coordSet.has(key) && !visited.has(key)) {
          visited.add(key);
          queue.push([cr + dr, cc + dc]);
        }
      }
    }
    if (visited.size !== coords.length) {
      throw new Error(`${loc}: sudokuSpec 宫 ${rid} 存在非连通区域`);
    }
  }
}

const PLACEHOLDER_RE =
  /待复核|待核|待补充|TODO|TBD|暂缺|来源待考|example-reveal|block\s*id|软抱熊熊|小红书|贝栗子|公众号|微信|禁止搬运|下单看详情页|自动发货/iu;
const LEAK_ID_RE = /\b(?:qq\d+|q\d{2,3})\b/iu;

const VALID_RECOGNITION_KEYS = new Set([
  "pd-if-then",
  "pd-naive",
  "pd-liar",
  "pd-strengthen",
  "pd-weaken",
  "pd-arg-ext",
  "pd-syllogism",
  "pd-definition",
  "pd-analogy",
  "pd-yituowu",
]);

const SKIP_SCAN_KEYS = new Set([
  "id",
  "type",
  "src",
  "style",
  "tone",
  "variant",
  "key",
  "href",
  "targetBlockId",
  "targetPageId",
  "markerId",
  "markerTone",
  "diagramKind",
  "drillKind",
  "ratio",
  "mediaType",
  "maxWidth",
  "sourceQuestionId",
  "reviewOf",
  "recognitionCategoryKey",
  "kind",
  "status",
  "checks",
  "optionKey",
  "answer",
  "isAnswer",
  "bucket",
  "role",
  "roleSet",
  "direction",
]);

function scanVisibleText(node: unknown, loc: string): void {
  if (typeof node === "string") {
    if (PLACEHOLDER_RE.test(node)) {
      throw new Error(
        `${loc}: 含未清理占位或水印词 "${node.match(PLACEHOLDER_RE)?.[0]}"`,
      );
    }
    if (LEAK_ID_RE.test(node)) {
      throw new Error(
        `${loc}: 含内部编号泄漏 "${node.match(LEAK_ID_RE)?.[0]}"`,
      );
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      scanVisibleText(node[i], `${loc}[${i}]`);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_SCAN_KEYS.has(k)) continue;
      scanVisibleText(v, `${loc}.${k}`);
    }
  }
}

function sha256Text(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function validateLessons(pages: readonly RawPage[]): {
  questionCount: number;
  optionNoteCount: number;
  recognitionTaggedCount: number;
  examYearCount: number;
  guangdongExamCount: number;
  stepDrillCount: number;
  argBlockCount: number;
} {
  let questionCount = 0;
  let optionNoteCount = 0;
  let recognitionTaggedCount = 0;
  let examYearCount = 0;
  let guangdongExamCount = 0;
  let stepDrillCount = 0;
  let argBlockCount = 0;
  const pageIds = new Set<string>();
  const assetSrcSet = new Set(PANDUAN_SVG_ASSETS.map((a) => a.src));
  const stemFingerprints = new Map<string, { pageId: string; qid: string }>();

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`panduan 存在重复页面 id：${page.id}`);
    }
    pageIds.add(page.id);

    scanVisibleText(page, page.id);

    const blockIds = new Set<string>();
    const questionIds = new Set<string>();
    const workedExamples: Array<{
      id: string;
      sourceQuestionId?: string;
      steps?: unknown[];
      takeaway?: string;
    }> = [];

    for (const block of page.blocks) {
      if (blockIds.has(block.id)) {
        throw new Error(`${page.id}: 存在重复 block id "${block.id}"`);
      }
      blockIds.add(block.id);

      if (block.type === "pdf-page") {
        throw new Error(`${page.id}/${block.id}: 不允许包含原始 pdf-page 扫图块`);
      }

      if (isBlockOfType(block, "media")) {
        if (block.src && !assetSrcSet.has(block.src)) {
          throw new Error(
            `${page.id}/${block.id}: 引用了未注册的 SVG 资产 "${block.src}"`,
          );
        }
      }

      if (isBlockOfType(block, "step-drill")) {
        stepDrillCount += 1;
        if (block.preserveInTeach !== true) {
          throw new Error(`${page.id}/${block.id}: step-drill 必须设置 preserveInTeach: true`);
        }
      }

      if (
        isBlockOfType(block, "argument-structure") ||
        isBlockOfType(block, "argument-sort")
      ) {
        argBlockCount += 1;
      }

      if (isBlockOfType(block, "worked-example")) {
        workedExamples.push({
          id: block.id,
          sourceQuestionId: block.sourceQuestionId,
          steps: block.steps,
          takeaway: block.takeaway,
        });
      }

      if (isBlockOfType(block, "mind-map") && block.footerFlow?.steps) {
        for (const step of block.footerFlow.steps) {
          if (FOOTER_FLOW_DUP_NUM_RE.test(step.title.trim())) {
            throw new Error(
              `${page.id}/${block.id}: mind-map footerFlow 步骤「${step.title}」不得含手工序号前缀（组件会自动编号）`,
            );
          }
        }
      }

      if (isBlockOfType(block, "example-reveal")) {
        questionCount += 1;
        questionIds.add(block.id);

        if (block.stemMedia?.src && !assetSrcSet.has(block.stemMedia.src)) {
          throw new Error(
            `${page.id}/${block.id}: 题干引用了未注册的 SVG 资产 "${block.stemMedia.src}"`,
          );
        }

        if (block.sudokuSpec) {
          validateSudokuSpec(block.sudokuSpec, `${page.id}/${block.id}`);
        }

        if (!block.recognitionCategoryKey) {
          throw new Error(
            `${page.id}/${block.id}: 缺少显式 recognitionCategoryKey（题型秒判必须逐题标注）`,
          );
        }
        if (!VALID_RECOGNITION_KEYS.has(block.recognitionCategoryKey)) {
          throw new Error(
            `${page.id}/${block.id}: 未注册的 recognitionCategoryKey "${block.recognitionCategoryKey}"`,
          );
        }
        recognitionTaggedCount += 1;

        if (typeof block.examYear === "number") {
          examYearCount += 1;
        }
        if (block.examTag === "guangdong") {
          guangdongExamCount += 1;
        }

        if (!block.source?.trim()) {
          throw new Error(`${page.id}/${block.id}: 缺少题目来源（source）`);
        }
        if (MUNICIPALITY_PROVINCE_TYPO_RE.test(block.source)) {
          throw new Error(
            `${page.id}/${block.id}: 考区写法有误 "${block.source}"（直辖市/市考不应写为省考）`,
          );
        }

        const stemPlain =
          typeof block.stem === "string"
            ? block.stem
            : richTextToPlain(block.stem);
        const stemNorm = stemPlain.replace(
          /[\s，。、“”""（）()：:；;？！?!]/gu,
          "",
        );
        if (stemNorm.length >= 45) {
          const fp = stemNorm.slice(10, 50);
          const prev = stemFingerprints.get(fp);
          if (prev && !block.reviewOf) {
            throw new Error(
              `${page.id}/${block.id}: 与 ${prev.pageId}/${prev.qid} 题干高度重复但未标注 reviewOf`,
            );
          }
          if (!prev) {
            stemFingerprints.set(fp, { pageId: page.id, qid: block.id });
          }
        }
        const options = block.options ?? [];
        if (options.length !== 4) {
          throw new Error(
            `${page.id}/${block.id}: 必须包含 A/B/C/D 四个选项，实际 ${options.length}`,
          );
        }
        const keys = options.map((o) => o.key).join("");
        if (keys !== "ABCD") {
          throw new Error(
            `${page.id}/${block.id}: 选项顺序必须为 ABCD，实际 "${keys}"`,
          );
        }
        if (!["A", "B", "C", "D"].includes(block.answer)) {
          throw new Error(
            `${page.id}/${block.id}: 非法答案 "${block.answer}"`,
          );
        }
        for (const opt of options) {
          const noteText =
            typeof opt.note === "string"
              ? opt.note.trim()
              : opt.note
                ? richTextToPlain(opt.note).trim()
                : "";
          if (!noteText) {
            throw new Error(
              `${page.id}/${block.id}: 选项 ${opt.key} 缺少逐项诊断 note`,
            );
          }
          optionNoteCount += 1;
        }
      }
    }

    for (const we of workedExamples) {
      if (!we.sourceQuestionId || !questionIds.has(we.sourceQuestionId)) {
        throw new Error(
          `${page.id}/${we.id}: worked-example 的 sourceQuestionId "${we.sourceQuestionId ?? ""}" 未指向同页真题`,
        );
      }
      if (!we.steps || we.steps.length === 0) {
        throw new Error(`${page.id}/${we.id}: worked-example 缺少 steps`);
      }
      if (!we.takeaway?.trim()) {
        throw new Error(`${page.id}/${we.id}: worked-example 缺少 takeaway`);
      }
    }

    if (page.sectionNav) {
      for (const item of page.sectionNav.items) {
        if (!blockIds.has(item.targetBlockId)) {
          throw new Error(
            `${page.id}: sectionNav "${item.label}" 指向不存在的 block "${item.targetBlockId}"`,
          );
        }
      }
    }
  }

  for (const page of pages) {
    for (const block of page.blocks) {
      if (isBlockOfType(block, "cta-panel")) {
        for (const action of block.actions ?? []) {
          if (action.targetPageId && !pageIds.has(action.targetPageId)) {
            throw new Error(
              `${page.id}/${block.id}: cta-panel 指向不存在的页面 "${action.targetPageId}"`,
            );
          }
        }
      }
    }
  }

  return {
    questionCount,
    optionNoteCount,
    recognitionTaggedCount,
    examYearCount,
    guangdongExamCount,
    stepDrillCount,
    argBlockCount,
  };
}

function buildOutline(questionCount: number): RawOutline {
  const tocByChapter = new Map<string, RawTocNode>();
  const pages: RawOutline["pages"] = [];

  for (const lesson of PANDUAN_LESSONS) {
    let chapterNode = tocByChapter.get(lesson.chapterTitle);
    if (!chapterNode) {
      chapterNode = {
        id: `panduan-ch-${tocByChapter.size + 1}`,
        title: lesson.chapterTitle,
        level: 0,
        children: [],
      };
      tocByChapter.set(lesson.chapterTitle, chapterNode);
    }

    chapterNode.children!.push({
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
      id: 15,
      tutorialKey: "panduan",
      title: "判断推理（程意＋薛睿＋聂佳）",
      subtitle: `判断推理 · 6 篇 ${PANDUAN_LESSONS.length} 讲 / 实战 ${questionCount} 题`,
      description:
        "以超格 2027 程意《判断推理【夸夸刷】》为主骨架，深度融合薛睿形式/论证/一拖五与聂佳类比推理精华重构，全面对齐粉笔「逻辑判断·定义判断·类比推理·组合排列」全部细分考点。",
      categoryCode: "xingce-panduan",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: PANDUAN_LESSONS[0]!.id,
    toc: [...tocByChapter.values()],
    pages,
  };
}

export function buildPanduanContent(options: {
  contentDir: string;
  dryRun?: boolean;
}): PanduanBuildSummary {
  const dryRun = options.dryRun === true;
  const pages = PANDUAN_LESSONS.map((l) => l.page);
  const {
    questionCount,
    optionNoteCount,
    recognitionTaggedCount,
    examYearCount,
    guangdongExamCount,
    stepDrillCount,
    argBlockCount,
  } = validateLessons(pages);

  const pageIds = pages.map((p) => p.id);
  const outline = buildOutline(questionCount);

  const counts = aggregateTutorialCounts(pages);
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pageJsons = new Map<string, string>();
  const pageHashParts: string[] = [];
  for (const pg of pages) {
    const json = `${JSON.stringify(pg, null, 2)}\n`;
    pageJsons.set(pg.id, json);
    pageHashParts.push(`${pg.id}:${sha256Text(json)}`);
  }
  const assetHashParts = PANDUAN_SVG_ASSETS.map(
    (asset) => `${asset.src}:${sha256Text(asset.svgContent)}`,
  );

  const manifest: TutorialManifest = {
    source: "27-chengyi-xuerui-niejia-panduan",
    tutorialKey: "panduan",
    fetchedAt: new Date().toISOString(),
    outlinePageCount: pageIds.length,
    importedPageCount: pageIds.length,
    pages: pageIds,
    counts,
    missingAssets: [],
    hashes: {
      outline: sha256Text(outlineJson),
      pages: sha256Text(pageHashParts.join("\n")),
      assets: sha256Text(assetHashParts.join("\n")),
    },
  };

  if (!dryRun) {
    const pagesDir = path.join(options.contentDir, "pages");
    const assetsDir = path.join(options.contentDir, "assets");
    rmSync(options.contentDir, { recursive: true, force: true });
    mkdirSync(pagesDir, { recursive: true });
    mkdirSync(assetsDir, { recursive: true });

    writeFileSync(
      path.join(options.contentDir, "outline.json"),
      outlineJson,
      "utf8",
    );
    for (const [pid, json] of pageJsons.entries()) {
      writeFileSync(path.join(pagesDir, `${pid}.json`), json, "utf8");
    }
    for (const asset of PANDUAN_SVG_ASSETS) {
      writeFileSync(
        path.join(assetsDir, asset.fileName),
        asset.svgContent,
        "utf8",
      );
    }
    writeFileSync(
      path.join(options.contentDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
  }

  return {
    contentDir: options.contentDir,
    pagesWritten: pageIds.length,
    questionCount,
    optionNoteCount,
    recognitionTaggedCount,
    examYearCount,
    guangdongExamCount,
    stepDrillCount,
    argBlockCount,
    assetCount: PANDUAN_SVG_ASSETS.length,
    dryRun,
  };
}
