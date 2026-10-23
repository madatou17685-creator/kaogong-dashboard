import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPageMeta,
  chapterForPage,
  countByChapter,
  detectHeadings,
  flattenPrintedLines,
  isRedHighlight,
  matchHighlights,
  parseQuestions,
  questionLabels,
  splitOptionLine,
  type ExtractedPage,
  type FlatLine,
} from "./lunzheng-inventory.ts";

function line(
  pdfPage: number,
  text: string,
  y: number,
  size = 12,
  x = 60,
  color = "#000000",
): FlatLine {
  return {
    pdfPage,
    text,
    bbox: [x, y, x + text.length * 12, y + 16],
    size,
    color,
    y,
    x,
  };
}

function page(
  pdfPage: number,
  printedPage: number | null,
  extras: Partial<ExtractedPage> = {},
): ExtractedPage {
  return {
    pdfPage,
    widthPt: 596,
    heightPt: 843,
    printedPage,
    printedPageRaw: printedPage === null ? null : String(printedPage),
    text: "",
    hasText: true,
    imageOnly: false,
    imageCount: 0,
    lines: [],
    strokes: [],
    ...extras,
  };
}

test("splitOptionLine：A .（字母与点之间有空格）也要识别", () => {
  const pieces = splitOptionLine(
    "A .因出发地或目的地不同等原因，单身车主找人合乘不易。 B.设置HOV 后，容易加剧交通拥堵。",
    [57, 296, 530, 312],
  );
  assert.deepEqual(
    pieces.map((piece) => piece.key),
    ["A", "B"],
  );
  assert.equal(pieces[0]?.text, "A .因出发地或目的地不同等原因，单身车主找人合乘不易。");
});

test("splitOptionLine：并排选项与正文引用", () => {
  assert.deepEqual(
    splitOptionLine("A.只有Ⅰ。      B.只有Ⅱ。     C.只有Ⅲ。", [
      57, 184, 300, 200,
    ]).map((piece) => piece.key),
    ["A", "B", "C"],
  );
  assert.deepEqual(splitOptionLine("根据 A 与 B 的关系", [0, 0, 10, 10]), []);
  assert.deepEqual(
    splitOptionLine("我们可以用 A. 与 B. 表示两个命题", [0, 0, 10, 10]),
    [],
  );
});

test("questionLabels：20xx / 例题 / 1999 / 双标签；排除例题讲解", () => {
  assert.deepEqual(questionLabels("【2021.四川】甲醛…"), ["2021.四川"]);
  assert.deepEqual(questionLabels("【例题】甲"), ["例题"]);
  assert.deepEqual(questionLabels("【1999.10.17】甲"), ["1999.10.17"]);
  assert.deepEqual(questionLabels("【2016.省联考】【2016.浙江】酒精…"), [
    "2016.省联考",
    "2016.浙江",
  ]);
  assert.equal(questionLabels("【例题讲解】"), null);
  assert.equal(questionLabels("【总结】二句式"), null);
});

test("parseQuestions：20xx / pre2000 / 答案汇总分开标记", () => {
  const questions = parseQuestions([
    line(5, "【2020.江苏】人类学家测量了头骨…", 108),
    line(5, "A.甲。", 249),
    line(5, "B.乙。", 272),
    line(5, "C.丙。", 295),
    line(5, "D.丁。", 319),
    line(5, "【2021.新疆】“疟原虫感染可以治疗癌症”", 389),
    line(5, "D.疟原虫入侵人体…", 412),
    line(32, "【1999.10.17】为了估计当前人们管理基本知识…", 483),
    line(32, "A.甲。", 623),
    line(32, "B.乙。", 646),
    line(32, "C.丙。", 670),
    line(32, "D.丁。", 693),
    line(32, "E.戊。", 717),
  ]);
  assert.equal(questions.length, 3);
  assert.equal(questions[0]?.kind, "exam");
  assert.equal(questions[0]?.answerSummary, false);
  assert.equal(questions[0]?.options.length, 4);
  assert.equal(questions[1]?.kind, "summary");
  assert.equal(questions[1]?.answerSummary, true);
  assert.equal(questions[1]?.options.length, 1);
  assert.equal(questions[2]?.pre2000, true);
  assert.equal(questions[2]?.options.length, 5);
});

test("parseQuestions：双标签只算一题，labels 保留两个", () => {
  const questions = parseQuestions([
    line(55, "【2016.省联考】【2016.浙江】酒精本身没有明显的致癌能力。", 724),
    line(56, "以下哪项如果为真，最能支持上述结论？", 90),
    line(56, "A.甲。", 110),
    line(56, "B.乙。", 130),
    line(56, "C.丙。", 150),
    line(56, "D.丁。", 170),
  ]);
  assert.equal(questions.length, 1);
  assert.deepEqual(questions[0]?.labels, ["2016.省联考", "2016.浙江"]);
  assert.equal(questions[0]?.optionAnomaly, false);
});

test("parseQuestions：跨页续行与选项折行", () => {
  const questions = parseQuestions([
    line(49, "【2017.国考】人体的大脑与血液之间有一道血脑屏障…", 638),
    line(49, "以下哪项如果为真，最能削弱上述结论?", 732),
    line(50, "A.皮肤温度上升，人们会更兴奋…", 90),
    line(50, "B.喝牛奶摄入的蛋白质会启动消化系统，加重胃食管反流，影响睡眠。", 110),
  ]);
  assert.equal(questions.length, 1);
  assert.equal(questions[0]?.startPage, 49);
  assert.equal(questions[0]?.endPage, 50);
  assert.equal(questions[0]?.options.length, 2);
});

test("matchHighlights：红色白名单、单选项、宽度、跨选项都按规则", () => {
  const questions = parseQuestions([
    line(15, "【2024.省联考】海水变绿…", 502),
    line(15, "A.变绿海域…", 643),
    line(15, "B.如果海洋持续变暖…", 666),
    line(15, "C.气候变暖会加速浮游植物生长。", 690),
    line(15, "D.模拟海洋生态系统…", 713),
  ]);
  const pages: ExtractedPage[] = [
    page(15, 15, {
      strokes: [
        { bbox: [64, 699.3, 344, 699.3], color: "#ff7474", width: 18.75 },
        { bbox: [64, 676, 344, 676], color: "#be9aff", width: 17.08 },
        { bbox: [64, 650, 344, 650], color: "#ff7474", width: 2 },
        { bbox: [64, 655, 344, 655], color: "#ff7474", width: 40 },
      ],
    }),
  ];
  const matched = matchHighlights(questions, pages);
  assert.deepEqual(matched[0]?.candidates, ["C"]);
  assert.deepEqual(matched[0]?.marks, [{ key: "C", colors: ["#ff7474"] }]);
});

test("matchHighlights：折行选项的两个 bbox 都算同一 key", () => {
  const questions = parseQuestions([
    line(16, "【2022.省联考】绿地与孤独…", 85),
    line(16, "A.越来越多的证据…", 202),
    line(16, "B.城市重新造林…", 225),
    line(16, "C.以前没有定期接触自然的人…", 249),
    line(16, "就有希望缓解孤独感。", 272),
    line(16, "D.绿地面积大小…", 295),
  ]);
  const pages: ExtractedPage[] = [
    page(16, 16, {
      strokes: [
        { bbox: [145, 260, 530, 260], color: "#ff7474", width: 18.75 },
      ],
    }),
  ];
  const matched = matchHighlights(questions, pages);
  assert.deepEqual(matched[0]?.candidates, ["C"]);
});

test("matchHighlights：无红笔与不同页不串题", () => {
  const questions = parseQuestions([
    line(19, "【2025.广东】体育课…", 178),
    line(19, "A.体育课是增强学生体魄的必要途径。", 272),
    line(19, "B.所有学生都能通过体育课强健体魄。", 295),
  ]);
  const pages: ExtractedPage[] = [
    page(19, 19, { strokes: [] }),
    page(18, 18, {
      strokes: [{ bbox: [60, 280, 300, 280], color: "#ff7474", width: 18 }],
    }),
  ];
  const matched = matchHighlights(questions, pages);
  assert.deepEqual(matched[0]?.candidates, []);
});

test("isRedHighlight：白名单 + 宽度阈值", () => {
  assert.equal(
    isRedHighlight({ bbox: [0, 0, 1, 1], color: "#e34040", width: 17 }),
    true,
  );
  assert.equal(
    isRedHighlight({ bbox: [0, 0, 1, 1], color: "#ff7575", width: 17 }),
    false,
  );
  assert.equal(
    isRedHighlight({ bbox: [0, 0, 1, 1], color: "#e34040", width: 4 }),
    false,
  );
});

test("chapterForPage：任务书 §1.4 的章节边界", () => {
  assert.equal(chapterForPage(1)?.chapter, 0);
  assert.equal(chapterForPage(9)?.chapter, 0);
  assert.equal(chapterForPage(10)?.chapter, 1);
  assert.equal(chapterForPage(38)?.chapter, 2);
  assert.equal(chapterForPage(39)?.chapter, 3);
  assert.equal(chapterForPage(132)?.chapter, 3);
  assert.equal(chapterForPage(143)?.chapter, 4);
  assert.equal(chapterForPage(165)?.chapter, 5);
  assert.equal(chapterForPage(166)?.chapter, 6);
  assert.equal(chapterForPage(182)?.chapter, 7);
  assert.equal(chapterForPage(183)?.chapter, 8);
  assert.equal(chapterForPage(192)?.chapter, 9);
  assert.equal(chapterForPage(193)?.chapter, 10);
  assert.equal(chapterForPage(200)?.chapter, 10);
  assert.equal(chapterForPage(201), null);
});

test("detectHeadings / buildPageMeta：节标题与加更 / 例题讲解", () => {
  const pages: ExtractedPage[] = [
    page(1, 1, {
      lines: [
        {
          kind: "printed",
          text: "1.1 公考逻辑与管综联考逻辑",
          bbox: [56, 152, 400, 174],
          size: 16,
          font: "TimesNewRomanPS-BoldMT",
          color: "#0070c0",
        },
      ],
    }),
    page(10, 10, {
      lines: [
        {
          kind: "printed",
          text: "2.1 第一章：论证推理解题方法概论",
          bbox: [141, 433, 500, 455],
          size: 16,
          font: "TimesNewRomanPS-BoldMT",
          color: "#0070c0",
        },
        {
          kind: "printed",
          text: "2.1.1 论证推理题目的分值及战略意义",
          bbox: [141, 470, 500, 492],
          size: 14,
          font: "TimesNewRomanPS-BoldMT",
          color: "#0070c0",
        },
      ],
    }),
    page(48, 48, {
      lines: [
        {
          kind: "printed",
          text: "【加更】高频问题解答",
          bbox: [142, 100, 400, 122],
          size: 16,
          font: "SimSun",
          color: "#0070c0",
        },
      ],
    }),
    page(49, 49, {
      lines: [
        {
          kind: "printed",
          text: "【例题讲解】",
          bbox: [142, 610, 300, 630],
          size: 14,
          font: "SimSun",
          color: "#0070c0",
        },
      ],
    }),
    page(52, 52, {
      lines: [
        {
          kind: "printed",
          text: "2.3 第三章：由因推果",
          bbox: [56, 372, 400, 394],
          size: 16,
          font: "SimSun",
          color: "#0070c0",
        },
        {
          kind: "printed",
          text: "2.3.1 建立联系",
          bbox: [56, 418, 400, 440],
          size: 14,
          font: "SimSun",
          color: "#0070c0",
        },
      ],
    }),
  ];
  const headings = detectHeadings(pages);
  assert.equal(headings.length, 7);
  const meta = buildPageMeta(pages, headings);
  assert.equal(meta[0]?.section, "1.1");
  assert.equal(meta[1]?.section, "2.1");
  assert.equal(meta[2]?.section, "加更");
  assert.equal(meta[3]?.section, "例题讲解");
  assert.equal(meta[4]?.section, "2.3");
});

test("countByChapter：20xx / pre2000 / answerSummary 分开统计", () => {
  const questions = parseQuestions([
    line(2, "【2021.四川】导学题…", 100),
    line(2, "A.甲。", 120),
    line(2, "B.乙。", 140),
    line(2, "C.丙。", 160),
    line(2, "D.丁。", 180),
    line(5, "【2021.新疆】答案汇总", 389),
    line(5, "D.疟原虫…", 412),
    line(12, "【2020.江苏】无选项讲解题…", 100),
    line(15, "【2024.省联考】二句式题…", 100),
    line(15, "A.甲。", 120),
    line(15, "B.乙。", 140),
    line(15, "C.丙。", 160),
    line(15, "D.丁。", 180),
    line(32, "【1999.10.17】pre2000…", 483),
    line(32, "A.甲。", 623),
    line(32, "B.乙。", 646),
    line(32, "C.丙。", 670),
    line(32, "D.丁。", 693),
    line(32, "E.戊。", 717),
  ]);
  const rows = countByChapter(questions);
  const ch0 = rows.find((row) => row.chapter === 0);
  const ch1 = rows.find((row) => row.chapter === 1);
  const ch2 = rows.find((row) => row.chapter === 2);
  assert.deepEqual(ch0, {
    chapter: 0,
    title: "导学",
    complete: 1,
    withOptions: 1,
    noOptions: 0,
    summaries: 1,
    pre2000: 0,
    candidates: 0,
    noRed: 1,
  });
  assert.equal(ch1?.noOptions, 1);
  assert.equal(ch2?.complete, 1);
  assert.equal(ch2?.pre2000, 1);
  assert.equal(ch2?.withOptions, 1);
});

test("flattenPrintedLines：过滤页脚、笔记栏与手写层", () => {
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
