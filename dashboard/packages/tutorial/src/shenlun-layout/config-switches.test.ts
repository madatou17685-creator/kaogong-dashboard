/**
 * 移植自 Murphy3569/shenlun-answer-sheet @ 08c3a63
 * src/layout/configSwitches.test.ts —— 本地改用 node:test + ./expect.ts。
 *
 * 需求原文：「所有规则必须可以配置」—— 更准确地说，**每个开关都必须真的生效**，
 * 不能是写了没人读的死配置。这里逐个开关验证。
 */
import { describe, it } from "node:test";
import {
  cellText,
  firstUsedColumn,
  rowContent,
  rowText,
  usedColumns,
  run,
} from "./testUtils.ts";
import {
  withProfile,
  createDefaultProfile,
  createStrictGbProfile,
  createPlainProfile,
  validateProfile,
} from "./profile.ts";
import type { LayoutProfile } from "./types.ts";
import { expect } from "./expect.ts";

const FILLER = "字".repeat(19);
const FULL = "字".repeat(20);
const base = createDefaultProfile();

describe("行末策略", () => {
  it("分隔号既禁行首又禁行尾 → 必须挤占，不能落到下一行行首", () => {
    const result = run(FULL + "/");
    expect(usedColumns(result, 0)).toBe(20);
    expect(rowText(result, 0).endsWith("/~")).toBe(true);
    expect(rowContent(result, 1)).toEqual([]);
  });

  it("避头下拉不会把「禁行首」的复合标点拖到下一行行首", () => {
    const result = run(FILLER + "。”" + "。");
    expect(usedColumns(result, 0)).toBe(20);
    expect(rowText(result, 0).endsWith("。”")).toBe(true);
    expect(result.rules.some((event) => event.type === "line-end-pull-down")).toBe(
      false,
    );
  });

  it("普通汉字仍然可以走避头下拉", () => {
    const result = run(FULL + "。", {
      profile: { lineEndStrategy: "pull-down", endOfLinePunctuationCompression: false },
    });
    expect(usedColumns(result, 0)).toBe(19);
    expect(rowContent(result, 1)).toEqual(["字", "。"]);
  });
});

describe("开闭标号的额外开关", () => {
  it("allowOpeningPunctuationAtLineStart=false 时，开引号宁可挤占也不起行", () => {
    const strict = run(FILLER + "“你好”");
    expect(usedColumns(strict, 0)).toBe(19);
    expect(cellText(strict, 1, 0)).toBe("“");

    const squeezed = run(FILLER + "“你好”", {
      profile: { allowOpeningPunctuationAtLineStart: false },
    });
    expect(squeezed.rows[0]?.cells[18]?.occupants).toHaveLength(2);
    expect(usedColumns(squeezed, 0)).toBe(20);
    expect(cellText(squeezed, 0, 19)).toBe("你");
    expect(firstUsedColumn(squeezed, 1)).toBe(0);
    expect(cellText(squeezed, 1, 0)).toBe("好");
  });

  it("preventClosingPunctuationAtLineStart=false 时，闭引号允许落到下一行行首", () => {
    const result = run(FULL + "”", {
      profile: { preventClosingPunctuationAtLineStart: false },
    });
    expect(usedColumns(result, 0)).toBe(20);
    expect(cellText(result, 1, 0)).toBe("”");
  });
});

describe("数字 / 英文是否可断行", () => {
  it("keepNumberIntact=false 时数字串可以在格边界拆开", () => {
    const at = (profile: Partial<LayoutProfile>) => run(FILLER + "2026", { profile });
    expect(rowContent(at({}), 1)).toEqual(["20", "26"]);
    const split = at({ keepNumberIntact: false });
    expect(usedColumns(split, 0)).toBe(20);
    expect(cellText(split, 0, 19)).toBe("20");
    expect(rowContent(split, 1)).toEqual(["26"]);
  });

  it("keepEnglishIntact=false 时英文串可以在格边界拆开", () => {
    const result = run(FILLER + "ABCD", {
      profile: { keepEnglishIntact: false },
    });
    expect(usedColumns(result, 0)).toBe(20);
    expect(cellText(result, 0, 19)).toBe("AB");
    expect(rowContent(result, 1)).toEqual(["CD"]);
  });
});

describe("占格宽度可配置", () => {
  it("normalPunctuationWidth 改变普通标点的占格数", () => {
    const result = run("好，", { profile: { normalPunctuationWidth: 2 } });
    const punct = result.tokens.find((token) => token.type === "PUNCT");
    expect(punct?.cellWidth).toBe(2);
    expect(
      result.rows[0]?.cells.slice(0, 3).filter((cell) => !cell.empty),
    ).toHaveLength(3);
    expect(result.rows[0]?.cells[1]?.display).toBe("，");
    expect(result.rows[0]?.cells[2]?.display).toBe("，");
  });

  it("dashWidth / ellipsisWidth 改变破折号与省略号的占格数", () => {
    const dash = run("——", { profile: { dashWidth: 3 } });
    expect(dash.tokens[0]?.cellWidth).toBe(3);
    const ellipsis = run("……", { profile: { ellipsisWidth: 4 } });
    expect(ellipsis.tokens[0]?.cellWidth).toBe(4);
  });
});

describe("自成一格的破折号字符", () => {
  it("U+2E3A 一个字符就占两格且不可拆", () => {
    const result = run("甲⸺乙");
    const dash = result.tokens.find((token) => token.type === "DASH");
    expect(dash?.rawText).toBe("⸺");
    expect(dash?.cellWidth).toBe(2);
    expect(dash?.unbreakable).toBe(true);
    expect(usedColumns(result, 0)).toBe(4);
  });
});

describe("复合标点表补全", () => {
  it("闭引号 + 叹号 / 问号 与镜像写法对称地占一格", () => {
    expect(run("好”！").occupiedCellCount).toBe(2);
    expect(run("好”？").occupiedCellCount).toBe(2);
    expect(run("好！”").occupiedCellCount).toBe(2);
  });
});

describe("复合标点开关", () => {
  it("关掉 compoundPunctuation 后一律各占其格", () => {
    const result = run("他说：“好。”", {
      profile: { compoundPunctuation: false },
    });
    expect(rowContent(result, 0)).toEqual(["他", "说", "：", "“", "好", "。", "”"]);
  });
});

describe("预设", () => {
  it("strictGb 不做任何方格纸压缩，标点一律各占其格", () => {
    const strict = withProfile(createStrictGbProfile(), {
      autoIndentFirstLine: false,
    });
    const result = run(FULL + "。", { profile: strict });
    expect(usedColumns(result, 0)).toBe(20);
    expect(cellText(result, 1, 0)).toBe("。");

    const compound = run("他说：“好。”", { profile: strict });
    expect(rowContent(compound, 0)).toEqual([
      "他",
      "说",
      "：",
      "“",
      "好",
      "。",
      "”",
    ]);
  });

  it("plain 预设：不配对数字、不缩进、不压缩", () => {
    const result = run("2026", { profile: createPlainProfile() });
    expect(rowContent(result, 0)).toEqual(["2", "0", "2", "6"]);
  });

  it("pairListMarker：关掉后序号收尾符号不再与前字共格", () => {
    const on = run("1、加强学习");
    expect(rowContent(on, 0).slice(0, 2)).toEqual(["1+、~", "加"]);

    const off = run("1、加强学习", {
      profile: withProfile(base, { pairListMarker: false }),
    });
    expect(rowContent(off, 0).slice(0, 3)).toEqual(["1", "、", "加"]);
  });
});

describe("默认 profile 的完整性", () => {
  it("validateProfile 通过", () => {
    expect(validateProfile(base)).toEqual([]);
  });

  it("错误配置能被校验出来", () => {
    expect(validateProfile(withProfile(base, { columns: 0 })).length).toBeGreaterThan(
      0,
    );
    expect(
      validateProfile(withProfile(base, { arabicDigitsPerCell: 0 })).length,
    ).toBeGreaterThan(0);
  });
});
