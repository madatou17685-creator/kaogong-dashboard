/**
 * 2026 参考答案显示映射（M24.10，纯函数）
 *
 * 只改 UI 文案；不改 references 源 JSON、organization/notes、questionHash。
 */
import type { ShenlunBankAnswerOrigin } from "@kg/tutorial";

export interface ShenlunReferenceLabelInput {
  organization: string;
  year: number;
  answerOrigin: ShenlunBankAnswerOrigin | null | undefined;
}

export function resolveShenlunReferenceLabel({
  organization,
  year,
  answerOrigin,
}: ShenlunReferenceLabelInput): string {
  if (year !== 2026 || answerOrigin !== "public-analysis") {
    return organization;
  }
  if (organization.includes("小马哥")) return "小马哥方法·改写";
  if (organization.includes("白鹭")) return "白鹭方法·改写";
  if (organization.includes("唐棣") || organization.includes("网络公开解析")) {
    return "网络公开解析（唐棣）";
  }
  return organization;
}

/**
 * 浙江粉笔导出文件的 sourceName 是文件名，不是机构名；
 * 展示层统一映射为「粉笔题库（导出）」，不改 references 源数据。
 */
export function resolveShenlunReferenceDisplayName(
  organization: string,
): string {
  if (
    /^\d{4}年浙江省公考/u.test(organization) &&
    organization.includes("答案与解析")
  ) {
    return "粉笔题库（导出）";
  }
  return organization;
}

/** 2026 公开解析题的来源说明；其他题保持原“同源”口径。 */
export function resolveShenlunReferenceSourceLabel({
  answerOrigin,
  referenceGroupCount,
  fallback,
}: {
  answerOrigin: ShenlunBankAnswerOrigin | null | undefined;
  referenceGroupCount: number;
  fallback: string;
}): string {
  return answerOrigin === "public-analysis"
    ? `公开解析 + 改写参考 · ${referenceGroupCount} 组`
    : fallback;
}
