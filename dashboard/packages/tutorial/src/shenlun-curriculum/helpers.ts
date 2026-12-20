import { SHENLUN_METHOD_LESSONS } from "../shenlun-method/index.ts";
import type {
  MethodMicroPracticeBlock,
  ShenlunMethodBlock,
} from "../shenlun-method/types.ts";
import type { ShenlunTeachBlock } from "./types.ts";

const METHOD_BLOCK_MAP = new Map<string, ShenlunMethodBlock>();
for (const lesson of SHENLUN_METHOD_LESSONS) {
  for (const block of lesson.blocks) {
    METHOD_BLOCK_MAP.set(block.id, block);
  }
}

/** 从既有 15 节方法手册无损抽取纯方法教学积木（材料切片 / 压字 Diff / 公文矩阵 / 范文透视 / 速查表等） */
export function pickMethodBlock(
  blockId: string,
  overrideTitle?: string,
): ShenlunTeachBlock {
  const found = METHOD_BLOCK_MAP.get(blockId);
  if (!found || found.type === "micro-practice") {
    throw new Error(`Missing Shenlun method teach block: ${blockId}`);
  }
  return overrideTitle
    ? ({ ...found, title: overrideTitle } as ShenlunTeachBlock)
    : found;
}

/** 23 道学后即测微判别题 → 23 讲精准挂接（盘活全部原 shenlun-method 真实材料微判别题） */
const LESSON_MICRO_PRACTICE_IDS: Readonly<Record<string, readonly string[]>> = {
  "sl-01-audit-elements": ["m01-mp1", "m01-mp2"],
  "sl-02-reading-signals": ["m02-mp1"],
  "sl-03-refine-compress": ["m03-mp1", "m04-mp1"],
  "sl-04-summary-single": ["m05-mp1"],
  "sl-05-summary-compound": ["m05-mp2"],
  "sl-08-countermeasure-craft": ["m09-mp1", "m09-mp2"],
  "sl-09-analysis-interpret": ["m06-mp1"],
  "sl-10-analysis-evaluate": ["m06-mp2"],
  "sl-12-gongwen-format": ["m07-mp1"],
  "sl-14-gongwen-matrix": ["m07-mp2", "m15-mp1"],
  "sl-15-zhejiang-short-review": ["m08-mp1", "m08-mp2"],
  "sl-16-essay-thesis": ["m10-mp1"],
  "sl-17-essay-opening": ["m11-mp1"],
  "sl-19-essay-argument": ["m12-mp1"],
  "sl-20-essay-ending-vertical": ["m13-mp-1"],
  "sl-21-essay-diagnosis": ["m13-mp-2"],
  "sl-22-exam-pacing": ["m14-mp1", "m15-mp2"],
};

export function getLessonMicroPractices(
  lessonSlug: string,
): MethodMicroPracticeBlock[] {
  const ids = LESSON_MICRO_PRACTICE_IDS[lessonSlug] ?? [];
  const out: MethodMicroPracticeBlock[] = [];
  for (const id of ids) {
    const found = METHOD_BLOCK_MAP.get(id);
    if (found && found.type === "micro-practice") {
      out.push(found);
    }
  }
  return out;
}
