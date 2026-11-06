/**
 * 申论目标卷（M24.9，客户端安全纯函数）
 *
 * 只允许 5 套完整卷；存储 key 独立为 `kg:shenlun-hub:v1:target`。
 * currentPaper 链固定为 active → 最近 completed → target → 默认 2026。
 */
export const SHENLUN_TARGET_PAPER_KEY = "kg:shenlun-hub:v1:target";
export const SHENLUN_TARGET_PAPER_SCHEMA_VERSION = 1;
export const DEFAULT_SHENLUN_TARGET_PAPER_ID = "jiangsu-a-2026";

/** 与 manifest.papers[complete=true] 一致；SLX-10 会逐项对照 manifest。 */
export const SHENLUN_COMPLETE_PAPER_IDS = [
  "jiangsu-a-2026",
  "jiangsu-a-2025",
  "jiangsu-a-2024",
  "jiangsu-a-2023",
  "jiangsu-a-2022",
] as const;

const COMPLETE_PAPER_SET = new Set<string>(SHENLUN_COMPLETE_PAPER_IDS);

export interface ShenlunTargetPaperV1 {
  schemaVersion: 1;
  paperId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isShenlunCompletePaperId(value: string): boolean {
  return COMPLETE_PAPER_SET.has(value);
}

/** 坏 JSON / 非 v1 / 非完整卷 / 空 id 一律返回 null，由调用方回退 2026。 */
export function parseShenlunTargetPaper(raw: string | null): string | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !isRecord(parsed) ||
    parsed.schemaVersion !== SHENLUN_TARGET_PAPER_SCHEMA_VERSION ||
    typeof parsed.paperId !== "string" ||
    !isShenlunCompletePaperId(parsed.paperId)
  ) {
    return null;
  }
  return parsed.paperId;
}

export function serializeShenlunTargetPaper(paperId: string): string {
  const value: ShenlunTargetPaperV1 = {
    schemaVersion: SHENLUN_TARGET_PAPER_SCHEMA_VERSION,
    paperId,
  };
  return JSON.stringify(value);
}

/** active → 最近 completed → target → 2026；传入 id 不是完整卷时跳过。 */
export function selectShenlunCurrentPaperId({
  activePaperId,
  completedPaperId,
  targetPaperId,
}: {
  activePaperId: string | null;
  completedPaperId: string | null;
  targetPaperId: string | null;
}): string {
  if (activePaperId && isShenlunCompletePaperId(activePaperId)) {
    return activePaperId;
  }
  if (completedPaperId && isShenlunCompletePaperId(completedPaperId)) {
    return completedPaperId;
  }
  if (targetPaperId && isShenlunCompletePaperId(targetPaperId)) {
    return targetPaperId;
  }
  return DEFAULT_SHENLUN_TARGET_PAPER_ID;
}

/** 计划第 4 周的 2025 固定链接渲染时映射到目标卷；不改 SHENLUN_PLAN_WEEKS 原文。 */
export function resolveShenlunPlanHref(
  href: string | null | undefined,
  targetPaperId: string | null,
): string | null {
  if (!href) return null;
  const target =
    targetPaperId && isShenlunCompletePaperId(targetPaperId)
      ? targetPaperId
      : DEFAULT_SHENLUN_TARGET_PAPER_ID;
  const question = /^\/shenlun\/q\/jiangsu-a-2025\/(q[1-4])$/u.exec(href);
  if (question?.[1]) {
    return `/shenlun/q/${target}/${question[1]}`;
  }
  if (href === "/shenlun/papers/jiangsu-a-2025") {
    return `/shenlun/papers/${target}`;
  }
  return href;
}
