import test from "node:test";
import assert from "node:assert/strict";
import {
  classifySearchHit,
  dedupeAndRankSearchHits,
  selectGlobalTutorialKeys,
  type TutorialSearchHit,
} from "./tutorial-search-core.ts";

function hit(
  overrides: Partial<TutorialSearchHit> & Pick<TutorialSearchHit, "blockId" | "match">,
): TutorialSearchHit {
  return {
    tutorialKey: "ziliaofenxi",
    tutorialTitle: "资料分析（小P）",
    basePath: "/tutorials/ziliaofenxi",
    pageId: "p1",
    pageTitle: "第一页",
    blockType: "example-reveal",
    snippet: "比重",
    source: "note",
    ...overrides,
  };
}

test("排序：标题 > 正文 > 解析 > 扫描；同档保持传入顺序", () => {
  const ranked = dedupeAndRankSearchHits(
    [
      hit({ blockId: "scan", match: "scan", source: "scan", blockType: "pdf-page" }),
      hit({ blockId: "analysis", match: "analysis" }),
      hit({ blockId: "stem-2", match: "stem", pageId: "p2" }),
      hit({ blockId: "stem-1", match: "stem" }),
      hit({ blockId: "title", match: "title", blockType: null }),
    ],
    10,
  );
  assert.deepEqual(
    ranked.map((entry) => entry.blockId),
    ["title", "stem-2", "stem-1", "analysis", "scan"],
  );
});

test("去重：同教程同页同 block 只保留第一条；不同教程不合并", () => {
  const ranked = dedupeAndRankSearchHits(
    [
      hit({ blockId: "q1", match: "stem" }),
      hit({ blockId: "q1", match: "analysis" }),
      hit({
        blockId: "q1",
        match: "stem",
        tutorialKey: "yanyu",
        tutorialTitle: "张弓言语十二箭",
        basePath: "/tutorials/yanyu",
      }),
    ],
    10,
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0]?.match, "stem");
  assert.deepEqual(
    ranked.map((entry) => entry.tutorialKey),
    ["ziliaofenxi", "yanyu"],
  );
});

test("限额：limit=0 返回空，超出时截断", () => {
  const hits = [hit({ blockId: "a", match: "stem" }), hit({ blockId: "b", match: "stem" })];
  assert.deepEqual(dedupeAndRankSearchHits(hits, 0), []);
  assert.equal(dedupeAndRankSearchHits(hits, 1).length, 1);
});

test("scope=all：只选 6 个行测教程，排除申论", () => {
  assert.deepEqual(
    selectGlobalTutorialKeys([
      { key: "ziliaofenxi", moduleName: "资料分析" },
      { key: "yanyu", moduleName: "言语理解与表达" },
      { key: "shenlun", moduleName: null },
      { key: "shenlun-fangfa", moduleName: null },
      { key: "shuliang", moduleName: "数量关系" },
    ]),
    ["ziliaofenxi", "yanyu", "shuliang"],
  );
});

test("筛选分类：原稿 / 题目 / 讲义", () => {
  assert.equal(
    classifySearchHit({ source: "scan", blockType: "pdf-page" }),
    "scan",
  );
  assert.equal(
    classifySearchHit({ source: "note", blockType: "example-reveal" }),
    "question",
  );
  assert.equal(
    classifySearchHit({ source: "note", blockType: "argument-sort" }),
    "question",
  );
  assert.equal(classifySearchHit({ source: "note", blockType: null }), "note");
  assert.equal(classifySearchHit({ source: "note", blockType: "prose" }), "note");
});
