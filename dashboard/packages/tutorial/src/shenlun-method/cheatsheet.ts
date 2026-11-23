import type { ShenlunCheatsheetTab } from "./types.ts";

/**
 * 申论考场速查卡（5 栏）
 *
 * 唯一数据源：供方法手册顶部抽屉、单节阅读页右栏、以及双栏精练台「方法速查」共用。
 */
export const SHENLUN_CHEATSHEET_TABS: readonly ShenlunCheatsheetTab[] = [
  {
    id: "audit-reading",
    label: "审题与信号词",
    shortLabel: "审题读材",
    description: "落笔前 30 秒锁死题型、对象与边界；带着题干扫材料。",
    sections: [
      {
        title: "动词定题型",
        rows: [
          { left: "概括 / 概述 / 简述 / 梳理 / 列出", right: "归纳概括：问啥答啥，不写空总括，直列要点" },
          { left: "理解 / 解释 / 阐释 / 评析 / 认识 / 启示", right: "综合分析：总括阐释 → 按材料偏向分层 → 一句收束" },
          { left: "写 / 拟写 / 草拟 / 编发（+ 文种）", right: "公文实用文：先卡格式红线，再按文种目的织要点" },
          { left: "提出 / 建议 / 献策", right: "对策类：先找现成做法，再借鉴经验，最后问题反推" },
        ],
      },
      {
        title: "8 类核心信号词",
        rows: [
          { left: "首位位置", right: "段首总起句、段尾总结句——往往直出上位概括词" },
          { left: "转折 / 递进", right: "但 / 然而 / 更 / 尤其 / 关键是 → 重点在后半句" },
          { left: "并列 / 序号", right: "同时 / 此外 / 一方面 / 分号 → 并列要点全留，不漏项" },
          { left: "结论 / 观点", right: "因此 / 总之 / 专家指出 / 调研显示 → 现成高分采分句" },
          { left: "符号信号", right: "冒号看前、破折号看后、引号常是规范词、分号隔并列" },
        ],
      },
      {
        title: "高频要素避坑",
        rows: [
          { left: "问「成效」≠ 写「做法」", right: "删掉“建展区/领披风/开会”，只留游客、消费、口碑等变化" },
          { left: "总分 vs 并分", right: "总分留总不留碎细节；并分全留或全丢，切忌只抄一半" },
        ],
      },
    ],
  },
  {
    id: "gongwen-format",
    label: "公文格式红线",
    shortLabel: "公文格式",
    description: "按江浙高频文种秒查标题、称谓、落款与语气。",
    sections: [
      {
        title: "四要素速查（标题 / 称谓 / 落款 / 日期）",
        rows: [
          { left: "报告 / 通知 / 意见 / 通告", right: "全四件套：标题 + 称谓 + 落款 + 日期" },
          { left: "倡议书 / 公开信 / 宣传稿", right: "全四件套：标题 + 称谓 + 落款 + 日期（结尾带号召）" },
          { left: "发言稿 / 讲话稿 / 座谈会总结", right: "标题 + 称谓（无落款、无日期；结尾致谢）" },
          { left: "新闻短评 / 简讯 / 公众号文章", right: "仅标题（无称谓、无落款；短评强调叙议结合）" },
          { left: "200 字微评论 / 编者按 / 内容要点", right: "通常不加复杂格式（微评论可单段成篇或极简短题）" },
          { left: "题干写「不必考虑格式」", right: "可省称谓落款，但仍建议保留简洁标题点明主题" },
        ],
      },
      {
        title: "浙江短评与微评论铁律",
        rows: [
          { left: "600 字新闻短评", right: "克制标题 + 破题亮观点 + 2–3 层夹叙夹议 + 务实收束" },
          { left: "200 字微评论", right: "1 段成篇：一句话立场 + 2–3 个材料硬事实 + 一句点睛" },
          { left: "核心红线", right: "60% 以上信息必须锚定材料事实/数据；禁写“1. 2. 3.”清单体" },
        ],
      },
    ],
  },
  {
    id: "compress-expr",
    label: "压字与规范词",
    shortLabel: "压字规范",
    description: "江苏「一段话」四刀压缩法 + 高频大白话转规范词。",
    sections: [
      {
        title: "江苏「一段话」四刀压字法",
        rows: [
          { left: "第一刀 · 去空帽", right: "删“取得了以下显著成效：”“综上所述”，直入第一条要点" },
          { left: "第二刀 · 留果删程", right: "砍掉筹备过程、面积数字、参观流程，保留动宾核心与结果" },
          { left: "第三刀 · 去虚换实", right: "删“不断/进一步/大力/高度重视/极大”，换成材料硬核名词" },
          { left: "第四刀 · 分号控节", right: "全文不分自然段、不加序号，用分号（；）清晰隔开 4–6 组要点" },
        ],
      },
      {
        title: "高频大白话 → 申论规范词",
        rows: [
          { left: "制造厂和设计物流服务紧密配合", right: "推动先进制造业与现代服务业深度融合（两业融合）" },
          { left: "帮企业省电费物流费办事时间", right: "为实体经济降本增效，筑牢产业核心竞争力" },
          { left: "不只卖便宜货，自己定规则卖技术", right: "从产品出口向技术输出、标准引领和品牌出海跃升" },
          { left: "不等投诉提前发现主动上门解决", right: "推动基层治理从被动响应向主动治理、未诉先办转变" },
          { left: "别让基层干部整天填表拍照留痕", right: "整治指尖上的形式主义，为基层松绑减负、赋能增效" },
          { left: "把老建筑老手艺做成年轻人爱逛的体验", right: "推动中华优秀传统文化创造性转化、创新性发展" },
        ],
      },
    ],
  },
  {
    id: "essay-skeleton",
    label: "大作文骨架与自检",
    shortLabel: "大作文",
    description: "去八股克制立意：先判主题类型，再定三层分论点，最后过五维自检。",
    sections: [
      {
        title: "主题判型与分论点骨架",
        rows: [
          { left: "单主题（1 个核心词）", right: "多维度展开（如：资源固本 / 融合强筋 / 机制聚力），每条回扣总论点" },
          { left: "双主题 AB（A、B 互为对象）", right: "A→B 的支撑 / B→A 的赋能 / A+B 协同共进（三层递进，第 4 段非总结）" },
          { left: "双主题 ABC（A、B 共促目标 C）", right: "A→C / B→C / A+B→C 机制联动（C 严格用题干原词，宁窄勿宽）" },
          { left: "克制好标题公式", right: "动作 + 核心对象 + 价值结果（拒用“以XX为笔绘新篇”烂大街套壳）" },
        ],
      },
      {
        title: "主体段论证与五维自检",
        rows: [
          { left: "事例论证链路", right: "分论点句 → 痛点/原理 → 材料案例（主体+做法+成效）→「这说明/其共性」回扣" },
          { left: "反「只举未证」", right: "例子讲完必须跟 1–2 句机理剖析，把案例拉回本段分论点" },
          { left: "交卷前 5 维快查", right: "① 题干关键词全进标题/总论点 ② 3 分论点不交叉 ③ 案例扣材 ④ 首尾呼应 ⑤ 1000–1200 字" },
        ],
      },
    ],
  },
  {
    id: "exam-pace",
    label: "江浙考情与配速",
    shortLabel: "考场配速",
    description: "150 分钟实战时间分配与双省得分权重差异。",
    sections: [
      {
        title: "双省卷面结构对比",
        rows: [
          { left: "江苏 A（4 题 100 分）", right: "Q1 概括(20) + Q2 综合分析(20) + Q3 务实公文(20) + Q4 大作文(40)" },
          { left: "浙江 A（3 题 100 分）", right: "Q1 应用文/概括(20) + Q2 短评/公文(30) + Q3 大作文(50，定生死)" },
          { left: "独立对策题考频", right: "江浙 A 卷近 6 年独立提出对策题极少，对策能力融入公文与大作文" },
        ],
      },
      {
        title: "150 分钟黄金配速",
        rows: [
          { left: "前 10 分钟", right: "通览题干 + 标出每题材料范围，先建立整卷主题感" },
          { left: "江苏小题（75 分钟）", right: "Q1 25 分钟 + Q2 25 分钟 + Q3 25 分钟（严控超时挤占作文）" },
          { left: "浙江前两题（65 分钟）", right: "Q1 25 分钟 + Q2（600 字短评/公文）40 分钟，留足审材与行文" },
          { left: "大作文（60 / 70 分钟）", right: "江苏 60 分钟（10 分钟提纲 + 50 分钟成文）；浙江 70 分钟（50 分重仓）" },
          { left: "最后 5 分钟", right: "查公文标题称谓落款、查作文标题与总字数、补缺标点" },
        ],
      },
    ],
  },
];

export function getCheatsheetTabForQuestionType(
  questionType: string,
  isShortReview = false,
): ShenlunCheatsheetTab["id"] {
  if (isShortReview) return "gongwen-format";
  if (questionType.includes("公文")) return "gongwen-format";
  if (questionType.includes("综合写作") || questionType.includes("大作文")) {
    return "essay-skeleton";
  }
  if (questionType.includes("归纳")) return "compress-expr";
  return "audit-reading";
}
