/**
 * 申论学习中心 · 共用清单定义（M19.5）
 *
 * 唯一源：A–H 错因分类、4 道真题元数据、4 周训练计划。
 * course.ts（slm-16 / slm-17）、两个勾选组件、hub 错题本与计划区都从这里取，
 * 不在页面或组件里复制第二份。
 *
 * 本文件只描述数据，不读写文件、不依赖 React、不访问 localStorage。
 */

export interface ShenlunErrorChecklistItemDef {
  code: string;
  label: string;
}

export interface ShenlunErrorChecklistCategoryDef {
  code: string;
  title: string;
  items: readonly ShenlunErrorChecklistItemDef[];
}

export interface ShenlunErrorRetiredCodeDef {
  code: string;
  mergedInto: string;
  reason: string;
}

export interface ShenlunErrorQuestionDef {
  questionId: string;
  ordinal: number;
  label: string;
}

/** 与 content/shenlun/src/paper.json 的 paperId 一致；不编造第二套卷。 */
export const SHENLUN_ERROR_PAPER_ID = "jiangsu-a-2025";

/** 四题元数据只用于选择错题归属；题干/答案仍以真题卷为准。 */
export const SHENLUN_ERROR_QUESTIONS: readonly ShenlunErrorQuestionDef[] = [
  { questionId: "q1", ordinal: 1, label: "第 1 题 · 归纳概括" },
  { questionId: "q2", ordinal: 2, label: "第 2 题 · 综合分析" },
  { questionId: "q3", ordinal: 3, label: "第 3 题 · 公文写作" },
  { questionId: "q4", ordinal: 4, label: "第 4 题 · 综合写作" },
];

/**
 * A–H 分类。H2「分论点并列无递进」已并入 C4「层次不分明」，
 * 不进入 items，避免同一问题被独立记录两次。
 */
export const SHENLUN_ERROR_CATEGORIES: readonly ShenlunErrorChecklistCategoryDef[] =
  [
    {
      code: "A",
      title: "找点",
      items: [
        { code: "A1", label: "漏采分点" },
        { code: "A2", label: "找错位置" },
        { code: "A3", label: "自我脑补" },
        { code: "A4", label: "未用材料原词" },
      ],
    },
    {
      code: "B",
      title: "归并",
      items: [
        { code: "B1", label: "无统一句式" },
        { code: "B2", label: "分类逻辑混乱" },
        { code: "B3", label: "条数不当" },
        { code: "B4", label: "未按材料骨架归类" },
      ],
    },
    {
      code: "C",
      title: "结构",
      items: [
        { code: "C1", label: "总括句误用" },
        { code: "C2", label: "总括与分论不对应" },
        { code: "C3", label: "段落比例失衡" },
        { code: "C4", label: "层次不分明" },
        { code: "C5", label: "第三层展开不足" },
      ],
    },
    {
      code: "D",
      title: "要素",
      items: [
        { code: "D1", label: "漏要素" },
        { code: "D2", label: "要素配对错乱" },
        { code: "D3", label: "对策无来源" },
        { code: "D4", label: "影响层级不足" },
      ],
    },
    {
      code: "E",
      title: "材料",
      items: [
        { code: "E1", label: "未扣材料" },
        { code: "E2", label: "范围找错" },
      ],
    },
    {
      code: "F",
      title: "表述",
      items: [
        { code: "F1", label: "口语化" },
        { code: "F2", label: "字数违规" },
        { code: "F3", label: "未落实形式要求" },
      ],
    },
    {
      code: "G",
      title: "立意",
      items: [
        { code: "G1", label: "偏题跑题" },
        { code: "G2", label: "标题与总论点不一致" },
        { code: "G3", label: "无明确中心论点" },
        { code: "G4", label: "中心论点虚化" },
      ],
    },
    {
      code: "H",
      title: "论证",
      items: [
        { code: "H1", label: "只举未证" },
        { code: "H3", label: "论证深度不足" },
        { code: "H4", label: "素材陈旧" },
      ],
    },
  ];

export const SHENLUN_ERROR_RETIRED_CODES: readonly ShenlunErrorRetiredCodeDef[] = [
  {
    code: "H2",
    mergedInto: "C4",
    reason: "「分论点并列无递进」已并入 C4「层次不分明」，不再独立计数。",
  },
];

const ACTIVE_ERROR_CODES: ReadonlySet<string> = new Set(
  SHENLUN_ERROR_CATEGORIES.flatMap((category) =>
    category.items.map((item) => item.code),
  ),
);

/** H2 与未知编号都不允许新增；解析时也按此过滤。 */
export function isActiveShenlunErrorCode(code: string): boolean {
  return ACTIVE_ERROR_CODES.has(code.trim());
}

export function shenlunErrorCodeLabel(code: string): string | null {
  const trimmed = code.trim();
  for (const category of SHENLUN_ERROR_CATEGORIES) {
    const item = category.items.find((entry) => entry.code === trimmed);
    if (item) return item.label;
  }
  return null;
}

export function shenlunErrorCategoryTitle(code: string): string | null {
  const trimmed = code.trim();
  const category = SHENLUN_ERROR_CATEGORIES.find((entry) =>
    entry.items.some((item) => item.code === trimmed),
  );
  return category?.title ?? null;
}

export interface ShenlunPlanItemDef {
  itemId: string;
  label: string;
  /** 本教程内目标页；构建时校验必须真实存在。 */
  targetPageId?: string;
  /** 跨教程文字链接；不写进 cta-panel.targetPageId。 */
  href?: string;
}

export interface ShenlunPlanWeekDef {
  week: 1 | 2 | 3 | 4;
  title: string;
  note: string;
  items: readonly ShenlunPlanItemDef[];
}

/** 4 周共 20 项：5 + 4 + 5 + 6。 */
export const SHENLUN_PLAN_WEEKS: readonly ShenlunPlanWeekDef[] = [
  {
    week: 1,
    title: "通用方法 + 归纳概括",
    note: "产出：每天 1 道归纳题，套「五步作答」。",
    items: [
      { itemId: "slm-02", label: "申论底层：材料至上与采分点", targetPageId: "slm-02" },
      { itemId: "slm-03", label: "审题：题干四要素", targetPageId: "slm-03" },
      { itemId: "slm-04", label: "阅读：8 类信号词与两种关系", targetPageId: "slm-04" },
      { itemId: "slm-05", label: "作答铁律：句子、字数、概括词", targetPageId: "slm-05" },
      { itemId: "slm-06", label: "归纳概括题", targetPageId: "slm-06" },
    ],
  },
  {
    week: 2,
    title: "综合分析、对策启示、公文写作",
    note: "产出：三种题型各 2 道，用双视角对照。",
    items: [
      { itemId: "slm-07", label: "综合分析题", targetPageId: "slm-07" },
      { itemId: "slm-08", label: "对策启示题", targetPageId: "slm-08" },
      { itemId: "slm-09", label: "公文写作题", targetPageId: "slm-09" },
      { itemId: "slm-10", label: "双视角：小马哥 vs 白鹭", targetPageId: "slm-10" },
    ],
  },
  {
    week: 3,
    title: "大作文",
    note: "产出：完整写 2 篇，按累进四类文自评。",
    items: [
      { itemId: "slm-11", label: "袁东总纲：累进四类文", targetPageId: "slm-11" },
      { itemId: "slm-12", label: "主题类型：单/双/多与 AB/ABC", targetPageId: "slm-12" },
      { itemId: "slm-13", label: "标题、总论点与开头", targetPageId: "slm-13" },
      { itemId: "slm-14", label: "分论点与论证", targetPageId: "slm-14" },
      { itemId: "slm-15", label: "结尾、范文拆解与进阶档", targetPageId: "slm-15" },
    ],
  },
  {
    week: 4,
    title: "真题卷 + 复盘",
    note: "产出：按题限时作答 4 题，再做全卷复盘；错因只记本机，不进入行测错题本。",
    items: [
      {
        itemId: "shenlun-q1",
        label: "真题第 1 题 · 归纳概括",
        href: "/shenlun/q/jiangsu-a-2025/q1",
      },
      {
        itemId: "shenlun-q2",
        label: "真题第 2 题 · 综合分析",
        href: "/shenlun/q/jiangsu-a-2025/q2",
      },
      {
        itemId: "shenlun-q3",
        label: "真题第 3 题 · 公文写作",
        href: "/shenlun/q/jiangsu-a-2025/q3",
      },
      {
        itemId: "shenlun-q4",
        label: "真题第 4 题 · 综合写作",
        href: "/shenlun/q/jiangsu-a-2025/q4",
      },
      { itemId: "slm-16", label: "按 A–H 归档错因", targetPageId: "slm-16" },
      {
        itemId: "shenlun-c3-p0",
        label: "全卷复盘 · 对照 4 题",
        href: "/shenlun/papers/jiangsu-a-2025",
      },
    ],
  },
];

export const SHENLUN_PLAN_TOTAL_ITEMS = SHENLUN_PLAN_WEEKS.reduce(
  (sum, week) => sum + week.items.length,
  0,
);
