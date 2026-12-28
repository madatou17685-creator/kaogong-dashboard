/**
 * 题库客户端纯函数工具（零 Node 依赖，前后端共享）
 */
import type {
  QbankMaterial,
  QbankPublicMaterial,
  QbankPublicQuestion,
  QbankPublicSetData,
  QbankQuestion,
  QbankRevealedQuestion,
  QbankSetData,
} from "./types.ts";

/** 默认低正确率坑题阈值（参考正确率 < 60%） */
export const QBANK_PITFALL_ACCURACY_THRESHOLD = 60;

/** 图形推理 700 题归一化主分类（9 大类） */
export const TUXING_QBANK_CATEGORIES = [
  "位置规律",
  "样式规律",
  "属性规律",
  "数量规律",
  "图形关系",
  "黑白块",
  "汉字字母数字",
  "空间类",
  "复合考点",
] as const;

export const TUXING_QBANK_CATEGORY_SET: ReadonlySet<string> = new Set(
  TUXING_QBANK_CATEGORIES,
);

/**
 * 判断题目是否属于「低正确率坑题 / 难题与重点题」队列。
 */
export function isQbankPitfallQuestion(
  q: { isPitfall?: boolean; referenceAccuracy?: number },
  threshold: number = QBANK_PITFALL_ACCURACY_THRESHOLD,
): boolean {
  if (q.isPitfall === true) return true;
  if (typeof q.referenceAccuracy === "number") {
    return q.referenceAccuracy < threshold;
  }
  return false;
}

/**
 * 题库命名空间前缀，用于在 learning.db 中与现有 7 门行测教程严格隔离。
 */
export const QBANK_COURSE_PREFIX = "qbank:";

export function qbankCourseKey(bankKey: string): string {
  return `${QBANK_COURSE_PREFIX}${bankKey}`;
}

export function isQbankCourseKey(courseKey: string): boolean {
  return courseKey.startsWith(QBANK_COURSE_PREFIX);
}

/**
 * 从原文【题型分类】归一化为主分类桶。
 *
 * 优先级：
 *  1. 综合分析 / 比重
 *  2. 盐水类（混合增长率/十字交叉）归入「增长率」
 *  3. 平均数 / 平均类 / 平均值 / 倍数 / 比值 / 之比 → 「平均数与倍数」
 *  4. 增长量 / 增长率 / 基期
 *  5. 简单计算 / 查找比较 / 比较类 → 「简单计算与查找比较」
 *  6. 其余长尾特殊考点（如容斥问题）→ 「其他」
 */
export function normalizeQbankCategory(questionType: string): string {
  const text = questionType.trim();
  if (/综合分析/u.test(text)) return "综合分析";
  if (/比重/u.test(text)) return "比重";
  if (/平均数|倍数|比值/u.test(text)) return "平均数与倍数";
  if (/增长量|增量/u.test(text)) return "增长量";
  if (/增长率|增速|年均增长|拉动增长|贡献率|混合增长|盐水/u.test(text)) {
    return "增长率";
  }
  if (/基期/u.test(text)) return "基期";
  if (/平均类|平均值|之比/u.test(text)) return "平均数与倍数";
  if (/简单计算|查找比较|简单查找|简单判断|比较类/u.test(text)) {
    return "简单计算与查找比较";
  }
  return "其他";
}

/**
 * 数据层防剧透：剥离单题全部答案/正确率/题型/解析/花生批注/定位/交叉校验字段。
 */
export function stripQuestionSpoilers(q: QbankQuestion): QbankPublicQuestion {
  return {
    id: q.id,
    bankKey: q.bankKey,
    setNo: q.setNo,
    materialNo: q.materialNo,
    questionNo: q.questionNo,
    globalNo: q.globalNo,
    stem: q.stem,
    ...(q.stemMedia ? { stemMedia: q.stemMedia } : {}),
    options: q.options.map((opt) => ({
      key: opt.key,
      ...(opt.text !== undefined ? { text: opt.text } : {}),
      ...(opt.media ? { media: opt.media } : {}),
    })),
  };
}

/**
 * 提交判分后提取揭晓负载（包含所属材料的定位标注与真题出处）。
 */
export function extractRevealedQuestion(
  q: QbankQuestion,
  mat: QbankMaterial,
): QbankRevealedQuestion {
  const sourceExam = q.sourceExam || mat.sourceExam || undefined;
  return {
    questionId: q.id,
    answer: q.answer,
    ...(typeof q.referenceAccuracy === "number"
      ? { referenceAccuracy: q.referenceAccuracy }
      : {}),
    isPitfall: isQbankPitfallQuestion(q),
    questionType: q.questionType,
    category: q.category,
    tags: q.tags,
    analysis: q.analysis,
    peanutNotes: q.peanutNotes,
    materialHints: q.materialHints,
    materialLocators: mat.locators.filter(
      (loc) => loc.questionNo === q.questionNo,
    ),
    ...(sourceExam ? { sourceExam } : {}),
  };
}

/**
 * 数据层防剧透：剥离材料中真题出处、全篇答案与定位标注。
 */
export function stripMaterialSpoilers(mat: QbankMaterial): QbankPublicMaterial {
  return {
    id: mat.id,
    materialNo: mat.materialNo,
    title: mat.title,
    questionRange: mat.questionRange,
    blocks: mat.blocks,
    questions: mat.questions.map(stripQuestionSpoilers),
  };
}

/**
 * 数据层防剧透：整套题脱敏。
 */
export function stripSetSpoilers(set: QbankSetData): QbankPublicSetData {
  return {
    bankKey: set.bankKey,
    setNo: set.setNo,
    title: set.title,
    status: set.status,
    recommendedMinutes: set.recommendedMinutes,
    benchmark: set.benchmark,
    materials: set.materials.map(stripMaterialSpoilers),
  };
}

/**
 * 对比花生平均对题数。
 */
export function formatPeanutDelta(
  score: number,
  peanutAvg: number,
): {
  delta: number;
  label: string;
  tone: "positive" | "negative" | "neutral";
} {
  const delta = Math.round((score - peanutAvg) * 10) / 10;
  if (delta > 0) {
    return {
      delta,
      label: `高于均分 +${delta.toFixed(1)}`,
      tone: "positive",
    };
  }
  if (delta < 0) {
    return {
      delta,
      label: `低于均分 ${delta.toFixed(1)}`,
      tone: "negative",
    };
  }
  return {
    delta: 0,
    label: "持平均分 0.0",
    tone: "neutral",
  };
}

export function padSetNo(setNo: number): string {
  return String(setNo).padStart(2, "0");
}

/**
 * 生成「题库名 · 套卷名」展示标题；
 * 若 setTitle 已重复包含题库名或题量标识（如「挑战图推 700 题（一）」），
 * 则精简为「{bankTitle} · 第 {padSetNo(setNo)} 套」，避免顶栏/准备卡重复拼接并防止窄屏截断套号。
 */
export function formatQbankSetDisplayTitle(
  bankTitle: string,
  setTitle: string,
  setNo: number,
): string {
  const b = bankTitle.trim();
  const s = setTitle.trim();
  if (!b) return s;
  if (!s) return `${b} · 第 ${padSetNo(setNo)} 套`;
  const compactBank = b.replace(/\s+/gu, "");
  const compactSet = s.replace(/\s+/gu, "");
  const bankScaleMatch = compactBank.match(/\d+题/u);
  const repeatsBank =
    compactSet.startsWith(compactBank) ||
    (bankScaleMatch !== null && compactSet.includes(bankScaleMatch[0]));
  if (repeatsBank) {
    return `${b} · 第 ${padSetNo(setNo)} 套`;
  }
  return `${b} · ${s}`;
}

export {
  analyzeMaterialLocatorMatches,
  type LocatorMatchKind,
  type MaterialLocatorMatchSummary,
} from "./locator.ts";
