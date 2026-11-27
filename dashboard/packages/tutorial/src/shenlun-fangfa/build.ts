/**
 * 申论方法论 · 构建器（M18.5a）
 *
 * 纯函数，不读写文件：
 *  - buildShenlunFangfaContent：按章展开页序，生成 outline
 *  - validateShenlunFangfaContent：校验结构不变量
 *
 * 本卡只要求「本卡允许 partial」：不校验 17 页 / 4 章 / 19 道自测是否齐全。
 * M18.5c 起 17 页齐全，完整性由 build.test.ts 与 `tutorial:verify` 计数断言把关。
 */
import type {
  RawBlock,
  RawOutline,
  RawPage,
  RawRichParagraph,
  RawRichToken,
  RawTableCell,
  RawTocNode,
} from "../raw-types.ts";
import { isBlockOfType } from "../raw-types.ts";
import { KNOWN_BLOCK_TYPES } from "../stats.ts";
import { SHENLUN_FANGFA_CHAPTERS } from "./course.ts";
import { validateShenlunGuideBlocks } from "./guided-practice.ts";
import {
  SHENLUN_ERROR_CATEGORIES,
  SHENLUN_ERROR_PAPER_ID,
  SHENLUN_ERROR_QUESTIONS,
  SHENLUN_ERROR_RETIRED_CODES,
  SHENLUN_PLAN_WEEKS,
} from "./checklists.ts";

export const SHENLUN_FANGFA_TUTORIAL_KEY = "shenlun-fangfa";
export const SHENLUN_FANGFA_TUTORIAL_ID = 8;
export const SHENLUN_FANGFA_DEFAULT_PAGE_ID = "slm-01";
export const SHENLUN_FANGFA_TITLE = "申论方法论 · 小题与大作文";
export const SHENLUN_FANGFA_SUBTITLE =
  "方法论 · 18 节 / 通用 + 小题 + 大作文 + 江浙粤专题";
export const SHENLUN_FANGFA_DESCRIPTION =
  "从审题、阅读、作答到小题、大作文与江浙粤高频专题的申论方法论手册；纯静读讲义，一键直达真题精练。";

const PAGE_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/u;

export interface ShenlunFangfaPlanPage {
  id: string;
  title: string;
}

export interface ShenlunFangfaPlanChapter {
  id: string;
  title: string;
  pages: readonly ShenlunFangfaPlanPage[];
}

/**
 * 任务书 §5.2 · 4 章 17 页计划。
 *
 * outline 按全量计划生成；`pages` 只含 course.ts 已写好的页。
 * 缺少页面文件时 loader 会过滤，`tutorial:verify` 如实显示 partial X/17。
 * 本卡不校验计划完整性；是否补齐由 M18.5d 的 SLM-18 检查。
 */
export const SHENLUN_FANGFA_PLAN: readonly ShenlunFangfaPlanChapter[] = [
  {
    id: "slm-c1",
    title: "通用方法",
    pages: [
      { id: "slm-01", title: "课程导览：这套教程怎么用" },
      { id: "slm-02", title: "申论底层：材料至上与采分点" },
      { id: "slm-03", title: "审题：题干四要素" },
      { id: "slm-04", title: "阅读：8 类信号词与两种关系" },
      { id: "slm-05", title: "作答铁律：句子、字数、概括词" },
    ],
  },
  {
    id: "slm-c2",
    title: "小题方法",
    pages: [
      { id: "slm-06", title: "归纳概括题" },
      { id: "slm-07", title: "综合分析题" },
      { id: "slm-08", title: "对策启示题" },
      { id: "slm-09", title: "公文写作题" },
      { id: "slm-10", title: "双视角：小马哥 vs 白鹭" },
    ],
  },
  {
    id: "slm-c3",
    title: "大作文",
    pages: [
      { id: "slm-11", title: "袁东总纲：累进四类文" },
      { id: "slm-12", title: "主题类型：单/双/多与 AB/ABC" },
      { id: "slm-13", title: "标题、总论点与开头" },
      { id: "slm-14", title: "分论点与论证" },
      { id: "slm-15", title: "结尾、范文拆解与进阶档" },
    ],
  },
  {
    id: "slm-c4",
    title: "江浙粤省考专题",
    pages: [
      { id: "slm-16", title: "浙江高频：短评与微评论写作" },
      { id: "slm-17", title: "江浙双省考情策略与一段话压缩" },
      { id: "slm-18", title: "广东专题：省市/县镇分卷与对策精写" },
    ],
  },
];

function planNodeId(pageId: string): string {
  return `slm-node-${pageId.slice("slm-".length)}`;
}


export interface ShenlunFangfaContent {
  pages: RawPage[];
  outline: RawOutline;
}

const RETIRED_METHOD_BLOCK_TYPES = new Set([
  "shenlun-guided",
  "shenlun-workbench",
  "shenlun-error-checklist",
  "shenlun-plan-checklist",
]);

function stripRetiredBlocks(page: RawPage): RawPage {
  const blocks = page.blocks.filter(
    (block) => !RETIRED_METHOD_BLOCK_TYPES.has(block.type),
  );
  const keptIds = new Set(blocks.map((block) => block.id));
  const sectionNav = page.sectionNav
    ? {
        ...page.sectionNav,
        items: page.sectionNav.items.filter((item) =>
          keptIds.has(item.targetBlockId),
        ),
      }
    : undefined;
  return {
    ...page,
    blocks,
    ...(sectionNav ? { sectionNav } : {}),
  };
}

export function buildShenlunFangfaContent(): ShenlunFangfaContent {
  const pages = SHENLUN_FANGFA_CHAPTERS.flatMap((chapter) =>
    chapter.pages.map(stripRetiredBlocks),
  );

  const toc: RawTocNode[] = SHENLUN_FANGFA_PLAN.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    level: 1,
    children: chapter.pages.map((page) => ({
      id: planNodeId(page.id),
      title: page.title,
      level: 2,
      pageId: page.id,
      accessLevel: "free",
      accessible: true,
    })),
  }));

  const planPages = SHENLUN_FANGFA_PLAN.flatMap((chapter) => chapter.pages);

  const outline: RawOutline = {
    tutorial: {
      id: SHENLUN_FANGFA_TUTORIAL_ID,
      tutorialKey: SHENLUN_FANGFA_TUTORIAL_KEY,
      title: SHENLUN_FANGFA_TITLE,
      subtitle: SHENLUN_FANGFA_SUBTITLE,
      description: SHENLUN_FANGFA_DESCRIPTION,
      coverUrl: null,
      categoryCode: "shenlun",
      accessMode: "local",
    },
    product: null,
    unlocked: true,
    defaultPageId: SHENLUN_FANGFA_DEFAULT_PAGE_ID,
    toc,
    pages: planPages.map((page) => ({
      id: page.id,
      nodeId: planNodeId(page.id),
      title: page.title,
      accessLevel: "free",
      accessible: true,
    })),
  };

  return { pages, outline };
}

// ---------------------------------------------------------------------------
// 校验
// ---------------------------------------------------------------------------

function tokenHasContent(token: RawRichToken): boolean {
  if (token.text.trim().length > 0) return true;
  const fraction = token.fraction;
  if (!fraction) return false;
  return [...fraction.numerator, ...fraction.denominator].some(tokenHasContent);
}

function paragraphIsBlank(paragraph: RawRichParagraph): boolean {
  return paragraph.length === 0 || paragraph.every((token) => !tokenHasContent(token));
}

function paragraphsAreBlank(paragraphs: RawRichParagraph[]): boolean {
  return paragraphs.length === 0 || paragraphs.every(paragraphIsBlank);
}

function tokenText(token: RawRichToken): string {
  const fraction = token.fraction;
  if (!fraction) return token.text;
  const numerator = fraction.numerator.map(tokenText).join("");
  const denominator = fraction.denominator.map(tokenText).join("");
  return `${token.text}${numerator}/${denominator}`;
}

function richTextText(value: string | RawRichParagraph): string {
  if (typeof value === "string") return value;
  return value.map(tokenText).join("");
}

function rowWidth(row: RawTableCell[]): number {
  let width = 0;
  for (const cell of row) {
    if (typeof cell === "string" || Array.isArray(cell)) {
      width += 1;
      continue;
    }
    if (cell.hidden) continue;
    width +=
      typeof cell.colSpan === "number" && cell.colSpan > 0 ? cell.colSpan : 1;
  }
  return width;
}

function checkTableRows(
  pageId: string,
  blockId: string,
  columns: string[] | undefined,
  rows: RawTableCell[][] | undefined,
): string[] {
  if (!columns || columns.length === 0) return [];
  if (columns.some((column) => column.trim().length === 0)) {
    return [`${pageId}#${blockId} 表格存在空列名`];
  }
  if (!rows) return [];

  const problems: string[] = [];
  for (const [index, row] of rows.entries()) {
    const width = rowWidth(row);
    if (width !== columns.length) {
      problems.push(
        `${pageId}#${blockId} 第 ${index + 1} 行宽 ${width}，应为 ${columns.length}`,
      );
    }
  }
  return problems;
}

function checkExampleReveal(
  pageId: string,
  block: Extract<RawBlock, { type: "example-reveal" }>,
): string[] {
  const problems: string[] = [];
  const label = `${pageId}#${block.id}`;

  if (block.source !== "本教程自测") {
    problems.push(`${label} 自测 source 必须是「本教程自测」`);
  }
  if (block.isRealQuestion !== false) {
    problems.push(`${label} 自测必须 isRealQuestion=false`);
  }
  if (block.wrongNotebookEligible !== false) {
    problems.push(`${label} 自测必须 wrongNotebookEligible=false`);
  }
  if (richTextText(block.stem).trim().length === 0) {
    problems.push(`${label} 题干为空`);
  }
  if (/真题|官方答案/u.test(richTextText(block.stem))) {
    problems.push(`${label} 题干出现「真题 / 官方答案」字样`);
  }

  const options = block.options ?? [];
  if (options.length !== 4) {
    problems.push(`${label} 自测必须是 4 个选项，当前 ${options.length}`);
  }
  const keys = options.map((option) => option.key);
  if (new Set(keys).size !== keys.length) {
    problems.push(`${label} 选项 key 重复：${keys.join("/")}`);
  }
  if (keys.some((key) => key.trim().length === 0)) {
    problems.push(`${label} 存在空选项 key`);
  }
  if (!keys.includes(block.answer)) {
    problems.push(`${label} answer=${block.answer} 不在 options[${keys.join("/")}]`);
  }
  if (paragraphsAreBlank(block.analysis)) {
    problems.push(`${label} 解析为空`);
  }

  return problems;
}

function checkShenlunErrorChecklist(
  pageId: string,
  block: Extract<RawBlock, { type: "shenlun-error-checklist" }>,
): string[] {
  const problems: string[] = [];
  const label = `${pageId}#${block.id}`;

  if (block.paperId !== SHENLUN_ERROR_PAPER_ID) {
    problems.push(
      `${label} paperId=${block.paperId}，应为 ${SHENLUN_ERROR_PAPER_ID}`,
    );
  }
  if (block.questions.length !== SHENLUN_ERROR_QUESTIONS.length) {
    problems.push(
      `${label} 题目 ${block.questions.length} 道，应为 ${SHENLUN_ERROR_QUESTIONS.length} 道`,
    );
  }
  const expectedQuestions = SHENLUN_ERROR_QUESTIONS.map((question) => ({
    questionId: question.questionId,
    ordinal: question.ordinal,
    label: question.label,
  }));
  if (JSON.stringify(block.questions) !== JSON.stringify(expectedQuestions)) {
    problems.push(`${label} 题目元数据与 checklists.ts 不一致`);
  }

  const actualCategories = block.categories.map((category) => ({
    code: category.code,
    title: category.title,
    items: category.items.map((item) => ({
      code: item.code,
      label: item.label,
    })),
  }));
  const expectedCategories = SHENLUN_ERROR_CATEGORIES.map((category) => ({
    code: category.code,
    title: category.title,
    items: category.items.map((item) => ({
      code: item.code,
      label: item.label,
    })),
  }));
  if (JSON.stringify(actualCategories) !== JSON.stringify(expectedCategories)) {
    problems.push(`${label} A–H 分类与 checklists.ts 不一致`);
  }

  const codes = block.categories.flatMap((category) =>
    category.items.map((item) => item.code),
  );
  if (codes.includes("H2")) {
    problems.push(`${label} H2 不可作为独立错题；应只写入 retiredCodes`);
  }
  if (new Set(codes).size !== codes.length) {
    problems.push(`${label} 错因编号重复`);
  }
  const expectedRetired = SHENLUN_ERROR_RETIRED_CODES.map((entry) => ({
    code: entry.code,
    mergedInto: entry.mergedInto,
    reason: entry.reason,
  }));
  if (JSON.stringify(block.retiredCodes) !== JSON.stringify(expectedRetired)) {
    problems.push(`${label} retiredCodes 与 checklists.ts 不一致`);
  }

  return problems;
}

function checkShenlunPlanChecklist(
  pageId: string,
  block: Extract<RawBlock, { type: "shenlun-plan-checklist" }>,
): string[] {
  const problems: string[] = [];
  const label = `${pageId}#${block.id}`;

  if (block.weeks.length !== SHENLUN_PLAN_WEEKS.length) {
    problems.push(
      `${label} 周数 ${block.weeks.length}，应为 ${SHENLUN_PLAN_WEEKS.length}`,
    );
  }

  const itemIds = new Set<string>();
  for (const [weekIndex, week] of block.weeks.entries()) {
    const expected = SHENLUN_PLAN_WEEKS[weekIndex];
    if (!expected) {
      problems.push(`${label} 第 ${weekIndex + 1} 周不在 checklists.ts`);
      continue;
    }
    if (week.week !== expected.week) {
      problems.push(
        `${label} 第 ${weekIndex + 1} 周编号 ${week.week}，应为 ${expected.week}`,
      );
    }
    if (week.title.trim().length === 0) {
      problems.push(`${label} 第 ${week.week} 周标题为空`);
    }
    if (week.note.trim().length === 0) {
      problems.push(`${label} 第 ${week.week} 周说明为空`);
    }
    if (week.title !== expected.title || week.note !== expected.note) {
      problems.push(`${label} 第 ${week.week} 周标题/说明与 checklists.ts 不一致`);
    }
    if (week.items.length !== expected.items.length) {
      problems.push(
        `${label} 第 ${week.week} 周 ${week.items.length} 项，应为 ${expected.items.length} 项`,
      );
    }

    for (const [itemIndex, item] of week.items.entries()) {
      const expectedItem = expected.items[itemIndex];
      if (!expectedItem) {
        problems.push(
          `${label} 第 ${week.week} 周第 ${itemIndex + 1} 项不在 checklists.ts`,
        );
        continue;
      }
      if (item.itemId.trim().length === 0) {
        problems.push(`${label} 第 ${week.week} 周存在空 itemId`);
      }
      if (itemIds.has(item.itemId)) {
        problems.push(`${label} itemId 跨周重复：${item.itemId}`);
      }
      itemIds.add(item.itemId);
      if (item.label.trim().length === 0) {
        problems.push(`${label} ${item.itemId} 标签为空`);
      }
      if (
        item.itemId !== expectedItem.itemId ||
        item.label !== expectedItem.label
      ) {
        problems.push(`${label} ${item.itemId} 与 checklists.ts 不一致`);
      }
      if (item.targetPageId && item.href) {
        problems.push(`${label} ${item.itemId} 不能同时有 targetPageId 与 href`);
      }
      if (!item.targetPageId && !item.href) {
        problems.push(`${label} ${item.itemId} 缺少目标页或文字链接`);
      }
      if (item.href) {
        if (
          !item.href.startsWith("/tutorials/") &&
          !item.href.startsWith("/shenlun/")
        ) {
          problems.push(
            `${label} ${item.itemId} href 必须是站内 /tutorials/ 或 /shenlun/ 路径：${item.href}`,
          );
        }
        if (/\s/u.test(item.href)) {
          problems.push(`${label} ${item.itemId} href 含空白：${item.href}`);
        }
      }
    }
  }

  return problems;
}

function checkBlock(pageId: string, block: RawBlock): string[] {
  const problems: string[] = [];
  const label = `${pageId}#${block.id}`;

  if (block.id.trim().length === 0) problems.push(`${pageId} 存在空块 id`);
  if (!KNOWN_BLOCK_TYPES.has(block.type)) {
    problems.push(`${label} 未知块类型：${block.type}`);
  }

  if (isBlockOfType(block, "prose")) {
    if (paragraphsAreBlank(block.paragraphs)) {
      problems.push(`${label} prose 为空`);
    }
  } else if (isBlockOfType(block, "callout") || isBlockOfType(block, "tip")) {
    if (paragraphsAreBlank(block.content)) {
      problems.push(`${label} ${block.type} 内容为空`);
    }
  } else if (isBlockOfType(block, "cta-panel")) {
    if (paragraphsAreBlank(block.content)) {
      problems.push(`${label} cta-panel 内容为空`);
    }
    if (block.actions.length === 0) {
      problems.push(`${label} cta-panel 没有 action`);
    }
    for (const action of block.actions) {
      if (action.label.trim().length === 0) {
        problems.push(`${label} cta-panel action 标签为空`);
      }
      if (action.targetPageId.trim().length === 0) {
        problems.push(`${label} cta-panel action 目标为空`);
      }
    }
  } else if (isBlockOfType(block, "flow")) {
    if (block.steps.length === 0) problems.push(`${label} flow 没有步骤`);
    for (const [index, step] of block.steps.entries()) {
      if (step.title.trim().length === 0) {
        problems.push(`${label} flow 第 ${index + 1} 步标题为空`);
      }
    }
  } else if (isBlockOfType(block, "compare")) {
    const left = block.leftItems ?? block.leftPoints ?? [];
    const right = block.rightItems ?? block.rightPoints ?? [];
    if (left.length === 0) problems.push(`${label} compare 左侧没有条目`);
    if (right.length === 0) problems.push(`${label} compare 右侧没有条目`);
  } else if (isBlockOfType(block, "key-point")) {
    const points = block.points ?? [];
    const sections = block.sections ?? [];
    if (points.length === 0 && sections.length === 0) {
      problems.push(`${label} key-point 没有要点`);
    }
  } else if (isBlockOfType(block, "card-grid")) {
    if (block.cards.length === 0) problems.push(`${label} card-grid 没有卡片`);
  } else if (isBlockOfType(block, "table")) {
    problems.push(
      ...checkTableRows(pageId, block.id, block.columns, block.rows),
    );
  } else if (isBlockOfType(block, "example-reveal")) {
    problems.push(...checkExampleReveal(pageId, block));
    if (block.stemTable) {
      problems.push(
        ...checkTableRows(
          pageId,
          `${block.id}.stemTable`,
          block.stemTable.columns,
          block.stemTable.rows,
        ),
      );
    }
  } else if (isBlockOfType(block, "shenlun-error-checklist")) {
    problems.push(...checkShenlunErrorChecklist(pageId, block));
  } else if (isBlockOfType(block, "shenlun-plan-checklist")) {
    problems.push(...checkShenlunPlanChecklist(pageId, block));
  } else if (isBlockOfType(block, "shenlun-guided")) {
    if (block.guideId.trim().length === 0) {
      problems.push(`${label} shenlun-guided 缺少 guideId`);
    }
  } else if (isBlockOfType(block, "shenlun-workbench")) {
    if (!/^[a-z0-9-]+\/q[1-9]$/u.test(block.questionKey)) {
      problems.push(
        `${label} shenlun-workbench questionKey 不合规：${block.questionKey}`,
      );
    }
  } else if (isBlockOfType(block, "shenlun-question-links")) {
    if (block.items.length === 0) {
      problems.push(`${label} shenlun-question-links 没有题目`);
    }
    const seen = new Set<string>();
    for (const item of block.items) {
      if (!/^[a-z0-9-]+\/q[1-9]$/u.test(item.questionKey)) {
        problems.push(
          `${label} shenlun-question-links questionKey 不合规：${item.questionKey}`,
        );
      }
      if (item.label.trim().length === 0) {
        problems.push(
          `${label} shenlun-question-links ${item.questionKey} 缺少 label`,
        );
      }
      if (seen.has(item.questionKey)) {
        problems.push(
          `${label} shenlun-question-links questionKey 重复：${item.questionKey}`,
        );
      }
      seen.add(item.questionKey);
    }
  }

  return problems;
}

function collectPageProblems(
  page: RawPage,
  pageIds: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];

  if (!PAGE_ID_PATTERN.test(page.id)) {
    problems.push(`页 id 不合规：${page.id}`);
  }
  if (page.title.trim().length === 0) {
    problems.push(`${page.id} 标题为空`);
  }
  if (page.nodeId.trim().length === 0) {
    problems.push(`${page.id} nodeId 为空`);
  }
  if (page.blocks.length === 0) {
    problems.push(`${page.id} 没有任何块`);
  }

  const blockIds = new Set<string>();
  for (const block of page.blocks) {
    if (blockIds.has(block.id)) {
      problems.push(`${page.id}#${block.id} 块 id 重复`);
    }
    blockIds.add(block.id);
  }

  for (const block of page.blocks) {
    problems.push(...checkBlock(page.id, block));

    if (isBlockOfType(block, "cta-panel")) {
      for (const action of block.actions) {
        if (!pageIds.has(action.targetPageId)) {
          problems.push(
            `${page.id}#${block.id} → ${action.targetPageId} 不在 outline`,
          );
        }
      }
    }

    if (isBlockOfType(block, "shenlun-plan-checklist")) {
      for (const week of block.weeks) {
        for (const item of week.items) {
          if (item.targetPageId && !pageIds.has(item.targetPageId)) {
            problems.push(
              `${page.id}#${block.id} ${item.itemId} → ${item.targetPageId} 不在 outline`,
            );
          }
        }
      }
    }
  }

  if (page.sectionNav) {
    for (const item of page.sectionNav.items) {
      if (!blockIds.has(item.targetBlockId)) {
        problems.push(
          `${page.id} sectionNav ${item.id} → ${item.targetBlockId} 不存在`,
        );
      }
    }
  }

  return problems;
}

/**
 * 校验结构不变量。返回空数组表示通过。
 *
 * 注意：不校验页数 / 章数 / 自测总数是否达到 17 / 4 / 13，
 * 中间卡允许 partial 构建。
 */
export function validateShenlunFangfaContent(
  content: ShenlunFangfaContent,
): string[] {
  const problems: string[] = [];
  const { pages, outline } = content;

  if (pages.length === 0) {
    problems.push("没有任何页面；请先在 course.ts 写内容");
    return problems;
  }

  const pageIds = new Set<string>();
  const nodeIds = new Set<string>();
  for (const page of pages) {
    if (pageIds.has(page.id)) problems.push(`页 id 重复：${page.id}`);
    pageIds.add(page.id);
    if (nodeIds.has(page.nodeId)) problems.push(`nodeId 重复：${page.nodeId}`);
    nodeIds.add(page.nodeId);
  }

  for (const page of pages) {
    problems.push(...collectPageProblems(page, pageIds));
  }

  const outlineIds = outline.pages.map((page) => page.id);
  const outlineIdSet = new Set(outlineIds);
  if (outlineIdSet.size !== outlineIds.length) {
    problems.push("outline.pages 存在重复页");
  }

  const planPages = SHENLUN_FANGFA_PLAN.flatMap((chapter) => chapter.pages);
  if (outlineIds.length !== planPages.length) {
    problems.push(
      `outline.pages ${outlineIds.length} 项，计划 ${planPages.length} 项`,
    );
  }
  for (const [index, planPage] of planPages.entries()) {
    if (outlineIds[index] !== planPage.id) {
      problems.push(
        `outline.pages 第 ${index + 1} 项应为 ${planPage.id}，实际 ${outlineIds[index] ?? "(缺失)"}`,
      );
    }
  }

  for (const page of pages) {
    const planPage = planPages.find((entry) => entry.id === page.id);
    if (!planPage) {
      problems.push(`${page.id} 不在 17 页计划中`);
      continue;
    }
    if (planPage.title !== page.title) {
      problems.push(
        `${page.id} 标题与计划不一致：${page.title} / ${planPage.title}`,
      );
    }
  }

  const authoredOrder = outlineIds.filter((id) => pageIds.has(id));
  const expectedOrder = pages.map((page) => page.id);
  if (authoredOrder.join("|") !== expectedOrder.join("|")) {
    problems.push(
      `outline 中已写页顺序与 pages 不一致：${authoredOrder.join(",")}`,
    );
  }

  if (!outlineIdSet.has(outline.defaultPageId)) {
    problems.push(`defaultPageId=${outline.defaultPageId} 不在 outline`);
  }

  const tocPageIds = outline.toc.flatMap((node) =>
    (node.children ?? [])
      .filter((child) => typeof child.pageId === "string")
      .map((child) => child.pageId as string),
  );
  if (tocPageIds.length !== outlineIds.length) {
    problems.push(
      `outline.toc 覆盖 ${tocPageIds.length} 页，outline 有 ${outlineIds.length} 页`,
    );
  }
  for (const id of tocPageIds) {
    if (!outlineIdSet.has(id)) problems.push(`outline.toc 含不在 outline 的页：${id}`);
  }
  const uniqueTocIds = new Set(tocPageIds);
  if (uniqueTocIds.size !== tocPageIds.length) {
    problems.push("outline.toc 存在重复页");
  }
  for (const page of pages) {
    if (!uniqueTocIds.has(page.id)) {
      problems.push(`已写页 ${page.id} 未进 outline.toc`);
    }
  }
  for (const node of outline.toc) {
    if (node.level !== 1) problems.push(`章节点 ${node.id} level 不是 1`);
    for (const child of node.children ?? []) {
      if (child.level !== 2) {
        problems.push(`页节点 ${child.id} level 不是 2`);
      }
    }
  }

  if (outline.tutorial.id !== SHENLUN_FANGFA_TUTORIAL_ID) {
    problems.push(`outline.tutorial.id=${outline.tutorial.id}，应为 8`);
  }
  if (outline.tutorial.tutorialKey !== SHENLUN_FANGFA_TUTORIAL_KEY) {
    problems.push(
      `outline.tutorial.tutorialKey=${outline.tutorial.tutorialKey}，应为 ${SHENLUN_FANGFA_TUTORIAL_KEY}`,
    );
  }
  if (outline.tutorial.categoryCode !== "shenlun") {
    problems.push("outline.tutorial.categoryCode 应为 shenlun");
  }
  if (outline.tutorial.accessMode !== "local") {
    problems.push("outline.tutorial.accessMode 应为 local");
  }
  if (outline.product !== null) problems.push("outline.product 应为 null");
  if (outline.unlocked !== true) problems.push("outline.unlocked 应为 true");

  return problems;
}
