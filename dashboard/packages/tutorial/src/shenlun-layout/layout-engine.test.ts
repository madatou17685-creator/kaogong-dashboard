/**
 * 移植自 Murphy3569/shenlun-answer-sheet @ 08c3a63
 * src/layout/layoutEngine.test.ts（TEST 1–14、复合标点、容量与溢出、视觉结构）。
 * 本地改用 node:test + ./expect.ts；标题/缩进与 React 相关用例未移植（见 README）。
 *
 * 另新增分页用例：上游只在 React 应用里覆盖 Panel/Page，这里直接测纯函数。
 */
import { describe, it } from "node:test";
import {
  cellText,
  firstUsedColumn,
  rowContent,
  rowCount,
  rowText,
  rowTokens,
  run,
  tokenTexts,
  usedColumns,
} from "./testUtils.ts";
import { createDefaultProfile, withProfile } from "./profile.ts";
import { buildWideSqueezeRules } from "./punctuationRules.ts";
import { layoutBlock, paginateBlocks } from "./layoutEngine.ts";
import { expect } from "./expect.ts";

const FILLER = "字".repeat(19);
const FULL = "字".repeat(20);

describe("TEST 1 汉字：一个汉字一格", () => {
  it("“你好” 占 2 个汉字格", () => {
    const result = run("你好");
    expect(rowContent(result, 0)).toEqual(["你", "好"]);
    expect(usedColumns(result, 0)).toBe(2);
    expect(result.occupiedCellCount).toBe(2);
    expect(result.logicalCharCount).toBe(2);
  });
});

describe("TEST 2 汉字 + 标点：正确分格", () => {
  it("“你好，世界。” 六个格，标点各占一格", () => {
    const result = run("你好，世界。");
    expect(rowContent(result, 0)).toEqual(["你", "好", "，", "世", "界", "。"]);
    expect(usedColumns(result, 0)).toBe(6);
  });
});

describe("TEST 3 / 4 / 5 阿拉伯数字：两个数字一格", () => {
  it("2026 → [20][26]", () => {
    const result = run("2026");
    expect(rowContent(result, 0)).toEqual(["20", "26"]);
    expect(usedColumns(result, 0)).toBe(2);
  });

  it("2011 → [20][11]", () => {
    expect(rowContent(run("2011"), 0)).toEqual(["20", "11"]);
  });

  it("10000 → [10][00][0]（奇数长度末位独占一格）", () => {
    const result = run("10000");
    expect(rowContent(result, 0)).toEqual(["10", "00", "0"]);
    expect(usedColumns(result, 0)).toBe(3);
  });

  it("数字与汉字相邻不改变配对：2026年 → [20][26][年]", () => {
    expect(rowContent(run("2026年"), 0)).toEqual(["20", "26", "年"]);
  });

  it("数字是原子 Token：断行时不被中文字符打断", () => {
    const result = run(FILLER + "2026");
    expect(usedColumns(result, 0)).toBe(19);
    expect(rowContent(result, 1)).toEqual(["20", "26"]);
    expect(result.tokens.find((token) => token.type === "NUMBER")?.unbreakable).toBe(
      true,
    );
  });

  it("百分号跟随数字：5% 占 1 格，50% 占 2 格", () => {
    expect(rowContent(run("增长5%"), 0)).toEqual(["增", "长", "5%"]);
    expect(rowContent(run("增长50%"), 0)).toEqual(["增", "长", "50", "%"]);
  });
});

describe("TEST 6 破折号 —— 占 2 格且不可拆行", () => {
  it("正常位置占 2 格", () => {
    const result = run("发展——进步");
    expect(rowContent(result, 0)).toEqual(["发", "展", "—", "—", "进", "步"]);
    expect(usedColumns(result, 0)).toBe(6);
    expect(rowTokens(result, 0)).toContain("——");
  });

  it("行末只剩 1 格时压进 1 格，不拆行", () => {
    const result = run(FILLER + "——");
    expect(rowText(result, 0).endsWith("——#")).toBe(true);
    expect(usedColumns(result, 0)).toBe(20);
    expect(rowContent(result, 1)).toEqual([]);
  });

  it("逻辑文本里破折号仍然是两个字符", () => {
    const result = run(FILLER + "——");
    const dash = result.tokens.find((token) => token.type === "DASH");
    expect(dash?.rawText).toBe("——");
    expect(dash?.cellWidth).toBe(2);
    expect(dash?.unbreakable).toBe(true);
  });
});

describe("TEST 7 省略号 …… 占 2 格且不可拆行", () => {
  it("正常位置占 2 格", () => {
    const result = run("等等……");
    expect(rowContent(result, 0)).toEqual(["等", "等", "…", "…"]);
    expect(usedColumns(result, 0)).toBe(4);
    expect(rowTokens(result, 0)).toContain("……");
  });

  it("行末只剩 1 格时压进 1 格，不拆行", () => {
    const result = run(FILLER + "……");
    expect(rowText(result, 0).endsWith("……#")).toBe(true);
    expect(rowContent(result, 1)).toEqual([]);
  });

  it("单字符 … 只占 1 格", () => {
    expect(rowContent(run("嗯…"), 0)).toEqual(["嗯", "…"]);
  });
});

describe("TEST 8 问号叹号叠用按 GB/T 15834-2011 处理", () => {
  it("？！ 占 1 格", () => {
    const result = run("什么？！");
    expect(rowContent(result, 0)).toEqual(["什", "么", "？！"]);
    expect(usedColumns(result, 0)).toBe(3);
  });

  it("？？ 占 1 格", () => {
    expect(rowContent(run("什么？？"), 0)).toEqual(["什", "么", "？？"]);
  });

  it("！！！ 占 2 格（国标明文，不外推为 1.5 格）", () => {
    const result = run("好！！！");
    expect(rowTokens(result, 0)).toEqual(["好", "！！！"]);
    expect(usedColumns(result, 0)).toBe(3);
  });

  it("四个问号 = ？？？ + ？", () => {
    const result = run("什么？？？？");
    expect(rowTokens(result, 0)).toEqual(["什", "么", "？？？", "？"]);
    expect(usedColumns(result, 0)).toBe(5);
  });
});

describe("TEST 9 行末恰好写满时遇到句末点号：挤占而非换行", () => {
  it("一整行 + 。 → 句号与前字共格", () => {
    const result = run(FULL + "。");
    expect(usedColumns(result, 0)).toBe(20);
    expect(rowText(result, 0).endsWith("字+。~")).toBe(true);
    expect(firstUsedColumn(result, 1)).toBe(-1);
  });

  it("挤占后逻辑文本完全不受影响", () => {
    const text = FULL + "。";
    const result = run(text);
    expect(result.text).toBe(text);
    expect(result.logicalCharCount).toBe(21);
    expect(result.occupiedCellCount).toBe(20);
  });

  it("逗号、顿号、分号、冒号、问号、叹号、闭引号都适用", () => {
    for (const punct of ["，", "、", "；", "：", "？", "！", "”", "）", "》"]) {
      const result = run(FULL + punct);
      expect(usedColumns(result, 0), `标点 ${punct} 应挤占同一格`).toBe(20);
      expect(rowContent(result, 1)).toEqual([]);
    }
  });

  it("记录 line-end-squeeze 规则事件", () => {
    const result = run(FULL + "。");
    expect(result.rules.some((event) => event.type === "line-end-squeeze")).toBe(
      true,
    );
  });
});

describe("TEST 10 开引号不能落在行尾", () => {
  it("第 19 字后遇到 “ → 开引号移到下一行行首", () => {
    const result = run(FILLER + "“你好”");
    expect(usedColumns(result, 0)).toBe(19);
    expect(firstUsedColumn(result, 1)).toBe(0);
    expect(cellText(result, 1, 0)).toBe("“");
  });

  it("记录 open-punct-moved-from-line-end 规则事件", () => {
    const result = run(FILLER + "“你好”");
    expect(
      result.rules.some((event) => event.type === "open-punct-moved-from-line-end"),
    ).toBe(true);
  });

  it("（ 《 【 同样不能落在行尾", () => {
    for (const punct of ["（", "《", "【"]) {
      const result = run(FILLER + punct + "内容");
      expect(usedColumns(result, 0), `开符号 ${punct} 不应留在行尾`).toBe(19);
      expect(cellText(result, 1, 0)).toBe(punct);
    }
  });
});

describe("TEST 11 闭引号不能单独出现在行首", () => {
  it("一整行后遇到 ” → 挤进最后一格", () => {
    const result = run(FULL + "”");
    expect(usedColumns(result, 0)).toBe(20);
    expect(rowText(result, 0).endsWith("字+”~")).toBe(true);
    expect(firstUsedColumn(result, 1)).toBe(-1);
  });

  it("句号 + 闭引号 作为复合标点整体挤占", () => {
    const result = run(FILLER + "。”");
    expect(usedColumns(result, 0)).toBe(20);
  });
});

describe("TEST 12 空格：一个空格一个空白格，绝不合并", () => {
  it("两个空格 = 两个空白格", () => {
    const result = run("  第一段");
    expect(usedColumns(result, 0)).toBe(5);
    const cells = result.rows[0]?.cells.slice(0, 5) ?? [];
    expect(cells[0]?.empty).toBe(false);
    expect(cells[1]?.empty).toBe(false);
    expect(cells[0]?.occupants).toHaveLength(1);
    expect(cells[1]?.occupants).toHaveLength(1);
    expect(result.tokens.filter((token) => token.type === "SPACE")).toHaveLength(2);
  });

  it("四个空格 = 四个空白格", () => {
    const result = run("    内容");
    expect(usedColumns(result, 0)).toBe(6);
    expect(result.tokens.filter((token) => token.type === "SPACE")).toHaveLength(4);
  });

  it("中英文之间的空格也占格：GDP 增长", () => {
    const result = run("GDP 增长");
    expect(usedColumns(result, 0)).toBe(5);
    expect(result.tokens.filter((token) => token.type === "SPACE")).toHaveLength(1);
  });
});

describe("TEST 13 真实 Enter 产生真实换行", () => {
  it("一段换行 → 两行", () => {
    const result = run("第一段\n第二段");
    expect(rowCount(result)).toBe(2);
    expect(rowContent(result, 0)).toEqual(["第", "一", "段"]);
    expect(rowContent(result, 1)).toEqual(["第", "二", "段"]);
  });

  it("连续两个 Enter 产生一整行空白答题区", () => {
    const result = run("第一段\n\n第二段");
    expect(rowCount(result)).toBe(3);
    expect(rowContent(result, 1)).toEqual([]);
    expect(firstUsedColumn(result, 1)).toBe(-1);
  });

  it("行尾的 Enter 留下一行空行供光标落点", () => {
    const result = run("内容\n");
    expect(rowCount(result)).toBe(2);
    expect(rowContent(result, 1)).toEqual([]);
  });

  it("换行不计入逻辑字数", () => {
    expect(run("第一段\n第二段").logicalCharCount).toBe(6);
  });
});

describe("TEST 14 自动换行不改变原始文本", () => {
  it("一长串无 Enter 的文字自动折行，文本保持原样", () => {
    const text = "字".repeat(45);
    const result = run(text);
    expect(rowCount(result)).toBe(3);
    expect(result.text).toBe(text);
    expect(result.text.includes("\n")).toBe(false);
    expect(usedColumns(result, 2)).toBe(5);
  });

  it("自动换行与用户换行互不干扰", () => {
    const text = "字".repeat(25) + "\n" + "字".repeat(3);
    const result = run(text);
    expect(rowCount(result)).toBe(3);
    expect(result.text).toBe(text);
  });
});

describe("复合标点组合", () => {
  it("：“ 共占一格", () => {
    const result = run("他说：“好”");
    expect(rowTokens(result, 0)).toEqual(["他", "说", "：“", "好", "”"]);
    expect(usedColumns(result, 0)).toBe(5);
  });

  it("。” 共占一格", () => {
    const result = run("好。”");
    expect(usedColumns(result, 0)).toBe(2);
    expect(rowTokens(result, 0)).toEqual(["好", "。”"]);
  });

  it("”。 （闭符号 + 点号）共占一格", () => {
    const result = run("“好”。");
    expect(usedColumns(result, 0)).toBe(3);
    expect(rowTokens(result, 0)).toEqual(["“", "好", "”。"]);
  });

  it("开符号 + 闭符号绝不压缩：“” 占 2 格", () => {
    const result = run("“”");
    expect(usedColumns(result, 0)).toBe(2);
    expect(rowContent(result, 0)).toEqual(["“", "”"]);
  });

  it("点号 + 点号 不压缩：。， 占 2 格", () => {
    expect(usedColumns(run("。，"), 0)).toBe(2);
  });

  it("复合标点在逻辑文本里仍是两个字符", () => {
    const result = run("他说：“好”");
    const compound = result.tokens.find(
      (token) => token.type === "COMPOUND_PUNCT",
    );
    expect(compound?.rawText).toBe("：“");
    expect(compound?.cellWidth).toBe(1);
  });

  it("省略号 + 闭引号默认不压缩（……” 占 3 格）", () => {
    const result = run("他说：“走吧……”");
    expect(usedColumns(result, 0)).toBe(8);
    expect(rowTokens(result, 0)).toEqual([
      "他",
      "说",
      "：“",
      "走",
      "吧",
      "……",
      "”",
    ]);
  });

  it("开启宽松变体后 ……” 压成 2 格", () => {
    const base = createDefaultProfile();
    const profile = withProfile(base, {
      compoundRules: { ...base.compoundRules, ...buildWideSqueezeRules() },
    });
    const result = run("走吧……”", { profile });
    expect(usedColumns(result, 0)).toBe(4);
  });

  it("综合：他说：“我们要加快建设……” 的完整排布", () => {
    const result = run("他说：“我们要加快建设……”");
    expect(rowTokens(result, 0)).toEqual([
      "他",
      "说",
      "：“",
      "我",
      "们",
      "要",
      "加",
      "快",
      "建",
      "设",
      "……",
      "”",
    ]);
    expect(usedColumns(result, 0)).toBe(13);
    expect(tokenTexts(result)).toEqual([
      "他",
      "说",
      "：“",
      "我",
      "们",
      "要",
      "加",
      "快",
      "建",
      "设",
      "……",
      "”",
    ]);
  });
});

describe("容量与溢出", () => {
  it("150 字容量 → 8 行（20 格/行）", () => {
    const result = run("", { capacity: 150 });
    expect(result.capacityRows).toBe(8);
    expect(rowCount(result)).toBe(8);
  });

  it("超出容量不截断文本，只做溢出标记", () => {
    const text = "字".repeat(45);
    const result = run(text, { capacity: 40 });
    expect(result.overflow).toBe(true);
    expect(result.text).toBe(text);
    expect(result.rows[2]?.overflow).toBe(true);
    expect(result.rows[1]?.overflow).toBe(false);
    expect(result.overflowCells).toBe(5);
  });

  it("溢出格数按实际占用格计算，不按字符数", () => {
    const result = run("1".repeat(30), { capacity: 10 });
    expect(result.occupiedCellCount).toBe(15);
    expect(result.overflowCells).toBe(5);
    expect(result.rows[0]?.cells[9]?.overflow).toBe(false);
    expect(result.rows[0]?.cells[10]?.overflow).toBe(true);
    expect(result.rows[0]?.cells[10]?.empty).toBe(false);
  });
});

describe("视觉结构", () => {
  it("每行永远是 columns 个格（含空白补齐格）", () => {
    const result = run("你好", { capacity: 60 });
    for (const row of result.rows) {
      expect(row.cells).toHaveLength(20);
    }
  });

  it("空白补齐行不影响占格统计", () => {
    const result = run("你好", { capacity: 60 });
    expect(result.occupiedCellCount).toBe(2);
    expect(rowCount(result)).toBe(3);
  });

  it("挤占格同时保留主字与标点两个占位者（逻辑 Token 不被吞掉）", () => {
    const result = run(FULL + "。");
    const lastCell = result.rows[0]?.cells[19];
    expect(lastCell?.occupants).toHaveLength(2);
    expect(lastCell?.occupants[0]?.render).toBe("normal");
    expect(lastCell?.occupants[1]?.render).toBe("squeezed");
    expect(result.tokens.some((token) => token.rawText === "。")).toBe(true);
  });
});

describe("分页：Row → Panel → Page", () => {
  // 分页只关心行数；关掉段首缩进，避免缩进占位影响行数计算。
  const profile = withProfile(createDefaultProfile(), {
    autoIndentFirstLine: false,
  });

  it("单块 50 行 → 24/24/2 三个面板，第 2、3 个标为续页", () => {
    const block = layoutBlock(
      { blockId: "b1", blockTitle: "第 1 题", text: "字".repeat(1000), capacity: 0 },
      profile,
    );
    const { pages, panels } = paginateBlocks([block], profile);
    expect(block.rows.length).toBe(50);
    expect(panels.map((panel) => panel.rows.length)).toEqual([24, 24, 2]);
    expect(panels.map((panel) => panel.isContinuation)).toEqual([false, true, true]);
    expect(pages).toHaveLength(3);
    expect(pages[0]?.kind).toBe("first");
    expect(pages[1]?.kind).toBe("continuation");
  });

  it("两个块不共用面板；panelsPerPage=2 时同页左右排布", () => {
    const first = layoutBlock(
      { blockId: "a", blockTitle: "A", text: "字".repeat(20), capacity: 0 },
      profile,
    );
    const second = layoutBlock(
      { blockId: "b", blockTitle: "B", text: "字".repeat(20), capacity: 0 },
      profile,
    );
    const { pages, panels } = paginateBlocks([first, second], profile, {
      panelsPerPage: 2,
    });
    expect(panels).toHaveLength(2);
    expect(panels[0]?.blockId).toBe("a");
    expect(panels[1]?.blockId).toBe("b");
    expect(panels.map((panel) => panel.slot)).toEqual([0, 1]);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.panels).toHaveLength(2);
  });

  it("rowsPerPanelForPage 可让首页更矮（留抬头）", () => {
    const block = layoutBlock(
      { blockId: "b1", blockTitle: "第 1 题", text: "字".repeat(1000), capacity: 0 },
      profile,
    );
    const { panels } = paginateBlocks([block], profile, {
      rowsPerPanelForPage: (pageIndex) => (pageIndex === 0 ? 10 : 24),
    });
    expect(panels.map((panel) => panel.rows.length)).toEqual([10, 24, 16]);
  });
});

describe("B4 考场 25 格段间空行收拢与小题顶格紧凑开关", () => {
  it("collapseBlankLines=true 时双回车 \\n\\n 与纯空白行不白占整行 25 格，且保持源文本 offset 精确", () => {
    const grid25 = withProfile(createDefaultProfile(), {
      columns: 25,
      autoIndentFirstLine: true,
      collapseBlankLines: true,
    });
    const singleNewline = "第一段内容。\n第二段内容。\n第三段内容。";
    const doubleNewline = "第一段内容。\n\n第二段内容。\n   \n\n第三段内容。";

    const rSingle = layoutBlock(
      { blockId: "s", blockTitle: "单换行", text: singleNewline, capacity: 100 },
      grid25,
    );
    const rDouble = layoutBlock(
      { blockId: "d", blockTitle: "双回车", text: doubleNewline, capacity: 100 },
      grid25,
    );

    expect(rDouble.physicalCellCount).toBe(rSingle.physicalCellCount);
    expect(rDouble.collapsedBlankLineCount).toBe(3);
    expect(rSingle.collapsedBlankLineCount).toBe(0);
    expect(rowContent(rDouble, 0)).toEqual(["第", "一", "段", "内", "容", "。"]);
    expect(rowContent(rDouble, 1)).toEqual(["第", "二", "段", "内", "容", "。"]);
    expect(rowContent(rDouble, 2)).toEqual(["第", "三", "段", "内", "容", "。"]);

    // 验证被收拢空行后的后续段落 sourceStart/sourceEnd 仍严格指向原文位置
    const thirdRowFirstChar = rDouble.rows[2]?.cells.find((c) => !c.empty);
    expect(thirdRowFirstChar?.display).toBe("第");
    expect(
      doubleNewline.slice(
        thirdRowFirstChar?.sourceStart ?? 0,
        thirdRowFirstChar?.sourceEnd ?? 0,
      ),
    ).toBe("第");
  });

  it("大作文 5 段习惯双回车分段时不会虚增 100 格", () => {
    const base25 = withProfile(createDefaultProfile(), {
      columns: 25,
      autoIndentFirstLine: true,
    });
    const collapsed25 = withProfile(base25, { collapseBlankLines: true });
    const essay = [
      "以实干兴邦破局。",
      "第一段阐释背景，凝聚发展共识。",
      "第二段深化改革，激发基层活力。",
      "第三段完善保障，兜牢民生底线。",
      "结尾回扣主题，书写时代新篇。",
    ].join("\n\n");

    const rawLayout = layoutBlock(
      { blockId: "raw", blockTitle: "raw", text: essay, capacity: 1000 },
      base25,
    );
    const collapsedLayout = layoutBlock(
      { blockId: "col", blockTitle: "col", text: essay, capacity: 1000 },
      collapsed25,
    );

    expect(collapsedLayout.collapsedBlankLineCount).toBe(4);
    expect(rawLayout.physicalCellCount - collapsedLayout.physicalCellCount).toBe(100);
  });

  it("autoIndentFirstLine=false（顶格紧凑）让小题 1. 2. 3. 条目作答不再因强制缩进撑爆 200 格", () => {
    // 构造 4 条每条约 46 字（共 ~188 字）的条目式小题参考稿
    const sampleSmallAnswer = [
      "1.完善顶层制度设计，出台专项扶持政策，明确部门权责分工，健全常态化考核激励机制。",
      "2.强化数字技术赋能，搭建跨部门数据共享平台，推动政务服务一网通办，提升审批效率。",
      "3.拓宽多元融资渠道，设立产业发展引导基金，降低小微企业信贷门槛，缓解资金周转压力。",
      "4.加强专业人才引育，深化产教融合定向培养，完善住房医疗配套保障，留住一线骨干力量。",
    ].join("\n");

    const indented25 = withProfile(createDefaultProfile(), {
      columns: 25,
      autoIndentFirstLine: true,
      collapseBlankLines: true,
    });
    const compact25 = withProfile(indented25, {
      autoIndentFirstLine: false,
    });

    const rIndented = layoutBlock(
      { blockId: "ind", blockTitle: "缩进", text: sampleSmallAnswer, capacity: 200 },
      indented25,
    );
    const rCompact = layoutBlock(
      { blockId: "cmp", blockTitle: "紧凑", text: sampleSmallAnswer, capacity: 200 },
      compact25,
    );

    expect(firstUsedColumn(rIndented, 0)).toBe(2);
    expect(firstUsedColumn(rCompact, 0)).toBe(0);
    expect(rCompact.physicalCellCount).toBeLessThan(rIndented.physicalCellCount);
    expect(rCompact.physicalCellCount).toBeLessThanOrEqual(200);
  });
});
