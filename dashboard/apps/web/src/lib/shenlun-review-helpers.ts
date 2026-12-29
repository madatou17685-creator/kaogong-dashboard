import type { ShenlunUnifiedErrorCause } from "@kg/db";
import {
  getShenlunErrorCausePrescription,
  type ShenlunErrorCausePrescription,
} from "@kg/tutorial/shenlun-curriculum";
import { SHENLUN_ERROR_CAUSE_META } from "./shenlun2-types.ts";

export interface ShenlunErrorArchiveItemLike {
  itemKind: string;
  errorCauses: readonly string[];
}

export interface ShenlunErrorCauseProfileEntry {
  key: string;
  cause: string;
  isEssay: boolean;
  scopeTag: "小题" | "大作文";
  count: number;
  label: string;
  prescription: ShenlunErrorCausePrescription;
}

/**
 * 按「错因 × 题型语境（小题 vs 大作文）」独立聚合错因处方，
 * 避免公文「格式硬伤」与大作文「结构/格式硬伤」并存时互相吞并、只开出一边处方。
 */
export function buildShenlunErrorCauseProfile(
  items: readonly ShenlunErrorArchiveItemLike[],
  limit = 6,
): ShenlunErrorCauseProfileEntry[] {
  const counts = new Map<
    string,
    { cause: string; isEssay: boolean; count: number }
  >();

  for (const item of items) {
    const isEssay = item.itemKind === "essay_criterion";
    for (const cause of item.errorCauses) {
      const key = `${cause}::${isEssay ? "essay" : "small"}`;
      const cur = counts.get(key) ?? { cause, isEssay, count: 0 };
      cur.count += 1;
      counts.set(key, cur);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      // 同频时小题前置，保证处方排序确定性
      return Number(a[1].isEssay) - Number(b[1].isEssay);
    })
    .slice(0, limit)
    .map(([key, stat]) => {
      const typedCause = stat.cause as ShenlunUnifiedErrorCause;
      return {
        key,
        cause: stat.cause,
        isEssay: stat.isEssay,
        scopeTag: stat.isEssay ? "大作文" : "小题",
        count: stat.count,
        label: SHENLUN_ERROR_CAUSE_META[typedCause]?.label ?? stat.cause,
        prescription: getShenlunErrorCausePrescription(stat.cause, {
          isEssay: stat.isEssay,
        }),
      };
    });
}

export interface RecommendableShenlunLessonRow {
  slug: string;
  order: number;
  status: string;
}

export interface ShenlunNextLessonRecommendation<
  T extends RecommendableShenlunLessonRow,
> {
  lesson: T;
  reason: "error-cause" | "sequence" | "completed";
  errorCauseLabel: string | null;
  errorCauseScope: "小题" | "大作文" | null;
  errorCauseCount: number;
}

/**
 * 首页学习路径推荐：
 *  1) 优先匹配「精修复盘」高频失分错因对应的未过关课节（与病历闭环联动）；
 *  2) 否则按 01 → 15 课节前置顺序推荐第一讲未过关课（不再因随手翻看第 15 讲而锁死在末讲）。
 */
export function pickRecommendedNextShenlunLesson<
  T extends RecommendableShenlunLessonRow,
>(
  lessonRows: readonly T[],
  errorProfile: readonly ShenlunErrorCauseProfileEntry[],
): ShenlunNextLessonRecommendation<T> {
  const bySlug = new Map(lessonRows.map((r) => [r.slug, r]));

  for (const entry of errorProfile) {
    const target = bySlug.get(entry.prescription.slug);
    if (target && target.status !== "mastered") {
      return {
        lesson: target,
        reason: "error-cause",
        errorCauseLabel: entry.label,
        errorCauseScope: entry.scopeTag,
        errorCauseCount: entry.count,
      };
    }
  }

  const ordered = [...lessonRows].sort((a, b) => a.order - b.order);
  const firstUnmastered = ordered.find((r) => r.status !== "mastered");
  if (firstUnmastered) {
    return {
      lesson: firstUnmastered,
      reason: "sequence",
      errorCauseLabel: null,
      errorCauseScope: null,
      errorCauseCount: 0,
    };
  }

  return {
    lesson: ordered[0]!,
    reason: "completed",
    errorCauseLabel: null,
    errorCauseScope: null,
    errorCauseCount: 0,
  };
}

/**
 * 从二稿（或最新提交稿）正文中切分可供一键收入个人闪卡的候选金句/规范句（10–120 字，去重，最多 maxCount 条）。
 */
export function extractCandidateGoldSentences(
  answerText: string,
  maxCount = 12,
): string[] {
  if (!answerText || !answerText.trim()) return [];
  const rawParts = answerText.split(/[。！？\n]+/u);
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of rawParts) {
    const cleaned = raw
      .replace(/^\s*(?:[（(]?[一二三四五六七八九十\d]+[）)、.．:：]|[•·\-—]+)\s*/u, "")
      .replace(/\s+/gu, " ")
      .trim();
    if (cleaned.length < 10 || cleaned.length > 120) continue;
    // 跳过纯占位模板句
    if (/^【[^】]+】$/u.test(cleaned)) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= maxCount) break;
  }

  return out;
}
