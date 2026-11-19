import test from "node:test";
import assert from "node:assert/strict";
import { isBlockOfType, type RawBlock, type RawPage } from "../raw-types.ts";
import { SHENLUN_FANGFA_CHAPTERS } from "./course.ts";
import {
  SHENLUN_FANGFA_DEFAULT_PAGE_ID,
  SHENLUN_FANGFA_PLAN,
  SHENLUN_FANGFA_TUTORIAL_ID,
  SHENLUN_FANGFA_TUTORIAL_KEY,
  buildShenlunFangfaContent,
  validateShenlunFangfaContent,
} from "./build.ts";
import {
  SHENLUN_ERROR_CATEGORIES,
  SHENLUN_ERROR_QUESTIONS,
  SHENLUN_PLAN_TOTAL_ITEMS,
  SHENLUN_PLAN_WEEKS,
} from "./checklists.ts";

const CONTENT = buildShenlunFangfaContent();

function blocksOfType<T extends RawBlock["type"]>(
  pageIndex: number,
  type: T,
): Array<Extract<RawBlock, { type: T }>> {
  const page = CONTENT.pages[pageIndex];
  assert.ok(page, `缺少第 ${pageIndex + 1} 页`);
  return page.blocks.filter(
    (block): block is Extract<RawBlock, { type: T }> => block.type === type,
  );
}

test("构建：4 章 17 页，页序固定 slm-01 … slm-17", () => {
  assert.equal(SHENLUN_FANGFA_CHAPTERS.length, 4);
  assert.deepEqual(
    SHENLUN_FANGFA_CHAPTERS.map((chapter) => chapter.title),
    ["通用方法", "小题方法", "大作文", "训练闭环"],
  );
  assert.equal(CONTENT.pages.length, 17);
  assert.deepEqual(
    CONTENT.pages.map((page) => page.id),
    [
      "slm-01",
      "slm-02",
      "slm-03",
      "slm-04",
      "slm-05",
      "slm-06",
      "slm-07",
      "slm-08",
      "slm-09",
      "slm-10",
      "slm-11",
      "slm-12",
      "slm-13",
      "slm-14",
      "slm-15",
      "slm-16",
      "slm-17",
    ],
  );
});

test("outline：默认页 slm-01、4 章 17 页全部入 outline", () => {
  const { outline } = CONTENT;
  assert.equal(outline.defaultPageId, SHENLUN_FANGFA_DEFAULT_PAGE_ID);
  assert.equal(outline.tutorial.id, SHENLUN_FANGFA_TUTORIAL_ID);
  assert.equal(outline.tutorial.tutorialKey, SHENLUN_FANGFA_TUTORIAL_KEY);
  assert.equal(outline.tutorial.categoryCode, "shenlun");
  assert.equal(outline.tutorial.accessMode, "local");
  assert.equal(outline.product, null);
  assert.equal(outline.unlocked, true);
  assert.equal(outline.toc.length, 4);
  assert.deepEqual(
    outline.toc.map((node) => node.title),
    ["通用方法", "小题方法", "大作文", "训练闭环"],
  );
  assert.equal(
    outline.toc.flatMap((node) => node.children ?? []).length,
    SHENLUN_FANGFA_PLAN.flatMap((chapter) => chapter.pages).length,
  );
  assert.equal(outline.pages.length, 17);
  assert.deepEqual(
    outline.pages.map((page) => page.id),
    CONTENT.pages.map((page) => page.id),
  );
});

test("校验：17 页内容与 17 页 outline 完全对齐", () => {
  assert.equal(CONTENT.pages.length, 17);
  assert.equal(CONTENT.outline.pages.length, 17);
  assert.deepEqual(validateShenlunFangfaContent(CONTENT), []);
});

test("页 id：格式合规且唯一", () => {
  const ids = CONTENT.pages.map((page) => page.id);
  for (const id of ids) assert.match(id, /^[a-z0-9][a-z0-9-]*$/u);
  assert.equal(new Set(ids).size, ids.length);
});

test("块 id：每页内部唯一", () => {
  for (const page of CONTENT.pages) {
    const ids = page.blocks.map((block) => block.id);
    assert.equal(new Set(ids).size, ids.length, `${page.id} 块 id 重复`);
  }
});

test("自测：19 道、4 选项、答案唯一且在 options 内", () => {
  const questions = CONTENT.pages.flatMap((page) =>
    page.blocks.filter((block) => block.type === "example-reveal"),
  );
  assert.equal(questions.length, 19);
  for (const question of questions) {
    assert.ok(isBlockOfType(question, "example-reveal"));
    assert.equal(question.source, "本教程自测");
    assert.equal(question.isRealQuestion, false);
    assert.equal(question.wrongNotebookEligible, false);
    assert.equal(question.options?.length, 4);
    const keys = question.options?.map((option) => option.key) ?? [];
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.includes(question.answer));
    assert.ok(question.analysis.length > 0);
    assert.doesNotMatch(
      typeof question.stem === "string" ? question.stem : "",
      /真题|官方答案/u,
    );
  }
  assert.deepEqual(
    questions.map((question) => question.id),
    [
      "slm-02-q1",
      "slm-03-q1",
      "slm-05-q1",
      "slm-06-q1",
      "slm-07-q1",
      "slm-08-q1",
      "slm-09-q1",
      "slm-10-q1",
      "slm-10-q2",
      "slm-10-q3",
      "slm-10-q4",
      "slm-11-q1",
      "slm-12-q1",
      "slm-13-q2",
      "slm-14-q1",
      "slm-14-q2",
      "slm-15-q1",
      "slm-15-q2",
      "slm-16-q1",
    ],
  );
});

test("CTA：指向已存在的 slm-02、slm-06 与 slm-11", () => {
  const ctas = blocksOfType(0, "cta-panel");
  assert.equal(ctas.length, 1);
  assert.deepEqual(
    ctas[0]?.actions.map((action) => action.targetPageId),
    ["slm-02", "slm-06", "slm-11"],
  );

  const pageIds = new Set(CONTENT.pages.map((page) => page.id));
  for (const page of CONTENT.pages) {
    for (const block of page.blocks) {
      if (!isBlockOfType(block, "cta-panel")) continue;
      for (const action of block.actions) {
        assert.ok(
          pageIds.has(action.targetPageId),
          `${block.id} → ${action.targetPageId} 不在页面中`,
        );
      }
    }
  }
});

test("表格：每行宽度等于列数", () => {
  for (const page of CONTENT.pages) {
    for (const block of page.blocks) {
      if (!isBlockOfType(block, "table")) continue;
      const columns = block.columns ?? [];
      assert.ok(columns.length > 0, `${block.id} 没有列`);
      for (const [index, row] of (block.rows ?? []).entries()) {
        assert.equal(
          row.length,
          columns.length,
          `${block.id} 第 ${index + 1} 行宽度不一致`,
        );
      }
    }
  }
});

test("sectionNav：目标块全部存在", () => {
  for (const page of CONTENT.pages) {
    const ids = new Set(page.blocks.map((block) => block.id));
    for (const item of page.sectionNav?.items ?? []) {
      assert.ok(ids.has(item.targetBlockId), `${page.id} → ${item.targetBlockId}`);
    }
  }
});

test("块类型与 prose：未知块 0，无空 prose", () => {
  for (const page of CONTENT.pages) {
    for (const block of page.blocks) {
      assert.ok(
        [
          "prose",
          "section-heading",
          "callout",
          "tip",
          "key-point",
          "table",
          "flow",
          "compare",
          "card-grid",
          "accordion",
          "cta-panel",
          "example-reveal",
          "shenlun-error-checklist",
          "shenlun-plan-checklist",
          "shenlun-guided",
          "shenlun-workbench",
          "shenlun-question-links",
        ].includes(block.type),
        `${block.id} 未知类型 ${block.type}`,
      );
      if (!isBlockOfType(block, "prose")) continue;
      assert.ok(block.paragraphs.length > 0, `${block.id} prose 为空`);
      for (const paragraph of block.paragraphs) {
        assert.ok(
          paragraph.some((token) => token.text.trim().length > 0),
          `${block.id} 存在空段落`,
        );
      }
    }
  }
});

test("M19.3 / M23.2：真实题干、材料与参考答案可追溯", () => {
  const pageText = (pageId: string): string => {
    const page = CONTENT.pages.find((entry) => entry.id === pageId);
    assert.ok(page, `缺少 ${pageId}`);
    return JSON.stringify(page);
  };

  // Q1 三节不再手工转录题干/材料/答案，改为 questionKey + guideId 引用题库投影。
  assert.match(pageText("slm-03"), /"guideId":"slm-03-q1-review"/);
  assert.match(pageText("slm-04"), /"guideId":"slm-04-q1-reading"/);
  assert.match(pageText("slm-06"), /"guideId":"slm-06-q1-summary"/);
  assert.match(pageText("slm-07"), /Q2 参考答案（粉笔题库版，同源组 1）/u);
  assert.match(pageText("slm-08"), /Q3 是公文，不是对策题/u);
  assert.match(pageText("slm-09"), /扬州市第三届大运河青年文创产业合作大会胜利召开/u);
});

test("M23.3 / M23.4：带做块在静态对照之前，Q3 不再维护第二份完整答案", () => {
  const pageById = (pageId: string): RawPage => {
    const page = CONTENT.pages.find((entry) => entry.id === pageId);
    assert.ok(page, `缺少 ${pageId}`);
    return page;
  };
  const blockIndex = (pageId: string, blockId: string): number => {
    const page = pageById(pageId);
    return page.blocks.findIndex((block) => block.id === blockId);
  };

  assert.match(JSON.stringify(pageById("slm-07")), /"guideId":"slm-07-q2-analysis"/);
  assert.match(JSON.stringify(pageById("slm-09")), /"guideId":"slm-09-q3-briefing"/);

  const slm07Guided = blockIndex("slm-07", "slm-07-guided");
  const slm07Static = blockIndex("slm-07", "slm-07-example-intro");
  assert.ok(slm07Guided >= 0 && slm07Static >= 0, "slm-07 带做或静态对照缺失");
  assert.ok(
    slm07Guided < slm07Static,
    "slm-07 带做必须排在 2025 Q2 静态对照之前",
  );

  const slm09 = pageById("slm-09");
  const slm09Guided = blockIndex("slm-09", "slm-09-guided");
  const slm09Static = blockIndex("slm-09", "slm-09-example-intro");
  assert.ok(slm09Guided >= 0 && slm09Static >= 0, "slm-09 带做或结构对照缺失");
  assert.ok(
    slm09Guided < slm09Static,
    "slm-09 带做必须排在结构对照之前",
  );
  assert.equal(
    slm09.blocks.some((block) => block.id === "slm-09-example"),
    false,
    "slm-09 不应再维护第二份完整参考答案",
  );
  assert.match(JSON.stringify(slm09), /Q3 简讯结构对照（完整答案见上方带做）/u);
});

test("M23.5 / M23.6：slm-13 / slm-14 带做在 Q4 静态对照之前", () => {
  for (const [pageId, guideId, blockId, tableViewId] of [
    ["slm-13", "slm-13-q4-opening", "slm-13-guided", "slm-13-q4"],
    ["slm-14", "slm-14-q4-argument", "slm-14-guided", "slm-14-q4"],
  ] as const) {
    const page = CONTENT.pages.find((entry) => entry.id === pageId);
    assert.ok(page, `缺少 ${pageId}`);
    assert.match(JSON.stringify(page), new RegExp(`"guideId":"${guideId}"`, "u"));
    const guided = page.blocks.findIndex((block) => block.id === blockId);
    const staticTable = page.blocks.findIndex(
      (block) => block.id === tableViewId,
    );
    assert.ok(guided >= 0 && staticTable >= 0, `${pageId} 带做或 Q4 对照缺失`);
    assert.ok(guided < staticTable, `${pageId} 带做必须排在 Q4 静态对照之前`);
  }
});

test("M23.7：7 页各 1 个带做块，Q4 两节共享题库但块独立", () => {
  const guidedPages = [
    "slm-03",
    "slm-04",
    "slm-06",
    "slm-07",
    "slm-09",
    "slm-13",
    "slm-14",
  ];
  const blocks = guidedPages.map((pageId) => {
    const page = CONTENT.pages.find((entry) => entry.id === pageId);
    assert.ok(page, `缺少 ${pageId}`);
    const pageBlocks = page.blocks.filter((block) =>
      isBlockOfType(block, "shenlun-guided"),
    );
    assert.equal(pageBlocks.length, 1, `${pageId} 应只有 1 个带做块`);
    return pageBlocks[0]!;
  });
  assert.deepEqual(
    blocks.map((block) => block.guideId),
    [
      "slm-03-q1-review",
      "slm-04-q1-reading",
      "slm-06-q1-summary",
      "slm-07-q2-analysis",
      "slm-09-q3-briefing",
      "slm-13-q4-opening",
      "slm-14-q4-argument",
    ],
  );
  assert.deepEqual(
    blocks.map((block) => block.id),
    [
      "slm-03-guided",
      "slm-04-guided",
      "slm-06-guided",
      "slm-07-guided",
      "slm-09-guided",
      "slm-13-guided",
      "slm-14-guided",
    ],
  );
  assert.equal(blocks.length, 7);
});

test("M19.4：双视角同源对照与 Q4 五维映射", () => {
  const page10 = CONTENT.pages.find((page) => page.id === "slm-10");
  assert.ok(page10, "缺少 slm-10");
  const compare = page10.blocks.find((block) => block.id === "slm-10-q1-compare");
  assert.ok(compare && isBlockOfType(compare, "compare"));
  assert.equal(compare.leftTitle, "按小马哥结构整理（q1-r2）");
  assert.equal(compare.rightTitle, "按白鹭结构整理（q1-r3）");
  const compareText = JSON.stringify(compare);
  assert.match(compareText, /南京在江宁织造博物馆/u);
  assert.match(compareText, /活化文化资源/u);

  const boundary = page10.blocks.find((block) => block.id === "slm-10-boundary");
  assert.ok(boundary);
  const boundaryText = JSON.stringify(boundary);
  assert.match(boundaryText, /referenceGroup=fenbi/u);
  assert.match(boundaryText, /independence=same-source/u);
  assert.match(boundaryText, /不是两位老师原答案/u);
  assert.match(boundaryText, /不构成独立机构共识/u);

  const page15 = CONTENT.pages.find((page) => page.id === "slm-15");
  assert.ok(page15, "缺少 slm-15");
  const map = page15.blocks.find((block) => block.id === "slm-15-q4-map");
  assert.ok(map && isBlockOfType(map, "table"));
  const mapText = JSON.stringify(map);
  for (const label of [
    "审题与立意",
    "标题与开头",
    "结构与分论点",
    "材料使用与论证",
    "语言与卷面",
  ]) {
    assert.match(mapText, new RegExp(label, "u"));
  }

  const callout = page15.blocks.find(
    (block) => block.id === "slm-15-q4-callout",
  );
  assert.ok(callout);
  const calloutText = JSON.stringify(callout);
  assert.match(calloutText, /不是阅卷分值表/u);
  assert.match(calloutText, /补充段可选/u);
});

test("M19.5：slm-16 错题勾选块与 H2 退休说明", () => {
  const page = CONTENT.pages.find((entry) => entry.id === "slm-16");
  assert.ok(page, "缺少 slm-16");
  const block = page.blocks.find(
    (entry) => entry.id === "slm-16-checklist",
  );
  assert.ok(block && isBlockOfType(block, "shenlun-error-checklist"));
  assert.equal(block.paperId, "jiangsu-a-2025");
  assert.deepEqual(
    block.questions.map((question) => question.questionId),
    SHENLUN_ERROR_QUESTIONS.map((question) => question.questionId),
  );
  assert.equal(block.categories.length, SHENLUN_ERROR_CATEGORIES.length);
  const codes = block.categories.flatMap((category) =>
    category.items.map((item) => item.code),
  );
  assert.equal(codes.length, 29);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(codes.includes("H2"), false);
  assert.deepEqual(
    block.retiredCodes.map((entry) => `${entry.code}->${entry.mergedInto}`),
    ["H2->C4"],
  );
  assert.match(JSON.stringify(block), /层次不分明/u);
});

test("M19.5：slm-17 计划 20 项、目标页真实、跨教程用 href", () => {
  const page = CONTENT.pages.find((entry) => entry.id === "slm-17");
  assert.ok(page, "缺少 slm-17");
  const block = page.blocks.find((entry) => entry.id === "slm-17-plan");
  assert.ok(block && isBlockOfType(block, "shenlun-plan-checklist"));
  assert.equal(
    block.weeks.reduce((sum, week) => sum + week.items.length, 0),
    SHENLUN_PLAN_TOTAL_ITEMS,
  );
  assert.equal(SHENLUN_PLAN_TOTAL_ITEMS, 20);
  assert.deepEqual(
    block.weeks.map((week) => week.items.length),
    [5, 4, 5, 6],
  );

  const pageIds = new Set(CONTENT.pages.map((entry) => entry.id));
  const itemIds = new Set<string>();
  for (const week of block.weeks) {
    for (const item of week.items) {
      assert.equal(itemIds.has(item.itemId), false, `${item.itemId} 重复`);
      itemIds.add(item.itemId);
      if (item.targetPageId) {
        assert.ok(pageIds.has(item.targetPageId), `${item.itemId} 目标不存在`);
        assert.equal(item.href, undefined);
      }
      if (item.href) {
        assert.match(item.href, /^\/(tutorials|shenlun)\//u);
        assert.equal(item.targetPageId, undefined);
      }
    }
  }
  assert.deepEqual(
    block.weeks.flatMap((week) =>
      week.items.filter((item) => item.href).map((item) => item.itemId),
    ),
    ["shenlun-q1", "shenlun-q2", "shenlun-q3", "shenlun-q4", "shenlun-c3-p0"],
  );
  assert.deepEqual(
    SHENLUN_PLAN_WEEKS.map((week) => week.week),
    [1, 2, 3, 4],
  );
});

test("负例：H2 进入 items、计划目标越界、双目标与重复 itemId 都会被拒绝", () => {
  const withH2 = structuredClone(CONTENT);
  const errorBlock = withH2.pages
    .find((page) => page.id === "slm-16")
    ?.blocks.find((block) => block.id === "slm-16-checklist");
  assert.ok(errorBlock && isBlockOfType(errorBlock, "shenlun-error-checklist"));
  const hCategory = errorBlock.categories.find(
    (category) => category.code === "H",
  );
  assert.ok(hCategory);
  hCategory.items.push({ code: "H2", label: "分论点并列无递进" });
  assert.ok(
    validateShenlunFangfaContent(withH2).some((problem) =>
      problem.includes("H2 不可作为独立错题"),
    ),
  );

  const badTarget = structuredClone(CONTENT);
  const planBlock = badTarget.pages
    .find((page) => page.id === "slm-17")
    ?.blocks.find((block) => block.id === "slm-17-plan");
  assert.ok(planBlock && isBlockOfType(planBlock, "shenlun-plan-checklist"));
  const firstItem = planBlock.weeks[0]?.items[0];
  assert.ok(firstItem);
  firstItem.targetPageId = "slm-99";
  assert.ok(
    validateShenlunFangfaContent(badTarget).some((problem) =>
      problem.includes("不在 outline"),
    ),
  );

  const bothTargets = structuredClone(CONTENT);
  const planBlock2 = bothTargets.pages
    .find((page) => page.id === "slm-17")
    ?.blocks.find((block) => block.id === "slm-17-plan");
  assert.ok(planBlock2 && isBlockOfType(planBlock2, "shenlun-plan-checklist"));
  const item2 = planBlock2.weeks[0]?.items[0];
  assert.ok(item2);
  item2.href = "/tutorials/shenlun/c2-p1";
  assert.ok(
    validateShenlunFangfaContent(bothTargets).some((problem) =>
      problem.includes("不能同时有 targetPageId 与 href"),
    ),
  );

  const duplicateItem = structuredClone(CONTENT);
  const planBlock3 = duplicateItem.pages
    .find((page) => page.id === "slm-17")
    ?.blocks.find((block) => block.id === "slm-17-plan");
  assert.ok(planBlock3 && isBlockOfType(planBlock3, "shenlun-plan-checklist"));
  const week1 = planBlock3.weeks[0];
  const week2 = planBlock3.weeks[1];
  assert.ok(week1 && week2 && week2.items[0] && week1.items[0]);
  week2.items[0].itemId = week1.items[0].itemId;
  assert.ok(
    validateShenlunFangfaContent(duplicateItem).some((problem) =>
      problem.includes("itemId 跨周重复"),
    ),
  );
});

test("负例：重复页 id、错误答案、越界 CTA、表格行宽、空 prose、真题字样", () => {
  const duplicate = structuredClone(CONTENT);
  const firstPage = duplicate.pages[0];
  const secondPage = duplicate.pages[1];
  assert.ok(firstPage && secondPage);
  secondPage.id = firstPage.id;
  assert.ok(
    validateShenlunFangfaContent(duplicate).some((problem) =>
      problem.includes("页 id 重复"),
    ),
  );

  const wrongAnswer = structuredClone(CONTENT);
  const question = wrongAnswer.pages[1]?.blocks.find(
    (block) => block.id === "slm-02-q1",
  );
  assert.ok(question && isBlockOfType(question, "example-reveal"));
  question.answer = "Z";
  assert.ok(
    validateShenlunFangfaContent(wrongAnswer).some((problem) =>
      problem.includes("answer=Z"),
    ),
  );

  const badCta = structuredClone(CONTENT);
  const cta = badCta.pages[0]?.blocks.find(
    (block) => block.id === "slm-01-cta",
  );
  assert.ok(cta && isBlockOfType(cta, "cta-panel"));
  const action = cta.actions[0];
  assert.ok(action);
  action.targetPageId = "slm-99";
  assert.ok(
    validateShenlunFangfaContent(badCta).some((problem) =>
      problem.includes("不在 outline"),
    ),
  );

  const badTable = structuredClone(CONTENT);
  const table = badTable.pages[1]?.blocks.find(
    (block) => block.id === "slm-02-table",
  );
  assert.ok(table && isBlockOfType(table, "table"));
  table.rows = [["只有一列"]];
  assert.ok(
    validateShenlunFangfaContent(badTable).some((problem) =>
      problem.includes("行宽"),
    ),
  );

  const emptyProse = structuredClone(CONTENT);
  const prose = emptyProse.pages[0]?.blocks.find(
    (block) => block.id === "slm-01-prose",
  );
  assert.ok(prose && isBlockOfType(prose, "prose"));
  prose.paragraphs = [];
  assert.ok(
    validateShenlunFangfaContent(emptyProse).some((problem) =>
      problem.includes("prose 为空"),
    ),
  );

  const realQuestion = structuredClone(CONTENT);
  const stem = realQuestion.pages[1]?.blocks.find(
    (block) => block.id === "slm-02-q1",
  );
  assert.ok(stem && isBlockOfType(stem, "example-reveal"));
  stem.stem = "这道真题应该怎么答？";
  assert.ok(
    validateShenlunFangfaContent(realQuestion).some((problem) =>
      problem.includes("真题"),
    ),
  );
});
