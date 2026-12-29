import {
  SHENLUN_DRAFT_DIFF_BLOCKS,
  SHENLUN_REFERENCE_BLOCKS,
} from "./reference-blocks.ts";
import type {
  MethodDraftDiffBlock,
  ShenlunEmbeddedDiffBlock,
  ShenlunReferenceBlock,
} from "./types.ts";

const REFERENCE_BLOCK_MAP = new Map<string, ShenlunReferenceBlock>(
  SHENLUN_REFERENCE_BLOCKS.map((block) => [block.id, block]),
);

const DRAFT_DIFF_BLOCK_MAP = new Map<string, MethodDraftDiffBlock>(
  SHENLUN_DRAFT_DIFF_BLOCKS.map((block) => [block.id, block]),
);

/** 仅抽取速查规格表 / 对照表 / 范文透视积木（彻底屏蔽长文说教与选择题） */
export function pickReferenceBlock(
  blockId: string,
  overrideTitle?: string,
): ShenlunReferenceBlock {
  const found = REFERENCE_BLOCK_MAP.get(blockId);
  if (!found) {
    throw new Error(`Invalid Shenlun reference block: ${blockId}`);
  }
  return overrideTitle
    ? ({ ...found, title: overrideTitle } as ShenlunReferenceBlock)
    : found;
}

/** 抽取红笔改写对照积木，显式绑定 questionKey 直接嵌入「1 · 学方法」第 3 步 */
export function pickMethodDiffBlock(
  blockId: string,
  questionKey: string,
  overrideTitle?: string,
): ShenlunEmbeddedDiffBlock {
  const found = DRAFT_DIFF_BLOCK_MAP.get(blockId);
  if (!found) {
    throw new Error(`Missing Shenlun draft-diff block: ${blockId}`);
  }
  return {
    ...found,
    ...(overrideTitle ? { title: overrideTitle } : {}),
    questionKey,
  };
}
