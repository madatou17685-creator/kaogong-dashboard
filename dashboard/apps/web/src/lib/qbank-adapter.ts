/**
 * 题库对象 → 现有教程工作台 IR 对象纯转换适配器
 *
 * 严格遵循数据层防剧透原则：
 * - 未揭晓题目（revealed 为 undefined）时，answer 置空字符串，analysis 为空数组，
 *   sourceLabel 为中性套/题号标识，绝不包含真题出处、题型分类、正确率与解析。
 * - 支持纯文字选项及 4 图表选项（options[].media），自动映射至 /qbank/<bankKey>/assets/...。
 */
import type { RawMedia } from "@kg/tutorial";
import type {
  MaterialGroupIR,
  PracticeOptionIR,
  PracticeQuestionIR,
} from "@kg/tutorial/ir-types";
import { toQbankAssetUrl } from "@kg/qbank/asset-url";
import { padSetNo, qbankCourseKey } from "@kg/qbank/client";
import type {
  QbankMedia,
  QbankPublicMaterial,
  QbankPublicQuestion,
  QbankRevealedQuestion,
} from "@kg/qbank/types";

export function toQbankRawMedia(
  bankKey: string,
  media: QbankMedia,
  neutralAltFallback?: string,
): RawMedia {
  return {
    src: toQbankAssetUrl(bankKey, media.src),
    alt: neutralAltFallback ?? media.alt,
    ...(media.caption ? { caption: media.caption } : {}),
    ...(media.maxWidth ? { maxWidth: media.maxWidth } : {}),
    ...(media.mediaType ? { mediaType: media.mediaType } : {}),
  };
}

export function qbankOptionToIR(
  bankKey: string,
  opt: QbankPublicQuestion["options"][number],
  revealed: boolean,
): PracticeOptionIR {
  const neutralAlt = `选项 ${opt.key} 图形`;
  return {
    key: opt.key,
    ...(opt.text !== undefined ? { text: opt.text } : {}),
    ...(opt.media
      ? {
          media: toQbankRawMedia(
            bankKey,
            opt.media,
            revealed ? opt.media.alt : neutralAlt,
          ),
        }
      : {}),
  };
}

export function qbankQuestionToIR(
  question: QbankPublicQuestion,
  revealed?: QbankRevealedQuestion,
  options?: {
    hideAnswer?: boolean;
    materialGroup?: MaterialGroupIR;
  },
): PracticeQuestionIR {
  const showRevealed = Boolean(revealed) && !options?.hideAnswer;
  const setPad = padSetNo(question.setNo);
  const courseKey = qbankCourseKey(question.bankKey);

  return {
    id: question.id,
    courseKey,
    lessonId: `set-${setPad}`,
    kind: "choice",
    methodHintTitle: null,
    sourceLabel:
      showRevealed && revealed?.sourceExam
        ? `${revealed.sourceExam} · 第 ${question.questionNo} 题`
        : `第 ${setPad} 套 · 第 ${question.questionNo} 题`,
    sourceTier: showRevealed ? "real-exam" : "handout-drill",
    isRealQuestion: true,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: showRevealed && revealed ? [revealed.category] : [],
    stem: question.stem,
    ...(question.stemMedia
      ? {
          stemMedia: toQbankRawMedia(
            question.bankKey,
            question.stemMedia,
            showRevealed ? question.stemMedia.alt : `第 ${question.questionNo} 题题干图`,
          ),
        }
      : {}),
    options: question.options.map((opt) =>
      qbankOptionToIR(question.bankKey, opt, showRevealed),
    ),
    // 防剧透：未揭晓时绝不传真实答案到客户端
    answer: showRevealed && revealed ? revealed.answer : "",
    analysis: [],
    materialGroup: options?.materialGroup,
  };
}

export function qbankMaterialToGroupIR(
  material: QbankPublicMaterial,
  questionCount?: number,
): MaterialGroupIR {
  return {
    id: material.id,
    title: `${material.title}（第 ${material.questionRange[0]}–${material.questionRange[1]} 题）`,
    stem: "",
    questionIndex: 1,
    totalInGroup: questionCount ?? material.questions.length,
    targetSeconds: 375, // 5 题 × 75 秒
  };
}

export function formatClockSec(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
