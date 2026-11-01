/**
 * ShenLunLayoutRuleEngine —— 申论方格答题卡排版规则引擎
 *
 * 纯 TypeScript，零依赖，零 DOM。可独立于 UI 测试与替换。
 *
 *   tokenize(text)          → Token[]
 *   layoutBlock(input)      → 行 / 格 / Token 映射
 *   paginateBlocks(blocks)  → 面板 / 页面
 *   layoutDocument(inputs)  → 整卷排版
 */

export * from './types.ts'
export {
  tokenize,
  normalizeText,
  countLogicalChars,
  totalCellWidth,
} from './tokenizer.ts'
export {
  buildPunctuationTable,
  buildCompoundRules,
  buildWideSqueezeRules,
  matchCompound,
  classifyChar,
  isWideChar,
  isAstral,
  isDigit,
  isLatin,
  isSpaceChar,
  isDashChar,
  isEllipsisChar,
  getPunctSpec,
  compoundMaxLength,
  compoundNoLineStart,
  compoundNoLineEnd,
  compoundSqueezable,
  PUNCT_END_CHARS,
  PUNCT_INNER_CHARS,
  OPEN_PUNCT_CHARS,
  CLOSE_PUNCT_CHARS,
  SEPARATOR_CHARS,
  NUMBER_TRAILING_UNITS,
  NUMBER_INNER_JOINERS,
  resolveCompoundRule,
} from './punctuationRules.ts'
export {
  measureDigits,
  measureEnglish,
  splitIntoCellSlices,
  sliceNumberToken,
  groupDigits,
  groupEnglish,
} from './numberRules.ts'
export type { Slice } from './numberRules.ts'
export {
  lineRulesOf,
  landsOnLastColumn,
  mustAvoidLineEnd,
  mustAvoidLineStart,
  canOnlySqueeze,
  isCompressibleWideToken,
  canSplitFreely,
  isWiderThanLine,
  isSentenceStart,
  isListMarkerBody,
  isListMarkerTail,
} from './lineBreakRules.ts'
export type { TokenLineRules } from './lineBreakRules.ts'
export {
  emptyCell,
  fillCells,
  flushRow,
  startRow,
  pushEvent,
  placeToken,
  placeCompressed,
  squeezeInto,
  pullDown,
  splitTokenAt,
} from './cellAllocator.ts'
export type { BuilderState } from './cellAllocator.ts'
export {
  createDefaultProfile,
  createStrictGbProfile,
  createPlainProfile,
  withProfile,
  validateProfile,
  LAYOUT_PRESETS,
} from './profile.ts'
export {
  layoutBlock,
  layoutDocument,
  paginateBlocks,
  resolveParagraphMeta,
} from './layoutEngine.ts'
export type { BlockLayoutResult, PaginationOptions } from './layoutEngine.ts'
// 本地修改（M18.2）：不移植 caret.ts —— 本项目用原生 textarea，方格只做预览，
// 不做 caret → cell 映射。上游该文件的导出在此移除。
