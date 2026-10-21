/**
 * sectionNav 旧 block id → 当前 block id（内容保真修复）
 *
 * 站方 42 页里有 15 个 sectionNav 项仍指向旧版 block id（页面 JSON 的
 * sectionNav 与 blocks 不同步）。这些 id 在页面里不存在，直接渲染会产生
 * 死锚点。这里只做**映射**，不新增/删除任何 block。
 *
 * 映射原则：按 label 与就近 block 的语义选择；没有完全对应的，
 * 退到该节最接近的总结/推导/练习块。每条都写明依据。
 */
export const SECTION_NAV_OVERRIDES: Record<
  string,
  Record<string, string>
> = {
  "ziliaofenxi-c16-p3": {
    // “进出口” → 新疆进出口题的完整逻辑（同一材料）
    "c16-p3-import-export-detail": "c16-p3-xj",
  },
  "ziliaofenxi-c16-p4": {
    // “季度示例” → S 省工业用电量季度例题
    "c16-p4-complete-quarter-table": "c16-p4-electricity-quarter-example",
    // “文化排名” → 文化产业营业收入排名例题
    "c16-p4-culture-rank-detail": "c16-p4-culture-rank-example",
    // “文化材料” → 文化产业排名候选项拉平表
    "c16-p4-material-culture-candidates": "c16-p4-rank",
  },
  "ziliaofenxi-c6": {
    // “补充方法” → 第 20 题（均值 vs 中位数）就是补充方法
    "c6-method-20-median": "c6-q20-income-mean-vs-median",
  },
  "ziliaofenxi-c7-p1": {
    // “公式来源” → 化除为乘的完整推导
    "ziliaofenxi-c7-p1-formula": "ziliaofenxi-c7-p1-derive",
    // “误差方向” → 适用条件与误差方向表
    "ziliaofenxi-c7-p1-rule": "ziliaofenxi-c7-p1-error",
    // “使用提醒” → 没有 tip 块，退到方法总结
    "ziliaofenxi-c7-p1-tip": "ziliaofenxi-c7-p1-method-summary",
  },
  "ziliaofenxi-c7-p2": {
    // “修正表” → 增速提前修正举例表
    "ziliaofenxi-c7-p2-adjust-table": "ziliaofenxi-c7-p2-table",
    // “练习回收” → 第一道练习题
    "ziliaofenxi-c7-p2-drill": "ziliaofenxi-c7-p2-practice-1",
    // “易错提醒” → 没有 tip 块，退到方法总结
    "ziliaofenxi-c7-p2-tip": "ziliaofenxi-c7-p2-method-summary",
  },
  "ziliaofenxi-c7-p3": {
    // “常用表” → 常用 1/n 表
    "ziliaofenxi-c7-p3-table": "ziliaofenxi-c7-p3-fraction-table",
  },
  "ziliaofenxi-c7-p4": {
    // “操作顺序” → 提前修正逻辑（正文里讲顺序）
    "ziliaofenxi-c7-p4-flow": "ziliaofenxi-c7-p4-formula",
    // “提醒” → 本页总结卡片
    "ziliaofenxi-c7-p4-tip": "ziliaofenxi-c7-p4-summary",
  },
  "ziliaofenxi-c9": {
    // “题目解析” → 第 1—30 题解析的 section-heading
    "ziliaofenxi-c9-questions": "ziliaofenxi-c9-questions-title",
  },
};
