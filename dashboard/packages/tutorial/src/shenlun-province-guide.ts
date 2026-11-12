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

const GUIDES: Partial<Record<ShenlunBankProvince, ShenlunProvinceGuide>> = {
  "zhejiang-a": ZHEJIANG_GUIDE,
};

/** 江苏暂无独立考情卡；返回 null 时页面不渲染。 */
export function getShenlunProvinceGuide(
  province: ShenlunBankProvince,
): ShenlunProvinceGuide | null {
  return GUIDES[province] ?? null;
}
