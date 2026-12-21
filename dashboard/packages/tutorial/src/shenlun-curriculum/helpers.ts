import { SHENLUN_METHOD_LESSONS } from "../shenlun-method/index.ts";
import type {
  MethodDraftDiffBlock,
  ShenlunMethodBlock,
} from "../shenlun-method/types.ts";
import type { ShenlunReferenceBlock } from "./types.ts";

const METHOD_BLOCK_MAP = new Map<string, ShenlunMethodBlock>();
for (const lesson of SHENLUN_METHOD_LESSONS) {
  for (const block of lesson.blocks) {
    METHOD_BLOCK_MAP.set(block.id, block);
  }
}

/** 仅抽取速查规格表 / 对照表 / 范文透视积木（彻底屏蔽 prose 长文说教与 micro-practice 选择题） */
export function pickReferenceBlock(
  blockId: string,
  overrideTitle?: string,
): ShenlunReferenceBlock {
  const found = METHOD_BLOCK_MAP.get(blockId);
  if (
    !found ||
    found.type === "micro-practice" ||
    found.type === "prose" ||
    found.type === "material-anatomy" ||
    found.type === "draft-diff" ||
    found.type === "gongwen-matrix"
  ) {
    throw new Error(`Invalid Shenlun reference block: ${blockId}`);
  }
  return overrideTitle
    ? ({ ...found, title: overrideTitle } as ShenlunReferenceBlock)
    : found;
}

/** 抽取红笔改写对照积木，直接嵌入「1 · 学方法」双栏逐刀演示第 3 步 */
export function pickMethodDiffBlock(
  blockId: string,
  overrideTitle?: string,
): MethodDraftDiffBlock {
  const found = METHOD_BLOCK_MAP.get(blockId);
  if (!found || found.type !== "draft-diff") {
    throw new Error(`Missing Shenlun draft-diff block: ${blockId}`);
  }
  return overrideTitle ? { ...found, title: overrideTitle } : found;
}
