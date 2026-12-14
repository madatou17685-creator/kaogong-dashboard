import { richTextToPlain } from "../interactive-blocks.ts";
import type { RawQuestionHintTerms, RawRichParagraph } from "../raw-types.ts";
import type { PracticeQuestionIR, TeachBlockIR } from "../ir/types.ts";
import { YANYU_MIND_MAPS } from "./mind-maps.ts";
import { YANYU_STEP_DRILLS, YANYU_VISUAL_LABS } from "./step-drills.ts";
import { getYanyuExtraQuestions } from "./drills.ts";

/**
 * 将言语理解课节精确映射到 10 个互斥识别分类（与 apps/web/src/lib/practice-engine.ts 对齐）。
 */
export function resolveYanyuRecognitionCategoryKey(
  lessonId: string,
  stemPlain?: string,
): string {
  const s = stemPlain ?? "";
  if (lessonId.startsWith("yanyu-c1-") || lessonId.startsWith("yanyu-c2-")) {
    return "yy-center";
  }
  if (lessonId.startsWith("yanyu-c3-")) return "yy-policy";
  if (lessonId.startsWith("yanyu-c4-")) return "yy-turn-cause";
  if (lessonId === "yanyu-c5-p1") return "yy-center";
  if (lessonId.startsWith("yanyu-c5-")) return "yy-detail";
  if (lessonId.startsWith("yanyu-c6-")) return "yy-sentence-fill";
  if (lessonId.startsWith("yanyu-c7-")) return "yy-order";
  if (lessonId.startsWith("yanyu-c8-")) return "yy-cloze-base";
  if (lessonId.startsWith("yanyu-c9-")) return "yy-cloze-parallel";
  if (lessonId.startsWith("yanyu-c10-") || lessonId.startsWith("yanyu-c11-")) {
    return "yy-cloze-multi";
  }
  if (lessonId.startsWith("yanyu-c12-")) {
    if (s.includes("依次填入") || s.includes("画横线")) return "yy-trap";
    return "yy-trap";
  }
  return "yy-center";
}

/**
 * 从言语已有 sourceLabel 提取真实考题年份（支持 4 位年份如「2026 四川」与 2 位简称如「26 国考」）。
 * 绝不伪造年份：无法确定年份则返回 undefined。
 */
export function extractYanyuExamYear(sourceLabel: string): number | undefined {
  const fourDigit = sourceLabel.match(/\b(20[0-3]\d)\b/u);
  if (fourDigit) return Number(fourDigit[1]);
  const twoDigit = sourceLabel.match(
    /(?<!\d)(1[0-9]|2[0-6])\s*(?:国考|国家|联考|省考|行政执法|副省|地市|江苏|浙江|广东|四川|山东|河南|河北|安徽|福建|江西|湖北|湖南|山西|陕西|辽宁|吉林|黑龙江|云南|贵州|广西|海南|甘肃|青海|宁夏|新疆|内蒙古|北京|上海|天津|重庆|选调|事业|广州|深圳)/u,
  );
  if (twoDigit) return 2000 + Number(twoDigit[1]);
  return undefined;
}

const DISCOURSE_SIGNALS: readonly string[] = [
  // 转折 / 对比
  "但是",
  "然而",
  "事实上",
  "实际上",
  "其实",
  "不过",
  "相反",
  "反之",
  "并非",
  "却",
  // 因果 / 结论
  "正因如此",
  "由此可见",
  "总而言之",
  "综上所述",
  "因此",
  "所以",
  "因而",
  "可见",
  "总之",
  "导致",
  "使得",
  // 对策 / 必要条件
  "必须",
  "应当",
  "应该",
  "需要",
  "唯有",
  "只有",
  "才能",
  "亟须",
  "关键在于",
  "离不开",
  // 并列 / 递进
  "一方面",
  "另一方面",
  "与此同时",
  "此外",
  "同时",
  "不仅",
  "而且",
  "甚至",
  "既",
  "而是",
  "不是",
  // 举例 / 解释 / 排序指代
  "例如",
  "比如",
  "换言之",
  "也就是说",
  "这意味着",
  "这是因为",
  "这种",
  "这一",
  "这些",
  "其中",
  "其次",
  "首先",
  // 题型问法锚点
  "最适合做这段文字标题",
  "接下来最可能",
  "与原文相符",
  "与原文不相符",
  "意在说明",
  "主要强调",
  "语序正确",
  "依次填入",
];

/**
 * 为尚无 hintTerms 的言语原题自动提取题干中真实出现的话语信号词（保证 100% 为题干精确子串）。
 */
export function deriveYanyuHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const hits: string[] = [];
  for (const sig of DISCOURSE_SIGNALS) {
    if (plain.includes(sig) && !hits.some((h) => h.includes(sig))) {
      hits.push(sig);
      if (hits.length >= 4) break;
    }
  }

  // 兜底：若为纯短句逻辑填空/排序，提取引号内关键词或关键短语（确保在题干中真实存在）
  if (hits.length === 0) {
    const quoted = [...plain.matchAll(/[“「『]([^”」』]{2,8})[”」』]/gu)]
      .map((m) => m[1])
      .filter((s): s is string => Boolean(s));
    for (const q of quoted) {
      if (!hits.includes(q)) hits.push(q);
      if (hits.length >= 3) break;
    }
  }

  if (hits.length === 0) {
    const fallback = ["但", "而", "才", "最", "更", "、", "；"].find((ch) =>
      plain.includes(ch),
    );
    if (fallback && fallback.length >= 1) hits.push(fallback);
  }

  return hits.length > 0 ? { stem: hits } : undefined;
}

/**
 * 向言语课程 IR 的 teachBlocks 注入本节标配：
 *  1. 思维导图（mind-map，29/29 全覆盖，置入开篇总览位置）
 *  2. 交互教具（visual-lab，按核心章节挂载）
 *  3. 无剧透步进微练（step-drill，29/29 全覆盖，置入文末收口前）
 */
export function injectYanyuTeachBlocks(
  lessonId: string,
  blocks: readonly TeachBlockIR[],
): TeachBlockIR[] {
  const out = [...blocks];
  const hasMindMap = out.some(
    (b) => b.type === "diagram" && b.diagramKind === "mind-map",
  );
  const mindMap = YANYU_MIND_MAPS[lessonId];
  if (!hasMindMap && mindMap) {
    out.unshift(mindMap);
  }

  const visualLab = YANYU_VISUAL_LABS[lessonId];
  if (
    visualLab &&
    !out.some((b) => b.id === visualLab.id)
  ) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, visualLab);
    else out.push(visualLab);
  }

  const hasStepDrill = out.some(
    (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
  );
  const stepDrill = YANYU_STEP_DRILLS[lessonId];
  if (!hasStepDrill && stepDrill) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, stepDrill);
    else out.push(stepDrill);
  }

  return out;
}

export function appendYanyuExtraQuestions(
  lessonId: string,
  keypoints: string[],
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  const extras = getYanyuExtraQuestions(lessonId, keypoints);
  if (extras.length === 0) return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const merged = [...existing];
  for (const q of extras) {
    if (!seen.has(q.id)) {
      merged.push(q);
      seen.add(q.id);
    }
  }
  return merged;
}
