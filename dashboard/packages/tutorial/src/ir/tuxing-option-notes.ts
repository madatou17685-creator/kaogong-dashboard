import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export interface TuxingOptionNoteEntry {
  note: string;
  tone: "positive" | "negative" | "neutral";
}

export type TuxingOptionNotesMap = Record<
  string,
  Record<string, TuxingOptionNoteEntry>
>;

/**
 * M65 更新了两道对称题解析/答案后，option-notes.json 里遗留的 2 处过期条目：
 * - tuxing-c3-p2-q10（答案 B，2+1 笔画组合，清除「规律待复核」占位文案）
 * - tuxing-c3-p2-q12（答案已从 D 更正为 A：黑/白两轴关系依次垂直、平行、垂直、平行、垂直 → 选平行 A）
 */
const TUXING_NOTE_CORRECTIONS: TuxingOptionNotesMap = {
  "tuxing-c3-p2-q10": {
    A: {
      note: "拆开两部分数总笔画，A 项笔画不足 3 笔，不符合题干 2+1 的组合规律",
      tone: "negative",
    },
    B: {
      note: "拆分为两个简单部分，保持 2+1 组合且总笔画为 3，完全延续题干规律",
      tone: "positive",
    },
    C: {
      note: "两部分并非 2+1 的笔画组合结构，无法衔接题干数列",
      tone: "negative",
    },
    D: {
      note: "两部分都偏向纯轴对称且笔画结构不符，拆分识别阶段先排除",
      tone: "negative",
    },
  },
  "tuxing-c3-p2-q12": {
    A: {
      note: "黑色部分与白色部分各自只有 1 条对称轴，且两条对称轴互相平行，接续「垂直、平行」交替规律",
      tone: "positive",
    },
    B: {
      note: "黑色轴与白色轴互相垂直，与题干当前问号处所需的平行关系相反",
      tone: "negative",
    },
    C: {
      note: "黑色轴与白色轴斜向相交，不符合垂直与平行交替规律",
      tone: "negative",
    },
    D: {
      note: "黑白两部分的对称轴关系不符合「垂直、平行」交替规律",
      tone: "negative",
    },
  },
};

export function loadTuxingOptionNotes(
  dashboardRoot: string,
): TuxingOptionNotesMap {
  const file = path.join(
    dashboardRoot,
    "content",
    "tuxing",
    "deepening",
    "option-notes.json",
  );
  const raw: TuxingOptionNotesMap = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as TuxingOptionNotesMap)
    : {};

  return {
    ...raw,
    ...TUXING_NOTE_CORRECTIONS,
  };
}
