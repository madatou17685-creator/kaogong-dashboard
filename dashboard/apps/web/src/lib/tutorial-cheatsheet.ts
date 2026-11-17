/**
 * 教程知识速查（M41）
 *
 * 纯静态数据，不读文件、不查数据库。只放两类内容：
 *  - 形式逻辑：翻译、有效推理、矛盾关系、文氏图
 *  - 论证逻辑：结构、二句式、削弱/加强、因果方向、问法
 *
 * 表格只做方法速查，不替代正文；具体来源与原稿页码仍在教程页。
 */

export interface CheatsheetRow {
  /** 规则 / 关键词 */
  left: string;
  /** 箭头 / 结论 */
  right: string;
}

export interface CheatsheetSection {
  id: string;
  title: string;
  rows: CheatsheetRow[];
}

const XINGSHI: CheatsheetSection[] = [
  {
    id: "translate",
    title: "翻译规则",
    rows: [
      { left: "如果 A 那么 B / 只要 A 就 B / 所有 A 都是 B", right: "A → B" },
      { left: "只有 A 才 B / 不 A 不 B", right: "B → A" },
      { left: "除非 A，否则 B", right: "非A → B" },
      { left: "除非 A，否则不 B", right: "B → A" },
      { left: "A 或 B（至少一个）", right: "非A → B；非B → A" },
      { left: "A 且 B", right: "A、B 都真" },
      { left: "A、B 至多一个", right: "非A 或 非B" },
      { left: "如果 A 那么 B，否则就不 A", right: "A → B" },
    ],
  },
  {
    id: "valid",
    title: "有效推理只有两条",
    rows: [
      { left: "肯定前件", right: "A→B，A 真 ⇒ B 真（顺推）" },
      { left: "否定后件", right: "A→B，B 假 ⇒ A 假（逆否）" },
      { left: "否定前件", right: "A→B，A 假 ⇒ 停，B 不确定" },
      { left: "肯定后件", right: "A→B，B 真 ⇒ 停，A 不确定" },
      { left: "逆否得到「或」", right: "还要用事实真否一推一" },
    ],
  },
  {
    id: "contradiction",
    title: "矛盾关系",
    rows: [
      { left: "A / 非A", right: "必一真一假" },
      { left: "所有 S 都是 P / 有的 S 不是 P", right: "必一真一假" },
      { left: "所有 S 都不是 P / 有的 S 是 P", right: "必一真一假" },
      { left: "A 且 B / 非A 或 非B", right: "必一真一假" },
      { left: "A 或 B / 非A 且 非B", right: "必一真一假" },
      { left: "如果 A 那么 B / A 且 非B", right: "必一真一假" },
    ],
  },
  {
    id: "venn",
    title: "文氏图",
    rows: [
      { left: "所有 A 都是 B", right: "A 包含在 B 内" },
      { left: "有的 A 是 B", right: "A 与 B 有交集" },
      { left: "所有 A 都不是 B", right: "A 与 B 不相交" },
      { left: "有的 A 不是 B", right: "A 有一部分在 B 外" },
    ],
  },
];

const LUNZHENG: CheatsheetSection[] = [
  {
    id: "structure",
    title: "论证结构",
    rows: [
      { left: "论据", right: "支持结论的理由 / 数据 / 实验" },
      { left: "结论", right: "作者最终要你相信的判断" },
      { left: "背景", right: "交代话题，不承担推理" },
      { left: "提问句", right: "问支持 / 削弱 / 前提 / 解释" },
    ],
  },
  {
    id: "two-sentence",
    title: "二句式两条母结构",
    rows: [
      { left: "论据 A→B，结论 A→C", right: "补 B→C" },
      { left: "论据 A→C，结论 B→C", right: "补 B→A" },
      { left: "只要 B 就 C / 只有 C 才 B", right: "都是 B→C" },
      { left: "只要 B 就 A / 只有 A 才 B", right: "都是 B→A" },
      { left: "一句式（无重复项）", right: "可直接支持结论" },
    ],
  },
  {
    id: "weaken",
    title: "削弱优先级",
    rows: [
      { left: "指出不同", right: "群体 / 指标 / 概念 / 时间范围" },
      { left: "另有他因", right: "引入能单独导致结果的原因" },
      { left: "因果倒置", right: "结果反过来导致原因" },
      { left: "前真后假", right: "原因成立但结果没发生" },
      { left: "举反例", right: "个例通常弱于机制/群体" },
      { left: "拆桥", right: "指出论据关键词推不出结论关键词" },
    ],
  },
  {
    id: "strengthen",
    title: "加强优先级",
    rows: [
      { left: "搭桥", right: "补上论据→结论的缺口" },
      { left: "排除他因", right: "说明没有别的因素干扰" },
      { left: "补充论据", right: "给论据再加一个支持事实" },
      { left: "解释机制", right: "说明 A 通过什么过程导致 B" },
      { left: "指出相同", right: "实验/调查/类比两组可比" },
    ],
  },
  {
    id: "causal",
    title: "因果方向",
    rows: [
      { left: "由因推果", right: "论据是因，结论是果（预言家）" },
      { left: "由果推因", right: "论据是果，结论是因（刑侦）" },
      { left: "由因推果削弱", right: "让结果不成立的他因" },
      { left: "由果推因削弱", right: "让结果成立的另一原因" },
    ],
  },
  {
    id: "question-types",
    title: "问法对照",
    rows: [
      { left: "支持 / 加强", right: "找能让结论更成立的一项" },
      { left: "削弱 / 质疑", right: "找能让结论更不成立的一项" },
      { left: "前提 / 假设", right: "找论证必须依赖的桥" },
      { left: "解释", right: "找能说明矛盾现象的一项" },
      { left: "选非", right: "先看清问「不能支持」还是「不能削弱」" },
      { left: "结论推出", right: "只推能必然成立的，不推可能" },
      { left: "评价", right: "找影响论证成立与否的关键问题" },
    ],
  },
];

const CHEATSHEETS: Record<string, CheatsheetSection[]> = {
  xingshi: XINGSHI,
  lunzheng: LUNZHENG,
};

export function getTutorialCheatsheet(
  tutorialKey: string,
): CheatsheetSection[] {
  return CHEATSHEETS[tutorialKey] ?? [];
}
