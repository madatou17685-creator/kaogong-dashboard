import test from "node:test";
import assert from "node:assert/strict";
import { isBlockOfType, type RawBlock } from "../raw-types.ts";
import { SHENLUN_FANGFA_CHAPTERS } from "./course.ts";
import {
  SHENLUN_FANGFA_DEFAULT_PAGE_ID,
  SHENLUN_FANGFA_PLAN,
  SHENLUN_FANGFA_TUTORIAL_ID,
  SHENLUN_FANGFA_TUTORIAL_KEY,
  buildShenlunFangfaContent,
  validateShenlunFangfaContent,
} from "./build.ts";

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

test("自测：13 道、4 选项、答案唯一且在 options 内", () => {
  const questions = CONTENT.pages.flatMap((page) =>
    page.blocks.filter((block) => block.type === "example-reveal"),
  );
  assert.equal(questions.length, 13);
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
      "slm-11-q1",
      "slm-12-q1",
      "slm-14-q1",
      "slm-15-q1",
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
