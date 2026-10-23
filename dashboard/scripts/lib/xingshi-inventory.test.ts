import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildChapterRanges,
  buildPageMeta,
  detectHeadings,
  flattenPrintedLines,
  matchHighlights,
  parseQuestions,
  splitOptionLine,
  type ExtractedPage,
  type FlatLine,
} from "./xingshi-inventory.ts";

function line(
  pdfPage: number,
  text: string,
  y: number,
  size = 12,
  x = 60,
): FlatLine {
  return {
    pdfPage,
    text,
    bbox: [x, y, x + text.length * 12, y + 16],
    size,
    y,
    x,
  };
}

function page(
  pdfPage: number,
  printedPage: number,
  extras: Partial<ExtractedPage> = {},
): ExtractedPage {
  return {
    pdfPage,
    widthPt: 595,
    heightPt: 842,
    printedPage,
    printedPageRaw: String(printedPage),
    text: "",
    lines: [],
    highlights: [],
    ...extras,
  };
}

test("splitOptionLine：同一行并排的多个选项", () => {
  const pieces = splitOptionLine(
    "A.只有Ⅰ。      B.只有Ⅱ。     C.只有Ⅲ。",
    [57, 184, 300, 200],
  );
  assert.deepEqual(
    pieces.map((piece) => piece.key),
    ["A", "B", "C"],
  );
  assert.equal(pieces[0]?.text, "A.只有Ⅰ。");
  assert.equal(pieces[2]?.text, "C.只有Ⅲ。");
});

test("splitOptionLine：选项之间没有空格", () => {
  const pieces = splitOptionLine("A.丁第四。B.丙第一。C.乙第二。D.乙第一。", [
    57, 100, 300, 116,
  ]);
  assert.deepEqual(
    pieces.map((piece) => piece.key),
    ["A", "B", "C", "D"],
  );
});

test("splitOptionLine：正文里的 A/B 引用不误判为选项", () => {
  assert.deepEqual(splitOptionLine("根据 A 与 B 的关系", [0, 0, 10, 10]), []);
  assert.deepEqual(
    splitOptionLine("我们可以用 A. 与 B. 表示两个命题", [0, 0, 10, 10]).map(
      (piece) => piece.key,
    ),
    [],
  );
});

test("parseQuestions：题干 / 选项 / 选项后的讲解分开", () => {
  const lines: FlatLine[] = [
    line(1, "【例题1】小强对小李说：如果中奖就送房。", 100),
    line(1, "以下哪个选项一定为真？", 120),
    line(1, "A.他中奖了。", 140),
    line(1, "B.他送房了。", 160),
    line(1, "问1：事实证明他中奖，能推出什么？", 180),
    line(1, "【2020.国考】下一道题", 220),
    line(1, "A.甲。", 240),
    line(1, "B.乙。", 260),
  ];
  const questions = parseQuestions(lines);
  assert.equal(questions.length, 2);
  assert.equal(questions[0]?.kind, "example");
  assert.equal(questions[0]?.label, "例题1");
  assert.deepEqual(
    questions[0]?.options.map((option) => option.key),
    ["A", "B"],
  );
  assert.equal(questions[0]?.stem.includes("问1"), false);
  assert.equal(questions[0]?.trailing.length, 1);
  assert.equal(questions[1]?.label, "2020.国考");
  assert.equal(questions[1]?.kind, "exam");
});

test("parseQuestions：跨页续行与同题多行选项", () => {
  const lines: FlatLine[] = [
    line(3, "【2019.江苏】某个条件（1）如果建公路，则不能建污水厂；", 700),
    line(4, "（2）如果建污水处理厂，则不能建垃圾焚烧厂。", 90),
    line(4, "由此可以推出：", 110),
    line(4, "A.建公路。", 130),
    line(4, "B.不建污水厂。", 150),
  ];
  const questions = parseQuestions(lines);
  assert.equal(questions.length, 1);
  assert.equal(questions[0]?.startPage, 3);
  assert.equal(questions[0]?.endPage, 4);
  assert.equal(questions[0]?.stem.includes("垃圾焚烧厂"), true);
  assert.equal(questions[0]?.options.length, 2);
});

test("matchHighlights：荧光笔压中哪个选项（p40 真实坐标）", () => {
  const questions = parseQuestions([
    line(40, "【问1】如果白茶装在3号盒，则黑茶装在哪个盒子中？", 160, 12, 141),
    line(40, "A.1号。", 184, 12, 141),
    line(40, "B.2号。", 184, 12, 246),
    line(40, "C.4号。", 207, 12, 141),
    line(40, "D.5号。", 207, 12, 246),
    line(40, "E.以上均不对。", 230, 12, 141),
    line(40, "【问2】如果绿茶装在2号盒，则黑茶装在哪个盒子中？", 320, 12, 141),
    line(40, "A.1号。", 347, 12, 141),
    line(40, "B.2号。", 371, 12, 141),
    line(40, "C.4号。", 394, 12, 141),
    line(40, "D.5号。", 418, 12, 141),
    line(40, "E.以上均不对。", 441, 12, 141),
  ]);
  const pages: ExtractedPage[] = [
    page(40, 12, {
      highlights: [
        { bbox: [145, 193.77, 191, 193.77], color: "#e34040", width: 17.41 },
        { bbox: [145, 449.15, 464, 449.86], color: "#e34040", width: 17.41 },
      ],
    }),
  ];
  const matched = matchHighlights(questions, pages);
  assert.deepEqual(matched[0]?.candidates, ["A"]);
  assert.deepEqual(matched[1]?.candidates, ["E"]);
  // 第二题的坐标不在 p40 的笔迹上，不会误命中
  assert.equal(matched[1]?.marks[0]?.colors[0], "#e34040");
});

test("matchHighlights：不同页的笔迹不会串题", () => {
  const questions = parseQuestions([
    line(10, "【例题】甲", 100),
    line(10, "A.一。", 120),
    line(10, "B.二。", 140),
  ]);
  const pages: ExtractedPage[] = [
    page(10, 10, { highlights: [] }),
    page(11, 11, {
      highlights: [
        { bbox: [60, 120, 90, 120], color: "#e34040", width: 17 },
      ],
    }),
  ];
  const matched = matchHighlights(questions, pages);
  assert.deepEqual(matched[0]?.candidates, []);
});

test("detectHeadings：章 / 小节标题按字号识别", () => {
  const pages: ExtractedPage[] = [
    page(1, 1, {
      lines: [
        {
          kind: "printed",
          text: "第二章：代入事实真进行推理",
          bbox: [57, 415, 400, 437],
          size: 18,
          font: "SimSun",
          color: "#0070c0",
        },
        {
          kind: "printed",
          text: "2.1 代入事实真进行推理",
          bbox: [57, 599, 400, 621],
          size: 16,
          font: "SimSun",
          color: "#0070c0",
        },
        {
          kind: "printed",
          text: "普通正文提到 2.1 不算标题",
          bbox: [57, 640, 400, 656],
          size: 12,
          font: "SimSun",
          color: "#000000",
        },
      ],
    }),
  ];
  const headings = detectHeadings(pages);
  assert.equal(headings.length, 2);
  assert.equal(headings[0]?.kind, "chapter");
  assert.equal(headings[0]?.chapter, 2);
  assert.equal(headings[1]?.kind, "section");
  assert.equal(headings[1]?.section, "2.1");
});

test("buildPageMeta：页码重排判定新分册", () => {
  const pages = [
    page(1, 28),
    page(2, 1),
    page(3, 2),
    page(4, 1),
    page(5, 2),
  ];
  const meta = buildPageMeta(pages, []);
  assert.deepEqual(
    meta.map((entry) => entry.part),
    [1, 2, 2, 3, 3],
  );
});

test("buildChapterRanges：章节范围与题数", () => {
  const pages = [page(1, 1), page(2, 2), page(3, 1), page(4, 2)];
  const headings = [
    {
      pdfPage: 1,
      y: 400,
      size: 18,
      text: "第二章：代入事实真进行推理",
      kind: "chapter" as const,
      chapter: 2,
      section: null,
    },
    {
      pdfPage: 3,
      y: 400,
      size: 18,
      text: "第三章：判断逻辑真假",
      kind: "chapter" as const,
      chapter: 3,
      section: null,
    },
  ];
  const questions = parseQuestions([
    line(1, "【例题1】甲", 100),
    line(1, "A.一。", 120),
    line(1, "B.二。", 140),
    line(2, "【2019.北京】乙", 100),
    line(2, "A.一。", 120),
    line(2, "B.二。", 140),
    line(3, "【2020.上海】丙", 100),
    line(3, "A.一。", 120),
    line(3, "B.二。", 140),
  ]);
  const ranges = buildChapterRanges(pages, questions, headings);
  assert.equal(ranges.length, 2);
  assert.equal(ranges[0]?.startPage, 1);
  assert.equal(ranges[0]?.endPage, 2);
  assert.equal(ranges[0]?.questionCount, 2);
  assert.equal(ranges[1]?.startPage, 3);
  assert.equal(ranges[1]?.endPage, 4);
  assert.equal(ranges[1]?.questionCount, 1);
});

test("flattenPrintedLines：过滤页脚页码与笔记栏标签", () => {
  const pages: ExtractedPage[] = [
    page(1, 7, {
      lines: [
        {
          kind: "printed",
          text: "笔记：",
          bbox: [40, 96, 80, 112],
          size: 12,
          font: "MicrosoftYaHei-Bold",
          color: "#000000",
        },
        {
          kind: "printed",
          text: "正文第一行",
          bbox: [140, 90, 400, 106],
          size: 12,
          font: "SimSun",
          color: "#000000",
        },
        {
          kind: "printed",
          text: "7",
          bbox: [330, 760, 340, 772],
          size: 9,
          font: "TimesNewRomanPSMT",
          color: "#000000",
        },
        {
          kind: "hand",
          text: "手写批注",
          bbox: [150, 100, 300, 120],
          size: 13.2,
          font: "WeiDLMSYBW",
          color: "#3094ff",
        },
      ],
    }),
  ];
  const flat = flattenPrintedLines(pages);
  assert.deepEqual(
    flat.map((entry) => entry.text),
    ["正文第一行"],
  );
});
