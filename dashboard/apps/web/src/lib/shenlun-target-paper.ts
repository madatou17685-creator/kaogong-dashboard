/**
 * 申论目标卷（M24.9 / M31，客户端安全纯函数）
 *
 * - 江苏沿用旧 key `kg:shenlun-hub:v1:target` 与旧 payload，兼容已有数据；
 * - 浙江使用 `kg:shenlun-hub:v1:target:zhejiang-a`，两省互不读写；
 * - 完整卷集合由当前省切片 manifest 派生，不再用固定江苏 ID 判断所有完整卷；
 * - currentPaper 链固定为 active → 最近 completed → target → 该省默认卷，
 *   每一级都必须属于当前省完整卷；
 * - 计划链接映射只服务江苏 4 周计划：目标卷不是江苏完整卷时退回江苏默认卷，
 *   绝不把 `jiangsu-a-2025/q4` 映射成不存在的浙江 q4。
 */
import {
  SHENLUN_BANK_PROVINCE_META,
  sliceShenlunBankManifest,
} from "@kg/tutorial/shenlun-bank-meta";
import type {
  ShenlunBankManifest,
  ShenlunBankProvince,
} from "@kg/tutorial/shenlun-bank";

export const SHENLUN_TARGET_PAPER_KEY = "kg:shenlun-hub:v1:target";
export const SHENLUN_TARGET_PAPER_SCHEMA_VERSION = 1;
export const DEFAULT_SHENLUN_TARGET_PAPER_ID = "jiangsu-a-2026";

/**
 * 江苏 A 5 套完整卷。
 *
 * M31 起仅用于：
 *  - 江苏旧 key / 方法页计划链接的默认上下文；
 *  - 无 manifest 可用的纯函数兜底。
 * 页面选择当前卷时必须传当前省切片 manifest 派生的 `completePaperIds`。
 * SLX-10 会逐项对照 manifest 江苏切片。
 */
export const SHENLUN_COMPLETE_PAPER_IDS = [
  "jiangsu-a-2026",
  "jiangsu-a-2025",
  "jiangsu-a-2024",
  "jiangsu-a-2023",
  "jiangsu-a-2022",
] as const;

const JIANGSU_COMPLETE_SET = new Set<string>(SHENLUN_COMPLETE_PAPER_IDS);

const TARGET_PAPER_KEYS: Record<ShenlunBankProvince, string> = {
  "jiangsu-a": SHENLUN_TARGET_PAPER_KEY,
  "zhejiang-a": `${SHENLUN_TARGET_PAPER_KEY}:zhejiang-a`,
};

export interface ShenlunTargetPaperContext {
  province: ShenlunBankProvince;
  /** 必须来自 `sliceShenlunBankManifest(manifest, province).papers.filter(complete)` */
  completePaperIds: readonly string[];
}

export const JIANGSU_TARGET_PAPER_CONTEXT: ShenlunTargetPaperContext = {
  province: "jiangsu-a",
  completePaperIds: SHENLUN_COMPLETE_PAPER_IDS,
};

export interface ShenlunTargetPaperV1 {
  schemaVersion: 1;
  paperId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 目标卷存储 key：江苏保持旧 key，其他省按省份后缀隔离。 */
export function shenlunTargetPaperKey(
  province: ShenlunBankProvince = "jiangsu-a",
): string {
  return TARGET_PAPER_KEYS[province];
}

/** 从完整 manifest 构造某省上下文；页面优先使用这个入口。 */
export function buildShenlunTargetPaperContext(
  manifest: ShenlunBankManifest,
  province: ShenlunBankProvince,
): ShenlunTargetPaperContext {
  return {
    province,
    completePaperIds: sliceShenlunBankManifest(manifest, province).papers
      .filter((paper) => paper.complete)
      .map((paper) => paper.paperId),
  };
}

export function shenlunDefaultPaperId(
  context: ShenlunTargetPaperContext,
): string {
  return SHENLUN_BANK_PROVINCE_META[context.province].defaultPaperId;
}

/**
 * 完整卷判定必须同时满足：
 *  1. 在调用方给出的当前省完整卷集合内；
 *  2. paperId 带当前省前缀（防调用方误传另一省集合）。
 */
export function isShenlunCompletePaperId(
  value: string,
  context: ShenlunTargetPaperContext = JIANGSU_TARGET_PAPER_CONTEXT,
): boolean {
  return (
    context.completePaperIds.includes(value) &&
    value.startsWith(`${context.province}-`)
  );
}

/** 坏 JSON / 非 v1 / 非当前省完整卷 / 空 id 一律返回 null，由调用方回退该省默认卷。 */
export function parseShenlunTargetPaper(
  raw: string | null,
  context: ShenlunTargetPaperContext = JIANGSU_TARGET_PAPER_CONTEXT,
): string | null {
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
    !isShenlunCompletePaperId(parsed.paperId, context)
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

/**
 * 设置目标卷的唯一写入口：只返回当前省 key + 已校验 paperId。
 * 返回 null 表示拒绝写入（他省 / 部分卷 / 未知卷），调用方不得清空任何存储。
 */
export function resolveShenlunTargetPaperWrite(
  paperId: string,
  context: ShenlunTargetPaperContext,
): { key: string; paperId: string } | null {
  if (!isShenlunCompletePaperId(paperId, context)) return null;
  return { key: shenlunTargetPaperKey(context.province), paperId };
}

/** active → 最近 completed → target → 该省默认卷；任何非当前省完整卷都跳过。 */
export function selectShenlunCurrentPaperId({
  activePaperId,
  completedPaperId,
  targetPaperId,
  context = JIANGSU_TARGET_PAPER_CONTEXT,
}: {
  activePaperId: string | null;
  completedPaperId: string | null;
  targetPaperId: string | null;
  context?: ShenlunTargetPaperContext;
}): string {
  for (const candidate of [activePaperId, completedPaperId, targetPaperId]) {
    if (candidate && isShenlunCompletePaperId(candidate, context)) {
      return candidate;
    }
  }
  return shenlunDefaultPaperId(context);
}

/**
 * 计划第 4 周的 2025 固定链接渲染时映射到目标卷；不改 SHENLUN_PLAN_WEEKS 原文。
 *
 * 只接受江苏完整卷作为映射目标；传入浙江 target 时按江苏默认卷处理，
 * 保证不会生成浙江不存在的 q4。
 */
export function resolveShenlunPlanHref(
  href: string | null | undefined,
  targetPaperId: string | null,
): string | null {
  if (!href) return null;
  const target =
    targetPaperId && JIANGSU_COMPLETE_SET.has(targetPaperId)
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
