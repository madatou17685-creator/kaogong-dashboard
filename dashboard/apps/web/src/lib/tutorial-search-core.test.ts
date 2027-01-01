import test from "node:test";
import assert from "node:assert/strict";
import {
  classifySearchHit,
  collectSearchText,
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
      hit({ blockId: "scan", pageId: "p5", match: "scan", source: "scan", blockType: "pdf-page" }),
      hit({ blockId: "analysis", pageId: "p4", match: "analysis" }),
      hit({ blockId: "stem-2", pageId: "p2", match: "stem" }),
      hit({ blockId: "stem-1", pageId: "p3", match: "stem" }),
      hit({ blockId: "title", pageId: "p1", match: "title", blockType: null }),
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

test("同页限流：单页最多保留 2 条命中，防止碎块霸占搜索上限", () => {
  const hits: TutorialSearchHit[] = [];
  for (let i = 0; i < 8; i += 1) {
    hits.push(
      hit({
        blockId: `p1-b${i}`,
        pageId: "p1",
        match: "stem",
        blockType: "prose",
      }),
    );
  }
  hits.push(
    hit({
      blockId: "p2-q1",
      pageId: "p2",
      match: "stem",
      blockType: "example-reveal",
    }),
  );

  const ranked = dedupeAndRankSearchHits(hits, 10);
  const p1Hits = ranked.filter((item) => item.pageId === "p1");
  assert.equal(p1Hits.length, 2);
  assert.equal(ranked.some((item) => item.blockId === "p2-q1"), true);
});

test("讲义/题目分桶配额：海量讲义命中时仍为真题保留配额", () => {
  const hits: TutorialSearchHit[] = [];
  for (let i = 0; i < 35; i += 1) {
    hits.push(
      hit({
        blockId: `note-${i}`,
        pageId: `page-${i}`,
        match: "title",
        blockType: "prose",
      }),
    );
  }
  for (let i = 0; i < 15; i += 1) {
    hits.push(
      hit({
        blockId: `q-${i}`,
        pageId: `qpage-${i}`,
        match: "stem",
        blockType: "example-reveal",
      }),
    );
  }

  const ranked = dedupeAndRankSearchHits(hits, 30);
  assert.equal(ranked.length, 30);
  const questionCount = ranked.filter(
    (item) => classifySearchHit(item) === "question",
  ).length;
  const noteCount = ranked.filter(
    (item) => classifySearchHit(item) === "note",
  ).length;
  assert.ok(questionCount >= 10, `expected >= 10 questions, got ${questionCount}`);
  assert.ok(noteCount >= 15, `expected >= 15 notes, got ${noteCount}`);
});

test("白名单文本提取：仅提取展示文本，彻底剔除 IR 内部字段与防剧透字段", () => {
  const out: string[] = [];
  collectSearchText(
    {
      id: "tx-c6-p1-lab",
      type: "interactive-drill",
      drillKind: "visual-lab",
      rootTone: "orange",
      badgeTone: "amber",
      mediaPlacement: "after-first-label",
      payload: {
        id: "lab-1",
        type: "visual-lab",
        labKind: "cube-net",
        mode: "fold",
        title: "六面体展开图 3D 折叠台",
      },
      summary: "公共边与相对面判定法",
      paragraphs: [
        [
          { text: "先找相对面，再看相邻面公共边。", style: "concept-blue" },
        ],
      ],
      table: {
        columns: ["特征", "口诀"],
        rows: [["一字隔一", "Z 字两端"]],
        columnWidths: ["40%", "60%"],
      },
      role: "premise",
      answer: "C",
      explanation: "绝不剧透的答案解析",
      references: ["内部评分点"],
    },
    out,
    undefined,
    new Set(["answer", "explanation"]),
  );

  const joined = out.join(" ");
  assert.ok(joined.includes("六面体展开图 3D 折叠台"));
  assert.ok(joined.includes("公共边与相对面判定法"));
  assert.ok(joined.includes("先找相对面，再看相邻面公共边。"));
  assert.ok(joined.includes("一字隔一"));
  assert.ok(joined.includes("Z 字两端"));

  for (const leaked of [
    "visual-lab",
    "cube-net",
    "after-first-label",
    "orange",
    "amber",
    "concept-blue",
    "premise",
    "40%",
    "绝不剧透的答案解析",
    "内部评分点",
  ]) {
    assert.equal(
      joined.includes(leaked),
      false,
      `不应泄露内部字段值: ${leaked}`,
    );
  }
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
