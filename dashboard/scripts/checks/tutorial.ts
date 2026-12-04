import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import {
  DASHBOARD_ROOT,
  DEFAULT_CONTENT_DIR,
  adaptLatexForDark,
  aggregateTutorialCounts,
  getTutorialDefinition,
  isBlockOfType,
  loadTutorialIndex,
  loadTutorialPage,
  resolveShuliangKeypointPaths,
  tutorialContentDir,
  verifyTutorial,
} from "@kg/tutorial";
import {
  validateArgumentSortBlock,
  validateArgumentStructureBlock,
} from "@kg/tutorial/argument-blocks";
import {
  richTextToPlain,
  validateCalcInputBlock,
  validateSourceCompareBlock,
  validateStepDrillBlock,
} from "@kg/tutorial/interactive-blocks";
import {
  applyEnhancementsToPage,
  insertedBlockIds,
  insertedNavIds,
  readEnhancementFiles,
  stripEnhancementsFromPage,
} from "../lib/tutorial-enhancements.ts";
import type { EnhancementFile } from "../lib/tutorial-enhancements.ts";
import {
  pdfPageSet,
  printedPageSet,
  readSourcePages,
} from "../lib/tutorial-build.ts";
import type { SourcePagesFile } from "../lib/tutorial-build.ts";
import {
  SHENLUN_GUIDES,
  buildShenlunGuideBankIndex,
  buildShenlunGuidedProjection,
  getShenlunGuideForPage,
  isShenlunGuideAvailable,
  validateShenlunGuideBlocks,
  validateShenlunGuides,
  type ShenlunGuideBankSnapshot,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  buildShenlunBankQuestion,
  parseShenlunBankPaperSource,
  parseShenlunBankQuestionSource,
} from "@kg/tutorial";
import type { CheckGroup, CheckResult } from "./types.ts";
import type {
  RawCalcInputBlock,
  RawCompareBlock,
  RawPage,
  RawSourceCompareBlock,
  RawStepDrillBlock,
  RawTableBlock,
  TutorialCounts,
  TutorialCoverage,
  TutorialVerifyResult,
} from "@kg/tutorial";
import { openReadOnlyDb } from "./types.ts";
import {
  buildReviewCollection,
  buildTutorialStats,
  clearAnswerInProgress,
  emptyProgress,
  parseProgress,
  resolveContinuePage,
  selectContinueTarget,
  setAnswerInProgress,
  setDraftInProgress,
  summarizePageLearning,
  summarizePageQuestions,
  toggleExcludedKey,
  type TutorialLearningCatalog,
} from "../../apps/web/src/lib/tutorial-learning.ts";

/**
 * TUT / YAN / XSL 组：教程内容（T9.13 / T10.1 / M11.1 / M33.1）
 *
 * - 复用 packages/tutorial/src/verify.ts 的 22 条内容检查
 * - 内容未导入时输出 skip，不视为失败
 * - KaTeX 校验器由这里注入（内容包不硬依赖 katex）
 * - XSL 多一条「考点路径都在 keypoint_catalog」的结构断言（XSL-18）
 */

const DEFINITIONS: Array<{ id: string; name: string }> = [
  { id: "01", name: "outline.json 存在且可解析" },
  { id: "02", name: "manifest.json 存在且可解析" },
  { id: "03", name: "outline 页面可加载" },
  { id: "04", name: "manifest 计数与复算一致" },
  { id: "05", name: "manifest.pages 与磁盘/页序一致" },
  { id: "06", name: "页面 id 与文件名/outline 一致" },
  { id: "07", name: "块 id 页内唯一" },
  { id: "08", name: "题目 answer ∈ options[].key" },
  { id: "09", name: "表格列数/合并单元格一致" },
  { id: "10", name: "公式 KaTeX 渲染通过" },
  { id: "11", name: "图片引用均指向 assets 文件" },
  { id: "12", name: "页面 JSON 无 http 图片地址" },
  { id: "13", name: "sectionNav.targetBlockId 存在" },
  { id: "14", name: "cta-panel 目标页存在" },
  { id: "15", name: "material marker/control 双向匹配" },
  { id: "16", name: "未知块数量为 0" },
  { id: "17", name: "manifest.missingAssets 为空" },
  { id: "18", name: "选择题必须有选项" },
  { id: "19", name: "题干/选项/解析/表格无占位符" },
  { id: "20", name: "重复题干必须 reviewOf/variantOf" },
  { id: "21", name: "同图复用必须 sharedMedia/reviewOf" },
  { id: "22", name: "isRealQuestion=true 来源可追溯" },
];

function checkFormula(latex: string): string | null {
  try {
    katex.renderToString(adaptLatexForDark(latex), {
      throwOnError: true,
      strict: false,
      trust: true,
      displayMode: true,
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

interface TutorialGroupOptions {
  /** registry key */
  key: string;
  /** verify 组前缀，如 TUT / YAN / XSL */
  prefix: string;
  label: string;
  /** 内容缺失时提示的命令（不含 `npm run`） */
  hint: string;
  /**
   * 旧 TUT 语义：内容缺失时 TUT-01/02 记为 skipped，其余 15 条记 passed。
   * YAN/XSL 统一 17 条全部 skipped（不计 passed）。
   */
  primarySkips?: boolean;
  /** 额外断言（如 XSL-18 的考点路径校验） */
  extraChecks?: Array<{
    id: string;
    name: string;
    run: () => Promise<CheckResult>;
  }>;
}

function createTutorialGroup(options: TutorialGroupOptions): CheckGroup {
  const definition = getTutorialDefinition(options.key);
  const contentDir = definition
    ? tutorialContentDir(definition)
    : path.join(DEFAULT_CONTENT_DIR, "..", options.key);
  const contentFiles = [
    path.join(contentDir, "outline.json"),
    path.join(contentDir, "manifest.json"),
  ];

  let cached: TutorialVerifyResult | null = null;
  const result = (): TutorialVerifyResult => {
    if (!cached) {
      cached = verifyTutorial({ contentDir, checkFormula });
    }
    return cached;
  };
  const hasContent = (): boolean =>
    contentFiles.every((file) => existsSync(file));

  const runCheck = (index: number): CheckResult => {
    if (!hasContent()) {
      if (options.primarySkips === true) {
        const primarySkip = index < 2;
        return {
          ok: !primarySkip,
          skipped: true,
          detail: `skip: ${options.label}内容未导入（运行 ${options.hint}）`,
        };
      }
      return {
        ok: true,
        skipped: true,
        detail: `skip: ${options.label}内容未导入（运行 ${options.hint}）`,
      };
    }
    const check = result().checks[index];
    if (!check) {
      return {
        ok: false,
        detail: `verify 未返回第 ${index + 1} 条检查`,
        repro: `npm run tutorial:verify -- --tutorial ${options.key}`,
      };
    }
    return {
      ok: check.ok,
      detail: check.detail,
      ...(check.ok
        ? {}
        : { repro: `npm run tutorial:verify -- --tutorial ${options.key}` }),
    };
  };

  const checks = DEFINITIONS.map((entry, index) => ({
    id: `${options.prefix}-${entry.id}`,
    name: entry.name,
    run: async (): Promise<CheckResult> => runCheck(index),
  }));

  if (options.extraChecks) checks.push(...options.extraChecks);

  return {
    prefix: options.prefix,
    label: options.label,
    checks,
  };
}

/** 资料分析（旧路由 / 旧 key 不变） */
export const tutorialGroup = createTutorialGroup({
  key: "ziliaofenxi",
  prefix: "TUT",
  label: "资料分析",
  hint: "npm run tutorial:import -- --all",
  primarySkips: true,
});

/** 允许没有考点映射的页面：必须是总结/复盘页，并在 YAN-24 detail 里列出理由 */
const YANYU_UNMAPPED_SUMMARY_PAGES: Record<string, string> = {
  "yanyu-c12-p2": "十二箭总结/复盘页",
};

/** 张弓言语十二箭（T10.1 起） */
export const yanyuGroup = createTutorialGroup({
  key: "yanyu",
  prefix: "YAN",
  label: "言语",
  hint: "npm run tutorial:build -- --tutorial yanyu --all",
  extraChecks: [
    {
      id: "YAN-23",
      name: "考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("yanyu");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 yanyu" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "yanyu-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          return {
            ok: true,
            detail: `${paths.length} 条路径全部存在（${paths
              .map((item) => item.split(" > ").at(-1))
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "YAN-24",
      name: "至少 27/29 页有映射，未映射只允许总结页",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("yanyu");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 yanyu" };
        }
        const index = loadTutorialIndex(tutorialContentDir(definition));
        if (!index || index.pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 言语内容未导入",
          };
        }
        const pageIds = index.pages.map((page) => page.id);
        const knownPages = new Set(pageIds);
        const problems: string[] = [];

        const unknown = Object.keys(definition.keypoints).filter(
          (pageId) => !knownPages.has(pageId),
        );
        if (unknown.length > 0) {
          problems.push(`映射引用了不存在的页面：${unknown.join("、")}`);
        }
        const emptyPaths = Object.entries(definition.keypoints)
          .filter(([, paths]) => paths.length === 0)
          .map(([pageId]) => pageId);
        if (emptyPaths.length > 0) {
          problems.push(`映射为空数组：${emptyPaths.join("、")}`);
        }

        const mapped = pageIds.filter(
          (pageId) => (definition.keypoints[pageId]?.length ?? 0) > 0,
        );
        const unmapped = pageIds.filter(
          (pageId) => (definition.keypoints[pageId]?.length ?? 0) === 0,
        );
        const notSummary = unmapped.filter(
          (pageId) => !(pageId in YANYU_UNMAPPED_SUMMARY_PAGES),
        );
        if (notSummary.length > 0) {
          problems.push(
            `未映射页不是总结/复盘页：${notSummary.join("、")}`,
          );
        }
        if (mapped.length < 27) {
          problems.push(`有映射的页 ${mapped.length}/${pageIds.length}，期望 ≥27`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:verify -- --tutorial yanyu",
          };
        }
        const unmappedText =
          unmapped.length > 0
            ? unmapped
                .map(
                  (pageId) =>
                    `${pageId}（${YANYU_UNMAPPED_SUMMARY_PAGES[pageId]}）`,
                )
                .join("、")
            : "无";
        return {
          ok: true,
          detail: `${mapped.length}/${pageIds.length} 页有考点映射；未映射：${unmappedText}`,
        };
      },
    },
    {
      id: "YAN-25",
      name: "精读增强：来源对照 + 分步推演 + 句间拆解",
      run: async (): Promise<CheckResult> => checkEnhancementLayer("yanyu"),
    },
    {
      id: "YAN-26",
      name: "29/29 页都有精读增强文件",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("yanyu");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 yanyu" };
        }
        const dir = path.join(
          DASHBOARD_ROOT,
          "content-enhancements",
          "yanyu",
        );
        if (!existsSync(dir)) {
          return {
            ok: false,
            detail: "缺少 content-enhancements/yanyu",
            repro: "ls content-enhancements/yanyu",
          };
        }
        let enhancements: Map<string, EnhancementFile>;
        try {
          enhancements = readEnhancementFiles(dir);
        } catch (error) {
          return {
            ok: false,
            detail: `增强层读取失败：${error instanceof Error ? error.message : String(error)}`,
          };
        }
        const index = loadTutorialIndex(tutorialContentDir(definition));
        if (!index || index.pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 言语内容未导入",
          };
        }
        const pageIds = index.pages.map((page) => page.id);
        const missing = pageIds.filter(
          (pageId) => !enhancements.has(pageId),
        );
        if (missing.length > 0) {
          return {
            ok: false,
            detail: `${missing.length} 页缺少增强：${missing.slice(0, 10).join("、")}`,
            repro: "npm run tutorial:build -- --tutorial yanyu --all",
          };
        }
        return {
          ok: true,
          detail: `${enhancements.size}/${pageIds.length} 页均有增强文件`,
        };
      },
    },
  ],
});

/**
 * 来源页码口径：形式逻辑/论证逻辑用 PDF 顺序页，言语/资料分析用印刷页。
 * source-pages.json 有 pdfPage 字段时优先用它；否则回落到 printedPage。
 */
function pageNumberSetForCheck(
  sourcePages: SourcePagesFile,
): ReadonlySet<number> {
  const hasPdfPage = sourcePages.pages.some(
    (entry) => typeof entry.pdfPage === "number",
  );
  return hasPdfPage ? pdfPageSet(sourcePages) : printedPageSet(sourcePages);
}

/**
 * 内容增强层检查（M41，XSL-23 / LUN-23 / YAN-25 共用）。
 *
 * 只检查已声明在 content-enhancements/{key}/ 的页面：
 *  - 每页至少 1 个 source-compare + 1 个 step-drill；
 *  - 摘录长度 / 页码 / sourceBlockId 合法；
 *  - step-drill 每步答案唯一且在 options 内；
 *  - 若页面用了 argument-structure / argument-sort，结构、角色与答案也要合法。
 * 增强层不存在时 skip，不影响旧教程。
 */
function checkEnhancementLayer(
  key: string,
  options: {
    requireStepDrill?: boolean;
    pageNumberMode?: "pdf" | "printed";
    /** 只对这些页要求 source-compare；缺省要求所有增强页 */
    sourceComparePages?: readonly string[];
  } = {},
): CheckResult {
  const requireStepDrill = options.requireStepDrill ?? true;
  const sourceComparePages = options.sourceComparePages
    ? new Set(options.sourceComparePages)
    : null;
  const definition = getTutorialDefinition(key);
  if (!definition) {
    return { ok: false, detail: `registry 里没有 ${key}` };
  }
  const contentDir = tutorialContentDir(definition);
  const enhancementDir = path.join(
    DASHBOARD_ROOT,
    "content-enhancements",
    key,
  );
  if (!existsSync(enhancementDir)) {
    return {
      ok: true,
      skipped: true,
      detail: `skip: ${key} 尚无内容增强层`,
    };
  }

  let enhancements: Map<string, EnhancementFile>;
  try {
    enhancements = readEnhancementFiles(enhancementDir);
  } catch (error) {
    return {
      ok: false,
      detail: `增强层读取失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (enhancements.size === 0) {
    return { ok: true, skipped: true, detail: "skip: 增强清单为空" };
  }

  let pageNumbers: ReadonlySet<number>;
  try {
    const sourcePages = readSourcePages(contentDir);
    pageNumbers =
      options.pageNumberMode === "printed"
        ? printedPageSet(sourcePages)
        : options.pageNumberMode === "pdf"
          ? pdfPageSet(sourcePages)
          : pageNumberSetForCheck(sourcePages);
  } catch (error) {
    return {
      ok: false,
      detail: `source-pages.json 读取失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const problems: string[] = [];
  let sourceCompares = 0;
  let stepDrills = 0;
  let passageStructures = 0;
  let argumentSorts = 0;

  for (const [pageId, file] of enhancements) {
    const srcPath = path.join(contentDir, "src", `${pageId}.json`);
    if (!existsSync(srcPath)) {
      problems.push(`${pageId}: src 作者稿不存在`);
      continue;
    }

    let page: RawPage;
    try {
      page = applyEnhancementsToPage(
        JSON.parse(readFileSync(srcPath, "utf8")) as RawPage,
        file,
      );
    } catch (error) {
      problems.push(
        `${pageId}: 增强失败（${error instanceof Error ? error.message : String(error)}）`,
      );
      continue;
    }

    const compareBlocks = page.blocks.filter(
      (block) => block.type === "source-compare",
    );
    const drillBlocks = page.blocks.filter(
      (block) => block.type === "step-drill",
    );
    if (sourceComparePages === null || sourceComparePages.has(pageId)) {
      if (compareBlocks.length === 0) {
        problems.push(`${pageId}: 缺少 source-compare`);
      }
    }
    if (requireStepDrill && drillBlocks.length === 0) {
      problems.push(`${pageId}: 缺少 step-drill`);
    }
    sourceCompares += compareBlocks.length;
    stepDrills += drillBlocks.length;

    for (const block of compareBlocks) {
      const compare = block as unknown as RawSourceCompareBlock;
      for (const problem of validateSourceCompareBlock(compare, {
        pageNumbers,
      })) {
        problems.push(`${pageId}#${block.id}: ${problem}`);
      }
      if (compare.sourceBlockId !== undefined) {
        const target = page.blocks.find(
          (candidate) => candidate.id === compare.sourceBlockId,
        );
        if (!target || target.type !== "pdf-page") {
          problems.push(
            `${pageId}#${block.id}: sourceBlockId 未指向本页 pdf-page（${compare.sourceBlockId}）`,
          );
        }
      }
    }

    for (const block of drillBlocks) {
      for (const problem of validateStepDrillBlock(
        block as unknown as RawStepDrillBlock,
      )) {
        problems.push(`${pageId}#${block.id}: ${problem}`);
      }
    }

    const structureBlocks = page.blocks.filter(
      (block) => block.type === "argument-structure",
    );
    const sortBlocks = page.blocks.filter(
      (block) => block.type === "argument-sort",
    );
    passageStructures += structureBlocks.filter(
      (block) =>
        (block as unknown as { roleSet?: unknown }).roleSet === "passage",
    ).length;
    argumentSorts += sortBlocks.length;

    for (const block of structureBlocks) {
      for (const problem of validateArgumentStructureBlock(block)) {
        problems.push(`${pageId}#${block.id}: ${problem}`);
      }
    }
    for (const block of sortBlocks) {
      for (const problem of validateArgumentSortBlock(block)) {
        problems.push(`${pageId}#${block.id}: ${problem}`);
      }
    }
  }

  if (problems.length > 0) {
    const shown = problems.slice(0, 10).join("；");
    return {
      ok: false,
      detail: `${problems.length} 项问题：${shown}${
        problems.length > 10 ? " …" : ""
      }`,
      repro: `npm run tutorial:build -- --tutorial ${key} --all`,
    };
  }

  const extras = [
    passageStructures > 0 ? `${passageStructures} 个句间拆解` : "",
    argumentSorts > 0 ? `${argumentSorts} 个归类互动` : "",
  ]
    .filter((item) => item.length > 0)
    .join("；");
  return {
    ok: true,
    detail:
      `${enhancements.size} 页增强；${sourceCompares} 个来源对照；${stepDrills} 组分步推演` +
      (extras ? `；${extras}` : ""),
  };
}

/**
 * 形式逻辑（薛睿）：17 条内容检查 + 1 条考点路径结构断言。
 *
 * XSL-18 防的是「keypoints.ts 里路径打错 → badge 静默消失」：
 * 每个映射路径必须能在 keypoint_catalog 里查到；库不可用时 skip。
 */
export const xingshiGroup = createTutorialGroup({
  key: "xingshi",
  prefix: "XSL",
  label: "形式逻辑",
  hint: "npm run tutorial:build -- --tutorial xingshi --all",
  extraChecks: [
    {
      id: "XSL-18",
      name: "考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "xingshi-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          return {
            ok: true,
            detail: `${paths.length} 条路径全部存在（${paths
              .map((item) => item.split(" > ").at(-1))
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "XSL-19",
      name: "答案来源口径与 logic-only 白名单",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const srcDir = path.join(tutorialContentDir(definition), "src");
        const files = readdirSync(srcDir).filter((name) =>
          name.endsWith(".json"),
        );
        const allowed = new Set(["highlight+logic", "logic-only"]);
        const expectedLogicOnly = new Set([
          "xingshi-c3-p2-q07",
          "xingshi-c5-p3-q02",
          "xingshi-c7-p3-q05",
          "xingshi-c8-p3-q01",
        ]);
        const logicOnly: string[] = [];
        const problems: string[] = [];
        let total = 0;

        for (const file of files) {
          const page = JSON.parse(
            readFileSync(path.join(srcDir, file), "utf8"),
          ) as {
            blocks?: Array<{
              id?: unknown;
              type?: unknown;
              answerSource?: unknown;
              answerNote?: unknown;
            }>;
          };
          for (const block of page.blocks ?? []) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            const id =
              typeof block.id === "string" ? block.id : `${file}#(无 id)`;
            const source =
              typeof block.answerSource === "string" ? block.answerSource : "";
            if (!allowed.has(source)) {
              problems.push(`${id} answerSource=${source || "(缺失)"}`);
              continue;
            }
            if (source !== "logic-only") continue;
            logicOnly.push(id);
            if (
              typeof block.answerNote !== "string" ||
              block.answerNote.trim().length === 0
            ) {
              problems.push(`${id} logic-only 缺 answerNote`);
            }
          }
        }

        const unexpected = logicOnly.filter(
          (id) => !expectedLogicOnly.has(id),
        );
        const missing = [...expectedLogicOnly].filter(
          (id) => !logicOnly.includes(id),
        );
        if (unexpected.length > 0) {
          problems.push(`多出的 logic-only：${unexpected.join("、")}`);
        }
        if (missing.length > 0) {
          problems.push(`缺少的 logic-only：${missing.join("、")}`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run verify -- --only=XSL-19",
          };
        }
        return {
          ok: true,
          detail: `${total} 题：${total - logicOnly.length} highlight+logic / ${logicOnly.length} logic-only（白名单 4 条一致，answerNote 均非空）`,
        };
      },
    },
    {
      id: "XSL-20",
      name: "逐题 source 带原稿页码",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const srcDir = path.join(tutorialContentDir(definition), "src");
        const files = readdirSync(srcDir).filter((name) =>
          name.endsWith(".json"),
        );
        const bad: string[] = [];
        let total = 0;

        for (const file of files) {
          const page = JSON.parse(
            readFileSync(path.join(srcDir, file), "utf8"),
          ) as {
            blocks?: Array<{
              id?: unknown;
              type?: unknown;
              source?: unknown;
            }>;
          };
          for (const block of page.blocks ?? []) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            if (!/原稿\s*p{1,2}\.?\d/u.test(String(block.source ?? ""))) {
              bad.push(
                typeof block.id === "string" ? block.id : `${file}#(无 id)`,
              );
            }
          }
        }

        if (total === 0) {
          return { ok: false, detail: "没有 example-reveal 块" };
        }
        if (bad.length > 0) {
          return {
            ok: false,
            detail: `${bad.length}/${total} 条缺原稿页码：${bad.join("、")}`,
            repro: "node content/xingshi/.tmp/patch-sources.mjs",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 条 example-reveal.source 均带原稿页码`,
        };
      },
    },
    {
      id: "XSL-23",
      name: "精读增强层：来源对照与分步推演",
      run: async (): Promise<CheckResult> => checkEnhancementLayer("xingshi"),
    },
  ],
});

/**
 * 论证逻辑（薛睿）：17 条内容检查 + LUN-18 考点路径 + LUN-19 互动块结构。
 *
 * 内容未导入时 17 条基础检查全部 skip；LUN-18 仍校验 keypoints.ts 的路径；
 * LUN-19 读取已导入页，逐块校验 argument-structure / argument-sort。
 */
export const lunzhengGroup = createTutorialGroup({
  key: "lunzheng",
  prefix: "LUN",
  label: "论证逻辑",
  hint: "npm run tutorial:build -- --tutorial lunzheng --all",
  extraChecks: [
    {
      id: "LUN-18",
      name: "考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("lunzheng");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 lunzheng" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "lunzheng-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          return {
            ok: true,
            detail: `${paths.length} 条路径全部存在（${paths
              .map((item) => item.split(" > ").at(-1))
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "LUN-19",
      name: "互动块结构合法",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("lunzheng");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 lunzheng" };
        }
        const contentDir = tutorialContentDir(definition);
        const index = loadTutorialIndex(contentDir);
        if (!index) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 论证逻辑内容未导入",
          };
        }

        const problems: string[] = [];
        let structures = 0;
        let sorts = 0;
        for (const pageInfo of index.pages) {
          const page = loadTutorialPage(pageInfo.id, contentDir);
          if (!page) continue;
          for (const block of page.blocks) {
            if (block.type === "argument-structure") {
              structures += 1;
              problems.push(
                ...validateArgumentStructureBlock(block).map(
                  (problem) => `${page.id}#${block.id} ${problem}`,
                ),
              );
            } else if (block.type === "argument-sort") {
              sorts += 1;
              problems.push(
                ...validateArgumentSortBlock(block).map(
                  (problem) => `${page.id}#${block.id} ${problem}`,
                ),
              );
            }
          }
        }

        if (structures + sorts === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 已导入页还没有 argument-structure / argument-sort",
          };
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run tutorial:verify -- --tutorial lunzheng",
          };
        }
        return {
          ok: true,
          detail: `${structures} 组结构拆解 + ${sorts} 组分类互动，结构合法`,
        };
      },
    },
    {
      id: "LUN-23",
      name: "精读增强层：来源对照与分步推演",
      run: async (): Promise<CheckResult> => checkEnhancementLayer("lunzheng"),
    },
  ],
});

// ---------------------------------------------------------------------------
// 图形推理（刘义恒）
// ---------------------------------------------------------------------------

interface TuxingMedia {
  src?: unknown;
}

interface TuxingOption {
  key?: unknown;
  media?: TuxingMedia | null;
  text?: unknown;
  note?: unknown;
  noteTone?: unknown;
}

interface TuxingSupplement {
  embeddedMedia?: TuxingMedia | null;
  media?: TuxingMedia | null;
}

interface TuxingBlock {
  id?: unknown;
  type?: unknown;
  source?: unknown;
  title?: unknown;
  stemMedia?: TuxingMedia | null;
  stem?: unknown;
  options?: unknown;
  answer?: unknown;
  answerSource?: unknown;
  answerNote?: unknown;
  analysis?: unknown;
  analysisSupplements?: unknown;
}

interface TuxingPageFile {
  id?: unknown;
  sectionNav?: { items?: unknown } | null;
  blocks?: unknown;
}

interface TuxingPageSource {
  file: string;
  page: TuxingPageFile;
  blocks: TuxingBlock[];
}

/**
 * 唯一 red-pen+logic：印25 未编号题 = 教程块 `tuxing-c2-p4-q01`
 * （inventory `tuxing-p025-q01`）。答案页未列，红笔 + 黑白运算复算。
 */
const TUXING_RED_PEN_WHITELIST = new Set(["tuxing-c2-p4-q01"]);

/**
 * 唯一无题干图：印84 例13 = 教程块 `tuxing-c6-p2-q08`
 * （inventory `tuxing-p084-q01`），题干是纯文字。
 */
const TUXING_NO_STEM_WHITELIST = new Set(["tuxing-c6-p2-q08"]);

/** 导学 / 复盘页允许没有页内导航；其余页必须齐全。 */
const TUXING_RELAXED_NAV = new Set([
  "tuxing-c1-p0",
  "tuxing-c7-p1",
  "tuxing-c7-p2",
]);

/** 上岸啦前四讲 21 页：内容逐页导入，tip 不强制；4.6 起为本地重写页。 */
const TUXING_IMPORTED_PAGES = new Set([
  "tuxing-c1-p0",
  "tuxing-c1-p1",
  "tuxing-c1-p2",
  "tuxing-c1-p3",
  "tuxing-c1-p4",
  "tuxing-c1-p5",
  "tuxing-c1-p6",
  "tuxing-c1-p7",
  "tuxing-c2-p1",
  "tuxing-c2-p2",
  "tuxing-c2-p3",
  "tuxing-c2-p4",
  "tuxing-c2-p5",
  "tuxing-c3-p1",
  "tuxing-c3-p2",
  "tuxing-c3-p3",
  "tuxing-c4-p1",
  "tuxing-c4-p2",
  "tuxing-c4-p3",
  "tuxing-c4-p4",
  "tuxing-c4-p5",
]);

function readTuxingPages(
  subdir: "src" | "pages" = "src",
): TuxingPageSource[] {
  const definition = getTutorialDefinition("tuxing");
  if (!definition) return [];
  const dir = path.join(tutorialContentDir(definition), subdir);
  if (!existsSync(dir)) return [];

  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((file) => {
      const page = JSON.parse(
        readFileSync(path.join(dir, file), "utf8"),
      ) as TuxingPageFile;
      const blocks = Array.isArray(page.blocks)
        ? page.blocks.filter(
            (block): block is TuxingBlock =>
              typeof block === "object" && block !== null,
          )
        : [];
      return { file, page, blocks };
    });
}

function isTuxingQuestion(block: TuxingBlock): boolean {
  return block.type === "example-reveal";
}

function tuxingBlockId(block: TuxingBlock, file: string): string {
  return typeof block.id === "string" ? block.id : `${file}#(无 id)`;
}

function tuxingAssetExists(
  contentDir: string,
  media: TuxingMedia | null | undefined,
): boolean {
  const src = media?.src;
  return (
    typeof src === "string" &&
    src.startsWith("assets/") &&
    existsSync(path.join(contentDir, src))
  );
}

/** 17 条内容检查 + TX-18..TX-22（答案/媒体/导航口径） */
export const tuxingGroup = createTutorialGroup({
  key: "tuxing",
  prefix: "TX",
  label: "图形推理",
  hint: "npm run tutorial:build:tuxing -- --all",
  extraChecks: [
    {
      id: "TX-18",
      name: "36 页考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const pageIds = Object.keys(definition.keypoints);
        if (pageIds.length !== 36) {
          return {
            ok: false,
            detail: `keypoints 映射 ${pageIds.length} 页，期望 36 页`,
            repro: "sed -n '1,120p' packages/tutorial/src/tuxing-keypoints.ts",
          };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "tuxing-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          const index = loadTutorialIndex(tutorialContentDir(definition));
          const unmapped = index
            ? index.pages
                .map((item) => item.id)
                .filter((id) => !(id in definition.keypoints))
            : [];
          if (unmapped.length > 0) {
            return {
              ok: false,
              detail: `${unmapped.length} 页没有考点映射：${unmapped.join("、")}`,
              repro: "npm run tutorial:verify -- --tutorial tuxing",
            };
          }
          return {
            ok: true,
            detail: `${pageIds.length} 页 / ${paths.length} 条路径全部存在（含父节点：${paths
              .filter((item) => item.split(" > ").length === 2)
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "TX-19",
      name: "答案来源口径与 red-pen 白名单",
      run: async (): Promise<CheckResult> => {
        const pages = readTuxingPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未导入",
          };
        }
        const problems: string[] = [];
        const redPen: string[] = [];
        let total = 0;
        let shanganlaCount = 0;

        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);
            const source =
              typeof block.answerSource === "string" ? block.answerSource : "";
            if (source === "answer-key") continue;
            if (source === "shanganla") {
              shanganlaCount += 1;
              continue;
            }
            if (source === "red-pen+logic") {
              redPen.push(id);
              if (
                typeof block.answerNote !== "string" ||
                block.answerNote.trim().length === 0
              ) {
                problems.push(`${id} red-pen+logic 缺 answerNote`);
              }
              continue;
            }
            problems.push(`${id} answerSource=${source || "(缺失)"}`);
          }
        }

        if (total !== 161) {
          problems.push(`题数 ${total}，期望 161`);
        }
        const unexpected = redPen.filter(
          (id) => !TUXING_RED_PEN_WHITELIST.has(id),
        );
        const missing = [...TUXING_RED_PEN_WHITELIST].filter(
          (id) => !redPen.includes(id),
        );
        if (unexpected.length > 0) {
          problems.push(`多出的 red-pen+logic：${unexpected.join("、")}`);
        }
        if (missing.length > 0) {
          problems.push(`缺少的 red-pen+logic：${missing.join("、")}`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run verify -- --only=TX-19",
          };
        }
        return {
          ok: true,
          detail: `${total} 题：${shanganlaCount} shanganla（前四讲）/ ${total - shanganlaCount - redPen.length} answer-key / ${redPen.length} red-pen+logic（白名单 1 条 = tuxing-c2-p4-q01）`,
        };
      },
    },
    {
      id: "TX-20",
      name: "逐题标注讲义页与笔记页",
      run: async (): Promise<CheckResult> => {
        const pages = readTuxingPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未导入",
          };
        }
        const bad: string[] = [];
        let total = 0;

        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);
            const title = typeof block.title === "string" ? block.title : "";
            const source = typeof block.source === "string" ? block.source : "";
            if (!/讲义印\d+/u.test(title)) {
              bad.push(`${id} title 缺讲义页码`);
            }
            if (!/笔记\s*P\d+/u.test(title)) {
              bad.push(`${id} title 缺笔记页码`);
            }
            if (source.trim().length === 0) {
              bad.push(`${id} source 为空`);
            }
          }
        }

        if (total !== 161) {
          return {
            ok: false,
            detail: `题数 ${total}，期望 161`,
            repro: "npm run verify -- --only=TX-20",
          };
        }
        if (bad.length > 0) {
          return {
            ok: false,
            detail: `${bad.length} 处问题：${bad.slice(0, 8).join("；")}`,
            repro: "npm run verify -- --only=TX-20",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 题 title 同时带「讲义印N」与「笔记PN」（source 保留考试出处）`,
        };
      },
    },
    {
      id: "TX-21",
      name: "题干/选项/解析图完整且 0 缺失",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const contentDir = tutorialContentDir(definition);
        const pages = readTuxingPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未导入",
          };
        }

        const problems: string[] = [];
        let total = 0;
        let imageOptions = 0;
        let textOptions = 0;
        let fourOptions = 0;
        let fiveOptions = 0;
        let stems = 0;
        let noStem = 0;
        let supplements = 0;
        let missingAssets = 0;

        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);

            if (block.stemMedia) {
              stems += 1;
              if (!tuxingAssetExists(contentDir, block.stemMedia)) {
                missingAssets += 1;
                problems.push(`${id} 题干图缺失`);
              }
            } else if (TUXING_NO_STEM_WHITELIST.has(id)) {
              noStem += 1;
            } else {
              problems.push(`${id} 无 stemMedia 且不在 no-stem 白名单`);
            }

            const options = Array.isArray(block.options)
              ? block.options.filter(
                  (option): option is TuxingOption =>
                    typeof option === "object" && option !== null,
                )
              : [];
            if (options.length === 4) fourOptions += 1;
            else if (options.length === 5) fiveOptions += 1;
            else {
              problems.push(`${id} 选项数 ${options.length}（期望 4 或 5）`);
            }
            if (options.length === 0) continue;

            const imageKind = options.some((option) => Boolean(option.media));
            if (imageKind) imageOptions += 1;
            else textOptions += 1;

            for (const option of options) {
              const key = typeof option.key === "string" ? option.key : "?";
              if (imageKind) {
                if (!option.media) {
                  problems.push(`${id} 选项 ${key} 缺图片`);
                } else if (!tuxingAssetExists(contentDir, option.media)) {
                  missingAssets += 1;
                  problems.push(`${id} 选项 ${key} 图片缺失`);
                }
                if (
                  typeof option.text === "string"
                    ? option.text.trim().length > 0
                    : Array.isArray(option.text) && option.text.length > 0
                ) {
                  problems.push(`${id} 选项 ${key} 图片选项混入文字`);
                }
              } else {
                const hasText =
                  typeof option.text === "string"
                    ? option.text.trim().length > 0
                    : Array.isArray(option.text) && option.text.length > 0;
                if (!hasText) {
                  problems.push(`${id} 选项 ${key} 缺文字`);
                }
              }
            }

            const list = Array.isArray(block.analysisSupplements)
              ? block.analysisSupplements.filter(
                  (item): item is TuxingSupplement =>
                    typeof item === "object" && item !== null,
                )
              : [];
            for (const supplement of list) {
              const media = supplement.embeddedMedia ?? supplement.media ?? null;
              if (!media) continue;
              supplements += 1;
              if (!tuxingAssetExists(contentDir, media)) {
                missingAssets += 1;
                problems.push(`${id} 解析补充图缺失`);
              }
            }
          }
        }

        if (total !== 161) {
          problems.push(`题数 ${total}，期望 161`);
        }
        if (missingAssets > 0) {
          problems.push(`${missingAssets} 张图片文件缺失`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "python3 scripts/pdf/extract-tuxing.py --check",
          };
        }
        return {
          ok: true,
          detail: `${total} 题：${imageOptions} 图片选项 / ${textOptions} 文字选项；4 选项 ${fourOptions} / 5 选项 ${fiveOptions}；stem ${stems} + no-stem ${noStem}（tuxing-c6-p2-q08 = inventory tuxing-p084-q01）；解析补充图 ${supplements} 张、0 缺失`,
        };
      },
    },
    {
      id: "TX-22",
      name: "每页方法块 + 本地页 tip 齐全",
      run: async (): Promise<CheckResult> => {
        const pages = readTuxingPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未导入",
          };
        }
        const problems: string[] = [];
        let navPages = 0;
        let importedPages = 0;

        for (const { file, page, blocks } of pages) {
          const id = typeof page.id === "string" ? page.id : file;
          const navItems = Array.isArray(page.sectionNav?.items)
            ? page.sectionNav.items
            : [];
          if (navItems.length > 0) navPages += 1;
          else if (!TUXING_RELAXED_NAV.has(id)) {
            problems.push(`${id} 缺 sectionNav`);
          }
          const methodBlocks = blocks.filter(
            (block) =>
              block.type === "key-point" ||
              block.type === "checklist" ||
              block.type === "accordion",
          ).length;
          if (methodBlocks === 0) problems.push(`${id} 缺方法块（key-point/checklist）`);

          const isImported = TUXING_IMPORTED_PAGES.has(id);
          if (isImported) importedPages += 1;
          const tips = blocks.filter((block) => block.type === "tip").length;
          if (!isImported && tips === 0) problems.push(`${id} 缺 tip`);
        }

        if (pages.length !== 36) {
          problems.push(`页数 ${pages.length}，期望 36`);
        }
        if (importedPages !== 21) {
          problems.push(`上岸啦导入页 ${importedPages}，期望 21`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run tutorial:verify -- --tutorial tuxing",
          };
        }
        return {
          ok: true,
          detail: `${pages.length}/${pages.length} 页均有方法块；本地重写页均有 tip；sectionNav ${navPages}/${pages.length}；上岸啦导入页 ${importedPages}/21`,
        };
      },
    },
    {
      id: "TX-23",
      name: "前四讲与上岸啦快照一致",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const importDir = path.join(
          tutorialContentDir(definition),
          "import",
          "shanganla-2027",
        );
        const summaryPath = path.join(importDir, "summary.json");
        const mappingPath = path.join(importDir, "mapping.json");
        if (!existsSync(summaryPath) || !existsSync(mappingPath)) {
          return {
            ok: false,
            detail:
              "缺少上岸啦导入快照（content/tuxing/import/shanganla-2027）；先跑 import-tuxing-shanganla.ts --all",
            repro:
              "node --experimental-strip-types scripts/import-tuxing-shanganla.ts --all --dry-run",
          };
        }

        const summary = JSON.parse(readFileSync(summaryPath, "utf8")) as {
          pages?: unknown;
          questions?: unknown;
          pageHashes?: Record<string, unknown>;
        };
        const mapping = JSON.parse(readFileSync(mappingPath, "utf8")) as {
          pagePairs?: unknown;
          questions?: unknown;
        };
        const problems: string[] = [];
        if (summary.pages !== 21) {
          problems.push(`快照 pages=${String(summary.pages)}，期望 21`);
        }
        if (summary.questions !== 72) {
          problems.push(`快照 questions=${String(summary.questions)}，期望 72`);
        }
        if (!Array.isArray(mapping.pagePairs) || mapping.pagePairs.length !== 21) {
          problems.push(
            `mapping.pagePairs=${Array.isArray(mapping.pagePairs) ? mapping.pagePairs.length : "非数组"}，期望 21`,
          );
        }
        const mappingQuestions = Array.isArray(mapping.questions)
          ? mapping.questions
          : [];
        const mappedCount = mappingQuestions.filter(
          (item) =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as { sourceBlockId?: unknown }).sourceBlockId === "string",
        ).length;
        const extraCount = mappingQuestions.filter(
          (item) =>
            typeof item === "object" &&
            item !== null &&
            (item as { sourceBlockId?: unknown }).sourceBlockId === null,
        ).length;
        if (mappedCount !== 72) {
          problems.push(`mapping 导入题=${mappedCount}，期望 72`);
        }
        if (extraCount !== 1) {
          problems.push(`mapping 补充题=${extraCount}，期望 1（第161题）`);
        }
        if (mappingQuestions.length !== 73) {
          problems.push(
            `mapping.questions=${mappingQuestions.length}，期望 73（72 导入 + 1 补充）`,
          );
        }

        let blocks = 0;
        for (const pair of Array.isArray(mapping.pagePairs)
          ? mapping.pagePairs
          : []) {
          if (
            typeof pair !== "object" ||
            pair === null ||
            typeof (pair as { local?: unknown }).local !== "string"
          ) {
            continue;
          }
          const local = (pair as { local: string }).local;
          const file = path.join(tutorialContentDir(definition), "src", `${local}.json`);
          if (!existsSync(file)) {
            problems.push(`${local}: 作者稿不存在`);
            continue;
          }
          const bytes = readFileSync(file);
          const hash = createHash("sha256").update(bytes).digest("hex");
          const expected = summary.pageHashes?.[local];
          if (typeof expected !== "string" || expected !== hash) {
            problems.push(`${local}: 作者稿 hash 与导入快照不一致（内容被改过）`);
          }
          const page = JSON.parse(bytes.toString("utf8")) as { blocks?: unknown };
          const pageBlocks = Array.isArray(page.blocks) ? page.blocks.length : 0;
          blocks += pageBlocks;
        }
        // 21 页 208 块 + c2-p4 的第161题 1 块 = 209
        if (blocks !== 209) {
          problems.push(`前四讲作者稿块数 ${blocks}，期望 209（208 + 第161题）`);
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "node --experimental-strip-types scripts/audit-tuxing-shanganla.ts --check",
          };
        }
        return {
          ok: true,
          detail:
            "21 页 / 72 题 + 第161题补充 / 209 块；作者稿 hash 与导入快照一致",
        };
      },
    },
    {
      id: "TX-24",
      name: "脑图/清单覆盖与结构",
      run: async (): Promise<CheckResult> => {
        const pages = readTuxingPages("pages");
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未构建（先跑 tutorial:build:tuxing --all）",
          };
        }
        const problems: string[] = [];
        let mindMaps = 0;
        let checklists = 0;
        const chapterMind = new Map<string, number>();
        const chapterChecklist = new Map<string, number>();

        for (const { file, page, blocks } of pages) {
          const pageId = typeof page.id === "string" ? page.id : file;
          const chapterMatch = /^tuxing-c(\d)-/u.exec(pageId);
          const chapter = chapterMatch?.[1] ?? "";
          for (const block of blocks) {
            if (block.type === "mind-map") {
              mindMaps += 1;
              chapterMind.set(chapter, (chapterMind.get(chapter) ?? 0) + 1);
              const record = block as unknown as {
                rootTitle?: unknown;
                branches?: unknown;
              };
              if (
                typeof record.rootTitle !== "string" ||
                record.rootTitle.trim().length === 0
              ) {
                problems.push(`${pageId}#${block.id}: mind-map 缺 rootTitle`);
              }
              if (!Array.isArray(record.branches) || record.branches.length === 0) {
                problems.push(`${pageId}#${block.id}: mind-map 缺 branches`);
              }
            }
            if (block.type === "checklist") {
              checklists += 1;
              chapterChecklist.set(chapter, (chapterChecklist.get(chapter) ?? 0) + 1);
              const record = block as unknown as { items?: unknown };
              if (!Array.isArray(record.items) || record.items.length === 0) {
                problems.push(`${pageId}#${block.id}: checklist 缺 items`);
              }
            }
          }
          if (pageId === "tuxing-c7-p1") {
            const tree = blocks.find((block) => {
              if (block.type !== "mind-map") return false;
              const record = block as unknown as { rootTitle?: unknown };
              return (
                typeof record.rootTitle === "string" &&
                record.rootTitle.includes("3+3")
              );
            });
            if (!tree) {
              problems.push("tuxing-c7-p1: 缺 3+3 判定树脑图");
            }
          }
        }

        if (mindMaps < 10) problems.push(`脑图 ${mindMaps} 张，期望 ≥10`);
        if (checklists < 3) problems.push(`清单 ${checklists} 份，期望 ≥3`);
        for (const chapter of ["5", "6", "7"]) {
          if ((chapterMind.get(chapter) ?? 0) < 1) {
            problems.push(`第 ${chapter} 讲缺脑图`);
          }
          if ((chapterChecklist.get(chapter) ?? 0) < 1) {
            problems.push(`第 ${chapter} 讲缺清单`);
          }
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=TX-24",
          };
        }
        return {
          ok: true,
          detail: `脑图 ${mindMaps} 张 / 清单 ${checklists} 份；第 5–7 讲各 ≥1；c7-p1 3+3 判定树存在`,
        };
      },
    },
    {
      id: "TX-25",
      name: "解析段式与答案位置",
      run: async (): Promise<CheckResult> => {
        const pages = readTuxingPages("pages");
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未构建（先跑 tutorial:build:tuxing --all）",
          };
        }
        const problems: string[] = [];
        let total = 0;
        let imported = 0;

        for (const { file, page, blocks } of pages) {
          const pageId = typeof page.id === "string" ? page.id : file;
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const title = typeof block.title === "string" ? block.title : "";
            // c2-p4 的第161题是本地补充题，不按上岸啦导入题计
            const isImported =
              TUXING_IMPORTED_PAGES.has(pageId) &&
              !(pageId === "tuxing-c2-p4" && title.startsWith("第161题"));
            if (isImported) imported += 1;
            const id = tuxingBlockId(block, file);
            const analysis: unknown[] = Array.isArray(block.analysis)
              ? (block.analysis as unknown[])
              : [];
            // 上岸啦导入页保留原文段数（部分题只有 1–3 段）；
            // 本地重写页按 5 段 + 【答案】 段要求。
            const minParagraphs = isImported ? 1 : 5;
            if (analysis.length < minParagraphs) {
              problems.push(
                `${id}: 解析 ${analysis.length} 段，期望 ≥${minParagraphs}`,
              );
            }
            if (!isImported) {
              const hasAnswerLine = analysis.some((paragraph) =>
                /^【答案】/u.test(richTextToPlain(paragraph)),
              );
              if (!hasAnswerLine) problems.push(`${id}: 解析缺【答案】段`);
            }
            const options = Array.isArray(block.options) ? block.options : [];
            if (options.length < 4) problems.push(`${id}: 选项 ${options.length} 个，期望 ≥4`);
            const answer = typeof block.answer === "string" ? block.answer : "";
            const keys = new Set(
              options
                .map((option) =>
                  typeof option === "object" && option !== null
                    ? (option as { key?: unknown }).key
                    : null,
                )
                .filter((key): key is string => typeof key === "string"),
            );
            if (!keys.has(answer)) problems.push(`${id}: answer=${answer} 不在选项中`);
            options.forEach((option, index) => {
              if (typeof option !== "object" || option === null) {
                problems.push(`${id}: 选项 ${index + 1} 不是对象`);
                return;
              }
              const record = option as {
                text?: unknown;
                media?: unknown;
              };
              const hasText = richTextToPlain(record.text).length > 0;
              const hasMedia =
                typeof record.media === "object" && record.media !== null;
              if (!hasText && !hasMedia) {
                problems.push(`${id}: 选项 ${index + 1} 既无文字也无图片`);
              }
            });
          }
        }
        if (total !== 161) problems.push(`题数 ${total}，期望 161`);
        if (imported !== 72) problems.push(`上岸啦导入题 ${imported}，期望 72`);

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=TX-25",
          };
        }
        return {
          ok: true,
          detail: `${total} 题：答案在选项中、无空选项；本地重写页解析 ≥5 段且含【答案】；导入 72 题保留上岸啦原文`,
        };
      },
    },
    {
      id: "TX-27",
      name: "161 题答案与 inventory 全量对账",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const pages = readTuxingPages("pages");
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未构建（先跑 tutorial:build:tuxing --all）",
          };
        }
        const inventoryPath = path.join(
          tutorialContentDir(definition),
          "question-inventory.json",
        );
        if (!existsSync(inventoryPath)) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: question-inventory.json 不存在",
          };
        }
        const inventory = JSON.parse(
          readFileSync(inventoryPath, "utf8"),
        ) as {
          questions?: Array<{
            id?: unknown;
            printedPage?: unknown;
            number?: unknown;
            special?: unknown;
            answer?: unknown;
          }>;
        };
        const byPageNumber = new Map<string, string>();
        let specialAnswer: string | null = null;
        for (const item of inventory.questions ?? []) {
          if (item.special === true) {
            if (typeof item.answer === "string") specialAnswer = item.answer;
            continue;
          }
          if (
            typeof item.printedPage === "number" &&
            typeof item.number === "number" &&
            typeof item.answer === "string"
          ) {
            byPageNumber.set(`${item.printedPage}-${item.number}`, item.answer);
          }
        }

        const problems: string[] = [];
        const overridesPath = path.join(
          tutorialContentDir(definition),
          "import",
          "shanganla-2027",
          "answer-overrides.json",
        );
        const overrides = new Map<string, string>();
        if (existsSync(overridesPath)) {
          const parsed = JSON.parse(readFileSync(overridesPath, "utf8")) as Array<{
            localBlockId?: unknown;
            effectiveAnswer?: unknown;
          }>;
          for (const item of parsed) {
            if (
              typeof item.localBlockId === "string" &&
              typeof item.effectiveAnswer === "string"
            ) {
              overrides.set(item.localBlockId, item.effectiveAnswer);
            }
          }
        }
        let total = 0;
        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);
            const title = typeof block.title === "string" ? block.title : "";
            const answer = typeof block.answer === "string" ? block.answer : "";
            const override = overrides.get(id);
            if (override) {
              if (answer !== override) {
                problems.push(
                  `${id}: 页面 ${answer} ≠ 上岸啦覆盖 ${override}`,
                );
              }
              continue;
            }
            if (title.startsWith("第161题")) {
              if (specialAnswer === null) {
                problems.push(`${id}: inventory 缺 special answer`);
              } else if (answer !== specialAnswer) {
                problems.push(`${id}: 页面 ${answer} ≠ inventory ${specialAnswer}`);
              }
              continue;
            }
            const printed = /讲义印(\d+)/u.exec(title);
            const number = /例(\d+)/u.exec(title);
            if (!printed || !number) {
              problems.push(`${id}: title 无法解析讲义页/例题号`);
              continue;
            }
            const expected = byPageNumber.get(`${printed[1]}-${number[1]}`);
            if (!expected) {
              problems.push(
                `${id}: inventory 找不到 印${printed[1]} 例${number[1]}`,
              );
            } else if (answer !== expected) {
              problems.push(
                `${id}: 页面 ${answer} ≠ inventory ${expected}（印${printed[1]} 例${number[1]}）`,
              );
            }
          }
        }
        if (total !== 161) problems.push(`题数 ${total}，期望 161`);
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=TX-27",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 题页面答案与 question-inventory 一致（160 编号 + 1 special）`,
        };
      },
    },
    {
      id: "TX-28",
      name: "来源标签年份统一 4 位（M61.2）",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const pages = readTuxingPages("pages");
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未构建（先跑 tutorial:build:tuxing --all）",
          };
        }
        const problems: string[] = [];
        let total = 0;
        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);
            const source = typeof block.source === "string" ? block.source : "";
            if (!/^【20\d{2}[^】]*】$/u.test(source)) {
              problems.push(`${id}: source 非统一年份标签：${source || "(空)"}`);
            }
          }
        }
        if (total !== 161) problems.push(`题数 ${total}，期望 161`);
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=TX-28",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 题来源标签均为 4 位年份（【20XX 考试/地区】）`,
        };
      },
    },
    {
      id: "TX-26",
      name: "训练场数据完整（161 题 / 6 类规律）",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("tuxing");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 tuxing" };
        }
        const contentDir = tutorialContentDir(definition);
        const pages = readTuxingPages("pages");
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 图形推理内容未构建（先跑 tutorial:build:tuxing --all）",
          };
        }

        const problems: string[] = [];
        const categoryCounts = new Map<number, number>();
        const seen = new Set<string>();
        let total = 0;

        for (const { file, page, blocks } of pages) {
          const pageId = typeof page.id === "string" ? page.id : file;
          const pageMatch = /^tuxing-c(\d)-p\d+$/u.exec(pageId);
          if (!pageMatch) {
            problems.push(`${pageId}: 页面 id 无法解析讲次`);
            continue;
          }
          const chapter = Number(pageMatch[1]);
          for (const block of blocks) {
            if (!isTuxingQuestion(block)) continue;
            total += 1;
            const id = tuxingBlockId(block, file);
            if (seen.has(id)) problems.push(`${id}: 重复 blockId`);
            seen.add(id);
            if (chapter < 1 || chapter > 6) {
              problems.push(`${id}: 讲次 ${chapter} 不在 1–6`);
            } else {
              categoryCounts.set(chapter, (categoryCounts.get(chapter) ?? 0) + 1);
            }
            const stem =
              typeof block.stem === "string"
                ? block.stem.trim()
                : richTextToPlain(block.stem).trim();
            if (stem.length === 0 && !block.stemMedia) {
              problems.push(`${id}: 题干为空且无题干图`);
            }
            if (block.stemMedia && !tuxingAssetExists(contentDir, block.stemMedia)) {
              problems.push(`${id}: 题干图缺失`);
            }
            const options = Array.isArray(block.options)
              ? block.options.filter(
                  (option): option is TuxingOption =>
                    typeof option === "object" && option !== null,
                )
              : [];
            if (options.length < 2) {
              problems.push(`${id}: 选项少于 2 个`);
              continue;
            }
            const keys = new Set<string>();
            for (const option of options) {
              const key = typeof option.key === "string" ? option.key : "";
              if (key.length === 0) {
                problems.push(`${id}: 存在缺少 key 的选项`);
                continue;
              }
              keys.add(key);
              const text = richTextToPlain(option.text).trim();
              if (text.length === 0 && !option.media) {
                problems.push(`${id}: 选项 ${key} 既无文字也无图片`);
              }
              if (option.media && !tuxingAssetExists(contentDir, option.media)) {
                problems.push(`${id}: 选项 ${key} 图片缺失`);
              }
            }
            if (typeof block.answer !== "string" || !keys.has(block.answer)) {
              problems.push(`${id}: answer 不在选项中`);
            }
          }
        }

        if (total !== 161) problems.push(`训练场题数 ${total}，期望 161`);
        for (let chapter = 1; chapter <= 6; chapter += 1) {
          if ((categoryCounts.get(chapter) ?? 0) === 0) {
            problems.push(`第 ${chapter} 类没有题`);
          }
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=TX-26",
          };
        }
        return {
          ok: true,
          detail: `${total} 题 / 6 类：` +
            [1, 2, 3, 4, 5, 6]
              .map((chapter) => `c${chapter}=${categoryCounts.get(chapter)}`)
              .join(" / ") +
            "；题干与选项图均存在",
        };
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 数量关系（小P）
// ---------------------------------------------------------------------------

interface ShuliangBlock {
  id?: unknown;
  type?: unknown;
  source?: unknown;
  stem?: unknown;
  answer?: unknown;
  answerVerified?: unknown;
  answerSource?: unknown;
  pageNumber?: unknown;
  options?: unknown;
}

interface ShuliangPageFile {
  id?: unknown;
  sectionNav?: { items?: unknown } | null;
  blocks?: unknown;
}

interface ShuliangPageSource {
  file: string;
  page: ShuliangPageFile;
  blocks: ShuliangBlock[];
}

function readShuliangPages(): ShuliangPageSource[] {
  const definition = getTutorialDefinition("shuliang");
  if (!definition) return [];
  const srcDir = path.join(tutorialContentDir(definition), "src");
  if (!existsSync(srcDir)) return [];

  return readdirSync(srcDir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((file) => {
      const page = JSON.parse(
        readFileSync(path.join(srcDir, file), "utf8"),
      ) as ShuliangPageFile;
      const blocks = Array.isArray(page.blocks)
        ? page.blocks.filter(
            (block): block is ShuliangBlock =>
              typeof block === "object" && block !== null,
          )
        : [];
      return { file, page, blocks };
    });
}

function shuliangBlockId(block: ShuliangBlock, file: string): string {
  return typeof block.id === "string" ? block.id : `${file}#(无 id)`;
}

/** 17 条内容检查 + SL-18..SL-22（考点/答案/原稿/导航/覆盖） */
export const shuliangGroup = createTutorialGroup({
  key: "shuliang",
  prefix: "SL",
  label: "数量关系（小P）",
  hint: "npm run tutorial:build:shuliang -- --all",
  extraChecks: [
    {
      id: "SL-18",
      name: "试点页考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shuliang");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shuliang" };
        }
        const pageIds = Object.keys(definition.keypoints);
        if (pageIds.length === 0) {
          return { ok: false, detail: "shuliang-keypoints.ts 没有任何映射" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }

          const index = loadTutorialIndex(tutorialContentDir(definition));
          const unmapped = index
            ? index.pages
                .map((item) => item.id)
                .filter((id) => resolveShuliangKeypointPaths(id).length === 0)
            : [];
          if (unmapped.length > 0) {
            return {
              ok: false,
              detail: `${unmapped.length} 页没有考点映射（含章回退）：${unmapped.join("、")}`,
              repro: "npm run tutorial:verify -- --tutorial shuliang",
            };
          }
          return {
            ok: true,
            detail: `${pageIds.length} 页 / ${paths.length} 条路径全部存在（含父节点：${paths
              .filter((item) => item.split(" > ").length === 2)
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "SL-19",
      name: "答案口径全部为解析原文+复算",
      run: async (): Promise<CheckResult> => {
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        let total = 0;
        const problems: string[] = [];
        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            const id = shuliangBlockId(block, file);
            if (block.answerVerified !== true) {
              problems.push(`${id} answerVerified !== true`);
            }
            if (block.answerSource !== "解析原文+复算") {
              problems.push(
                `${id} answerSource=${String(block.answerSource || "(缺失)")}`,
              );
            }
          }
        }
        if (total === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 试点页无例题",
          };
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=SL-19",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 题 answerVerified=true / answerSource=解析原文+复算`,
        };
      },
    },
    {
      id: "SL-20",
      name: "逐题 source 带原稿页码（1–219）或课后作业编号",
      run: async (): Promise<CheckResult> => {
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        let total = 0;
        const bad: string[] = [];
        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            const id = shuliangBlockId(block, file);
            const source = typeof block.source === "string" ? block.source : "";
            if (
              /^第\s*\d+\s*讲课后作业\s*·\s*第\s*\d+\s*题$/u.test(source) ||
              /^202[2-6]\s*广东省考(?:（(?:乡镇卷|县级卷)）)?\s*·\s*第\s*\d+\s*题$/u.test(
                source,
              )
            ) {
              continue;
            }
            const match = /原稿\s*pp?\.?\s*(\d{1,3})(?:\s*[–—\-~～]\s*(\d{1,3}))?/u.exec(
              source,
            );
            if (!match) {
              bad.push(`${id} source 缺「原稿 pN」或课后作业编号`);
              continue;
            }
            const from = Number(match[1]);
            const to = match[2] ? Number(match[2]) : from;
            if (
              !Number.isInteger(from) ||
              !Number.isInteger(to) ||
              from < 1 ||
              to > 219 ||
              from > to
            ) {
              bad.push(`${id} 原稿页码越界：${from}–${to}`);
            }
          }
        }
        if (total === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 试点页无例题",
          };
        }
        if (bad.length > 0) {
          return {
            ok: false,
            detail: `${bad.length} 处问题：${bad.slice(0, 8).join("；")}`,
            repro: "npm run verify -- --only=SL-20",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 题 source 均带合法原稿页码（1–219）或课后作业编号`,
        };
      },
    },
    {
      id: "SL-21",
      name: "每页 sectionNav + key-point + tip 齐全",
      run: async (): Promise<CheckResult> => {
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        const problems: string[] = [];
        let navPages = 0;
        for (const { file, page, blocks } of pages) {
          const id = typeof page.id === "string" ? page.id : file;
          const navItems = Array.isArray(page.sectionNav?.items)
            ? page.sectionNav.items
            : [];
          if (navItems.length > 0) navPages += 1;
          else problems.push(`${id} 缺 sectionNav`);
          if (!blocks.some((block) => block.type === "key-point")) {
            problems.push(`${id} 缺 key-point`);
          }
          if (!blocks.some((block) => block.type === "tip")) {
            problems.push(`${id} 缺 tip`);
          }
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=SL-21",
          };
        }
        return {
          ok: true,
          detail: `${pages.length}/${pages.length} 页均有 key-point + tip；sectionNav ${navPages}/${pages.length}`,
        };
      },
    },
    {
      id: "SL-22",
      name: "原稿页覆盖：partial 只查已导入页无重复",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shuliang");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shuliang" };
        }
        const contentDir = tutorialContentDir(definition);
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        const index = loadTutorialIndex(contentDir);
        if (!index) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: outline.json 尚未生成",
          };
        }

        const numbers: number[] = [];
        const problems: string[] = [];
        for (const { file, blocks } of pages) {
          for (const block of blocks) {
            if (block.type !== "pdf-page") continue;
            if (!Number.isInteger(block.pageNumber)) {
              problems.push(`${file} pdf-page.pageNumber 非整数`);
              continue;
            }
            const value = Number(block.pageNumber);
            if (value < 1 || value > 219) {
              problems.push(`${file} pdf-page.pageNumber 越界：${value}`);
            }
            numbers.push(value);
          }
        }
        const duplicates = numbers.filter(
          (value, indexOf) => numbers.indexOf(value) !== indexOf,
        );
        if (duplicates.length > 0) {
          problems.push(
            `已导入页原稿重复：${[...new Set(duplicates)].join("、")}`,
          );
        }

        const imported = index.pages.length;
        const total = index.totalOutlinePages;
        const partial = imported < total;
        if (!partial) {
          const unique = new Set(numbers);
          const missing: number[] = [];
          for (let page = 1; page <= 219; page += 1) {
            if (!unique.has(page)) missing.push(page);
          }
          if (numbers.length !== 219 || missing.length > 0) {
            problems.push(
              `${total}/${total} 时须覆盖 1–219 各一次；实际 ${numbers.length} 次、缺 ${missing.slice(0, 12).join("、")}`,
            );
          }
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=SL-22",
          };
        }
        const range =
          numbers.length > 0
            ? `pp.${Math.min(...numbers)}–${Math.max(...numbers)}`
            : "无 pdf-page";
        return {
          ok: true,
          detail: partial
            ? `partial: ${imported}/${total}；已导入页原稿 ${numbers.length} 次 / ${range}，无重复、页码合法`
            : `${imported}/${total}；原稿 219 页各一次`,
        };
      },
    },
    {
      id: "SL-23",
      name: "精读增强：66 页来源对照",
      run: async (): Promise<CheckResult> =>
        checkEnhancementLayer("shuliang", {
          requireStepDrill: false,
          pageNumberMode: "printed",
        }),
    },
    {
      id: "SL-24",
      name: "coverage.json 与题库/页面双向一致",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shuliang");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shuliang" };
        }
        const contentDir = tutorialContentDir(definition);
        const coveragePath = path.join(contentDir, "coverage.json");
        if (!existsSync(coveragePath)) {
          return {
            ok: false,
            detail:
              "缺 coverage.json；运行 npm run tutorial:build:shuliang -- --all",
            repro: "npm run tutorial:build:shuliang -- --all",
          };
        }
        const coverage = JSON.parse(
          readFileSync(coveragePath, "utf8"),
        ) as TutorialCoverage;
        const inventoryPath = path.join(
          contentDir,
          "question-inventory.json",
        );
        if (!existsSync(inventoryPath)) {
          return { ok: false, detail: "缺 question-inventory.json" };
        }
        const inventory = JSON.parse(
          readFileSync(inventoryPath, "utf8"),
        ) as {
          selection: { uniqueExamples: number };
          pageAudit: Array<{
            printedPage: number;
            examples: Array<{
              id: string | null;
              selected: boolean;
              status: string;
            }>;
          }>;
        };

        const problems: string[] = [];
        const printed = coverage.pages.map((page) => page.printedPage);
        if (printed.length !== 219 || new Set(printed).size !== 219) {
          problems.push(
            `coverage 页数 ${printed.length} / 去重 ${new Set(printed).size}，应为 219`,
          );
        }
        const examples = inventory.pageAudit.flatMap(
          (page) => page.examples,
        );
        const selected = examples.filter((item) => item.selected).length;
        const catalogued = examples.filter(
          (item) => item.status === "catalogued",
        ).length;
        const needsReview = examples.filter(
          (item) => item.status === "needs-review",
        ).length;
        const duplicate = examples.filter(
          (item) => item.status === "duplicate",
        ).length;
        if (coverage.totals.imported !== selected) {
          problems.push(
            `imported ${coverage.totals.imported} != 题库 ${selected}`,
          );
        }
        if (coverage.totals.deferred !== catalogued) {
          problems.push(
            `deferred ${coverage.totals.deferred} != 题库 ${catalogued}`,
          );
        }
        if (coverage.totals.needsReview !== needsReview) {
          problems.push(
            `needsReview ${coverage.totals.needsReview} != 题库 ${needsReview}`,
          );
        }
        if (coverage.totals.duplicate !== duplicate) {
          problems.push(
            `duplicate ${coverage.totals.duplicate} != 题库 ${duplicate}`,
          );
        }
        if (
          coverage.totals.uniqueExamples !==
          inventory.selection.uniqueExamples
        ) {
          problems.push(
            `uniqueExamples ${coverage.totals.uniqueExamples} != 题库 ${inventory.selection.uniqueExamples}`,
          );
        }
        const records = coverage.pages.reduce(
          (sum, page) => sum + page.examples,
          0,
        );
        if (coverage.totals.records !== records) {
          problems.push(
            `records ${coverage.totals.records} != 逐页合计 ${records}`,
          );
        }

        const index = loadTutorialIndex(contentDir);
        if (!index) {
          problems.push("outline.json 尚未生成");
        }
        const outlineIds = new Set(
          index?.pages.map((page) => page.id) ?? [],
        );
        const blockCount = new Map<string, number>();
        for (const { blocks } of readShuliangPages()) {
          for (const block of blocks) {
            if (
              block.type !== "example-reveal" ||
              typeof block.id !== "string"
            ) {
              continue;
            }
            blockCount.set(block.id, (blockCount.get(block.id) ?? 0) + 1);
          }
        }
        for (const page of coverage.pages) {
          if (!page.pageId || !outlineIds.has(page.pageId)) {
            problems.push(
              `p.${page.printedPage} pageId 不在 outline：${page.pageId ?? "(空)"}`,
            );
          }
          for (const item of page.items) {
            if (!item.blockId) continue;
            const count = blockCount.get(item.blockId) ?? 0;
            if (count !== 1) {
              problems.push(
                `${item.blockId} 在页面中出现 ${count} 次，应为 1`,
              );
            }
          }
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=SL-24",
          };
        }
        return {
          ok: true,
          detail: `219 页 / ${coverage.totals.records} 条记录 / 导入 ${coverage.totals.imported}（${coverage.totals.coveragePct}%）/ 未导入 ${coverage.totals.deferred} / 待复核 ${coverage.totals.needsReview}；blockId 全部命中`,
        };
      },
    },
    {
      id: "SL-25",
      name: "逐题原稿可跳转（同页 PDF）",
      run: async (): Promise<CheckResult> => {
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        // 这 4 题的原稿页落在上一教程页；按钮如实显示「本页未附」，不伪造链接。
        const crossPage = new Map<string, string>([
          ["shuliang-c4-p3-q01", "原稿 p.33 属上一教程页 c4-p2"],
          ["shuliang-c7-p3-q01", "原稿 p.68 属上一教程页 c7-p2"],
          ["shuliang-c9-p2-q01", "原稿 p.89 属上一教程页 c9-p1"],
          ["shuliang-c9-p4-q01", "原稿 p.95 属上一教程页 c9-p3"],
        ]);
        let total = 0;
        let jumpable = 0;
        const unexpected: string[] = [];
        const seen = new Set<string>();
        for (const { blocks } of pages) {
          const pdfPages = new Set(
            blocks
              .filter(
                (block) =>
                  block.type === "pdf-page" &&
                  typeof block.pageNumber === "number",
              )
              .map((block) => block.pageNumber as number),
          );
          for (const block of blocks) {
            if (
              block.type !== "example-reveal" ||
              typeof block.id !== "string"
            ) {
              continue;
            }
            total += 1;
            const source =
              typeof block.source === "string" ? block.source : "";
            const match = /原稿\s*pp?\.?\s*(\d{1,3})/u.exec(source);
            if (!match) continue;
            const pageNumber = Number(match[1]);
            if (pdfPages.has(pageNumber)) {
              jumpable += 1;
              continue;
            }
            if (crossPage.has(block.id)) {
              seen.add(block.id);
            } else {
              unexpected.push(`${block.id} 引用 p.${pageNumber}`);
            }
          }
        }
        const missingWhitelist = [...crossPage.keys()].filter(
          (id) => !seen.has(id),
        );
        if (unexpected.length > 0) {
          return {
            ok: false,
            detail: `${unexpected.length} 题无法同页回源：${unexpected.slice(0, 8).join("；")}`,
            repro: "npm run verify -- --only=SL-25",
          };
        }
        if (missingWhitelist.length > 0) {
          return {
            ok: false,
            detail: `跨页白名单已失效：${missingWhitelist.join("、")}`,
            repro: "npm run verify -- --only=SL-25",
          };
        }
        return {
          ok: true,
          detail: `${jumpable}/${total} 题同页可回源；${crossPage.size} 题跨页（原稿页在上一教程页），按钮显示「本页未附」`,
        };
      },
    },
    {
      id: "SL-26",
      name: "公式项全部有适用/易错说明",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shuliang");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shuliang" };
        }
        const pagesDir = path.join(
          tutorialContentDir(definition),
          "pages",
        );
        if (!existsSync(pagesDir)) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: pages 未构建",
          };
        }
        let total = 0;
        const bare: string[] = [];
        for (const file of readdirSync(pagesDir)
          .filter((name) => name.endsWith(".json"))
          .sort()) {
          const page = JSON.parse(
            readFileSync(path.join(pagesDir, file), "utf8"),
          ) as RawPage;
          for (const block of page.blocks) {
            if (!isBlockOfType(block, "formula")) continue;
            for (const item of block.items) {
              total += 1;
              const note = item.note;
              const hasNote = Boolean(
                note && (Array.isArray(note) ? note.length > 0 : true),
              );
              if (!hasNote) {
                bare.push(
                  `${file}#${block.id}/${item.label ?? "(无 label)"}`,
                );
              }
            }
          }
        }
        if (total === 0) {
          return { ok: true, skipped: true, detail: "skip: 无公式块" };
        }
        if (bare.length > 0) {
          return {
            ok: false,
            detail: `${bare.length}/${total} 条公式没有 note：${bare.slice(0, 8).join("；")}`,
            repro: "npm run verify -- --only=SL-26",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 条公式有 note（适用/易错说明）`,
        };
      },
    },
    {
      id: "SL-27",
      name: "18 讲识别信号表齐全",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shuliang");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shuliang" };
        }
        const pagesDir = path.join(
          tutorialContentDir(definition),
          "pages",
        );
        if (!existsSync(pagesDir)) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: pages 未构建",
          };
        }
        const problems: string[] = [];
        let tables = 0;
        for (let chapter = 1; chapter <= 18; chapter += 1) {
          const pageId = `shuliang-c${chapter}-p1`;
          const pagePath = path.join(pagesDir, `${pageId}.json`);
          if (!existsSync(pagePath)) {
            problems.push(`${pageId}: 页面未构建`);
            continue;
          }
          const page = JSON.parse(
            readFileSync(pagePath, "utf8"),
          ) as RawPage;
          const matches = page.blocks.filter(
            (block) =>
              isBlockOfType(block, "table") &&
              richTextToPlain(block.title ?? "").includes(
                `识别信号：第 ${chapter} 讲`,
              ),
          );
          if (matches.length !== 1) {
            problems.push(
              `${pageId}: 识别信号表 ${matches.length} 张，应为 1`,
            );
            continue;
          }
          const table = matches[0];
          if (!table) continue;
          if (!isBlockOfType(table, "table")) continue;
          tables += 1;
          if (!Array.isArray(table.columns) || table.columns.length !== 4) {
            problems.push(`${pageId}: 识别信号表列数不是 4`);
          }
          const rows = table.rows ?? [];
          if (rows.length < 4) {
            problems.push(
              `${pageId}: 识别信号表只有 ${rows.length} 行，应≥4`,
            );
          }
          for (const [index, row] of rows.entries()) {
            if (!Array.isArray(row) || row.length !== 4) {
              problems.push(`${pageId}: 第 ${index + 1} 行列数不是 4`);
              continue;
            }
            for (const cell of row) {
              if (richTextToPlain(cell).trim().length === 0) {
                problems.push(`${pageId}: 第 ${index + 1} 行有空单元格`);
              }
            }
          }
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run verify -- --only=SL-27",
          };
        }
        return {
          ok: true,
          detail: `18/18 讲各有 1 张识别信号表（4 列、≥4 行、无空单元格）`,
        };
      },
    },
    {
      id: "SL-28",
      name: "训练场数据完整（题干/选项/答案/章节）",
      run: async (): Promise<CheckResult> => {
        const pages = readShuliangPages();
        if (pages.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 数量关系内容未导入",
          };
        }
        let total = 0;
        const problems: string[] = [];
        const seen = new Set<string>();
        const chapters = new Set<number>();
        for (const { file, blocks } of pages) {
          const pageMatch = /^(shuliang-c(\d{1,2})-p\d+)\.json$/u.exec(file);
          if (!pageMatch) {
            problems.push(`${file}: 页面文件名无法解析讲次`);
          } else {
            chapters.add(Number(pageMatch[2]));
          }
          for (const block of blocks) {
            if (
              block.type !== "example-reveal" ||
              typeof block.id !== "string"
            ) {
              continue;
            }
            total += 1;
            if (seen.has(block.id)) {
              problems.push(`重复 blockId：${block.id}`);
            }
            seen.add(block.id);
            if (richTextToPlain(block.stem).trim().length === 0) {
              problems.push(`${block.id}: 题干为空`);
            }
            const options = Array.isArray(block.options)
              ? block.options
              : [];
            if (options.length < 2) {
              problems.push(`${block.id}: 选项少于 2 个`);
              continue;
            }
            const keys = new Set<string>();
            for (const option of options) {
              if (
                typeof option !== "object" ||
                option === null ||
                typeof (option as { key?: unknown }).key !== "string"
              ) {
                problems.push(`${block.id}: 存在缺少 key 的选项`);
                continue;
              }
              const key = (option as { key: string }).key;
              keys.add(key);
              const text = richTextToPlain(
                (option as { text?: unknown }).text,
              ).trim();
              if (text.length === 0) {
                problems.push(`${block.id}: 选项 ${key} 文本为空`);
              }
            }
            if (
              typeof block.answer !== "string" ||
              !keys.has(block.answer)
            ) {
              problems.push(`${block.id}: 答案不在选项内`);
            }
            const source =
              typeof block.source === "string" ? block.source : "";
            if (
              !/原稿\s*pp?\.?\s*\d{1,3}/u.test(source) &&
              !/^第\s*\d+\s*讲课后作业\s*·\s*第\s*\d+\s*题$/u.test(source) &&
              !/^202[2-6]\s*广东省考(?:（(?:乡镇卷|县级卷)）)?\s*·\s*第\s*\d+\s*题$/u.test(
                source,
              )
            ) {
              problems.push(`${block.id}: source 缺原稿页码、课后作业编号或广东真题标注`);
            }
          }
        }
        const missing = Array.from({ length: 18 }, (_, index) => index + 1)
          .filter((chapter) => !chapters.has(chapter));
        if (missing.length > 0) {
          problems.push(`训练场缺少讲次：${missing.join("、")}`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: `${problems.length} 处问题：${problems.slice(0, 8).join("；")}`,
            repro: "npm run verify -- --only=SL-28",
          };
        }
        return {
          ok: true,
          detail: `${total} 道例题全部可进训练场；18 讲均有题；无重复 blockId`,
        };
      },
    },
  ],
});

/**
 * 申论方法论（第 8 教程）：25 条内容检查（含 M23 带做 / M24 体验 / M25 材料可达性）。
 *
 * SLM-18 只校验页面结构（4 章 / 17 页 / 默认页 / 末页 / 19 道自测），
 * 不校验正文措辞；内容未构建时 17 条统一 skip，由本组如实报告。
 */

function skipFangfa(): CheckResult {
  return {
    ok: true,
    skipped: true,
    detail:
      "skip: 申论方法论内容未构建（运行 npm run tutorial:build:shenlun-fangfa）",
  };
}

function loadFangfaPage(pageId: string): RawPage | null {
  const definition = getTutorialDefinition("shenlun-fangfa");
  if (!definition) return null;
  return loadTutorialPage(pageId, tutorialContentDir(definition));
}

function readJsonFile(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** 从已入库的题库作者态构造引用索引；不依赖 content/shenlun/bank 是否已构建。 */
function loadGuideBankSnapshots(): {
  snapshots: ShenlunGuideBankSnapshot[];
  problems: string[];
} {
  const sourceDir = path.join(
    process.cwd(),
    "packages",
    "tutorial",
    "src",
    "shenlun-bank",
    "source",
  );
  const snapshots: ShenlunGuideBankSnapshot[] = [];
  const problems: string[] = [];
  const cache = new Map<string, unknown>();

  for (const guide of SHENLUN_GUIDES) {
    if (!isShenlunGuideAvailable(guide)) continue;
    const match = /^([a-z0-9-]+)\/(q[1-4])$/u.exec(guide.questionKey);
    if (!match) {
      problems.push(`${guide.guideId} questionKey 非法：${guide.questionKey}`);
      continue;
    }
    const paperId = match[1];
    const questionId = match[2];
    if (!paperId || !questionId) continue;
    const paperFile = path.join(sourceDir, "papers", `${paperId}.json`);
    const questionFile = path.join(
      sourceDir,
      "questions",
      `${paperId}-${questionId}.json`,
    );
    if (!existsSync(paperFile) || !existsSync(questionFile)) {
      problems.push(`${guide.guideId} 缺少题库作者态：${paperId}/${questionId}`);
      continue;
    }
    const paperRaw = cache.get(paperFile) ?? readJsonFile(paperFile);
    cache.set(paperFile, paperRaw);
    const questionRaw = cache.get(questionFile) ?? readJsonFile(questionFile);
    cache.set(questionFile, questionRaw);
    const paperParsed = parseShenlunBankPaperSource(paperRaw);
    if (!paperParsed.ok || !paperParsed.paper) {
      problems.push(
        `${paperId} 作者态校验失败：${paperParsed.errors.join("；")}`,
      );
      continue;
    }
    const questionParsed = parseShenlunBankQuestionSource(questionRaw);
    if (!questionParsed.ok || !questionParsed.source) {
      problems.push(
        `${guide.questionKey} 作者态校验失败：${questionParsed.errors.join("；")}`,
      );
      continue;
    }
    const built = buildShenlunBankQuestion(
      questionParsed.source,
      paperParsed.paper,
    );
    if (!built.ok || !built.entry) {
      problems.push(`${guide.questionKey} 构建失败：${built.errors.join("；")}`);
      continue;
    }
    snapshots.push({
      paper: {
        paperId: paperParsed.paper.paperId,
        title: paperParsed.paper.title,
        year: paperParsed.paper.year,
        materials: paperParsed.paper.materials,
      },
      entry: built.entry,
    });
  }
  return { snapshots, problems };
}

function fangfaCompareBlock(
  page: RawPage,
  id: string,
): RawCompareBlock | undefined {
  return page.blocks.find(
    (block): block is RawCompareBlock =>
      isBlockOfType(block, "compare") && block.id === id,
  );
}

function fangfaTableBlock(
  page: RawPage,
  id: string,
): RawTableBlock | undefined {
  return page.blocks.find(
    (block): block is RawTableBlock =>
      isBlockOfType(block, "table") && block.id === id,
  );
}

export const shenlunFangfaGroup = createTutorialGroup({
  key: "shenlun-fangfa",
  prefix: "SLM",
  label: "申论方法论",
  hint: "npm run tutorial:build:shenlun-fangfa",
  extraChecks: [
    {
      id: "SLM-18",
      name: "4 章 17 页 / 默认页 slm-01 / 末页 slm-17 / 19 道自测",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shenlun-fangfa");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shenlun-fangfa" };
        }
        const contentDir = tutorialContentDir(definition);
        const index = loadTutorialIndex(contentDir);
        if (!index) {
          return {
            ok: true,
            skipped: true,
            detail:
              "skip: 申论方法论内容未构建（运行 npm run tutorial:build:shenlun-fangfa）",
          };
        }

        const problems: string[] = [];
        const chapterIds = index.toc
          .filter((node) => node.level === 1)
          .map((node) => node.id);
        if (chapterIds.length !== 4) {
          problems.push(`章数 ${chapterIds.length}，期望 4`);
        }

        const pageIds = index.outlinePages.map((page) => page.id);
        if (pageIds.length !== 17) {
          problems.push(`outline 页数 ${pageIds.length}，期望 17`);
        }
        if (index.importedPageCount !== 17) {
          problems.push(
            `已导入 ${index.importedPageCount}/${index.totalOutlinePages}，期望 17/17`,
          );
        }
        if (index.defaultPageId !== "slm-01") {
          problems.push(`默认页 ${index.defaultPageId}，期望 slm-01`);
        }
        const lastPageId = pageIds.at(-1);
        if (lastPageId !== "slm-17") {
          problems.push(`末页 ${lastPageId ?? "(无)"}，期望 slm-17`);
        }

        let examples = 0;
        for (const pageInfo of index.pages) {
          const page = loadTutorialPage(pageInfo.id, contentDir);
          if (!page) {
            problems.push(`${pageInfo.id} 页面文件读取失败`);
            continue;
          }
          examples += page.blocks.filter(
            (block) => block.type === "example-reveal",
          ).length;
        }
        if (examples !== 19) {
          problems.push(`自测 ${examples} 道，期望 19 道`);
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run verify -- --only=SLM-18",
          };
        }
        return {
          ok: true,
          detail: `${chapterIds.length} 章 / ${pageIds.length} 页 / 默认页 ${index.defaultPageId} / 末页 ${lastPageId} / ${examples} 道自测`,
        };
      },
    },
    {
      id: "SLM-19",
      name: "slm-10 双视角：两版对照、同源组、非老师原答案",
      run: async (): Promise<CheckResult> => {
        const page = loadFangfaPage("slm-10");
        if (!page) return skipFangfa();
        const problems: string[] = [];
        const block = fangfaCompareBlock(page, "slm-10-q1-compare");
        if (!block) {
          problems.push("缺少 slm-10-q1-compare 两栏对照块");
        } else {
          if (!block.leftTitle.includes("按小马哥结构整理")) {
            problems.push(`左栏标题=${block.leftTitle}`);
          }
          if (!block.rightTitle.includes("按白鹭结构整理")) {
            problems.push(`右栏标题=${block.rightTitle}`);
          }
          if ((block.leftItems ?? []).length === 0) {
            problems.push("左栏没有参考答案条目");
          }
          if ((block.rightItems ?? []).length === 0) {
            problems.push("右栏没有参考答案条目");
          }
        }
        const pageText = JSON.stringify(page);
        for (const phrase of [
          "referenceGroup=fenbi",
          "independence=same-source",
          "同源组 1",
          "不是两位老师原答案",
        ]) {
          if (!pageText.includes(phrase)) problems.push(`页内缺少「${phrase}」`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail:
            "Q1 两版并列：左「按小马哥结构整理」/右「按白鹭结构整理」；同源组 1、same-source，明确非老师原答案",
        };
      },
    },
    {
      id: "SLM-20",
      name: "slm-15 大作文范文 ↔ 5 个篇章维度映射齐全",
      run: async (): Promise<CheckResult> => {
        const page = loadFangfaPage("slm-15");
        if (!page) return skipFangfa();
        const block = fangfaTableBlock(page, "slm-15-q4-map");
        if (!block) {
          return {
            ok: false,
            detail: "缺少 slm-15-q4-map 维度映射表",
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        const rows = block.rows ?? [];
        const expected = [
          "审题与立意",
          "标题与开头",
          "结构与分论点",
          "材料使用与论证",
          "语言与卷面",
        ];
        const firstColumn = rows.map((row) => {
          const cell = row[0];
          return typeof cell === "string" ? cell : "";
        });
        const missing = expected.filter(
          (dimension) =>
            !firstColumn.some((cell) => cell.includes(dimension)),
        );
        const problems: string[] = [];
        if (rows.length !== 5) problems.push(`映射表 ${rows.length} 行，期望 5 行`);
        if (missing.length > 0) {
          problems.push(`缺少维度：${missing.join("、")}`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail: `5 行映射覆盖：${expected.join(" / ")}`,
        };
      },
    },
    {
      id: "SLM-21",
      name: "slm-16 错题勾选块、A–H 完整、H2 仅 retired",
      run: async (): Promise<CheckResult> => {
        const page = loadFangfaPage("slm-16");
        if (!page) return skipFangfa();
        const blocks = page.blocks.filter((block) =>
          isBlockOfType(block, "shenlun-error-checklist"),
        );
        if (blocks.length !== 1) {
          return {
            ok: false,
            detail: `shenlun-error-checklist 块 ${blocks.length} 个，期望 1 个`,
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        const block = blocks[0];
        if (!block) {
          return { ok: false, detail: "错题勾选块不存在" };
        }
        const problems: string[] = [];
        const categories = block.categories.map((category) => category.code);
        const expectedCategories = ["A", "B", "C", "D", "E", "F", "G", "H"];
        if (categories.join(",") !== expectedCategories.join(",")) {
          problems.push(`分类=${categories.join(",")}`);
        }
        const itemCodes = block.categories.flatMap((category) =>
          category.items.map((item) => item.code),
        );
        if (itemCodes.includes("H2")) problems.push("H2 仍出现在可勾选项");
        if (!block.retiredCodes.some((entry) => entry.code === "H2")) {
          problems.push("retiredCodes 缺少 H2");
        }
        if (block.categories.some((category) => category.items.length === 0)) {
          problems.push("存在没有可勾选项的分类");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail: `A–H 8 类 / ${itemCodes.length} 个可勾选项；H2 仅在 retiredCodes，不进入 items`,
        };
      },
    },
    {
      id: "SLM-22",
      name: "slm-17 计划块：4 周 20 项，跨教程用 href",
      run: async (): Promise<CheckResult> => {
        const page = loadFangfaPage("slm-17");
        if (!page) return skipFangfa();
        const blocks = page.blocks.filter((block) =>
          isBlockOfType(block, "shenlun-plan-checklist"),
        );
        if (blocks.length !== 1) {
          return {
            ok: false,
            detail: `shenlun-plan-checklist 块 ${blocks.length} 个，期望 1 个`,
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        const block = blocks[0];
        if (!block) {
          return { ok: false, detail: "计划勾选块不存在" };
        }
        const problems: string[] = [];
        if (block.weeks.length !== 4) {
          problems.push(`周数 ${block.weeks.length}，期望 4`);
        }
        const items = block.weeks.flatMap((week) => week.items);
        if (items.length !== 20) {
          problems.push(`计划项 ${items.length}，期望 20`);
        }
        const crossTutorial = items.filter((item) => item.href !== undefined);
        for (const item of crossTutorial) {
          if (item.targetPageId !== undefined) {
            problems.push(`${item.itemId} 同时有 href 与 targetPageId`);
          }
          if (
            !item.href?.startsWith("/tutorials/") &&
            !item.href?.startsWith("/shenlun/")
          ) {
            problems.push(`${item.itemId} href 不是站内教程或申论路径`);
          }
        }
        for (const item of items) {
          if (item.href === undefined && item.targetPageId === undefined) {
            problems.push(`${item.itemId} 既无 targetPageId 也无 href`);
          }
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail: `4 周 / ${items.length} 项；跨教程 ${crossTutorial.length} 项全部用 href，未写 targetPageId`,
        };
      },
    },
    {
      id: "SLM-23",
      name: "slm-02 与 slm-05 差/好对照 ≥4 组",
      run: async (): Promise<CheckResult> => {
        const pages = ["slm-02", "slm-05"].map((pageId) =>
          loadFangfaPage(pageId),
        );
        if (pages.some((page) => page === null)) return skipFangfa();
        const counts: Record<string, number> = {};
        for (const [index, page] of pages.entries()) {
          if (!page) continue;
          const pageId = index === 0 ? "slm-02" : "slm-05";
          let pairs = 0;
          for (const block of page.blocks) {
            if (!isBlockOfType(block, "compare")) continue;
            const left = block.leftItems ?? block.leftPoints ?? [];
            const right = block.rightItems ?? block.rightPoints ?? [];
            pairs += Math.min(left.length, right.length);
          }
          counts[pageId] = pairs;
        }
        const total = (counts["slm-02"] ?? 0) + (counts["slm-05"] ?? 0);
        if (total < 4) {
          return {
            ok: false,
            detail: `差/好对照 ${total} 组，期望 ≥4（slm-02 ${counts["slm-02"] ?? 0} / slm-05 ${counts["slm-05"] ?? 0}）`,
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail: `差/好对照 ${total} 组（slm-02 ${counts["slm-02"] ?? 0} / slm-05 ${counts["slm-05"] ?? 0}），≥4`,
        };
      },
    },
    {
      id: "SLM-24",
      name: "真题带做：7 条注册 / 7 节接入 / 题型映射 / 引用与实战链接",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("shenlun-fangfa");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 shenlun-fangfa" };
        }
        const contentDir = tutorialContentDir(definition);
        const index = loadTutorialIndex(contentDir);
        if (!index) return skipFangfa();

        const pages = index.pages
          .map((pageInfo) => loadTutorialPage(pageInfo.id, contentDir))
          .filter((page): page is RawPage => page !== null);
        if (pages.length !== index.pages.length) {
          return {
            ok: false,
            detail: `页面读取 ${pages.length}/${index.pages.length}，带做块校验不完整`,
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }

        const problems: string[] = [];
        problems.push(...validateShenlunGuideBlocks(pages));

        const available = SHENLUN_GUIDES.filter(isShenlunGuideAvailable);
        if (SHENLUN_GUIDES.length !== 7) {
          problems.push(`guide 注册 ${SHENLUN_GUIDES.length} 条，期望 7`);
        }
        if (available.length !== 7) {
          problems.push(`可带做 ${available.length} 节，期望 7`);
        }
        if (SHENLUN_GUIDES.filter((guide) => guide.steps.length === 0).length !== 0) {
          problems.push("仍有 guide 没有接入步骤");
        }

        const expectedByPage = new Map<
          string,
          { guideId: string; questionKey: string; questionType: string; href: string }
        >([
          [
            "slm-03",
            {
              guideId: "slm-03-q1-review",
              questionKey: "jiangsu-a-2025/q1",
              questionType: "归纳概括",
              href: "/shenlun/q/jiangsu-a-2025/q1",
            },
          ],
          [
            "slm-04",
            {
              guideId: "slm-04-q1-reading",
              questionKey: "jiangsu-a-2025/q1",
              questionType: "归纳概括",
              href: "/shenlun/q/jiangsu-a-2025/q1",
            },
          ],
          [
            "slm-06",
            {
              guideId: "slm-06-q1-summary",
              questionKey: "jiangsu-a-2025/q1",
              questionType: "归纳概括",
              href: "/shenlun/q/jiangsu-a-2025/q1",
            },
          ],
          [
            "slm-07",
            {
              guideId: "slm-07-q2-analysis",
              questionKey: "jiangsu-a-2023/q2",
              questionType: "综合分析",
              href: "/shenlun/q/jiangsu-a-2023/q2",
            },
          ],
          [
            "slm-09",
            {
              guideId: "slm-09-q3-briefing",
              questionKey: "jiangsu-a-2025/q3",
              questionType: "公文写作",
              href: "/shenlun/q/jiangsu-a-2025/q3",
            },
          ],
          [
            "slm-13",
            {
              guideId: "slm-13-q4-opening",
              questionKey: "jiangsu-a-2025/q4",
              questionType: "综合写作",
              href: "/shenlun/q/jiangsu-a-2025/q4",
            },
          ],
          [
            "slm-14",
            {
              guideId: "slm-14-q4-argument",
              questionKey: "jiangsu-a-2025/q4",
              questionType: "综合写作",
              href: "/shenlun/q/jiangsu-a-2025/q4",
            },
          ],
        ]);

        for (const guide of available) {
          const expected = expectedByPage.get(guide.methodPageId);
          if (!expected) {
            problems.push(`${guide.guideId} 不在预期的 7 节映射内`);
            continue;
          }
          if (guide.guideId !== expected.guideId) {
            problems.push(
              `${guide.methodPageId} guideId=${guide.guideId}，期望 ${expected.guideId}`,
            );
          }
          if (guide.questionKey !== expected.questionKey) {
            problems.push(
              `${guide.guideId} questionKey=${guide.questionKey}，期望 ${expected.questionKey}`,
            );
          }
          if (guide.practiceHref !== expected.href) {
            problems.push(
              `${guide.guideId} practiceHref=${guide.practiceHref}，期望 ${expected.href}`,
            );
          }
          const page = pages.find((entry) => entry.id === guide.methodPageId);
          const block = page?.blocks.find(
            (entry) =>
              isBlockOfType(entry, "shenlun-guided") &&
              entry.guideId === guide.guideId,
          );
          if (!block) {
            problems.push(`${guide.methodPageId} 缺少 ${guide.guideId} 带做块`);
          } else if (block.id !== guide.blockId) {
            problems.push(
              `${guide.methodPageId} 块 id ${block.id} ≠ ${guide.blockId}`,
            );
          }
        }
        if (available.length !== expectedByPage.size) {
          problems.push(
            `可带做节数与映射不一致：${available.length} vs ${expectedByPage.size}`,
          );
        }

        const { snapshots, problems: bankProblems } = loadGuideBankSnapshots();
        problems.push(...bankProblems);
        if (snapshots.length > 0) {
          const bankIndex = buildShenlunGuideBankIndex(snapshots);
          problems.push(...validateShenlunGuides(SHENLUN_GUIDES, bankIndex));
          const byKey = new Map(
            snapshots.map((snapshot) => [snapshot.entry.questionKey, snapshot]),
          );
          for (const guide of available) {
            const snapshot = byKey.get(guide.questionKey);
            if (!snapshot) {
              problems.push(`${guide.guideId} 没有题库快照`);
              continue;
            }
            const expected = expectedByPage.get(guide.methodPageId);
            if (
              expected &&
              snapshot.entry.question.questionType !== expected.questionType
            ) {
              problems.push(
                `${guide.guideId} 题型=${snapshot.entry.question.questionType}，期望 ${expected.questionType}`,
              );
            }
            const built = buildShenlunGuidedProjection(
              guide,
              snapshot.paper,
              snapshot.entry,
            );
            if (built.error || !built.projection) {
              problems.push(
                `${guide.guideId} 投影失败：${built.error ?? "未知错误"}`,
              );
            }
          }
        }

        for (const guide of available) {
          for (const step of guide.steps) {
            if (step.kind !== "draft") continue;
            const record = step as unknown as Record<string, unknown>;
            if (
              "answer" in record ||
              "answers" in record ||
              "correct" in record ||
              "score" in record
            ) {
              problems.push(`${guide.guideId}#${step.stepId} draft 含判分字段`);
            }
          }
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run tutorial:build:shenlun-fangfa",
          };
        }
        return {
          ok: true,
          detail: `7 条注册 / ${available.length} 节可带做；Q1 共享、Q2 综合分析、Q3 公文写作、Q4 综合写作映射正确；引用、证据与实战链接全部命中`,
        };
      },
    },
    {
      id: "SLM-25",
      name: "带做材料可达性：每步有精读段落或 materialNote；slm-06-s3 五地区可定位",
      run: async (): Promise<CheckResult> => {
        const available = SHENLUN_GUIDES.filter(isShenlunGuideAvailable);
        const problems: string[] = [];

        for (const guide of available) {
          for (const step of guide.steps) {
            const hasMaterial = step.focusParagraphIds.length > 0;
            const hasNote = (step.materialNote ?? "").trim().length > 0;
            if (!hasMaterial && !hasNote) {
              problems.push(
                `${guide.guideId}#${step.stepId} 有题无材且没有 materialNote`,
              );
            }
            if (hasMaterial && hasNote) {
              problems.push(
                `${guide.guideId}#${step.stepId} 材料与 materialNote 重复声明`,
              );
            }
          }
        }

        const sortGuide = available.find(
          (guide) => guide.guideId === "slm-06-q1-summary",
        );
        const sortStep = sortGuide?.steps.find(
          (step) => step.stepId === "slm-06-s3",
        );
        if (!sortGuide || !sortStep) {
          problems.push("缺少 slm-06-q1-summary#slm-06-s3 排序步骤");
        } else if (sortStep.focusParagraphIds.length !== 5) {
          problems.push(
            `slm-06-s3 精读段落 ${sortStep.focusParagraphIds.length} 段，期望 5 段`,
          );
        } else {
          const { snapshots, problems: bankProblems } =
            loadGuideBankSnapshots();
          problems.push(...bankProblems);
          const snapshot = snapshots.find(
            (entry) => entry.entry.questionKey === sortGuide.questionKey,
          );
          if (!snapshot) {
            problems.push("slm-06 没有题库快照，无法校验地区段落");
          } else {
            const paragraphById = new Map<string, string>();
            for (const material of snapshot.paper.materials) {
              for (const paragraph of material.paragraphs) {
                paragraphById.set(paragraph.paragraphId, paragraph.text);
              }
            }
            const regions = ["南京", "西安", "山西", "自贡", "苏州"];
            sortStep.focusParagraphIds.forEach((paragraphId, index) => {
              const text = paragraphById.get(paragraphId);
              if (text === undefined) {
                problems.push(`slm-06-s3 引用了不存在的段落 ${paragraphId}`);
                return;
              }
              const region = regions[index];
              if (region && !text.includes(region)) {
                problems.push(`slm-06-s3 第 ${index + 1} 段不含「${region}」`);
              }
            });
          }
        }

        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run verify -- --only=SLM-25",
          };
        }
        return {
          ok: true,
          detail: `${available.length} 节带做全部「有材料或写明不需要材料」；slm-06-s3 五地区首次出现段落可定位`,
        };
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// M15 教程学习体验（纯函数契约）
// ---------------------------------------------------------------------------

const M15_V1 = {
  lastPageId: "m15-p2",
  pages: { "m15-p1": { readAt: 100, percent: 100 } },
  answers: {
    "m15-q1": { choice: "A", correct: false, at: 10 },
    "m15-q2": { choice: "B", correct: true, at: 20 },
  },
  bookmarks: ["m15-p1"],
  favorites: ["m15-q2"],
  notes: { "m15-note": { text: "块笔记", updatedAt: 5 } },
  annotations: {
    "m15-q1": {
      strokes: [
        {
          points: [
            [0.1, 0.1],
            [0.2, 0.2],
          ],
          color: "#2DD4BF",
          width: 0.004,
        },
      ],
      updatedAt: 6,
    },
  },
};

function m15Catalog(): TutorialLearningCatalog {
  return {
    tutorials: [
      {
        tutorialKey: "m15",
        title: "M15 教程",
        subtitle: null,
        basePath: "/tutorials/m15",
        defaultPageId: "m15-p1",
        totalPages: 2,
        importedPages: 2,
        exampleCount: 2,
        pdfPageCount: 0,
        fetchedAt: null,
        buildCommand: "npm run tutorial:build -- --tutorial m15 --all",
        available: true,
        pages: [
          {
            pageId: "m15-p1",
            title: "第一页",
            pageNumber: 1,
            chapterTitle: "第一章",
            groupTitle: null,
            blocks: [
              { id: "m15-q1", type: "example-reveal", title: "题 1" },
              { id: "m15-q2", type: "example-reveal", title: "题 2" },
              { id: "m15-arg", type: "argument-structure", title: "结构" },
              { id: "m15-note", type: "prose", title: "笔记块" },
            ],
          },
          {
            pageId: "m15-p2",
            title: "第二页",
            pageNumber: 2,
            chapterTitle: "第一章",
            groupTitle: null,
            blocks: [
              { id: "m15-q3", type: "example-reveal", title: "题 3" },
            ],
          },
        ],
      },
    ],
  };
}

export const m15Group: CheckGroup = {
  prefix: "M15",
  label: "教程学习体验",
  checks: [
    {
      id: "M15-01",
      name: "v1 进度无损迁移且 attempts 只补一次",
      run: async (): Promise<CheckResult> => {
        const progress = parseProgress(JSON.stringify(M15_V1));
        const problems: string[] = [];
        if (progress.schemaVersion !== 3) problems.push("schemaVersion != 3");
        if (progress.lastPageId !== "m15-p2") problems.push("lastPageId 丢失");
        if (progress.pages["m15-p1"]?.percent !== 100) {
          problems.push("pages 丢失");
        }
        if (progress.answers["m15-q1"]?.choice !== "A") {
          problems.push("answers 丢失");
        }
        if (progress.attempts["m15-q1"]?.length !== 1) {
          problems.push("attempts 未补或重复");
        }
        if (progress.attempts["m15-q1"]?.[0]?.attempt !== 1) {
          problems.push("attempt 序号不是 1");
        }
        if (progress.bookmarks[0] !== "m15-p1") problems.push("bookmarks 丢失");
        if (progress.favorites[0] !== "m15-q2") problems.push("favorites 丢失");
        if (progress.notes["m15-note"]?.text !== "块笔记") {
          problems.push("notes 丢失");
        }
        if (!progress.annotations["m15-q1"]) problems.push("annotations 丢失");
        const again = parseProgress(JSON.stringify(progress));
        if (again.attempts["m15-q1"]?.length !== 1) {
          problems.push("v2 二次读取重复迁移");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "node --test apps/web/src/lib/tutorial-learning.test.ts",
          };
        }
        return {
          ok: true,
          detail:
            "v1 的 pages/answers/bookmarks/favorites/notes/annotations 均保留；answers→attempt 1 条；v2 二次读取不重复",
        };
      },
    },
    {
      id: "M15-02",
      name: "attempts 保留与 20 次上限",
      run: async (): Promise<CheckResult> => {
        let progress = emptyProgress();
        for (let index = 1; index <= 25; index += 1) {
          progress = setAnswerInProgress(progress, "m15-q1", {
            choice: "A",
            correct: index % 2 === 1,
            at: index,
            ...(index === 25 ? { durationMs: 42_000 } : {}),
          });
        }
        const attempts = progress.attempts["m15-q1"] ?? [];
        const redone = clearAnswerInProgress(progress, "m15-q1");
        const problems: string[] = [];
        if (attempts.length !== 20) problems.push(`attempts=${attempts.length}`);
        if (attempts[0]?.attempt !== 1) {
          problems.push("首答 attempt 未保留");
        }
        if (attempts[attempts.length - 1]?.attempt !== 25) {
          problems.push("最新 attempt 序号不是 25");
        }
        if (attempts[attempts.length - 1]?.durationMs !== 42_000) {
          problems.push("durationMs 未写入 attempts");
        }
        if (redone.answers["m15-q1"] !== undefined) {
          problems.push("重做后 answers 未清");
        }
        if (redone.attempts["m15-q1"]?.length !== 20) {
          problems.push("重做清掉了 attempts");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "node --test apps/web/src/lib/tutorial-learning.test.ts",
          };
        }
        return {
          ok: true,
          detail:
            "25 次提交保留第 1 条 + 最近 19 条（序号 1,7–25），durationMs 随第 25 条写入；重做只清 answers，attempts 仍 20 条",
        };
      },
    },
    {
      id: "M15-03",
      name: "真实续学与失效页面回退",
      run: async (): Promise<CheckResult> => {
        const catalog = m15Catalog();
        const tutorial = catalog.tutorials[0];
        if (!tutorial) {
          return { ok: false, detail: "M15 fixture 缺少教程" };
        }
        const progress = parseProgress(JSON.stringify(M15_V1));
        const valid = resolveContinuePage(tutorial, progress);
        const invalid = resolveContinuePage(tutorial, {
          ...progress,
          lastPageId: "deleted-page",
        });
        const target = selectContinueTarget(catalog, { m15: progress });
        const first = selectContinueTarget(catalog, {});
        const problems: string[] = [];
        if (valid?.pageId !== "m15-p2" || valid.fallback) {
          problems.push("有效 lastPageId 未直达");
        }
        if (invalid?.pageId !== "m15-p1" || !invalid.fallback) {
          problems.push("失效 lastPageId 未回退默认页");
        }
        if (target?.pageId !== "m15-p2" || !target.isContinue) {
          problems.push("首页续学未使用最近页面");
        }
        if (first?.isContinue !== false || first.pageId !== "m15-p1") {
          problems.push("无记录时未显示第一套教程的开始学习");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "node --test apps/web/src/lib/tutorial-learning.test.ts",
          };
        }
        return {
          ok: true,
          detail:
            "有效 lastPageId → m15-p2；失效 → m15-p1（fallback）；无记录 → 第一套教程开始学习",
        };
      },
    },
    {
      id: "M15-04",
      name: "多项排除、draft 恢复与提交清理",
      run: async (): Promise<CheckResult> => {
        const optionKeys = ["A", "B", "C", "D"];
        const first = toggleExcludedKey([], "A", optionKeys);
        const second = toggleExcludedKey(first.excludedKeys, "C", optionKeys);
        const restored = toggleExcludedKey(second.excludedKeys, "C", optionKeys);
        const blocked = toggleExcludedKey(["A", "B", "C"], "D", optionKeys);
        let progress = setDraftInProgress(
          emptyProgress(),
          "m15-q1",
          { choice: "A", excludedKeys: ["B", "C"] },
          123,
        );
        progress = parseProgress(JSON.stringify(progress));
        const draft = progress.drafts["m15-q1"];
        const submitted = setAnswerInProgress(progress, "m15-q1", {
          choice: "A",
          correct: true,
          at: 124,
        });
        const problems: string[] = [];
        if (first.excludedKeys.join(",") !== "A") problems.push("排除 A 失败");
        if (second.excludedKeys.join(",") !== "A,C") {
          problems.push("排除 A+C 失败");
        }
        if (restored.excludedKeys.join(",") !== "A") {
          problems.push("取消排除 C 失败");
        }
        if (!blocked.blocked || blocked.excludedKeys.length !== 3) {
          problems.push("未阻止排除最后候选");
        }
        if (draft?.choice !== "A" || draft.excludedKeys.join(",") !== "B,C") {
          problems.push("draft 刷新恢复失败");
        }
        if (submitted.drafts["m15-q1"] !== undefined) {
          problems.push("提交后 draft 未清");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "node --test apps/web/src/lib/tutorial-learning.test.ts",
          };
        }
        return {
          ok: true,
          detail:
            "A+C 可同时排除、C 可恢复；最后候选被阻止；draft 刷新保留、提交后清空",
        };
      },
    },
    {
      id: "M15-05",
      name: "复习选择器、正确率分母与 orphan",
      run: async (): Promise<CheckResult> => {
        const catalog = m15Catalog();
        const tutorial = catalog.tutorials[0];
        if (!tutorial) {
          return { ok: false, detail: "M15 fixture 缺少教程" };
        }
        let progress = parseProgress(JSON.stringify(M15_V1));
        const now = Date.now();
        // M34：待复习改为 due 调度；把 1970 时间戳改成 now 相对，断言值不变。
        progress.attempts["m15-q1"] = [
          { choice: "A", correct: false, at: now - 3000, attempt: 1 },
        ];
        progress.attempts["m15-q2"] = [
          { choice: "B", correct: true, at: now - 2000, attempt: 1 },
        ];
        progress = setAnswerInProgress(progress, "m15-arg", {
          choice: "[[a,premise]]",
          correct: true,
          at: now - 1000,
        });
        progress.attempts["deleted-q"] = [
          { choice: "A", correct: false, at: now - 500, attempt: 1 },
        ];
        const stats = buildTutorialStats(tutorial, progress, now);
        const review = buildReviewCollection(catalog, { m15: progress }, now);
        let pageProgress = setAnswerInProgress(emptyProgress(), "m15-q1", {
          choice: "A",
          correct: false,
          at: 40,
          durationMs: 12_000,
        });
        pageProgress = setAnswerInProgress(pageProgress, "m15-arg", {
          choice: "[[a,premise]]",
          correct: true,
          at: 41,
        });
        pageProgress = { ...pageProgress, favorites: ["m15-q2"] };
        const page = summarizePageLearning(
          tutorial.pages[0]?.blocks ?? [],
          pageProgress,
        );
        const questionIndex = summarizePageQuestions(
          tutorial.pages[0]?.blocks ?? [],
          pageProgress,
        );
        const untraceableProgress = parseProgress(
          JSON.stringify({
            schemaVersion: 3,
            attempts: {
              "m15-q1": [
                { choice: "A", correct: true, at: 1, attempt: 7 },
              ],
            },
          }),
        );
        const untraceableStats = buildTutorialStats(
          tutorial,
          untraceableProgress,
          now,
        );
        const problems: string[] = [];
        if (stats.answeredExamples !== 2) {
          problems.push(`例题已答=${stats.answeredExamples}`);
        }
        if (stats.firstAttemptAccuracy !== 0.5) {
          problems.push(`首答正确率=${stats.firstAttemptAccuracy}`);
        }
        if (stats.latestCorrectExamples !== 1) {
          problems.push(`最近答对=${stats.latestCorrectExamples}`);
        }
        if (stats.accuracy !== 0.5) problems.push(`最近答对率=${stats.accuracy}`);
        if (stats.reviewCount !== 1) problems.push(`待复习=${stats.reviewCount}`);
        if (stats.scheduledReviewCount !== 2) {
          problems.push(`已排期=${stats.scheduledReviewCount}`);
        }
        if (review.due.length !== 1) problems.push("待复习列表不匹配");
        if (review.scheduled.length !== 2) problems.push("已排期列表不匹配");
        if (review.favorites.length !== 1) problems.push("收藏列表不匹配");
        if (review.notes.length !== 1) problems.push("笔记列表不匹配");
        if (review.bookmarks.length !== 1) problems.push("书签列表不匹配");
        if (review.orphan.length !== 1 || review.orphan[0]?.href !== null) {
          problems.push("orphan 未单独保留或生成了死链");
        }
        if (review.totalDue !== 2) problems.push("待复习总数不匹配");
        if (review.totalScheduled !== 2) problems.push("已排期总数不匹配");
        if (review.totalPending !== 2) problems.push("兼容 totalPending 不匹配");
        if (page.answered !== 2 || page.nextBlockId !== "m15-q2") {
          problems.push("本页状态/下一未答不匹配");
        }
        if (
          page.exampleTotal !== 2 ||
          page.exampleAnswered !== 1 ||
          page.exampleWrong !== 1
        ) {
          problems.push("答题卡 example 口径不匹配");
        }
        if (page.timedAttempts !== 1 || page.totalDurationMs !== 12_000) {
          problems.push("本页累计用时/计时条目不匹配");
        }
        if (
          questionIndex.total !== 2 ||
          questionIndex.items[0]?.status !== "wrong" ||
          questionIndex.items[1]?.status !== "unanswered"
        ) {
          problems.push("答题卡状态（当前 answers）不匹配");
        }
        if (questionIndex.items[1]?.favorite !== true) {
          problems.push("答题卡收藏标记丢失");
        }
        if (
          untraceableStats.firstAttemptSamples !== 0 ||
          untraceableStats.firstAttemptAccuracy !== null
        ) {
          problems.push("首答不可追溯的 block 仍计入首答 n");
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "node --test apps/web/src/lib/tutorial-learning.test.ts",
          };
        }
        return {
          ok: true,
          detail:
            "待复习 1 + orphan 1；已排期 2（q2/arg）；首答/最近答对率均 0.5；收藏/笔记/书签各 1；argument 不进例题分母；本页下一未答=m15-q2；答题卡 2 题（错 1 / 未做 1）+ 本页用时 12 秒；首答截断的 block 不计入首答 n",
        };
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// ZLX：资料分析内容增强（M42）
// ---------------------------------------------------------------------------

const ZLX_SHORT_ANALYSIS_CHARS = 80;

interface ZlxPageContext {
  pageId: string;
  file: EnhancementFile;
  /** 应用增强后的页面 */
  page: RawPage;
  /** 移除增强插入块后的基线（原始页面 + 补丁） */
  base: RawPage;
}

interface ZlxManifest {
  counts?: TutorialCounts;
  hashes?: { pages?: string };
}

interface ZlxContext {
  contentDir: string;
  enhancementDir: string;
  manifestPath: string;
  manifest: ZlxManifest;
  pageFiles: string[];
  pages: Map<string, ZlxPageContext>;
}

let zlxCache: ZlxContext | null | undefined;

function sha256Text(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function loadZlxContext(): ZlxContext | null {
  if (zlxCache !== undefined) return zlxCache;
  const definition = getTutorialDefinition("ziliaofenxi");
  if (!definition) {
    throw new Error("registry 里没有 ziliaofenxi");
  }
  const contentDir = tutorialContentDir(definition);
  const manifestPath = path.join(contentDir, "manifest.json");
  const enhancementDir = path.join(
    DASHBOARD_ROOT,
    "content-enhancements",
    "ziliaofenxi",
  );
  if (
    !existsSync(path.join(contentDir, "outline.json")) ||
    !existsSync(manifestPath) ||
    !existsSync(enhancementDir)
  ) {
    zlxCache = null;
    return null;
  }
  const files = readEnhancementFiles(enhancementDir);
  if (files.size === 0) {
    zlxCache = null;
    return null;
  }
  const pages = new Map<string, ZlxPageContext>();
  for (const [pageId, file] of files) {
    const pagePath = path.join(contentDir, "pages", `${pageId}.json`);
    if (!existsSync(pagePath)) {
      throw new Error(`${pageId}: 页面文件不存在（${pagePath}）`);
    }
    const current = readJsonFile(pagePath) as RawPage;
    const base = stripEnhancementsFromPage(current, file);
    const page = applyEnhancementsToPage(base, file);
    pages.set(pageId, { pageId, file, page, base });
  }
  const pageFiles = readdirSync(path.join(contentDir, "pages"))
    .filter((name) => name.endsWith(".json"))
    .sort();
  const manifest = readJsonFile(manifestPath) as ZlxManifest;
  zlxCache = {
    contentDir,
    enhancementDir,
    manifestPath,
    manifest,
    pageFiles,
    pages,
  };
  return zlxCache;
}

function zlxRun(
  fn: (ctx: ZlxContext) => CheckResult,
): Promise<CheckResult> {
  return Promise.resolve().then(() => {
    try {
      const ctx = loadZlxContext();
      if (!ctx) {
        return {
          ok: true,
          skipped: true,
          detail:
            "skip: 资料分析增强层不存在（先运行 npm run tutorial:enhance -- --tutorial ziliaofenxi）",
        };
      }
      return fn(ctx);
    } catch (error) {
      return {
        ok: false,
        detail: `增强层读取失败：${error instanceof Error ? error.message : String(error)}`,
        repro: "npm run tutorial:enhance -- --tutorial ziliaofenxi --check",
      };
    }
  });
}

const PAGE_TEXT_KEYS = new Set([
  "text",
  "content",
  "title",
  "subtitle",
  "stem",
  "caption",
  "label",
  "description",
  "prompt",
  "summary",
  "note",
  "columns",
  "rows",
  "headerRows",
]);

const PAGE_TEXT_SKIP_KEYS = new Set([
  "style",
  "tone",
  "type",
  "variant",
  "sourceKind",
  "noteTone",
]);

function collectPageText(
  value: unknown,
  key: string | null,
  out: string[],
): void {
  if (typeof value === "string") {
    if (key === null || PAGE_TEXT_KEYS.has(key)) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectPageText(item, key, out);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [childKey, child] of Object.entries(value)) {
    if (PAGE_TEXT_SKIP_KEYS.has(childKey)) continue;
    collectPageText(child, childKey, out);
  }
}

function plainPageText(page: RawPage): string {
  const parts: string[] = [];
  collectPageText(page, null, parts);
  return parts.join("").replace(/\s+/gu, "");
}

function quotePlainText(value: unknown): string {
  return richTextToPlain(value).replace(/\s+/gu, "");
}

function hasOptionNote(option: { note?: unknown }): boolean {
  return (
    option.note !== undefined && richTextToPlain(option.note).length > 0
  );
}

function zlxAuthoredBlocks(page: RawPage): {
  compares: RawSourceCompareBlock[];
  drills: RawStepDrillBlock[];
  calcs: RawCalcInputBlock[];
} {
  return {
    compares: page.blocks.filter(
      (block) => block.type === "source-compare",
    ) as RawSourceCompareBlock[],
    drills: page.blocks.filter(
      (block) => block.type === "step-drill",
    ) as RawStepDrillBlock[],
    calcs: page.blocks.filter(
      (block) => block.type === "calc-input",
    ) as RawCalcInputBlock[],
  };
}

export const ziliaofenxiEnhancementGroup: CheckGroup = {
  prefix: "ZLX",
  label: "资料分析内容增强",
  checks: [
    {
      id: "ZLX-01",
      name: "增强文件结构 / 目标块 / 插入 id 唯一",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let inserted = 0;
          for (const entry of ctx.pages.values()) {
            const blockIds = insertedBlockIds(entry.file);
            const navIds = insertedNavIds(entry.file);
            inserted += blockIds.length;
            if (new Set(blockIds).size !== blockIds.length) {
              problems.push(`${entry.pageId}: 插入 block id 重复`);
            }
            if (new Set(navIds).size !== navIds.length) {
              problems.push(`${entry.pageId}: navInsert id 重复`);
            }
            for (const id of blockIds) {
              if (!entry.page.blocks.some((block) => block.id === id)) {
                problems.push(`${entry.pageId}: 插入块缺失 ${id}`);
              }
            }
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: `${problems.length} 项：${problems.slice(0, 8).join("；")}`,
                repro: "npm run tutorial:enhance -- --tutorial ziliaofenxi --check",
              }
            : {
                ok: true,
                detail: `${ctx.pages.size} 页增强 / ${inserted} 个插入块`,
              };
        }),
    },
    {
      id: "ZLX-02",
      name: "sectionNav 目标全部存在（含新增）",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let items = 0;
          for (const entry of ctx.pages.values()) {
            // 与运行时同一套 sectionNav 映射：先应用 SECTION_NAV_OVERRIDES，
            // 再检查目标块是否存在。不要直接拿页面原始 nav 比。
            const effective =
              loadTutorialPage(entry.pageId, ctx.contentDir) ?? entry.page;
            const ids = new Set(effective.blocks.map((block) => block.id));
            for (const item of effective.sectionNav?.items ?? []) {
              items += 1;
              if (!ids.has(item.targetBlockId)) {
                problems.push(
                  `${entry.pageId}: ${item.label} → ${item.targetBlockId} 不存在`,
                );
              }
            }
          }
          return problems.length > 0
            ? { ok: false, detail: problems.slice(0, 8).join("；") }
            : { ok: true, detail: `${items} 个导航目标全部命中` };
        }),
    },
    {
      id: "ZLX-03",
      name: "source-compare 引用可在增强前原文中逐字找到",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let quotes = 0;
          for (const entry of ctx.pages.values()) {
            const baseText = plainPageText(entry.base);
            for (const compare of zlxAuthoredBlocks(entry.page).compares) {
              const validation = validateSourceCompareBlock(compare);
              for (const problem of validation) {
                problems.push(`${entry.pageId}#${compare.id}: ${problem}`);
              }
              for (const quote of compare.quotes ?? []) {
                quotes += 1;
                const text = quotePlainText(quote.text);
                if (text.length === 0) continue;
                if (!baseText.includes(text)) {
                  problems.push(
                    `${entry.pageId}#${compare.id}: 引用无法在增强前原文找到：${text.slice(0, 32)}…`,
                  );
                }
              }
            }
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: `${problems.length} 项：${problems.slice(0, 6).join("；")}`,
              }
            : { ok: true, detail: `${quotes} 条引用逐字可查` };
        }),
    },
    {
      id: "ZLX-04",
      name: "step-drill 结构 / 答案 / 解析合法",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let drills = 0;
          for (const entry of ctx.pages.values()) {
            for (const drill of zlxAuthoredBlocks(entry.page).drills) {
              drills += 1;
              for (const problem of validateStepDrillBlock(drill)) {
                problems.push(`${entry.pageId}#${drill.id}: ${problem}`);
              }
            }
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: `${problems.length} 项：${problems.slice(0, 8).join("；")}`,
              }
            : { ok: true, detail: `${drills} 组分步推演合法` };
        }),
    },
    {
      id: "ZLX-05",
      name: "calc-input 数值 / 容差 / 解析合法",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let calcs = 0;
          for (const entry of ctx.pages.values()) {
            for (const calc of zlxAuthoredBlocks(entry.page).calcs) {
              calcs += 1;
              for (const problem of validateCalcInputBlock(calc)) {
                problems.push(`${entry.pageId}#${calc.id}: ${problem}`);
              }
            }
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: `${problems.length} 项：${problems.slice(0, 8).join("；")}`,
              }
            : { ok: true, detail: `${calcs} 道估算填空合法` };
        }),
    },
    {
      id: "ZLX-06",
      name: "全页覆盖：来源对照 / 分步推演 / 估算填空 / 选项诊断",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          let compares = 0;
          let drills = 0;
          let calcs = 0;
          let calcPages = 0;
          let notedQuestions = 0;
          for (const [pageId, entry] of ctx.pages) {
            const authored = zlxAuthoredBlocks(entry.page);
            compares += authored.compares.length;
            drills += authored.drills.length;
            calcs += authored.calcs.length;
            if (authored.calcs.length > 0) calcPages += 1;
            if (authored.compares.length === 0) {
              problems.push(`${pageId}: 缺少 source-compare`);
            }
            if (authored.drills.length === 0) {
              problems.push(`${pageId}: 缺少 step-drill`);
            }
            const questions = entry.page.blocks.filter((block) =>
              isBlockOfType(block, "example-reveal"),
            );
            const noted = questions.filter(
              (question) =>
                (question.options?.length ?? 0) > 0 &&
                question.options!.every((option) => hasOptionNote(option)),
            );
            notedQuestions += noted.length;
            const requiredNotes = Math.min(2, questions.length);
            if (noted.length < requiredNotes) {
              problems.push(
                `${pageId}: 完整选项诊断 ${noted.length}/${requiredNotes} 题`,
              );
            }
            for (const question of questions) {
              const analysis = richTextToPlain(question.analysis).replace(
                /\s+/gu,
                "",
              );
              if (analysis.length < ZLX_SHORT_ANALYSIS_CHARS) {
                problems.push(
                  `${pageId}#${question.id}: 解析 ${analysis.length} 字 < ${ZLX_SHORT_ANALYSIS_CHARS}`,
                );
              }
            }
            for (const block of [
              ...authored.compares,
              ...authored.drills,
              ...authored.calcs,
            ]) {
              const text = richTextToPlain(block);
              if (/(TODO|FIXME|占位|待补充|TEST-)/u.test(text)) {
                problems.push(`${pageId}#${block.id}: 命中占位符`);
              }
            }
          }
          if (calcPages < 35) {
            problems.push(`calc-input 覆盖 ${calcPages} 页，期望 ≥35 页`);
          }
          if (calcs < 70) {
            problems.push(`calc-input 共 ${calcs} 道，期望 ≥70 道`);
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: `${problems.length} 项：${problems.slice(0, 8).join("；")}`,
              }
            : {
                ok: true,
                detail: `${ctx.pages.size} 页：${compares} 个来源对照 / ${drills} 组分步推演 / ${calcs} 道估算填空（${calcPages} 页）/ ${notedQuestions} 题完整选项诊断`,
              };
        }),
    },
    {
      id: "ZLX-07",
      name: "manifest counts / pages 哈希与磁盘一致",
      run: () =>
        zlxRun((ctx) => {
          const problems: string[] = [];
          const pages = ctx.pageFiles.map(
            (file) =>
              readJsonFile(
                path.join(ctx.contentDir, "pages", file),
              ) as RawPage,
          );
          const expected = aggregateTutorialCounts(pages);
          const actual = ctx.manifest.counts;
          if (!actual) {
            problems.push("manifest.counts 缺失");
          } else {
            for (const [key, value] of Object.entries(expected) as Array<
              [keyof TutorialCounts, number]
            >) {
              if (actual[key] !== value) {
                problems.push(`${key}: manifest=${actual[key]} 磁盘=${value}`);
              }
            }
          }
          const hash = sha256Text(
            ctx.pageFiles
              .map(
                (file) =>
                  `${file}:${sha256Text(
                    readFileSync(
                      path.join(ctx.contentDir, "pages", file),
                      "utf8",
                    ),
                  )}`,
              )
              .join("\n"),
          );
          if (ctx.manifest.hashes?.pages !== hash) {
            problems.push("hashes.pages 与磁盘不一致（重新运行 tutorial:enhance）");
          }
          return problems.length > 0
            ? {
                ok: false,
                detail: problems.slice(0, 8).join("；"),
                repro: "npm run tutorial:enhance -- --tutorial ziliaofenxi",
              }
            : {
                ok: true,
                detail: `blocks=${expected.blocks} / questions=${expected.questions} / pages 哈希一致`,
              };
        }),
    },
  ],
};

