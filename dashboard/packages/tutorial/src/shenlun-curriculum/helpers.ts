import { SHENLUN_METHOD_LESSONS } from "../shenlun-method/index.ts";
import type { ShenlunMethodBlock } from "../shenlun-method/types.ts";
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
