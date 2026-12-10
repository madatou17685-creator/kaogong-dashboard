/**
 * sectionNav 旧 block id → 当前 block id 映射表
 *
 * 资料分析已全面重构为 TypeScript 源码生成（packages/tutorial/src/ziliaofenxi/），
 * 所有 sectionNav 均在构建期强校验，不再需要历史死锚点覆盖；保留空导出兼容读取层。
 */
export const SECTION_NAV_OVERRIDES: Record<
  string,
  Record<string, string>
> = {};
