/**
 * 移植自 Murphy3569/shenlun-answer-sheet @ 08c3a63
 * src/layout/regressions.test.ts —— 本地改用 node:test + ./expect.ts。
 *
 * 只移植与方格排版有关的回归项；上游同文件里依赖 document/model 与
 * export/pdfFontCharset 的两个 describe 属于未移植模块，见 README 的差异清单。
 */
import { describe, it } from "node:test";
import { layoutBlock, run } from "./testUtils.ts";
import { LAYOUT_PRESETS, createDefaultProfile, withProfile } from "./profile.ts";
import { normalizeText } from "./tokenizer.ts";
import { expect } from "./expect.ts";

describe("复合标点被强制拆分", () => {
  it("拆开之后不能把第一个格的字形在第二个格重画一遍，也不能丢字", () => {
    const profile = withProfile(createDefaultProfile(), {
      columns: 1,
      autoIndentFirstLine: false,
    });
    const result = layoutBlock(
      { blockId: "x", blockTitle: "t", text: "？？？", capacity: 0 },
      profile,
    );

    const shown = result.rows
      .flatMap((row) => row.cells)
      .map((cell) => cell.display)
      .join("");
    expect(shown, `纸面上显示成了「${shown}」`).toBe("？？？");

    const covered = new Set<number>();
    for (const row of result.rows) {
      for (const cell of row.cells) {
        if (cell.empty) continue;
        for (let offset = cell.sourceStart; offset < cell.sourceEnd; offset += 1) {
          covered.add(offset);
        }
      }
    }
    expect([...covered].sort((a, b) => a - b)).toEqual([0, 1, 2]);
  });
});

describe("段落行区间", () => {
  it("最后一段的 endRow 要含住它的最后一行（单行段落不能是空区间）", () => {
    const single = run("你好");
    expect(single.rows.length).toBe(1);
    expect(single.paragraphs[0]?.endRow).toBe(1);

    const three = run("a\nb\nc");
    const last = three.paragraphs[three.paragraphs.length - 1];
    expect(last?.endRow).toBe(three.rows.length);
    expect(last?.endRow).toBeGreaterThan(last?.startRow ?? 0);
  });
});

describe("plain 预设", () => {
  it("「一个字符一格」就该数字和字母一个口径", () => {
    const profile = LAYOUT_PRESETS.plain?.build();
    if (!profile) throw new Error("缺少 plain 预设");
    const letters = layoutBlock(
      { blockId: "x", blockTitle: "t", text: "GDP", capacity: 0 },
      profile,
    );
    const digits = layoutBlock(
      { blockId: "x", blockTitle: "t", text: "2026", capacity: 0 },
      profile,
    );
    expect(letters.occupiedCellCount, "GDP 应占 3 格").toBe(3);
    expect(digits.occupiedCellCount, "2026 应占 4 格").toBe(4);
  });
});

describe("从网页 / PDF 粘贴材料带进来的特殊空白", () => {
  it("各种 Unicode 空白要归一成普通空格", () => {
    expect(normalizeText("乡村振兴\u00a0是重点")).toBe("乡村振兴 是重点");
    expect(normalizeText("\u2000\u2001\u2007\u202f\u205f")).toBe("     ");
  });

  it("用替换而不是删除，字符数不变（光标 offset 不会被挪动）", () => {
    const source = "a\u00a0b\u2000c";
    expect(normalizeText(source)).toHaveLength(source.length);
  });

  it("全角空格保留 —— 字体有它，方格纸上是有意义的宽度", () => {
    expect(normalizeText("甲\u3000乙")).toBe("甲\u3000乙");
  });
});

describe("序号共格", () => {
  const shown = (text: string) =>
    run(text)
      .rows.flatMap((row) => row.cells)
      .filter((cell) => !cell.empty)
      .map((cell) => cell.display);

  it("行首的序号：收尾符号与序号体共占一格", () => {
    expect(shown("1、加强学习").slice(0, 2)).toEqual(["1、", "加"]);
    expect(shown("一、加强学习").slice(0, 2)).toEqual(["一、", "加"]);
    expect(shown("1.加强学习").slice(0, 2)).toEqual(["1.", "加"]);
    expect(shown("1)加强学习").slice(0, 2)).toEqual(["1)", "加"]);
    expect(shown("1. 加强学习").slice(0, 3)).toEqual(["1.", " ", "加"]);
  });

  it("句首的序号也共格 —— 申论里序号多是接着上一句写的", () => {
    const text = "取得了明显成效。1、加强学习";
    const cells = shown(text);
    expect(cells).toContain("。");
    expect(cells).toContain("1、");

    const off = run(text, {
      profile: withProfile(createDefaultProfile(), { pairListMarker: false }),
    })
      .rows.flatMap((row) => row.cells)
      .filter((cell) => !cell.empty);
    expect(off.length).toBe(cells.length + 1);
  });

  it("句首：句末点号与冒号之后都算", () => {
    expect(shown("成效。1、加强学习")).toContain("1、");
    expect(shown("主要有三点：1、加强学习")).toContain("1、");
    expect(shown("真的吗？1、加强学习")).toContain("1、");
  });

  it("★行中的枚举不是序号，绝不共格", () => {
    const cells = shown("我国石油产量和进口量分别为1、2和3");
    const index = cells.indexOf("1");
    expect(index).toBeGreaterThan(0);
    expect(cells[index + 1]).toBe("、");
    expect(cells[index + 2]).toBe("2");
  });

  it("分号后不算句首（「分别为1、2；3、4」里的 3 是数据）", () => {
    expect(shown("分别为1、2；3、4")).not.toContain("3、");
    expect(shown("分别为1、2；3、4")).not.toContain("1、");
  });

  it("括号序号整组占一格", () => {
    expect(shown("（1）想象力").slice(0, 2)).toEqual(["（1）", "想"]);
    expect(shown("（一）遵守法律法规").slice(0, 2)).toEqual(["（一）", "遵"]);
    expect(shown("(2)直觉的理解力").slice(0, 2)).toEqual(["(2)", "直"]);
  });

  it("括号序号紧跟标点时，前括号不能被前面的标点吞掉", () => {
    const afterColon = shown("主要有三点：（1）加强学习");
    expect(afterColon.some((cell) => cell === "：（")).toBe(false);
    expect(afterColon).toContain("（1）");

    expect(shown("要求如下。（1）遵守法律法规")).toContain("（1）");
    expect(shown("他说：“（1）第一条”")).toContain("（1）");
  });

  it("行中的「1. 2. 3.」也共格 —— 点号没有歧义，不必要求位置", () => {
    const cells = shown("1. 狠抓落实 2. 强化保障 3. 压实责任");
    expect(cells.filter((cell) => /^\d\.$/.test(cell))).toEqual([
      "1.",
      "2.",
      "3.",
    ]);
  });

  it("顿号仍然只认行首/句首 —— 「1、2」里的顿号是并列数据的分隔符", () => {
    expect(shown("分别为1、2和3").some((cell) => cell === "1、")).toBe(false);
    expect(shown("分别为1、2；3、4").some((cell) => cell === "3、")).toBe(false);
  });

  it("数字本身的分组不受影响", () => {
    expect(shown("1.5")).toEqual(["1.", "5"]);
    expect(shown("2026.")).toEqual(["20", "26", "."]);
  });
});
