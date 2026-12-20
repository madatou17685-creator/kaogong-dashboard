/**
 * 申论省份考情卡（M32）
 *
 * 只陈述已由题库资料证实的事实：
 *  - 年份 / 卷数 / 题量 / 分值 / 题型分布均来自 content/shenlun/bank/manifest.json，
 *    由 `shenlun-province-guide.test.ts` 逐项校验，卡片不另维护一套会漂移的数字；
 *  - 「短评」不是官方题型，按标题逐题统计并注明样本 n=15；
 *  - 复习顺序是学习路径建议，不是官方备考要求；
 *  - 不生成能力评分、不预测分数。
 */
import type { ShenlunBankProvince } from "./shenlun-bank.ts";

export interface ShenlunProvinceGuide {
  province: ShenlunBankProvince;
  label: string;
  years: readonly number[];
  missingYears: readonly number[];
  missingYearNote: string;
  papers: number;
  questions: number;
  questionsPerPaper: number;
  totalScore: number;
  scoreSplit: readonly number[];
  materialRange: {
    min: number;
    max: number;
    note: string;
  };
  questionTypes: readonly {
    type: string;
    count: number;
  }[];
  /** 按标题含「短评 / 微评论」逐题统计；不是官方题型分类。 */
  shortReview: {
    count: number;
    sampleSize: number;
    note: string;
  };
  essay: {
    questionId: "q3" | "q4";
    ordinal: 3 | 4;
    score: number;
    wordLimitLabel: string;
    wordLimitNote: string;
  };
  comparison: readonly string[];
  /** 学习路径建议，不是官方备考要求。 */
  reviewSteps: readonly string[];
  dataNote: string;
}

const ZHEJIANG_GUIDE: ShenlunProvinceGuide = {
  province: "zhejiang-a",
  label: "浙江 A",
  years: [2021, 2023, 2024, 2025, 2026],
  missingYears: [2022],
  missingYearNote: "2022 年浙江 A 卷粉笔题库未收录，保持缺卷，不补造。",
  papers: 5,
  questions: 15,
  questionsPerPaper: 3,
  totalScore: 100,
  scoreSplit: [20, 30, 50],
  materialRange: {
    min: 7,
    max: 10,
    note: "材料份数随卷变化；当前 5 卷为 7–10 份，不写死固定值。",
  },
  questionTypes: [
    { type: "归纳概括", count: 1 },
    { type: "综合分析", count: 1 },
    { type: "公文写作", count: 8 },
    { type: "综合写作", count: 5 },
  ],
  shortReview: {
    count: 4,
    sampleSize: 15,
    note: "按标题含「短评 / 微评论」逐题统计，n=15；不是官方题型分类。",
  },
  essay: {
    questionId: "q3",
    ordinal: 3,
    score: 50,
    wordLimitLabel: "1000–1200字",
    wordLimitNote: "2021 卷原文使用「1000~1200字」，其余卷为「1000-1200字」。",
  },
  comparison: [
    "江苏 A 每卷 4 题；浙江 A 每卷 3 题。",
    "本题库浙江 15 题中，公文写作 8 题；短评 / 微评论按标题统计 4 题（n=15）。",
    "浙江大作文为 Q3、50 分；江苏大作文为 Q4、40 分。",
  ],
  reviewSteps: [
    "公文 / 短评专项",
    "整卷作答",
    "Q3 大作文拆题与成文",
    "自评复盘",
  ],
  dataNote:
    "卷数 / 题量 / 分值 / 题型分布来自本机题库 manifest；题型为逐题标注，样本 n=15。",
};

const GUANGDONG_GUIDE: ShenlunProvinceGuide = {
  province: "guangdong",
  label: "广东",
  years: [2024, 2025, 2026],
  missingYears: [],
  missingYearNote: "2024–2026 年广东省考省市卷与县镇卷共 6 套完整收录，无缺卷。",
  papers: 6,
  questions: 18,
  questionsPerPaper: 3,
  totalScore: 100,
  scoreSplit: [20, 30, 50],
  materialRange: {
    min: 8,
    max: 8,
    note: "材料份数随卷变化；当前 2024–2026 年 6 卷均为 8 份，不写死为永久固定值。",
  },
  questionTypes: [
    { type: "归纳概括", count: 6 },
    { type: "提出对策", count: 4 },
    { type: "公文写作", count: 2 },
    { type: "综合写作", count: 6 },
  ],
  shortReview: {
    count: 0,
    sampleSize: 18,
    note: "按标题含「短评 / 微评论」逐题统计，n=18；广东题型以归纳概括、问题+对策/调研汇报与议论文为主。",
  },
  essay: {
    questionId: "q3",
    ordinal: 3,
    score: 50,
    wordLimitLabel: "800–1000字 / 1000字左右",
    wordLimitNote: "省市卷原文为「1000字左右」，县镇卷原文为「800-1000字」。",
  },
  comparison: [
    "浙江 A 与广东每卷均 3 题（20 / 30 / 50 分）；江苏 A 每卷 4 题（机构参考估分 20 / 20 / 20 / 40 分）。",
    "2024 年起广东省考官方分类定名为《申论一》（省市综合管理，本题库标为省市卷）与《申论二》（县镇综合管理及法检监所，本题库标为县镇卷）；另设《行政执法专业和申论》《公安专业和申论》合卷，不考 50 分大作文。",
    "广东 Q1（20 分 ≤200 字）稳定考归纳概括，Q2（30 分 ≤300 字）高频考「问题＋对策」或调研汇报主要内容，字数比江浙更紧；Q3 大作文（50 分）省市卷 1000 字左右、县镇卷 800–1000 字，推荐 5 段三分论点扎实写透。",
  ],
  reviewSteps: [
    "Q1 200 字极致压字概括",
    "Q2 问题+对策核销训练（含局部汇报免头尾）",
    "150 分钟整卷区分《申论一》省市 /《申论二》县镇模考",
    "Q3 三分论点（省市 1000 字 / 县镇 800–1000 字）扣材实证复盘",
  ],
  dataNote:
    "卷数 / 题量 / 分值 / 题型分布来自本机题库 manifest；样本 n=18（对应官方《申论一》《申论二》，不含执法/公安专业合卷）。",
};

const JIANGSU_GUIDE: ShenlunProvinceGuide = {
  province: "jiangsu-a",
  label: "江苏 A",
  years: [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
  missingYears: [],
  missingYearNote:
    "2022–2025 年江苏 A 卷为完整原卷；2026 年卷为回忆重构参考卷；2017–2021 年按分类真题收录部分单题，保持缺题不补造。",
  papers: 10,
  questions: 28,
  questionsPerPaper: 4,
  totalScore: 100,
  scoreSplit: [20, 20, 20, 40],
  materialRange: {
    min: 1,
    max: 8,
    note: "材料份数随卷变化；完整卷为 7–8 份，早年部分收录单题卷为 1–7 份，不写死固定值。",
  },
  questionTypes: [
    { type: "归纳概括", count: 5 },
    { type: "综合分析", count: 8 },
    { type: "公文写作", count: 9 },
    { type: "综合写作", count: 6 },
  ],
  shortReview: {
    count: 0,
    sampleSize: 28,
    note: "按标题含「短评 / 微评论」逐题统计，n=28；江苏 A 重综合分析、公文写作与归纳概括。",
  },
  essay: {
    questionId: "q4",
    ordinal: 4,
    score: 40,
    wordLimitLabel: "1000字左右",
    wordLimitNote: "2021–2026 年 Q4 大作文均稳定为 40 分、1000字左右。",
  },
  comparison: [
    "江苏 A 完整卷每卷 4 题（官方仅公布总分 100 分，机构参考估分 20 / 20 / 20 / 40 分）；浙江 A 与广东每卷均 3 题（20 / 30 / 50 分）。",
    "江苏 A 前三题单题节奏紧凑，常考「一段话」高密概括、词句/观点/对比综合分析及多类务实应用公文。",
    "江苏大作文为 Q4、40 分，分值低于浙粤（50 分），需把前 3 道小题合计约 60 分的踩点率守牢。",
  ],
  reviewSteps: [
    "Q1–Q3 小题均分时间（每题控制在 25 分钟内）",
    "高频公文格式与角色口径专项打磨",
    "综合分析表层释义→深层原因/对策层次梳理",
    "150 分钟完整套卷模考 + 错因档案复盘",
  ],
  dataNote:
    "卷数 / 题量 / 题型分布来自本机题库 manifest（样本 n=28）；江苏单题分值为机构参考估分（官方不公布单题分值），2026 卷为回忆重构卷供参考。",
};

const GUIDES: Partial<Record<ShenlunBankProvince, ShenlunProvinceGuide>> = {
  "jiangsu-a": JIANGSU_GUIDE,
  "zhejiang-a": ZHEJIANG_GUIDE,
  guangdong: GUANGDONG_GUIDE,
};

/** 读取江苏 A / 浙江 A / 广东考情指导卡。 */
export function getShenlunProvinceGuide(
  province: ShenlunBankProvince,
): ShenlunProvinceGuide | null {
  return GUIDES[province] ?? null;
}

/** 国考蓝图下的诚实定位提示（当前工坊主攻江浙粤三省联备，国考暂复用通用题型方法） */
export const GUOKAO_SHENLUN_SCOPE_NOTE =
  "当前申论真题库主攻「广东 / 江苏 A / 浙江 A」三省联备（61 道真题，暂未收录国考原卷）。国考（副省 / 地市 / 行政执法）可复用本工坊五大母题底层方法；若备考国考行政执法卷，请额外注意第 5 题常考 800–1000 字大型公文/讲话稿而非传统议论文。";
