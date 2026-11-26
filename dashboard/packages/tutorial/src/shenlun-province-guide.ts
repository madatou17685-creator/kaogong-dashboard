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
    questionId: "q3";
    ordinal: 3;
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
    "浙江 A 与广东每卷均 3 题（20 / 30 / 50 分）；江苏 A 每卷 4 题（20 / 20 / 20 / 40 分）。",
    "广东 Q1（20 分 ≤200 字）稳定考归纳概括，Q2（30 分 ≤300 字）高频考「问题＋对策」或调研汇报主要内容，字数比江浙更紧。",
    "广东大作文为 Q3、50 分，省市卷（1000 字左右）偏重科技/产业/绿色转型，县镇卷（800-1000 字）紧扣「百千万工程」与乡村振兴。",
  ],
  reviewSteps: [
    "Q1 200 字极致压字概括",
    "Q2 问题+对策一一对应训练",
    "150 分钟整卷区分省市/县镇模考",
    "Q3 袁东四分论点模板对照复盘",
  ],
  dataNote:
    "卷数 / 题量 / 分值 / 题型分布来自本机题库 manifest；题型为逐题标注，样本 n=18。",
};

const GUIDES: Partial<Record<ShenlunBankProvince, ShenlunProvinceGuide>> = {
  "zhejiang-a": ZHEJIANG_GUIDE,
  guangdong: GUANGDONG_GUIDE,
};

/** 江苏暂无独立考情卡；返回 null 时页面不渲染。 */
export function getShenlunProvinceGuide(
  province: ShenlunBankProvince,
): ShenlunProvinceGuide | null {
  return GUIDES[province] ?? null;
}
