import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";

export interface ShenlunReviewItem {
  question: ShenlunBankManifest["questions"][number];
  weak: number;
  pending: number;
  lastReviewedAt: number | null;
}

export interface ShenlunReviewView {
  weak: ShenlunReviewItem[];
  pending: ShenlunReviewItem[];
  weakCount: number;
  pendingCount: number;
}

function byLatest(
  a: ShenlunReviewItem,
  b: ShenlunReviewItem,
  field: "weak" | "pending",
): number {
  if (b[field] !== a[field]) return b[field] - a[field];
  const aTime = a.lastReviewedAt ?? -1;
  const bTime = b.lastReviewedAt ?? -1;
  if (bTime !== aTime) return bTime - aTime;
  if (b.question.year !== a.question.year) {
    return b.question.year - a.question.year;
  }
  return a.question.ordinal - b.question.ordinal;
}

/**
 * 复盘页的待改进 / 待自评队列（M64.1，纯函数）
 *
 * 只读 `buildShenlunBankStats` 的逐题状态：
 * - weak = 最新一稿 partial/missed 要点数；
 * - pending = 最新一稿尚未自评的要点数；
 * - 不合并错题本，不计算正确率/掌握度。
 */
export function buildShenlunReviewView(
  manifest: ShenlunBankManifest,
  stats: ShenlunBankStats,
): ShenlunReviewView {
  const items = manifest.questions.map((question) => {
    const state = stats.questionStates[question.questionKey];
    return {
      question,
      weak: state?.weakPointIds.length ?? 0,
      pending: state?.unreviewedPointIds.length ?? 0,
      lastReviewedAt: state?.latest?.reviewCompletedAt ?? null,
    };
  });

  const weak = items
    .filter((item) => item.weak > 0)
    .sort((a, b) => byLatest(a, b, "weak"));
  const pending = items
    .filter((item) => item.pending > 0)
    .sort((a, b) => byLatest(a, b, "pending"));

  return {
    weak,
    pending,
    weakCount: weak.length,
    pendingCount: pending.length,
  };
}
