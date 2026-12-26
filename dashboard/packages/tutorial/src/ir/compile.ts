export const DEDUPE_WORKED_EXAMPLE_COURSES: ReadonlySet<string> = new Set([
  "ziliaofenxi",
  "tuxing",
  "yanyu",
  "panduan",
  "shuliang",
  "ketui",
  "shutui",
]);

import { richTextToPlain } from "../interactive-blocks.ts";
import { isBlockOfType } from "../raw-types.ts";
import type {
  RawArgumentStructureBlock,
  RawBlock,
  RawCalcInputBlock,
  RawExampleRevealBlock,
  RawPage,
  RawSourceCompareBlock,
  RawWorkedExampleBlock,
} from "../raw-types.ts";
import type { TuxingOptionNotesMap } from "./tuxing-option-notes.ts";
import {
  TUXING_IR_SUPPLEMENTS,
  TUXING_TRIGGER_CARDS,
  polishTuxingTeachString,
} from "./tuxing-enrichments.ts";
import { injectTuxingInteractiveBlocks } from "./tuxing-drills.ts";
import {
  appendYanyuExtraQuestions,
  deriveYanyuHintTerms,
  extractYanyuExamYear,
  injectYanyuTeachBlocks,
  resolveYanyuRecognitionCategoryKey,
} from "../yanyu/index.ts";
import {
  appendPanduanExtraQuestions,
  derivePanduanHintTerms,
  injectPanduanTeachBlocks,
} from "./panduan-enrichments.ts";
import {
  appendZiliaofenxiExtraQuestions,
  deriveZiliaofenxiHintTerms,
  injectZiliaofenxiTeachBlocks,
  resolveZiliaofenxiRecognitionCategoryKey,
} from "./ziliaofenxi-enrichments.ts";
import {
  appendTuxingExtraQuestions,
  deriveTuxingHintTerms,
  injectTuxingM3TeachBlocks,
} from "./tuxing-m3-enrichments.ts";
import {
  appendKetuiExtraQuestions,
  deriveKetuiHintTerms,
  injectKetuiTeachBlocks,
  resolveKetuiRecognitionCategoryKey,
} from "./ketui-enrichments.ts";
import {
  appendShutuiExtraQuestions,
  deriveShutuiHintTerms,
  injectShutuiTeachBlocks,
} from "./shutui-enrichments.ts";
import {
  buildWorkedExampleQuestionSnapshot,
  injectSynthesizedWorkedExamples,
} from "./worked-example-synth.ts";
import {
  IR_SCHEMA_VERSION,
  type CourseCapabilitiesIR,
  type CourseLessonSummaryIR,
  type CourseManifestIR,
  type LessonCleaningStats,
  type LessonIR,
  type PracticeGroupIR,
  type PracticeOptionIR,
  type PracticeQuestionIR,
  type PracticeSourceTier,
  type SourcePageRefIR,
  type TeachBlockIR,
  type TeachWorkedExampleBlockIR,
  type TriggerCardIR,
} from "./types.ts";

export interface CompilePageInput {
  page: RawPage;
  order: number;
  chapterTitle: string | null;
  groupTitle: string | null;
  keypoints: string[];
}

export interface CompileCourseContext {
  courseKey: string;
  title: string;
  subtitle: string | null;
  moduleName: string;
  basePath: string;
  sourceLabel: string;
  sourceNote?: string;
  capabilities: CourseCapabilitiesIR;
  pages: CompilePageInput[];
  tuxingOptionNotes?: TuxingOptionNotesMap;
  generatedAt?: string;
}

const WAIT_CHECK_RE = /来源待考|暂未标明来源|待考/u;
const GMAT_RE = /(?:GMAT|管综|MBA|MPA|MPAcc|经济类联考|管理类联考)/iu;
const REAL_EXAM_RE =
  /(?:(?:19\d\d|20[0-3]\d)[\s.·年]*(?:国考|国家|联考|省联考|省考|江苏|浙江|山东|广东|四川|河南|河北|安徽|福建|江西|湖北|湖南|山西|陕西|辽宁|吉林|黑龙江|云南|贵州|广西|海南|甘肃|青海|宁夏|新疆|内蒙古|北京|上海|天津|重庆|选调|事业|广州|深圳|成都|杭州|南京|水利部|执法|行政执法|公安|地市|副省|真题|回忆)|真题[\s.·]*(?:19\d\d|20[0-3]\d))/u;

function normalizeCompactText(value: unknown): string {
  return richTextToPlain(value).replace(/\s+/gu, "");
}

function isDuplicateArgumentStructure(
  block: RawArgumentStructureBlock,
  samePageStemsCompact: readonly string[],
): boolean {
  const segText = block.segments
    .map((segment) => normalizeCompactText(segment.text))
    .join("");
  const probe = segText.slice(0, 18);
  if (probe.length < 10) return false;
  return samePageStemsCompact.some((stem) => stem.includes(probe));
}

function extractNumericTokens(text: string): string[] {
  const matches = text.match(/\d+(?:\.\d+)?/gu) ?? [];
  return matches.filter((token) => {
    // 排除 19xx / 20xx 年份整数干扰查重
    if (/^(?:19|20)\d{2}$/u.test(token)) return false;
    return token.length >= 3 || token.includes(".");
  });
}

function isDuplicateCalcInput(
  block: RawCalcInputBlock,
  samePageStems: readonly string[],
  allCourseStems: readonly string[],
): boolean {
  const promptText = richTextToPlain(block.prompt);
  const nums = extractNumericTokens(promptText);
  if (nums.length === 0) return false;

  const minOverlap = Math.min(2, nums.length);
  const matchesSingleStem = (
    stems: readonly string[],
    threshold: number,
  ): boolean =>
    stems.some(
      (stem) => nums.filter((token) => stem.includes(token)).length >= threshold,
    );

  if (matchesSingleStem(samePageStems, minOverlap)) return true;
  // 跨页复用同一道真题（同一题干至少命中 3 个以上相同数值）才视为重复题，避免整百分数跨章误撞
  const crossThreshold = nums.length >= 3 ? 3 : 2;
  return nums.length >= 2 && matchesSingleStem(allCourseStems, crossThreshold);
}

function hasSecondarySource(block: RawSourceCompareBlock): boolean {
  return (
    Array.isArray(block.quotes) &&
    block.quotes.some((quote) => quote.sourceKind === "secondary")
  );
}

function extractSourcePages(rawSource: string): number[] {
  const nums = new Set<number>();
  const patterns = [
    /原稿\s*[pP]\.?\s*(\d+)/gu,
    /笔记\s*[pP](\d+)/gu,
    /讲义印\s*(\d+)/gu,
  ];
  for (const re of patterns) {
    for (const match of rawSource.matchAll(re)) {
      const value = Number(match[1]);
      if (Number.isInteger(value) && value > 0) {
        nums.add(value);
      }
    }
  }
  return [...nums];
}

function normalizeQuestionSource(
  block: RawExampleRevealBlock,
  optionsCount: number,
): {
  sourceLabel: string;
  sourceTier: PracticeSourceTier;
  isRealQuestion: boolean;
  isFiveOption: boolean;
  normalized: boolean;
  markedGmatOrFive: boolean;
} {
  const raw = (block.source ?? "").trim();
  const isFiveOption = optionsCount >= 5;
  const isGmatText = GMAT_RE.test(raw);

  if (isFiveOption || isGmatText) {
    const cleanRaw = raw.length > 0 ? raw : "管综 / 5 选项拓展";
    return {
      sourceLabel: cleanRaw,
      sourceTier: "gmat-ext",
      isRealQuestion: false,
      isFiveOption,
      normalized: false,
      markedGmatOrFive: true,
    };
  }

  if (raw.length === 0 || WAIT_CHECK_RE.test(raw)) {
    return {
      sourceLabel: "讲义练习",
      sourceTier: "handout-drill",
      isRealQuestion: false,
      isFiveOption: false,
      normalized: raw.length > 0,
      markedGmatOrFive: false,
    };
  }

  if (block.isRealQuestion === false) {
    return {
      sourceLabel: raw,
      sourceTier: "handout-drill",
      isRealQuestion: false,
      isFiveOption: false,
      normalized: false,
      markedGmatOrFive: false,
    };
  }

  const looksLikeRealExam =
    REAL_EXAM_RE.test(raw) ||
    (/(?:^|[^\d])(?:19\d\d|20[0-3]\d)(?:[^\d]|$)/u.test(raw) &&
      block.isRealQuestion === true);
  if (looksLikeRealExam) {
    return {
      sourceLabel: raw,
      sourceTier: "real-exam",
      isRealQuestion: true,
      isFiveOption: false,
      normalized: false,
      markedGmatOrFive: false,
    };
  }

  return {
    sourceLabel: raw,
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    normalized: false,
    markedGmatOrFive: false,
  };
}

function closeUnbalancedDelimiters(text: string): string {
  const pairs: ReadonlyArray<[string, string]> = [
    ["（", "）"],
    ["(", ")"],
    ["【", "】"],
    ["「", "」"],
    ["《", "》"],
    ["“", "”"],
  ];
  let out = text;
  for (const [open, close] of pairs) {
    let depth = 0;
    let lastOpenIdx = -1;
    for (let i = 0; i < out.length; i += 1) {
      const ch = out[i];
      if (ch === open) {
        depth += 1;
        lastOpenIdx = i;
      } else if (ch === close && depth > 0) {
        depth -= 1;
      }
    }
    if (depth > 0 && lastOpenIdx >= Math.floor(out.length * 0.45)) {
      out = out.slice(0, lastOpenIdx).replace(/[，、；：,\s]+$/u, "").trim();
    }
  }
  return out;
}

function truncateCleanly(text: string, maxLen = 96): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  const slice = trimmed.slice(0, maxLen);
  const punctIdx = Math.max(
    slice.lastIndexOf("；"),
    slice.lastIndexOf("。"),
    slice.lastIndexOf("！"),
    slice.lastIndexOf("，"),
    slice.lastIndexOf("、"),
  );
  if (punctIdx >= Math.floor(maxLen * 0.55)) {
    const cleaned = closeUnbalancedDelimiters(slice.slice(0, punctIdx).trim());
    if (cleaned.length > 0) return cleaned;
  }
  const safeSlice = closeUnbalancedDelimiters(slice.slice(0, maxLen - 1).trim());
  return safeSlice.length < slice.length - 1 && /[。！？）】」]$/u.test(safeSlice)
    ? safeSlice
    : `${safeSlice}…`;
}

function deriveTriggerCard(
  page: RawPage,
  teachBlocks: readonly TeachBlockIR[],
  courseKey?: string,
): TriggerCardIR | null {
  if (courseKey === "tuxing") {
    const bespoke = TUXING_TRIGGER_CARDS[page.id];
    if (bespoke) {
      return {
        summary: sanitizeTeachString(bespoke.summary),
        signals: bespoke.signals.map((s) => sanitizeTeachString(s)),
        redLines: bespoke.redLines.map((r) => sanitizeTeachString(r)),
      };
    }
  }
  if (page.triggerCard) {
    return {
      summary: sanitizeTeachString(page.triggerCard.summary),
      signals: page.triggerCard.signals.map((s) => sanitizeTeachString(s)),
      redLines: page.triggerCard.redLines.map((r) => sanitizeTeachString(r)),
    };
  }

  const summary =
    (page.intro ? richTextToPlain(page.intro) : "") ||
    (page.subtitle ?? "").trim();

  const signals: string[] = [];
  const redLines: string[] = [];

  for (const block of teachBlocks) {
    if (block.type === "callout") {
      if (block.tone === "checklist") continue;
      const title = block.title ?? "";
      const isWarning =
        block.tone === "warning" ||
        /易错|陷阱|红线|误区|注意|避坑/u.test(title);
      const target = isWarning ? redLines : signals;
      const limit = isWarning ? 3 : 4;

      if (block.points && block.points.length > 0) {
        for (const pt of block.points) {
          if (target.length >= limit) break;
          const label = pt.label ? `${pt.label}：` : "";
          const text = richTextToPlain(pt.content);
          if (text.length > 0) target.push(truncateCleanly(`${label}${text}`, 96));
        }
      } else if (block.sections && block.sections.length > 0) {
        for (const sec of block.sections) {
          if (target.length >= limit) break;
          if (sec.points && sec.points.length > 0) {
            for (const pt of sec.points) {
              if (target.length >= limit) break;
              const label = pt.label ? `${pt.label}：` : "";
              const text = richTextToPlain(pt.content);
              if (text.length > 0) {
                target.push(truncateCleanly(`${label}${text}`, 96));
              }
            }
          }
        }
      } else if (block.content && block.content.length > 0) {
        for (const para of block.content) {
          if (target.length >= limit) break;
          const text = richTextToPlain(para);
          if (text.length > 0) target.push(truncateCleanly(text, 96));
        }
      }
    }
    if (signals.length >= 4 && redLines.length >= 3) break;
  }

  if (summary.length === 0 && signals.length === 0 && redLines.length === 0) {
    return null;
  }

  return {
    summary: summary || `${page.title}：按识别信号定位解法`,
    signals,
    redLines,
  };
}

function sanitizeTeachString(text: string): string {
  return text
    .replace(/若后续[^。]*?example-reveal[^。]*。?/gu, "")
    .replace(/[（(]block\s*id[^）)]*[）)]/giu, "")
    .replace(/（\s*q(\d{2,3})\s*的\s*([A-E])\s*）/giu, "（第 $1 例选项 $2）")
    .replace(/\bqq0*(\d+)\b/giu, "第 $1 例")
    .replace(/\bq(\d{2,3})\b/giu, "原稿第 $1 题")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

const SKIP_SANITIZE_KEYS = new Set([
  "id",
  "type",
  "src",
  "style",
  "tone",
  "variant",
  "key",
  "href",
  "targetBlockId",
  "targetPageId",
  "markerId",
  "markerTone",
  "layout",
  "rootTone",
  "diagramKind",
  "drillKind",
  "ratio",
  "mediaType",
  "maxWidth",
  "sourceQuestionId",
  "kind",
  "status",
  "checks",
  "optionKey",
  "answer",
  "isAnswer",
]);

function sanitizeTeachNode<T>(
  value: T,
  fieldKey?: string,
  lessonId?: string,
): T {
  if (fieldKey && SKIP_SANITIZE_KEYS.has(fieldKey)) return value;
  if (typeof value === "string") {
    const base = sanitizeTeachString(value);
    return (lessonId ? polishTuxingTeachString(lessonId, base) : base) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeTeachNode(item, fieldKey, lessonId)) as T;
  }
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeTeachNode(v, k, lessonId);
    }
    return out as T;
  }
  return value;
}

function resolveTuxingRecognitionCategoryKey(lessonId: string): string {
  if (lessonId.startsWith("tuxing-c1-")) return "tx-pos";
  if (lessonId === "tuxing-c2-p5" || lessonId.startsWith("tuxing-c5-")) {
    return "tx-rel-mark";
  }
  if (lessonId.startsWith("tuxing-c2-")) return "tx-style";
  if (lessonId.startsWith("tuxing-c3-")) return "tx-attr";
  if (
    lessonId === "tuxing-c4-p2" ||
    lessonId === "tuxing-c4-p3" ||
    lessonId === "tuxing-c4-p4"
  ) {
    return "tx-count-face-stroke";
  }
  if (lessonId.startsWith("tuxing-c4-")) return "tx-count-dot-line-elem";
  if (
    lessonId === "tuxing-c6-p1" ||
    lessonId === "tuxing-c6-p2" ||
    lessonId === "tuxing-c6-p3"
  ) {
    return "tx-space-fold";
  }
  if (lessonId === "tuxing-c6-p4" || lessonId === "tuxing-c6-p5") {
    return "tx-space-view-cut";
  }
  if (lessonId === "tuxing-c6-p6" || lessonId === "tuxing-c6-p7") {
    return "tx-space-puzzle";
  }
  return "tx-count-face-stroke";
}

function extractTuxingExamMeta(sourceLabel: string): {
  examYear?: number;
  examPaper?: string;
} {
  const cleaned = sourceLabel.replace(/[【】]/gu, "").trim();
  const yearMatch = /(?:^|[^\d])(20[1-3]\d)(?:[^\d]|$)/u.exec(cleaned);
  const examYear = yearMatch ? Number(yearMatch[1]) : undefined;
  const examPaper = cleaned.length > 0 ? cleaned : undefined;
  return {
    ...(examYear !== undefined ? { examYear } : {}),
    ...(examPaper ? { examPaper } : {}),
  };
}

function chunkLinearQuestions(
  questions: readonly PracticeQuestionIR[],
  singleTitle: string,
  multiPrefix: string,
  idPrefix: string,
  firstKind: "core" | "extended",
): PracticeGroupIR[] {
  if (questions.length === 0) return [];
  if (questions.length <= 8) {
    return [
      {
        id: idPrefix === "core" ? "core" : idPrefix,
        title: `${singleTitle}（${questions.length} 题）`,
        kind: firstKind,
        questionIds: questions.map((q) => q.id),
      },
    ];
  }

  const targetSize = 6;
  const chunks: PracticeQuestionIR[][] = [];
  for (let i = 0; i < questions.length; i += targetSize) {
    chunks.push(questions.slice(i, i + targetSize));
  }
  if (chunks.length >= 2) {
    const last = chunks[chunks.length - 1]!;
    const prev = chunks[chunks.length - 2]!;
    if (last.length <= 2 && prev.length + last.length <= 8) {
      prev.push(...last);
      chunks.pop();
    }
  }

  return chunks.map((chunk, idx) => ({
    id: idx === 0 && idPrefix === "core" ? "core" : `${idPrefix}-${idx + 1}`,
    title: `${multiPrefix} · 第 ${idx + 1} 组（${chunk.length} 题）`,
    kind: idx === 0 ? firstKind : "extended",
    questionIds: chunk.map((q) => q.id),
  }));
}

function buildChoiceGroups(
  questions: readonly PracticeQuestionIR[],
  hasMixedWarmup: boolean,
): PracticeGroupIR[] {
  if (questions.length === 0) return [];

  const hasMaterialGroups = questions.some((q) => Boolean(q.materialGroup));
  if (hasMaterialGroups) {
    interface AtomicUnit {
      materialGroup: PracticeQuestionIR["materialGroup"] | null;
      questions: PracticeQuestionIR[];
    }
    const units: AtomicUnit[] = [];
    for (const q of questions) {
      const mg = q.materialGroup ?? null;
      const prev = units[units.length - 1];
      if (mg && prev?.materialGroup && prev.materialGroup.id === mg.id) {
        prev.questions.push(q);
      } else {
        units.push({ materialGroup: mg, questions: [q] });
      }
    }

    // 全为材料题组时，严格按套题切分（1 套 1 组），绝不跨套撕裂
    if (units.every((u) => u.materialGroup !== null)) {
      return units.map((unit, idx) => {
        const mg = unit.materialGroup!;
        return {
          id: idx === 0 ? "core" : `set-${idx + 1}`,
          title: `${mg.title}（${unit.questions.length} 问）`,
          kind: idx === 0 ? "core" : "extended",
          questionIds: unit.questions.map((q) => q.id),
          materialGroupId: mg.id,
          ...(mg.targetSeconds !== undefined
            ? { targetSeconds: mg.targetSeconds }
            : {}),
        };
      });
    }

    // 散题与材料题组混排：每个材料题组保持独立原子单元，绝不与散题混装丢失分屏体验
    const groups: PracticeGroupIR[] = [];
    let looseBuffer: PracticeQuestionIR[] = [];
    const flushLoose = (): void => {
      if (looseBuffer.length === 0) return;
      const startIdx = groups.length;
      const looseGroups = chunkLinearQuestions(
        looseBuffer,
        hasMixedWarmup ? "真题与精编实战" : "本节盲测精练",
        hasMixedWarmup ? "真题与精编实战" : "核心精练",
        startIdx === 0 ? "core" : `loose-${startIdx + 1}`,
        startIdx === 0 ? "core" : "extended",
      );
      groups.push(...looseGroups);
      looseBuffer = [];
    };

    for (const unit of units) {
      if (unit.materialGroup) {
        flushLoose();
        const mg = unit.materialGroup;
        const idx = groups.length;
        groups.push({
          id: idx === 0 ? "core" : `set-${idx + 1}`,
          title: `${mg.title}（${unit.questions.length} 问）`,
          kind: idx === 0 ? "core" : "extended",
          questionIds: unit.questions.map((q) => q.id),
          materialGroupId: mg.id,
          ...(mg.targetSeconds !== undefined
            ? { targetSeconds: mg.targetSeconds }
            : {}),
        });
      } else {
        looseBuffer.push(...unit.questions);
      }
    }
    flushLoose();
    return groups;
  }

  return chunkLinearQuestions(
    questions,
    hasMixedWarmup ? "真题与精编实战" : "本节盲测精练",
    hasMixedWarmup ? "真题与精编实战" : "核心精练",
    "core",
    "core",
  );
}

function buildShuliangSemanticGroups(
  questions: readonly PracticeQuestionIR[],
): PracticeGroupIR[] {
  if (questions.length === 0) return [];
  if (questions.length < 9) {
    return [
      {
        id: "core",
        title: `本节盲测精练（${questions.length} 题）`,
        kind: "core",
        questionIds: questions.map((q) => q.id),
        targetSeconds: questions.length * 60,
      },
    ];
  }

  const coreMatcher = /(?:母题|思维|基础|必会|经典|例题|模型|小P)/u;
  let coreQs = questions.filter((q) => coreMatcher.test(q.methodHintTitle ?? ""));
  let drillQs = questions.filter((q) => !coreMatcher.test(q.methodHintTitle ?? ""));

  if (coreQs.length === 0 || drillQs.length === 0) {
    const splitAt = Math.min(6, Math.max(4, Math.ceil(questions.length / 2)));
    coreQs = questions.slice(0, splitAt);
    drillQs = questions.slice(splitAt);
  }

  const pushBucket = (
    bucket: readonly PracticeQuestionIR[],
    singleLabel: string,
    multiPrefix: string,
    idPrefix: string,
    kind: PracticeGroupIR["kind"],
    secPerQuestion: number,
    out: PracticeGroupIR[],
  ) => {
    if (bucket.length === 0) return;
    const chunks = chunkLinearQuestions(
      bucket,
      singleLabel,
      multiPrefix,
      idPrefix,
      kind,
    );
    for (const chunk of chunks) {
      out.push({
        ...chunk,
        targetSeconds: chunk.questionIds.length * secPerQuestion,
      });
    }
  };

  const groups: PracticeGroupIR[] = [];
  pushBucket(coreQs, "母题与思维热身", "母题与思维", "core", "core", 60, groups);
  pushBucket(drillQs, "真题实战精刷", "真题实战", "drill", "extended", 75, groups);
  return groups;
}

function buildPracticeGroups(
  questions: readonly PracticeQuestionIR[],
  courseKey?: string,
): { groups: PracticeGroupIR[]; splitCount: number } {
  if (questions.length === 0) {
    return { groups: [], splitCount: 0 };
  }

  const choiceQs = questions.filter((q) => q.kind === "choice");
  const calcQs = questions.filter((q) => q.kind === "numeric-estimate");

  if (courseKey === "shuliang" && calcQs.length === 0 && choiceQs.length > 0) {
    const groups = buildShuliangSemanticGroups(choiceQs);
    return {
      groups,
      splitCount: groups.length > 1 ? groups.length : 0,
    };
  }

  if (choiceQs.length > 0 && calcQs.length > 0) {
    const calcGroups = chunkLinearQuestions(
      calcQs,
      "速算热身",
      "速算热身",
      "warmup",
      "core",
    );
    const choiceGroups = buildChoiceGroups(choiceQs, true);
    const groups = [...calcGroups, ...choiceGroups];
    return {
      groups,
      splitCount: groups.length > 1 ? groups.length : 0,
    };
  }

  if (calcQs.length > 0 && choiceQs.length === 0) {
    const groups = chunkLinearQuestions(
      calcQs,
      "速算热身",
      "速算热身",
      "core",
      "core",
    );
    return {
      groups,
      splitCount: groups.length > 1 ? groups.length : 0,
    };
  }

  const groups = buildChoiceGroups(choiceQs, false);
  return {
    groups,
    splitCount: groups.length > 1 ? groups.length : 0,
  };
}

function isHiddenCtaBlock(
  block: TeachBlockIR,
  hasPracticeQuestions: boolean,
): boolean {
  if (!hasPracticeQuestions) return false;
  if (block.type !== "interactive-drill" || block.drillKind !== "cta-panel") {
    return false;
  }
  const payload = block.payload;
  if (payload.type !== "cta-panel") return false;
  return !payload.actions.some((a) => Boolean(a.href));
}

function stripOrphanHeadings(
  blocks: readonly TeachBlockIR[],
  hasPracticeQuestions: boolean,
): TeachBlockIR[] {
  let current = [...blocks];
  let changed = true;
  while (changed) {
    changed = false;
    const next: TeachBlockIR[] = [];
    for (let i = 0; i < current.length; i += 1) {
      const b = current[i]!;
      if (b.type === "heading") {
        let j = i + 1;
        while (j < current.length && isHiddenCtaBlock(current[j]!, hasPracticeQuestions)) {
          j += 1;
        }
        const nextVisible = current[j];
        if (!nextVisible || nextVisible.type === "heading") {
          changed = true;
          continue;
        }
      }
      next.push(b);
    }
    current = next;
  }
  return current;
}

function convertRawBlockToTeachBlock(
  block: RawBlock,
): TeachBlockIR | null {
  if (isBlockOfType(block, "section-heading")) {
    return {
      id: block.id,
      type: "heading",
      title: block.title,
      ...(block.subtitle ? { subtitle: block.subtitle } : {}),
    };
  }

  if (isBlockOfType(block, "prose")) {
    return {
      id: block.id,
      type: "prose",
      ...(block.title ? { title: block.title } : {}),
      paragraphs: block.paragraphs,
    };
  }

  if (isBlockOfType(block, "callout")) {
    return {
      id: block.id,
      type: "callout",
      tone: block.variant || "note",
      ...(block.title ? { title: block.title } : {}),
      content: block.content,
    };
  }

  if (isBlockOfType(block, "tip")) {
    return {
      id: block.id,
      type: "callout",
      tone: block.variant === "warning" ? "warning" : "tip",
      ...(block.title ? { title: block.title } : {}),
      content: block.content,
    };
  }

  if (isBlockOfType(block, "key-point")) {
    return {
      id: block.id,
      type: "callout",
      tone: "key-point",
      title: block.title,
      ...(block.points ? { points: block.points } : {}),
      ...(block.sections ? { sections: block.sections } : {}),
      ...(block.revealVariant ? { revealVariant: block.revealVariant } : {}),
      ...(block.showBullet !== undefined ? { showBullet: block.showBullet } : {}),
    };
  }

  if (isBlockOfType(block, "checklist")) {
    return {
      id: block.id,
      type: "callout",
      tone: "checklist",
      ...(block.title ? { title: block.title } : {}),
      checklistItems: block.items,
    };
  }

  if (isBlockOfType(block, "formula")) {
    return {
      id: block.id,
      type: "formula",
      ...(block.title ? { title: block.title } : {}),
      items: block.items,
    };
  }

  if (isBlockOfType(block, "table")) {
    const { id: _id, type: _type, title, ...tableData } = block;
    return {
      id: block.id,
      type: "table",
      ...(typeof title === "string" ? { title } : {}),
      table: tableData,
    };
  }

  if (isBlockOfType(block, "compare")) {
    return {
      id: block.id,
      type: "compare",
      ...(block.title ? { title: block.title } : {}),
      ...(block.layout ? { layout: block.layout } : {}),
      leftTitle: block.leftTitle,
      rightTitle: block.rightTitle,
      ...(block.keyPointRevealVariant
        ? { keyPointRevealVariant: block.keyPointRevealVariant }
        : {}),
      ...(block.leftItems ? { leftItems: block.leftItems } : {}),
      ...(block.rightItems ? { rightItems: block.rightItems } : {}),
      ...(block.leftPoints ? { leftPoints: block.leftPoints } : {}),
      ...(block.rightPoints ? { rightPoints: block.rightPoints } : {}),
      ...(block.leftMedia ? { leftMedia: block.leftMedia } : {}),
      ...(block.rightMedia ? { rightMedia: block.rightMedia } : {}),
    };
  }

  if (isBlockOfType(block, "flow")) {
    return {
      id: block.id,
      type: "diagram",
      diagramKind: "flow",
      title: block.title,
      ...(block.layout ? { layout: block.layout } : {}),
      steps: block.steps,
    };
  }

  if (isBlockOfType(block, "mind-map")) {
    return {
      id: block.id,
      type: "diagram",
      diagramKind: "mind-map",
      ...(block.title ? { title: block.title } : {}),
      rootTitle: block.rootTitle,
      ...(block.rootSubtitle ? { rootSubtitle: block.rootSubtitle } : {}),
      ...(block.rootTone ? { rootTone: block.rootTone } : {}),
      ...(block.maxWidth ? { maxWidth: block.maxWidth } : {}),
      branches: block.branches,
      ...(block.footerFlow ? { footerFlow: block.footerFlow } : {}),
      ...(block.modeToggle ? { modeToggle: block.modeToggle } : {}),
    };
  }

  if (isBlockOfType(block, "card-grid")) {
    return {
      id: block.id,
      type: "diagram",
      diagramKind: "card-grid",
      ...(block.title ? { title: block.title } : {}),
      ...(block.columns !== undefined ? { columns: block.columns } : {}),
      cards: block.cards,
    };
  }

  if (isBlockOfType(block, "accordion")) {
    return {
      id: block.id,
      type: "diagram",
      diagramKind: "accordion",
      ...(block.title ? { title: block.title } : {}),
      ...(block.allowMultiple !== undefined
        ? { allowMultiple: block.allowMultiple }
        : {}),
      items: block.items,
    };
  }

  if (isBlockOfType(block, "media")) {
    return {
      id: block.id,
      type: "media",
      ...(block.title ? { title: block.title } : {}),
      src: block.src,
      alt: block.alt,
      ...(block.caption ? { caption: block.caption } : {}),
      ...(block.maxWidth ? { maxWidth: block.maxWidth } : {}),
      ...(block.ratio ? { ratio: block.ratio } : {}),
      ...(block.mediaType ? { mediaType: block.mediaType } : {}),
    };
  }

  if (isBlockOfType(block, "visual-lab")) {
    return {
      id: block.id,
      type: "interactive-drill",
      drillKind: "visual-lab",
      ...(block.title ? { title: block.title } : {}),
      payload: {
        id: block.id,
        type: "visual-lab",
        labKind: block.labKind,
        ...(block.title ? { title: block.title } : {}),
        ...(block.mode ? { mode: block.mode } : {}),
      },
    };
  }

  if (
    isBlockOfType(block, "argument-structure") ||
    isBlockOfType(block, "argument-sort") ||
    isBlockOfType(block, "material-highlight") ||
    isBlockOfType(block, "step-drill") ||
    isBlockOfType(block, "cta-panel")
  ) {
    return {
      id: block.id,
      type: "interactive-drill",
      drillKind: block.type,
      ...(block.title ? { title: block.title } : {}),
      payload: block,
    };
  }

  return null;
}

export function compileLessonIR(
  input: CompilePageInput,
  options: {
    courseKey: string;
    allCourseStems: readonly string[];
    tuxingOptionNotes?: TuxingOptionNotesMap;
  },
): LessonIR {
  const { page, order, chapterTitle, groupTitle, keypoints } = input;
  const { courseKey, allCourseStems, tuxingOptionNotes } = options;

  const samePageExampleStems = page.blocks
    .filter((block): block is RawExampleRevealBlock =>
      isBlockOfType(block, "example-reveal"),
    )
    .map((block) => richTextToPlain(block.stem));
  const samePageExampleStemsCompact = samePageExampleStems.map((s) =>
    s.replace(/\s+/gu, ""),
  );

  const stats: LessonCleaningStats = {
    originalBlockCount: page.blocks.length,
    teachBlockCount: 0,
    practiceQuestionCount: 0,
    removedSourceCompare: 0,
    removedStepDrill: 0,
    removedDuplicateArgStructure: 0,
    removedDuplicateCalcInput: 0,
    convertedCalcInput: 0,
    extractedPdfPages: 0,
    restoredOptionNotes: 0,
    normalizedSourceLabels: 0,
    markedGmatOrFiveOption: 0,
    splitPracticeGroups: 0,
  };

  const teachBlocks: TeachBlockIR[] = [];
  const pendingWorkedExamples: Array<{
    index: number;
    raw: RawWorkedExampleBlock;
  }> = [];
  const practiceQuestions: PracticeQuestionIR[] = [];
  const sourcePages: SourcePageRefIR[] = [];
  const seenSourcePageNums = new Set<number>();

  for (const block of page.blocks) {
    // 1. 彻底清除申论块与归档工程来源元块（-provenance）
    if (block.type.startsWith("shenlun-") || block.id.endsWith("-provenance")) {
      continue;
    }

    if (isBlockOfType(block, "worked-example")) {
      pendingWorkedExamples.push({ index: teachBlocks.length, raw: block });
      // 占位保持原始教学块顺序，循环结束后解析对应母题快照
      teachBlocks.push({
        id: block.id,
        type: "heading",
        title: block.title,
      });
      continue;
    }

    // 2. 清除单源/自我引用的 source-compare（保留真正有 secondary 对照源的）
    if (isBlockOfType(block, "source-compare")) {
      if (!hasSecondarySource(block)) {
        stats.removedSourceCompare += 1;
        continue;
      }
      teachBlocks.push({
        id: block.id,
        type: "compare",
        ...(block.title ? { title: block.title } : {}),
        leftTitle: block.leftTitle ?? "其他流派 / 原稿",
        rightTitle: block.rightTitle ?? "本站精讲",
        leftItems: block.quotes.map((q) => ({
          content: [
            { text: `[${q.sourceName}] `, style: "strong" },
            ...(typeof q.text === "string" ? [{ text: q.text }] : q.text),
          ],
        })),
        rightItems: block.ourReading.map((p) => ({ content: p })),
      });
      continue;
    }

    // 3. 清除未显式保留的 step-drill（防止旧课剧透或题后重复刷 & qq01/q120 泄漏）
    if (isBlockOfType(block, "step-drill")) {
      if (block.preserveInTeach === true) {
        const converted = convertRawBlockToTeachBlock(block);
        if (converted) teachBlocks.push(converted);
      } else {
        stats.removedStepDrill += 1;
      }
      continue;
    }

    // 4. 精准剔除剧透同页例题的 argument-structure
    if (
      isBlockOfType(block, "argument-structure") &&
      isDuplicateArgumentStructure(block, samePageExampleStemsCompact)
    ) {
      stats.removedDuplicateArgStructure += 1;
      continue;
    }

    // 5. 抽离原稿 pdf-page 到 sourcePages[]
    if (isBlockOfType(block, "pdf-page")) {
      stats.extractedPdfPages += 1;
      if (!seenSourcePageNums.has(block.pageNumber)) {
        seenSourcePageNums.add(block.pageNumber);
        sourcePages.push({
          id: block.id,
          pageNumber: block.pageNumber,
          ...(block.title ? { title: block.title } : {}),
          ...(block.sourceLabel ? { sourceLabel: block.sourceLabel } : {}),
          src: block.src,
          alt: block.alt,
          ...(block.caption ? { caption: block.caption } : {}),
          ocrText: block.ocrText,
          ...(block.width !== undefined ? { width: block.width } : {}),
          ...(block.height !== undefined ? { height: block.height } : {}),
        });
      }
      continue;
    }

    // 6. 资料分析 calc-input：去重，保留独立新题转化为 PracticeQuestionIR
    if (isBlockOfType(block, "calc-input")) {
      if (isDuplicateCalcInput(block, samePageExampleStems, allCourseStems)) {
        stats.removedDuplicateCalcInput += 1;
        continue;
      }
      stats.convertedCalcInput += 1;
      const rawSource = (block.source ?? "").trim();
      const sourceLabel =
        rawSource.length === 0 || WAIT_CHECK_RE.test(rawSource)
          ? "讲义估算练"
          : rawSource;
      const calcHintTerms =
        courseKey === "ziliaofenxi"
          ? deriveZiliaofenxiHintTerms(block.prompt)
          : undefined;
      const calcRecognitionKey =
        courseKey === "ziliaofenxi"
          ? resolveZiliaofenxiRecognitionCategoryKey(page.id)
          : undefined;
      practiceQuestions.push({
        id: block.id,
        courseKey,
        lessonId: page.id,
        kind: "numeric-estimate",
        methodHintTitle: block.title?.trim() || null,
        sourceLabel,
        sourceTier: "handout-drill",
        isRealQuestion: false,
        isFiveOption: false,
        sourcePageNumbers: extractSourcePages(rawSource),
        keypoints,
        stem: block.prompt,
        options: [],
        answer: String(block.answerValue),
        estimateSpec: {
          answerValue: block.answerValue,
          tolerance: block.tolerance,
          ...(block.unit ? { unit: block.unit } : {}),
          ...(block.hint ? { hint: block.hint } : {}),
        },
        analysis: block.explanation,
        ...(calcHintTerms ? { hintTerms: calcHintTerms } : {}),
        ...(calcRecognitionKey
          ? { recognitionCategoryKey: calcRecognitionKey }
          : {}),
      });
      continue;
    }

    // 7. 标准选择题 example-reveal -> PracticeQuestionIR（剥离剧透标题 + 恢复图形 644 条选项解析 + 题源分级）
    if (isBlockOfType(block, "example-reveal")) {
      const rawOptions = block.options ?? [];
      const srcMeta = normalizeQuestionSource(block, rawOptions.length);
      if (srcMeta.normalized) stats.normalizedSourceLabels += 1;
      if (srcMeta.markedGmatOrFive) stats.markedGmatOrFiveOption += 1;

      const tuxingFallback =
        courseKey === "tuxing" && tuxingOptionNotes
          ? tuxingOptionNotes[block.id]
          : undefined;

      const options: PracticeOptionIR[] = rawOptions.map((opt) => {
        const existingPlain =
          opt.note !== undefined ? richTextToPlain(opt.note) : "";
        const fallback = tuxingFallback?.[opt.key];

        if (existingPlain.length === 0 && fallback && fallback.note.trim().length > 0) {
          stats.restoredOptionNotes += 1;
          return {
            key: opt.key,
            ...(opt.text !== undefined ? { text: opt.text } : {}),
            ...(opt.media ? { media: opt.media } : {}),
            note: fallback.note,
            noteTone:
              opt.key === block.answer ? "positive" : "negative",
          };
        }

        const resolvedTone =
          existingPlain.length > 0
            ? (opt.noteTone ?? (opt.key === block.answer ? "positive" : "negative"))
            : opt.noteTone;

        return {
          key: opt.key,
          ...(opt.text !== undefined ? { text: opt.text } : {}),
          ...(opt.media ? { media: opt.media } : {}),
          ...(opt.note !== undefined ? { note: opt.note } : {}),
          ...(resolvedTone ? { noteTone: resolvedTone } : {}),
        };
      });

      const methodHintTitle = block.title?.trim() || null;
      const tuxingDerived =
        courseKey === "tuxing" ? extractTuxingExamMeta(srcMeta.sourceLabel) : {};
      const resolvedRecognitionKey =
        block.recognitionCategoryKey ??
        (courseKey === "tuxing"
          ? resolveTuxingRecognitionCategoryKey(page.id)
          : courseKey === "yanyu"
            ? resolveYanyuRecognitionCategoryKey(
                page.id,
                richTextToPlain(block.stem),
              )
            : courseKey === "ziliaofenxi"
              ? resolveZiliaofenxiRecognitionCategoryKey(page.id)
              : courseKey === "ketui"
                ? resolveKetuiRecognitionCategoryKey(page.id)
                : undefined);
      const resolvedExamYear =
        typeof block.examYear === "number"
          ? block.examYear
          : courseKey === "tuxing"
            ? tuxingDerived.examYear
            : courseKey === "yanyu"
              ? extractYanyuExamYear(srcMeta.sourceLabel)
              : undefined;
      const resolvedExamPaper = block.examPaper ?? tuxingDerived.examPaper;
      const resolvedHintTerms =
        courseKey === "yanyu"
          ? deriveYanyuHintTerms(block.stem, block.hintTerms)
          : courseKey === "panduan"
            ? derivePanduanHintTerms(block.stem, block.hintTerms)
            : courseKey === "ziliaofenxi"
              ? deriveZiliaofenxiHintTerms(block.stem, block.hintTerms)
              : courseKey === "tuxing"
                ? deriveTuxingHintTerms(block.stem, block.hintTerms)
                : courseKey === "ketui"
                  ? deriveKetuiHintTerms(block.stem, block.hintTerms)
                  : courseKey === "shutui"
                    ? deriveShutuiHintTerms(block.stem, block.hintTerms)
                    : block.hintTerms;

      const resolvedSupplements =
        block.analysisSupplements && block.analysisSupplements.length > 0
          ? block.analysisSupplements
          : courseKey === "tuxing"
            ? TUXING_IR_SUPPLEMENTS[block.id]
            : undefined;

      practiceQuestions.push({
        id: block.id,
        courseKey,
        lessonId: page.id,
        kind: "choice",
        methodHintTitle,
        sourceLabel: srcMeta.sourceLabel,
        sourceTier: srcMeta.sourceTier,
        isRealQuestion: srcMeta.isRealQuestion,
        isFiveOption: srcMeta.isFiveOption,
        sourcePageNumbers: extractSourcePages(block.source ?? ""),
        keypoints,
        stem: block.stem,
        ...(block.stemTable ? { stemTable: block.stemTable } : {}),
        ...(block.stemMedia ? { stemMedia: block.stemMedia } : {}),
        ...(block.stemMediaLayout
          ? { stemMediaLayout: block.stemMediaLayout }
          : {}),
        options,
        answer: block.answer,
        analysis: block.analysis,
        ...(resolvedSupplements
          ? { analysisSupplements: resolvedSupplements }
          : {}),
        ...(resolvedHintTerms ? { hintTerms: resolvedHintTerms } : {}),
        ...(block.reviewOf ? { reviewOf: block.reviewOf } : {}),
        ...(block.variantOf ? { variantOf: block.variantOf } : {}),
        ...(block.sharedMedia !== undefined
          ? { sharedMedia: block.sharedMedia }
          : {}),
        ...(block.materialGroup
          ? { materialGroup: sanitizeTeachNode(block.materialGroup) }
          : {}),
        ...(block.sudokuSpec ? { sudokuSpec: block.sudokuSpec } : {}),
        ...(resolvedRecognitionKey
          ? { recognitionCategoryKey: resolvedRecognitionKey }
          : {}),
        ...(typeof resolvedExamYear === "number"
          ? { examYear: resolvedExamYear }
          : {}),
        ...(resolvedExamPaper ? { examPaper: resolvedExamPaper } : {}),
        ...(block.relatedLessonId
          ? { relatedLessonId: block.relatedLessonId }
          : {}),
        ...(block.relatedMethodLabel
          ? { relatedMethodLabel: block.relatedMethodLabel }
          : {}),
      });
      continue;
    }

    // 8. 剩余合法教学块收敛至 10 种正交原语
    const converted = convertRawBlockToTeachBlock(block);
    if (converted) {
      teachBlocks.push(converted);
    }
  }

  if (pendingWorkedExamples.length > 0) {
    const questionById = new Map(practiceQuestions.map((q) => [q.id, q]));
    for (const entry of pendingWorkedExamples) {
      const { index, raw } = entry;
      const targetQ = questionById.get(raw.sourceQuestionId);
      if (!targetQ) {
        throw new Error(
          `${page.id}#${raw.id}: worked-example 引用的 sourceQuestionId=${raw.sourceQuestionId} 不在本页题池中`,
        );
      }
      const workedBlock: TeachWorkedExampleBlockIR = {
        id: raw.id,
        type: "worked-example",
        title: raw.title,
        sourceQuestionId: raw.sourceQuestionId,
        teachingFocus: raw.teachingFocus,
        ...(raw.entryPoint ? { entryPoint: raw.entryPoint } : {}),
        steps: raw.steps,
        takeaway: raw.takeaway,
        question: buildWorkedExampleQuestionSnapshot(targetQ),
      };
      teachBlocks[index] = workedBlock;
    }
  }

  const rawPracticeQuestions =
    courseKey === "yanyu"
      ? appendYanyuExtraQuestions(page.id, keypoints, practiceQuestions)
      : courseKey === "panduan"
        ? appendPanduanExtraQuestions(page.id, practiceQuestions)
        : courseKey === "ziliaofenxi"
          ? appendZiliaofenxiExtraQuestions(page.id, practiceQuestions)
          : courseKey === "tuxing"
            ? appendTuxingExtraQuestions(page.id, practiceQuestions)
            : courseKey === "shutui"
              ? appendShutuiExtraQuestions(page.id, practiceQuestions)
              : courseKey === "ketui"
                ? appendKetuiExtraQuestions(page.id, keypoints, practiceQuestions)
                : practiceQuestions;

  const withSynthesized = injectSynthesizedWorkedExamples(
    courseKey,
    page.id,
    teachBlocks,
    rawPracticeQuestions,
  );
  const workedExampleQuestionIds = DEDUPE_WORKED_EXAMPLE_COURSES.has(courseKey)
    ? new Set(
        withSynthesized
          .filter((b): b is TeachWorkedExampleBlockIR => b.type === "worked-example")
          .map((b) => b.sourceQuestionId),
      )
    : new Set<string>();
  const finalPracticeQuestions =
    workedExampleQuestionIds.size > 0
      ? rawPracticeQuestions.filter((q) => !workedExampleQuestionIds.has(q.id))
      : rawPracticeQuestions;
  stats.removedWorkedExampleDuplicates =
    rawPracticeQuestions.length - finalPracticeQuestions.length;
  const withTuxingInteractive = injectTuxingInteractiveBlocks(
    courseKey,
    page.id,
    withSynthesized,
  );
  const withInteractive =
    courseKey === "yanyu"
      ? injectYanyuTeachBlocks(page.id, withTuxingInteractive)
      : courseKey === "panduan"
        ? injectPanduanTeachBlocks(page.id, withTuxingInteractive)
        : courseKey === "ziliaofenxi"
          ? injectZiliaofenxiTeachBlocks(page.id, withTuxingInteractive)
          : courseKey === "tuxing"
            ? injectTuxingM3TeachBlocks(page.id, withTuxingInteractive)
            : courseKey === "ketui"
              ? injectKetuiTeachBlocks(page.id, withTuxingInteractive)
              : courseKey === "shutui"
                ? injectShutuiTeachBlocks(page.id, withTuxingInteractive)
                : withTuxingInteractive;
  const cleanedTeachBlocks = stripOrphanHeadings(
    withInteractive,
    finalPracticeQuestions.length > 0,
  );
  const trimmedTeachBlocks = cleanedTeachBlocks.map((b) =>
    sanitizeTeachNode(b, undefined, courseKey === "tuxing" ? page.id : undefined),
  );
  const { groups: practiceGroups, splitCount } = buildPracticeGroups(
    finalPracticeQuestions,
    courseKey,
  );

  sourcePages.sort((a, b) => a.pageNumber - b.pageNumber);

  const teachIds = new Set(trimmedTeachBlocks.map((b) => b.id));
  const seenNavLabels = new Set<string>();
  const navFromPage = (page.sectionNav?.items ?? [])
    .filter((item) => teachIds.has(item.targetBlockId))
    .filter((item) => {
      const label =
        courseKey === "tuxing"
          ? polishTuxingTeachString(page.id, item.label)
          : item.label;
      if (seenNavLabels.has(label)) return false;
      seenNavLabels.add(label);
      return true;
    })
    .map((item) => ({
      id: item.id,
      label:
        courseKey === "tuxing"
          ? polishTuxingTeachString(page.id, item.label)
          : item.label,
      targetBlockId: item.targetBlockId,
    }));
  const sectionNav =
    navFromPage.length >= 2
      ? navFromPage
      : trimmedTeachBlocks
          .filter((b) => b.type === "heading")
          .map((b) => ({
            id: `nav-${b.id}`,
            label: b.title,
            targetBlockId: b.id,
          }));

  stats.teachBlockCount = trimmedTeachBlocks.length;
  stats.practiceQuestionCount = finalPracticeQuestions.length;
  stats.splitPracticeGroups = splitCount;

  return {
    irVersion: IR_SCHEMA_VERSION,
    courseKey,
    lessonId: page.id,
    title: page.title,
    subtitle: page.subtitle ?? null,
    chapterTitle,
    groupTitle,
    order,
    keypoints,
    intro: page.intro ?? null,
    triggerCard: deriveTriggerCard(page, trimmedTeachBlocks, courseKey),
    ...(sectionNav.length >= 2 ? { sectionNav } : {}),
    teachBlocks: trimmedTeachBlocks,
    practiceQuestions: finalPracticeQuestions,
    practiceGroups,
    sourcePages,
    cleaning: stats,
  };
}

export function compileCourseIR(context: CompileCourseContext): {
  manifest: CourseManifestIR;
  lessons: LessonIR[];
} {
  const allCourseStems: string[] = [];
  for (const item of context.pages) {
    for (const block of item.page.blocks) {
      if (isBlockOfType(block, "example-reveal")) {
        allCourseStems.push(richTextToPlain(block.stem));
      }
    }
  }

  const lessons = context.pages.map((pageInput) =>
    compileLessonIR(pageInput, {
      courseKey: context.courseKey,
      allCourseStems,
      tuxingOptionNotes: context.tuxingOptionNotes,
    }),
  );

  const lessonSummaries: CourseLessonSummaryIR[] = lessons.map((lesson) => ({
    lessonId: lesson.lessonId,
    title: lesson.title,
    chapterTitle: lesson.chapterTitle,
    groupTitle: lesson.groupTitle,
    order: lesson.order,
    keypoints: lesson.keypoints,
    teachBlockCount: lesson.teachBlocks.length,
    questionCount: lesson.practiceQuestions.length,
    practiceGroupCount: lesson.practiceGroups.length,
    sourcePageCount: lesson.sourcePages.length,
  }));

  const totals: CourseManifestIR["totals"] = {
    lessons: lessons.length,
    teachBlocks: 0,
    practiceQuestions: 0,
    realExamQuestions: 0,
    handoutDrillQuestions: 0,
    gmatExtQuestions: 0,
    fiveOptionQuestions: 0,
    sourcePages: 0,
    removedSourceCompare: 0,
    removedStepDrill: 0,
    removedDuplicateArgStructure: 0,
    removedDuplicateCalcInput: 0,
    convertedCalcInput: 0,
    restoredOptionNotes: 0,
    normalizedSourceLabels: 0,
    splitPagesCount: 0,
  };

  for (const lesson of lessons) {
    totals.teachBlocks += lesson.teachBlocks.length;
    totals.practiceQuestions += lesson.practiceQuestions.length;
    totals.sourcePages += lesson.sourcePages.length;
    totals.removedSourceCompare += lesson.cleaning.removedSourceCompare;
    totals.removedStepDrill += lesson.cleaning.removedStepDrill;
    totals.removedDuplicateArgStructure +=
      lesson.cleaning.removedDuplicateArgStructure;
    totals.removedDuplicateCalcInput += lesson.cleaning.removedDuplicateCalcInput;
    totals.convertedCalcInput += lesson.cleaning.convertedCalcInput;
    totals.restoredOptionNotes += lesson.cleaning.restoredOptionNotes;
    totals.normalizedSourceLabels += lesson.cleaning.normalizedSourceLabels;
    if (lesson.practiceGroups.length > 1) totals.splitPagesCount += 1;

    for (const q of lesson.practiceQuestions) {
      if (q.sourceTier === "real-exam") totals.realExamQuestions += 1;
      else if (q.sourceTier === "gmat-ext") totals.gmatExtQuestions += 1;
      else totals.handoutDrillQuestions += 1;
      if (q.isFiveOption) totals.fiveOptionQuestions += 1;
    }
  }

  const manifest: CourseManifestIR = {
    irVersion: IR_SCHEMA_VERSION,
    generatedAt: context.generatedAt ?? new Date().toISOString(),
    courseKey: context.courseKey,
    title: context.title,
    subtitle: context.subtitle,
    moduleName: context.moduleName,
    basePath: context.basePath,
    sourceLabel: context.sourceLabel,
    ...(context.sourceNote ? { sourceNote: context.sourceNote } : {}),
    capabilities: {
      ...context.capabilities,
      hasPdfSources: totals.sourcePages > 0,
      supportsCalcEstimate:
        context.capabilities.supportsCalcEstimate || totals.convertedCalcInput > 0,
      hasFiveOptionExt: totals.fiveOptionQuestions > 0 || totals.gmatExtQuestions > 0,
    },
    lessons: lessonSummaries,
    totals,
  };

  return { manifest, lessons };
}
