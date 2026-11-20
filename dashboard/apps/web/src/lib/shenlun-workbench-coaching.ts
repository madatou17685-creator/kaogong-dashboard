/**
 * 小题方法工作台 · 教练层（M65，纯函数）
 *
 * 只做启发式提示，不判分、不自动写复盘状态：
 *  - 审题填的答案形式解析后传到成句阶段；与模型参考不一致时显式提示；
 *  - 复盘给「可能覆盖/部分/遗漏」预判与 A–H 建议错因，最终判断仍由用户点；
 *  - 按错因给下一步动作；
 *  - 用提示等级判断是否独立完成。
 */

import {
  isActiveShenlunErrorCode,
  SHENLUN_ERROR_CATEGORIES,
} from "@kg/tutorial/shenlun-fangfa/checklists";
import {
  shenlunLabelMaterialSupport,
  type ShenlunWorkbenchBucket,
  type ShenlunWorkbenchPick,
  type ShenlunWorkbenchState,
} from "./shenlun-method-workbench-learning.ts";

export type ShenlunWorkbenchAnswerForm =
  | "one-paragraph"
  | "bullets"
  | "official-doc"
  | "free";

export const SHENLUN_WORKBENCH_ANSWER_FORM_LABELS: Record<
  ShenlunWorkbenchAnswerForm,
  string
> = {
  "one-paragraph": "一段话",
  bullets: "分条",
  "official-doc": "公文格式",
  free: "自由形式",
};

const CAUSE_LABELS: ReadonlyMap<string, string> = new Map(
  SHENLUN_ERROR_CATEGORIES.flatMap((category) =>
    category.items.map((item) => [item.code, item.label] as const),
  ),
);

export function shenlunWorkbenchCauseLabel(code: string): string {
  return CAUSE_LABELS.get(code) ?? code;
}

export interface ShenlunWorkbenchFormResolution {
  form: ShenlunWorkbenchAnswerForm;
  source: "user" | "model" | "fallback";
  conflict: boolean;
  note: string;
}

const ONE_PARAGRAPH_PATTERN = /一段话|一段式|不分条|不分点|不分段|写成一段/u;
const BULLETS_PATTERN = /分条|分点|条理|序号|列出|逐条|分列/u;
const FREE_PATTERN = /不拘|不限|自定|自由发挥|不必考虑格式|不拘格式|不限格式/u;
const OFFICIAL_DOC_PATTERN =
  /简讯|简报|通知|通告|报告|总结|倡议书|公开信|短评|新闻稿|提纲|方案|启事|点评|发言稿|讲话稿|公文|文种|格式/u;

/**
 * 把用户审题填的「答案形式」解析成组装用的 form。
 * 识别顺序：一段话 > 分条 > 自由 > 公文；识别不了就回退模型参考。
 */
export function resolveShenlunWorkbenchAnswerForm({
  userForm,
  expected,
}: {
  userForm: string;
  expected: ShenlunWorkbenchAnswerForm;
}): ShenlunWorkbenchFormResolution {
  const trimmed = userForm.trim();
  if (trimmed.length === 0) {
    return { form: expected, source: "model", conflict: false, note: "" };
  }

  let form: ShenlunWorkbenchAnswerForm | null = null;
  if (ONE_PARAGRAPH_PATTERN.test(trimmed)) {
    form = "one-paragraph";
  } else if (BULLETS_PATTERN.test(trimmed)) {
    form = "bullets";
  } else if (FREE_PATTERN.test(trimmed)) {
    form = "free";
  } else if (OFFICIAL_DOC_PATTERN.test(trimmed)) {
    form = "official-doc";
  }

  if (form === null) {
    return {
      form: expected,
      source: "fallback",
      conflict: false,
      note: `没从「${trimmed}」识别出答案形式，先按模型参考「${SHENLUN_WORKBENCH_ANSWER_FORM_LABELS[expected]}」组装。`,
    };
  }

  const conflict = form !== expected;
  return {
    form,
    source: "user",
    conflict,
    note: conflict
      ? `你审题填的是「${SHENLUN_WORKBENCH_ANSWER_FORM_LABELS[form]}」，模型参考是「${SHENLUN_WORKBENCH_ANSWER_FORM_LABELS[expected]}」；当前按你的形式组装，复盘时对照哪种更合适。`
      : `按你审题填的「${SHENLUN_WORKBENCH_ANSWER_FORM_LABELS[form]}」组装。`,
  };
}

export type ShenlunWorkbenchPredictedStatus =
  | "likely-covered"
  | "likely-partial"
  | "likely-missed"
  | "unknown";

export const SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS: Record<
  ShenlunWorkbenchPredictedStatus,
  string
> = {
  "likely-covered": "可能覆盖",
  "likely-partial": "可能部分",
  "likely-missed": "可能遗漏",
  unknown: "无法预判",
};

export interface ShenlunWorkbenchPointPrediction {
  status: ShenlunWorkbenchPredictedStatus;
  statusLabel: string;
  /** 句子的二字片段覆盖率，0–1；只用于解释，不作为分数展示 */
  coverage: number;
  reasons: string[];
  suggestedCauses: string[];
}

export interface ShenlunWorkbenchPointPredictionInput {
  pointLabel: string;
  pointHasCandidates: boolean;
  pointCandidateIds: readonly string[];
  picks: readonly ShenlunWorkbenchPick[];
  bucket: ShenlunWorkbenchBucket | null;
  sentence: string;
  anchors: readonly string[];
  maxSentenceChars: number;
  summarySentence: "forbidden" | "required" | "optional";
  waterWords: readonly string[];
  formConflict: boolean;
}

const SUMMARY_OPENERS = [
  "随着",
  "近年来",
  "当前",
  "如今",
  "总的来说",
  "综上所述",
  "由此可见",
  "在……背景下",
  "在...背景下",
] as const;

function normalizeText(value: string): string {
  return value.replace(/\s+/gu, "");
}

function activeCauses(codes: readonly string[]): string[] {
  return [...new Set(codes)].filter(isActiveShenlunErrorCode).slice(0, 3);
}

function pushCause(codes: string[], code: string): void {
  if (!codes.includes(code)) codes.push(code);
}

/**
 * 逐点预判：只给提示，不替用户判定。
 * 判断顺序：格式点 → 没选证据 → 选了没归组 → 组里没句子 → 句子覆盖率。
 */
export function predictShenlunWorkbenchPoint(
  input: ShenlunWorkbenchPointPredictionInput,
): ShenlunWorkbenchPointPrediction {
  const sentence = input.sentence.trim();

  if (!input.pointHasCandidates) {
    return {
      status: "unknown",
      statusLabel: SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS.unknown,
      coverage: 0,
      reasons: [
        "本点是格式/结构点，模型没有材料候选句，靠成句与格式自检判断。",
      ],
      suggestedCauses: activeCauses(
        input.formConflict ? ["F3", "D1"] : ["D1"],
      ),
    };
  }

  const picked = input.picks.filter((pick) =>
    input.pointCandidateIds.includes(pick.candidateId),
  );

  if (picked.length === 0) {
    return {
      status: "likely-missed",
      statusLabel: SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS["likely-missed"],
      coverage: 0,
      reasons: [
        `本点有 ${input.pointCandidateIds.length} 条材料证据，你一条都没选。`,
      ],
      suggestedCauses: activeCauses(
        input.formConflict ? ["A1", "A2", "E2", "F3"] : ["A1", "A2", "E2"],
      ),
    };
  }

  if (!input.bucket) {
    return {
      status: "likely-missed",
      statusLabel: SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS["likely-missed"],
      coverage: 0,
      reasons: ["你选了本点的证据，但还没有归到任何组。"],
      suggestedCauses: activeCauses(["B2", "B3"]),
    };
  }

  if (sentence.length === 0) {
    return {
      status: "likely-missed",
      statusLabel: SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS["likely-missed"],
      coverage: 0,
      reasons: ["这一组还没有写句子。"],
      suggestedCauses: activeCauses(["B3", "C1"]),
    };
  }

  const sentenceSupport = shenlunLabelMaterialSupport(input.pointLabel, [
    sentence,
  ]);
  const anchorSupport = shenlunLabelMaterialSupport(
    input.pointLabel,
    input.anchors,
  );
  const coverage =
    sentenceSupport.total === 0
      ? 0
      : sentenceSupport.matched / sentenceSupport.total;
  const reasons: string[] = [];
  const causes: string[] = [];
  const signalCauses: string[] = [];

  if (sentenceSupport.supported) {
    reasons.push(
      `句子覆盖了本点概括词 ${sentenceSupport.matched}/${sentenceSupport.total} 个二字片段。`,
    );
  } else if (coverage >= 0.3 || anchorSupport.supported) {
    reasons.push(
      `句子只覆盖本点概括词 ${sentenceSupport.matched}/${sentenceSupport.total} 个二字片段，可能漏了关键词或要素。`,
    );
    pushCause(causes, "A4");
    pushCause(causes, "F1");
  } else {
    reasons.push(
      `句子与本点概括词的二字片段覆盖只有 ${sentenceSupport.matched}/${sentenceSupport.total}。`,
    );
    pushCause(causes, "A4");
    pushCause(causes, "A3");
    pushCause(causes, "E1");
  }

  if (normalizeText(sentence).length > input.maxSentenceChars) {
    reasons.push(
      `这一句超过单条建议上限 ${input.maxSentenceChars} 字，可能需要拆条。`,
    );
    pushCause(signalCauses, "F2");
  }

  if (
    input.summarySentence === "forbidden" &&
    SUMMARY_OPENERS.some((opener) => normalizeText(sentence).includes(opener))
  ) {
    reasons.push("本题参考结构不写总括句，但句子里出现了总括式开头。");
    pushCause(signalCauses, "C1");
  }

  const waterWord = input.waterWords.find(
    (word) => word.length > 0 && normalizeText(sentence).includes(normalizeText(word)),
  );
  if (waterWord) {
    reasons.push(`句子里出现「${waterWord}」这类水词，确认它是否产生采分点。`);
    pushCause(signalCauses, "F1");
  }

  if (input.formConflict) {
    reasons.push("审题填的答案形式与模型参考不一致，复盘时对照格式要求。");
    pushCause(signalCauses, "F3");
  }

  const status: ShenlunWorkbenchPredictedStatus = sentenceSupport.supported
    ? "likely-covered"
    : coverage >= 0.3 || anchorSupport.supported
      ? "likely-partial"
      : "likely-missed";

  return {
    status,
    statusLabel: SHENLUN_WORKBENCH_PREDICTED_STATUS_LABELS[status],
    coverage,
    reasons,
    suggestedCauses: activeCauses([...signalCauses, ...causes]),
  };
}

const SIGNAL_WORDS: Readonly<Record<string, readonly string[]>> = {
  first: ["首先", "第一", "首次", "最先", "起初"],
  superlative: ["最", "唯一", "首屈一指", "首个"],
  progressive: ["更", "进一步", "不仅", "而且", "甚至", "越"],
  contrast: ["但", "然而", "却", "不过", "反而"],
  parallel: ["同时", "此外", "还", "另外", "以及"],
  conclusion: ["因此", "所以", "可见", "说明", "表明", "总之"],
  quote: ["指出", "表示", "认为", "强调", "提出"],
  symbol: ["：", "——", "“", "”"],
};

/**
 * 弱校验：用户标的信号词类型，在句子里能不能看到对应标志。
 * 看不到只做提示，不判错；未知 signal 不检查。
 */
export function shenlunWorkbenchSignalPresent(
  signal: string,
  text: string,
): boolean {
  const words = SIGNAL_WORDS[signal];
  if (!words) return true;
  const normalized = normalizeText(text);
  return words.some((word) => normalized.includes(word));
}

const NEXT_ACTIONS: Readonly<Record<string, string>> = {  A1: "回材料重读本点所在段，用「谁 + 做了什么 + 带来什么」补一条。",
  A2: "先锁材料范围，再按段落顺序扫一遍，确认本点不在别段。",
  A3: "把自造词删掉，只保留材料原词或原词压缩。",
  A4: "把概括词换成本段出现的词，再写具体内容。",
  B1: "把各组句子改成同一句式：概括词 + 具体内容。",
  B2: "用「归并三问」重排：同义合并、同主体合并、跟材料骨架。",
  B3: "把条数压到 3–6 条，一条只写一件事。",
  B4: "按材料本身的顺序/主体分组，不要按自己想的领域分。",
  C1: "删掉开头空泛总括句，直接从第一条要点写。",
  C2: "让总括句只统摄后面的分条，不要出现分条里没有的新词。",
  C3: "按采分点权重分配字数，别让一条占掉一半。",
  C4: "检查每条是否只讲一个层次；并列还是递进要分明。",
  C5: "第三层补一句展开：做法之后落到具体变化。",
  D1: "对照题干要素清单，缺哪个要素补哪个。",
  D2: "把问题与对策/方式与成效配对写，别让要素错位。",
  D3: "对策必须来自材料：现成做法、可借鉴经验或问题反推。",
  D4: "影响从直接到间接分层写，别只写一句好。",
  E1: "每个判断都回材料找原句，找不到就删。",
  E2: "重新核对材料范围，别把范围外材料写进来。",
  F1: "删水词，把「随着/不断/进一步」换成材料里的动作。",
  F2: "按字数上限的 85%–95% 重写，单条控制在 40 字内。",
  F3: "补格式要素：标题/称谓/分条/结束语/落款/日期。",
  G1: "回题干重对对象与范围，先把「问什么」写清楚。",
  G2: "让标题与总论点用同一组关键词。",
  G3: "开头一段直接写出中心论点。",
  G4: "把中心论点落到具体判断，不要只写口号。",
  H1: "每个例子后面补一句「这说明」，把例和理连起来。",
  H3: "分论点至少展开两层：为什么成立、不这样会怎样。",
  H4: "换一个更近的材料或案例，别用泛泛的旧例子。",
};

export function suggestShenlunWorkbenchNextActions(
  codes: readonly string[],
): string[] {
  const actions: string[] = [];
  for (const code of [...new Set(codes)]) {
    if (!isActiveShenlunErrorCode(code)) continue;
    const action = NEXT_ACTIONS[code];
    if (action && !actions.includes(action)) actions.push(action);
    if (actions.length >= 3) break;
  }
  return actions;
}

export interface ShenlunWorkbenchIndependenceSummary {
  independent: boolean;
  findHintLevel: number;
  groupHintLevel: number;
  label: "独立完成" | "用提示完成";
}

export function summarizeShenlunWorkbenchIndependence(
  state: ShenlunWorkbenchState,
): ShenlunWorkbenchIndependenceSummary {
  const findHintLevel = state.find.hintLevel;
  const groupHintLevel = state.group.hintLevel;
  const independent = findHintLevel === 0 && groupHintLevel === 0;
  return {
    independent,
    findHintLevel,
    groupHintLevel,
    label: independent ? "独立完成" : "用提示完成",
  };
}
