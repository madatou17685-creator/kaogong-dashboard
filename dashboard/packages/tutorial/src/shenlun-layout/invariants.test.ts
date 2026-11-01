/**
 * 移植自 Murphy3569/shenlun-answer-sheet @ 08c3a63
 * src/layout/invariants.test.ts —— 本地改用 node:test + ./expect.ts。
 *
 * 排版不变量（确定性模糊测试）：固定种子，结果可复现。
 *   I1 每一行恰好 columns 个格
 *   I2 格的源文本区间单调不减，且完整覆盖 [0, text.length]
 *   I3 原子 Token（破折号 / 省略号 / 复合标点）的所有格必须在同一行
 *   I4 占格数不超过所有 Token 逻辑宽度之和
 *   I5 行数有上界（不出现行数爆炸）
 *   I6 引擎对任意输入都不抛异常、不挂死
 */
import { describe, it } from "node:test";
import { layoutBlock } from "./layoutEngine.ts";
import { createDefaultProfile, withProfile } from "./profile.ts";
import { normalizeText } from "./tokenizer.ts";
import type { BlockLayoutResult, LayoutProfile } from "./types.ts";
import { expect } from "./expect.ts";

const profile = withProfile(createDefaultProfile(), { autoIndentFirstLine: false });
const indented: LayoutProfile = createDefaultProfile();

/** 固定种子线性同余发生器 —— 保证测试可复现 */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const POOL = [
  "发",
  "展",
  "中",
  "国",
  "人",
  "民",
  "好",
  "字",
  "，",
  "。",
  "、",
  "；",
  "：",
  "！",
  "？",
  "“",
  "”",
  "‘",
  "’",
  "（",
  "）",
  "《",
  "》",
  "【",
  "】",
  "—",
  "…",
  "/",
  "·",
  "0",
  "1",
  "5",
  "9",
  "A",
  "B",
  "G",
  "P",
  "D",
  "a",
  "b",
  " ",
  "\t",
  "\n",
  "　",
  "%",
  "℃",
  "👍",
  "-",
];

function randomText(rand: () => number, maxLen: number): string {
  const len = 1 + Math.floor(rand() * maxLen);
  let out = "";
  for (let index = 0; index < len; index += 1) {
    out += POOL[Math.floor(rand() * POOL.length)];
  }
  return out;
}

function checkInvariants(
  result: BlockLayoutResult,
  source: string,
  columns: number,
  label: string,
): void {
  const text = normalizeText(source);
  const tokenById = new Map(result.tokens.map((token) => [token.id, token]));

  // I1
  for (const row of result.rows) {
    expect(row.cells.length, `${label}: 行 ${row.index} 格数不对`).toBe(columns);
    for (const [index, cell] of row.cells.entries()) {
      expect(cell.column, `${label}: 列号错位`).toBe(index);
    }
  }

  // I3
  for (const token of result.tokens) {
    if (token.type === "LINE_BREAK") continue;
    if (!token.unbreakable || token.cellWidth <= 1) continue;
    if (token.cellWidth > columns) continue;
    const rowsOfToken = new Set<number>();
    for (const row of result.rows) {
      for (const cell of row.cells) {
        if (cell.occupants.some((occupant) => occupant.tokenId === token.id)) {
          rowsOfToken.add(row.index);
        }
      }
    }
    expect(
      rowsOfToken.size,
      `${label}: 原子 Token ${JSON.stringify(token.rawText)} 跨了 ${rowsOfToken.size} 行`,
    ).toBeLessThanOrEqual(1);
  }

  // I2：源区间单调不减且覆盖全文
  const flat = result.rows.flatMap((row) => row.cells);
  let cursor = 0;
  for (const cell of flat) {
    expect(cell.sourceStart, `${label}: 源区间回退`).toBeGreaterThanOrEqual(cursor);
    expect(cell.sourceEnd, `${label}: 源区间倒挂`).toBeGreaterThanOrEqual(
      cell.sourceStart,
    );
    cursor = cell.sourceStart;
  }
  const covered = new Set<number>();
  for (const cell of flat) {
    for (const occupant of cell.occupants) {
      const token = tokenById.get(occupant.tokenId);
      if (!token) continue;
      for (let k = occupant.sliceStart; k < occupant.sliceEnd; k += 1) {
        covered.add(token.sourceStart + k);
      }
    }
  }
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") continue;
    expect(
      covered.has(index),
      `${label}: 第 ${index} 个字符「${text[index]}」没有被任何格承载`,
    ).toBe(true);
  }

  // I4
  const totalWidth = result.tokens.reduce(
    (sum, token) => sum + (token.type === "LINE_BREAK" ? 0 : token.cellWidth),
    0,
  );
  expect(
    result.occupiedCellCount,
    `${label}: 占格数超过 Token 宽度之和`,
  ).toBeLessThanOrEqual(totalWidth);

  // I5
  const newlines = (text.match(/\n/g) ?? []).length;
  const upper =
    Math.ceil(totalWidth / columns) +
    newlines +
    result.capacityRows +
    result.tokens.length +
    2;
  expect(result.rows.length, `${label}: 行数爆炸`).toBeLessThanOrEqual(upper);
}

describe("确定性模糊测试：排版不变量", () => {
  it("200 组随机输入全部满足不变量", () => {
    const rand = makeRandom(20260929);
    for (let index = 0; index < 200; index += 1) {
      const text = randomText(rand, 120);
      const capacity = Math.floor(rand() * 200);
      const result = layoutBlock(
        { blockId: "fuzz", blockTitle: "t", text, capacity },
        profile,
      );
      checkInvariants(result, text, profile.columns, `#${index}`);
    }
  });

  it("开启段首缩进时同样成立", () => {
    const rand = makeRandom(7);
    for (let index = 0; index < 60; index += 1) {
      const text = randomText(rand, 80);
      const result = layoutBlock(
        { blockId: "fuzz", blockTitle: "t", text, capacity: 0 },
        indented,
      );
      checkInvariants(result, text, indented.columns, `indent#${index}`);
    }
  });

  it("每行格数换成 15 / 25 / 30 时同样成立", () => {
    const rand = makeRandom(99);
    for (const columns of [15, 25, 30]) {
      const columnsProfile = withProfile(profile, { columns });
      for (let index = 0; index < 40; index += 1) {
        const text = randomText(rand, 90);
        const result = layoutBlock(
          { blockId: "fuzz", blockTitle: "t", text, capacity: 0 },
          columnsProfile,
        );
        checkInvariants(result, text, columns, `cols${columns}#${index}`);
      }
    }
  });

  it("极端列数（1 列 / 2 列）不会死循环", () => {
    const samples = [
      "12）",
      "字。",
      "。",
      "字字。",
      "12",
      "字，字",
      "。。",
      "“",
      "”",
      "ab）",
      "字——”",
    ];
    for (const columns of [1, 2, 3]) {
      const narrow = withProfile(profile, { columns });
      for (const text of samples) {
        const started = Date.now();
        const result = layoutBlock(
          { blockId: "x", blockTitle: "t", text, capacity: 0 },
          narrow,
        );
        expect(
          Date.now() - started,
          `columns=${columns} "${text}" 耗时过久`,
        ).toBeLessThan(1500);
        expect(
          result.rows.length,
          `columns=${columns} "${text}" 行数异常`,
        ).toBeLessThan(text.length * 3 + 5);
      }
    }
  });

  it("极端输入不崩溃", () => {
    const extreme = [
      "",
      "\n",
      "\n\n\n",
      "。",
      "。，、；：！？",
      "“”‘’（）《》【】",
      "————————————————",
      "…………………………………………",
      "？？？？？？？？？？",
      " ".repeat(50),
      "\t".repeat(20),
      "0".repeat(300),
      "A".repeat(300),
      "👍".repeat(40),
      "“".repeat(40),
      "”".repeat(40),
      "，。".repeat(50),
      "字".repeat(500),
    ];
    for (const text of extreme) {
      expect(
        () =>
          layoutBlock(
            { blockId: "x", blockTitle: "t", text, capacity: 0 },
            profile,
          ),
        JSON.stringify(text.slice(0, 20)),
      ).not.toThrow();
      const result = layoutBlock(
        { blockId: "x", blockTitle: "t", text, capacity: 0 },
        indented,
      );
      checkInvariants(
        result,
        text,
        indented.columns,
        JSON.stringify(text.slice(0, 12)),
      );
    }
  });

  it("一整行都放不下的超长数字串会被强制拆分且不丢字符", () => {
    const digits = "1234567890".repeat(5);
    const result = layoutBlock(
      { blockId: "x", blockTitle: "t", text: digits, capacity: 0 },
      profile,
    );
    const pieces: string[] = [];
    const tokenById = new Map(result.tokens.map((token) => [token.id, token]));
    for (const row of result.rows) {
      for (const cell of row.cells) {
        for (const occupant of cell.occupants) {
          const token = tokenById.get(occupant.tokenId);
          if (!token) continue;
          pieces.push(token.rawText.slice(occupant.sliceStart, occupant.sliceEnd));
        }
      }
    }
    expect(pieces.join("")).toBe(digits);
  });
});
