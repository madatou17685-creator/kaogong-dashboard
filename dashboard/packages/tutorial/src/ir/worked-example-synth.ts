import { richTextToPlain } from "../interactive-blocks.ts";
import type {
  RawRichParagraph,
  RawRichParagraphs,
  RawWorkedExampleStep,
  RawWorkedExampleVisual,
} from "../raw-types.ts";
import type {
  PracticeQuestionIR,
  TeachBlockIR,
  TeachWorkedExampleBlockIR,
  WorkedExampleQuestionSnapshotIR,
} from "./types.ts";

export const SYNTH_WORKED_EXAMPLE_COURSES: ReadonlySet<string> = new Set([
  "shuliang",
  "xingshi",
  "ziliaofenxi",
  "lunzheng",
  "yanyu",
  "tuxing",
]);

export function buildWorkedExampleQuestionSnapshot(
  q: PracticeQuestionIR,
): WorkedExampleQuestionSnapshotIR {
  return {
    id: q.id,
    sourceLabel: q.sourceLabel,
    ...(q.materialGroup
      ? {
          materialTitle: q.materialGroup.title,
          materialStem: q.materialGroup.stem,
          ...(q.materialGroup.stemTable
            ? { materialStemTable: q.materialGroup.stemTable }
            : {}),
          ...(q.materialGroup.stemMedia
            ? { materialStemMedia: q.materialGroup.stemMedia }
            : {}),
        }
      : {}),
    stem: q.stem,
    ...(q.stemTable ? { stemTable: q.stemTable } : {}),
    ...(q.stemMedia ? { stemMedia: q.stemMedia } : {}),
    ...(q.sudokuSpec ? { sudokuSpec: q.sudokuSpec } : {}),
    options: q.options,
    answer: q.answer,
    ...(q.analysisSupplements && q.analysisSupplements.length > 0
      ? { analysisSupplements: q.analysisSupplements }
      : {}),
  };
}

function scoreQuestion(q: PracticeQuestionIR): number {
  let score = 0;
  if (q.analysisSupplements && q.analysisSupplements.length > 0) score += 3;
  if (q.isRealQuestion) score += 2;
  if (q.analysis.length >= 2) score += 2;
  if (q.options.some((opt) => opt.note !== undefined)) score += 1;
  if (q.methodHintTitle) score += 1;
  return score;
}

export function selectMotherQuestions(
  questions: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  const choicePrimary = questions.filter(
    (q) => q.kind === "choice" && !q.reviewOf && !q.variantOf,
  );
  const pool =
    choicePrimary.length > 0
      ? choicePrimary
      : questions.filter((q) => q.kind === "choice");

  if (pool.length === 0) return [];
  if (pool.length <= 3) {
    const sorted = [...pool].sort(
      (a, b) => scoreQuestion(b) - scoreQuestion(a),
    );
    return [sorted[0]!];
  }

  const frontWindow = pool.slice(0, Math.min(3, Math.ceil(pool.length / 2)));
  const first = [...frontWindow].sort(
    (a, b) => scoreQuestion(b) - scoreQuestion(a),
  )[0]!;

  const rest = pool.filter((q) => q.id !== first.id);
  const backWindow = rest.filter((q) => {
    const sameGroup =
      Boolean(first.materialGroup?.id) &&
      q.materialGroup?.id === first.materialGroup?.id;
    return !sameGroup;
  });
  const secondPool = backWindow.length > 0 ? backWindow : rest;
  const second = [...secondPool].sort((a, b) => {
    const scoreDiff = scoreQuestion(b) - scoreQuestion(a);
    if (scoreDiff !== 0) return scoreDiff;
    const diffTitleA = a.methodHintTitle !== first.methodHintTitle ? 1 : 0;
    const diffTitleB = b.methodHintTitle !== first.methodHintTitle ? 1 : 0;
    return diffTitleB - diffTitleA;
  })[0];

  return second ? [first, second] : [first];
}

function paragraphHasFraction(para: RawRichParagraph): boolean {
  return para.some((token) => Boolean(token.fraction));
}

function splitPlainSentences(text: string): string[] {
  return text
    .split(/(?<=[。；！？])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function buildOptionVerifyStep(q: PracticeQuestionIR): RawWorkedExampleStep {
  const ansOpt = q.options.find((opt) => opt.key === q.answer);
  const ansNote = ansOpt?.note ? richTextToPlain(ansOpt.note) : "";
  const ansText = ansOpt?.text ? richTextToPlain(ansOpt.text) : "";
  const distractors = q.options
    .filter((opt) => opt.key !== q.answer && opt.note !== undefined)
    .slice(0, 2)
    .map((opt) => `${opt.key} 项：${richTextToPlain(opt.note)}`)
    .join("；");

  const lines: RawRichParagraphs = [
    [
      {
        text: ansNote
          ? `锁定正确答案 ${q.answer}${ansText ? `（${ansText}）` : ""}：${ansNote}`
          : `对照题干与各选项限定条件，只有 ${q.answer}${ansText ? `（${ansText}）` : ""} 全部满足，当选 ${q.answer}。`,
      },
    ],
  ];
  if (distractors) {
    lines.push([{ text: `关键干扰项排除：${distractors}` }]);
  }

  return {
    title: "对照选项核验与锁定答案",
    ruleTag: "选项排雷",
    content: lines,
  };
}

function ensureMinimumSteps(
  steps: RawWorkedExampleStep[],
  q: PracticeQuestionIR,
): RawWorkedExampleStep[] {
  if (steps.length >= 2) return steps;
  if (steps.length === 1) {
    const only = steps[0]!;
    // 若仅 1 段纯文字且无分数结构，先按句拆成 2 步以保持节奏
    if (
      only.content.length === 1 &&
      !paragraphHasFraction(only.content[0]!)
    ) {
      const sentences = splitPlainSentences(richTextToPlain(only.content[0]!));
      if (sentences.length >= 2) {
        const mid = Math.ceil(sentences.length / 2);
        return [
          {
            title: only.title,
            ...(only.ruleTag ? { ruleTag: only.ruleTag } : {}),
            content: [[{ text: sentences.slice(0, mid).join("") }]],
            ...(only.visual ? { visual: only.visual } : {}),
          },
          {
            title: "推演收口与答案锁定",
            ruleTag: "结论核验",
            content: [[{ text: sentences.slice(mid).join("") }]],
          },
        ];
      }
    }
    return [only, buildOptionVerifyStep(q)];
  }
  return [
    {
      title: "抓题干关键条件",
      ruleTag: "审题定位",
      content: [
        [
          {
            text: `先看设问与题干限定条件，梳理已知量与待求目标（答案锁定 ${q.answer}）。`,
          },
        ],
      ],
    },
    buildOptionVerifyStep(q),
  ];
}

function buildCalcVisualFromText(
  text: string,
  caption: string,
): RawWorkedExampleVisual | undefined {
  const cleaned = text
    .replace(/^(?:破题点|列式|易错点|注意|计算)[：:]\s*/u, "")
    .trim();
  const clauses = cleaned
    .split(/[；。\n]+/u)
    .map((c) => c.trim())
    .filter((c) => c.length >= 4 && /[=＝÷×+\-−≈<>＜＞%％/]/u.test(c))
    .slice(0, 4);

  if (clauses.length === 0) return undefined;

  return {
    kind: "calc-steps",
    caption,
    items: clauses.map((expr, idx) => {
      const colonIdx = expr.search(/[：:]/u);
      const hasLabel = colonIdx > 0 && colonIdx <= 8;
      const label = hasLabel
        ? expr.slice(0, colonIdx).trim()
        : idx === clauses.length - 1
          ? "结果锁定"
          : `第 ${idx + 1} 步`;
      const body = hasLabel ? expr.slice(colonIdx + 1).trim() : expr;
      return {
        label,
        expr: body,
        tone: idx === clauses.length - 1 ? "positive" : idx === 0 ? "accent" : "default",
      };
    }),
  };
}

function synthesizeShuliang(
  q: PracticeQuestionIR,
): {
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  let entryPoint: string | undefined;
  let takeaway = "数量关系先看清题型与核心等量关系，列式时把单位、损耗与隐藏成本一并算清。";
  const steps: RawWorkedExampleStep[] = [];

  for (const para of q.analysis) {
    const plain = richTextToPlain(para);
    if (!plain) continue;
    if (/^破题点[：:]/u.test(plain)) {
      const body = plain.replace(/^破题点[：:]\s*/u, "").trim();
      entryPoint = body;
      steps.push({
        title: "破题建模：确定公式与切入方向",
        ruleTag: "破题建模",
        content: [para],
      });
    } else if (/^列式[：:]/u.test(plain)) {
      const visual = buildCalcVisualFromText(plain, "关键列式与求解步骤");
      steps.push({
        title: "列式与数值求解",
        ruleTag: "列式求解",
        content: [para],
        ...(visual ? { visual } : {}),
      });
    } else if (/^易错点[：:]/u.test(plain)) {
      takeaway = plain.replace(/^易错点[：:]\s*/u, "").trim();
      steps.push({
        title: "避坑核验：排除高频错项",
        ruleTag: "易错红线",
        content: [para],
      });
    } else {
      const visual = buildCalcVisualFromText(plain, "推演列式拆解");
      steps.push({
        title: `推演第 ${steps.length + 1} 步`,
        content: [para],
        ...(visual ? { visual } : {}),
      });
    }
  }

  return {
    ...(entryPoint ? { entryPoint } : {}),
    steps: ensureMinimumSteps(steps, q),
    takeaway,
  };
}

function synthesizeZiliaofenxi(
  q: PracticeQuestionIR,
): {
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  const paras = q.analysis.filter((p) => richTextToPlain(p).length > 0);
  const steps: RawWorkedExampleStep[] = [];
  let entryPoint: string | undefined;

  if (paras.length === 1) {
    const only = paras[0]!;
    const plain = richTextToPlain(only);
    const visual = buildCalcVisualFromText(plain, "速算与大小比较演草");
    if (!paragraphHasFraction(only)) {
      const sentences = splitPlainSentences(plain);
      if (sentences.length >= 2) {
        entryPoint = sentences[0];
        const mid = Math.ceil(sentences.length / 2);
        steps.push({
          title: "定位数据与列式/基准",
          ruleTag: "定位列式",
          content: [[{ text: sentences.slice(0, mid).join("") }]],
        });
        steps.push({
          title: "估算比较与结果还原",
          ruleTag: "速算收口",
          content: [[{ text: sentences.slice(mid).join("") }]],
          ...(visual ? { visual } : {}),
        });
      } else {
        steps.push({
          title: "定位数据与估算过程",
          ruleTag: "速算拆解",
          content: [only],
          ...(visual ? { visual } : {}),
        });
      }
    } else {
      steps.push({
        title: "列式化简与数值计算",
        ruleTag: "公式化简",
        content: [only],
        ...(visual ? { visual } : {}),
      });
    }
  } else {
    paras.forEach((para, idx) => {
      const plain = richTextToPlain(para);
      if (idx === 0) entryPoint = plain;
      const visual =
        idx === paras.length - 1 || /[=＝÷×≈]/u.test(plain)
          ? buildCalcVisualFromText(plain, "演草关键步")
          : undefined;
      const title =
        idx === 0
          ? "审题定位：确认量级与口诀"
          : idx === paras.length - 1
            ? "速算对比与选项锁定"
            : `化简与计算第 ${idx + 1} 步`;
      const ruleTag =
        idx === 0 ? "审题定位" : idx === paras.length - 1 ? "结果判定" : "列式化简";
      steps.push({
        title,
        ruleTag,
        content: [para],
        ...(visual ? { visual } : {}),
      });
    });
  }

  return {
    ...(entryPoint ? { entryPoint } : {}),
    steps: ensureMinimumSteps(steps, q),
    takeaway: `先扫选项差距再决定保留几位有效数字，核对单位与小数点后直接锁定 ${q.answer}。`,
  };
}

function buildLogicChainFromText(text: string): RawWorkedExampleVisual | undefined {
  const arrowMatches = text.match(/[^。；\n]*(?:→|⇒|↔)[^。；\n]*/gu);
  if (!arrowMatches || arrowMatches.length === 0) return undefined;

  const nodes: Array<{
    label: string;
    detail?: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }> = [];

  for (const segment of arrowMatches.slice(0, 3)) {
    const parts = segment
      .split(/[→⇒]/u)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 28);
    for (const p of parts) {
      if (nodes.length >= 5) break;
      nodes.push({
        label: p,
        tone: nodes.length === 0 ? "accent" : "default",
      });
    }
  }

  if (nodes.length < 2) return undefined;
  nodes[nodes.length - 1]!.tone = "positive";
  return {
    kind: "logic-chain",
    caption: "推理链条展开",
    nodes,
  };
}

function synthesizeXingshi(
  q: PracticeQuestionIR,
): {
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  const paras = q.analysis.filter((p) => richTextToPlain(p).length > 0);
  const entryPoint = paras[0] ? richTextToPlain(paras[0]) : undefined;
  const steps: RawWorkedExampleStep[] = [];

  paras.forEach((para, idx) => {
    const plain = richTextToPlain(para);
    const visual = buildLogicChainFromText(plain);
    steps.push({
      title:
        idx === 0
          ? "条件翻译与突破口定位"
          : idx === paras.length - 1
            ? "链路收口与选项判定"
            : `顺推/逆否第 ${idx + 1} 步`,
      ruleTag:
        idx === 0 ? "条件翻译" : idx === paras.length - 1 ? "结论收口" : "逻辑推演",
      content: [para],
      ...(visual ? { visual } : {}),
    });
  });

  return {
    ...(entryPoint ? { entryPoint } : {}),
    steps: ensureMinimumSteps(steps, q),
    takeaway: `先写成“前件 → 后件”箭头并顺手写出逆否命题，用确定事实串联排除，锁定 ${q.answer}。`,
  };
}

function synthesizeLunzheng(
  q: PracticeQuestionIR,
): {
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  const paras = q.analysis.filter((p) => richTextToPlain(p).length > 0);
  const fullPlain = paras.map((p) => richTextToPlain(p)).join("\n");

  const cards: Array<{
    role: string;
    text: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }> = [];

  const premiseMatch = fullPlain.match(/论据[：:]\s*([^。\n]+)/u);
  const conclMatch = fullPlain.match(/结论[：:]\s*([^。\n]+)/u);
  const dirMatch = fullPlain.match(/(?:支持|加强|削弱|质疑|前提|搭桥)[^。\n]{2,40}/u);

  if (premiseMatch?.[1]) {
    cards.push({ role: "论据", text: premiseMatch[1].trim(), tone: "default" });
  }
  if (conclMatch?.[1]) {
    cards.push({ role: "结论", text: conclMatch[1].trim(), tone: "accent" });
  }
  if (dirMatch?.[0]) {
    cards.push({ role: "破题方向", text: dirMatch[0].trim(), tone: "positive" });
  }

  const xrayVisual: RawWorkedExampleVisual | undefined =
    cards.length >= 2
      ? {
          kind: "argument-xray",
          caption: "论证结构透视",
          cards,
        }
      : undefined;

  const entryPoint =
    conclMatch?.[1]
      ? `先抓题干结论「${conclMatch[1].trim()}」，看清论据与结论之间是否存在跳跃或因果缺口。`
      : paras[0]
        ? richTextToPlain(paras[0])
        : undefined;

  const steps: RawWorkedExampleStep[] = [];
  paras.forEach((para, idx) => {
    steps.push({
      title: idx === 0 ? "拆解论据与结论结构" : "选项力度对比与排雷",
      ruleTag: idx === 0 ? "论证透视" : "选项对比",
      content: [para],
      ...(idx === 0 && xrayVisual ? { visual: xrayVisual } : {}),
    });
  });

  return {
    ...(entryPoint ? { entryPoint } : {}),
    steps: ensureMinimumSteps(steps, q),
    takeaway: `论证题先画“论据 → 结论”结构线：同主体对比找缺口，答案 ${q.answer} 直接命中论证核心链路。`,
  };
}

function synthesizeYanyu(
  q: PracticeQuestionIR,
): {
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  let entryPoint: string | undefined;
  let keypointTag = "言语结构";
  const contentParas: RawRichParagraph[] = [];

  for (const para of q.analysis) {
    const plain = richTextToPlain(para);
    if (!plain) continue;
    if (/^考点[：:]/u.test(plain)) {
      keypointTag = plain.replace(/^考点[：:]\s*/u, "").trim();
      continue;
    }
    if (/^考场路径[：:]/u.test(plain)) {
      entryPoint = plain.replace(/^考场路径[：:]\s*/u, "").trim();
    }
    contentParas.push(para);
  }

  const firstPlain = contentParas[0] ? richTextToPlain(contentParas[0]) : "";
  const cards: Array<{
    role: string;
    text: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }> = [];
  if (firstPlain) {
    cards.push({ role: "文段脉络", text: firstPlain, tone: "default" });
  }
  if (entryPoint) {
    cards.push({ role: "考场路径", text: entryPoint, tone: "accent" });
  }
  cards.push({ role: "核心考点", text: keypointTag, tone: "positive" });

  const xrayVisual: RawWorkedExampleVisual | undefined =
    cards.length >= 2
      ? {
          kind: "argument-xray",
          caption: "文段结构与考场路径卡",
          cards,
        }
      : undefined;

  const steps: RawWorkedExampleStep[] = [];
  contentParas.forEach((para, idx) => {
    const plain = richTextToPlain(para);
    const isPath = /^考场路径[：:]/u.test(plain);
    steps.push({
      title: isPath
        ? "考场秒杀路径复盘"
        : idx === 0
          ? "梳理文段行文脉络"
          : "逐项比对排除干扰项",
      ruleTag: isPath ? "考场路径" : idx === 0 ? keypointTag : "选项排除",
      content: [para],
      ...(idx === 0 && xrayVisual ? { visual: xrayVisual } : {}),
    });
  });

  return {
    ...(entryPoint ? { entryPoint } : {}),
    steps: ensureMinimumSteps(steps, q),
    takeaway: `先看首尾句与关联/指代词定位中心，再对照选项核心词排除片面/引申项，锁定 ${q.answer}。`,
  };
}

function buildTuxingCriteriaVisual(
  q: PracticeQuestionIR,
  hintTitle: string,
): RawWorkedExampleVisual | undefined {
  const noted = q.options.filter((o) => o.note !== undefined);
  if (noted.length < 4) return undefined;
  return {
    kind: "criteria-matrix",
    caption: `四项逐一核验（考点：${hintTitle}）`,
    criteria: ["吻合规律"],
    rows: q.options.map((opt) => {
      const isAns = opt.key === q.answer;
      const noteText = opt.note ? richTextToPlain(opt.note) : "";
      const verdict =
        noteText.length > 36 ? `${noteText.slice(0, 35).trim()}…` : noteText;
      return {
        optionKey: opt.key,
        label: `选项 ${opt.key}`,
        checks: [isAns ? "pass" : "fail"],
        verdict: verdict || (isAns ? "唯一满足规律" : "与题干规律不符"),
        isAnswer: isAns,
      };
    }),
  };
}

function synthesizeTuxing(
  q: PracticeQuestionIR,
  hintTitle: string,
): {
  entryPoint?: string;
  teachingFocus: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
} {
  let entryPoint: string | undefined;
  let takeaway: string | undefined;

  interface TaggedPara {
    tag: string;
    para: RawRichParagraph;
  }

  const tagged: TaggedPara[] = [];
  for (const para of q.analysis) {
    const plain = richTextToPlain(para);
    if (!plain) continue;
    if (/^【答案】/u.test(plain)) continue;
    if (/^【学习重点】/u.test(plain)) {
      entryPoint = plain.replace(/^【学习重点】\s*/u, "").trim();
      continue;
    }
    const tagMatch = plain.match(/^【([^】]+)】\s*(.*)$/u);
    const tag = tagMatch?.[1]?.trim() ?? "特征观察";
    const body = (tagMatch?.[2] || plain).trim();
    if (tag === "识别入口" || tag === "定位") {
      entryPoint ??= body;
    }
    if (tag === "本题方法" || tag === "方法总结" || tag === "易错" || tag === "总结") {
      takeaway ??= body;
    }
    tagged.push({ tag, para });
  }

  // 控制步数在 2–4 步之间，避免碎片过多
  const steps: RawWorkedExampleStep[] = [];
  for (const item of tagged) {
    if (steps.length >= 4) {
      const last = steps[steps.length - 1]!;
      last.content.push(item.para);
      continue;
    }
    steps.push({
      title: `${item.tag}`,
      ruleTag: item.tag,
      content: [item.para],
    });
  }

  const finalSteps = ensureMinimumSteps(steps, q);
  const criteriaVisual = buildTuxingCriteriaVisual(q, hintTitle);
  if (criteriaVisual && finalSteps.length > 0) {
    const lastStep = finalSteps[finalSteps.length - 1]!;
    if (!lastStep.visual) {
      lastStep.visual = criteriaVisual;
    }
  }

  const resolvedTakeaway =
    takeaway ||
    (entryPoint
      ? `遇到「${hintTitle}」特征题：${entryPoint.replace(/[。；]$/u, "")}，并结合四项差异快速锁定 ${q.answer}。`
      : `掌握「${hintTitle}」的考场识别入口与选项对比顺序，核验后唯一锁定 ${q.answer}。`);

  return {
    ...(entryPoint ? { entryPoint } : {}),
    teachingFocus: `以 ${q.sourceLabel} 为母题，演练「${hintTitle}」从宏观定类、规律推演到四项排除的完整考场动作。`,
    steps: finalSteps,
    takeaway: resolvedTakeaway,
  };
}

function cleanMethodHintTitle(title: string | null, fallbackIndex: number): string {
  if (!title) return `第 ${fallbackIndex} 例`;
  return title
    .replace(/^例\s*\d+\s*/u, "")
    .replace(/\s*·\s*(?:讲义印|笔记|原稿).*$/u, "")
    .trim();
}

export function synthesizeWorkedExampleBlock(
  courseKey: string,
  lessonId: string,
  q: PracticeQuestionIR,
  index: number,
): TeachWorkedExampleBlockIR {
  const hintTitle = cleanMethodHintTitle(q.methodHintTitle, index + 1);
  const synth =
    courseKey === "shuliang"
      ? synthesizeShuliang(q)
      : courseKey === "ziliaofenxi"
        ? synthesizeZiliaofenxi(q)
        : courseKey === "xingshi"
          ? synthesizeXingshi(q)
          : courseKey === "lunzheng"
            ? synthesizeLunzheng(q)
            : courseKey === "yanyu"
              ? synthesizeYanyu(q)
              : synthesizeTuxing(q, hintTitle);

  const teachingFocus =
    "teachingFocus" in synth && typeof synth.teachingFocus === "string"
      ? synth.teachingFocus
      : `结合本节「${q.sourceLabel}」真/例题，把上方口诀一步步落到真实选项排除。`;

  return {
    id: `${lessonId}-synth-we-${index + 1}`,
    type: "worked-example",
    title: `母题 ${index + 1}：${hintTitle}`,
    sourceQuestionId: q.id,
    teachingFocus,
    ...(synth.entryPoint ? { entryPoint: synth.entryPoint } : {}),
    steps: synth.steps,
    takeaway: synth.takeaway,
    question: buildWorkedExampleQuestionSnapshot(q),
  };
}

export function injectSynthesizedWorkedExamples(
  courseKey: string,
  lessonId: string,
  teachBlocks: readonly TeachBlockIR[],
  practiceQuestions: readonly PracticeQuestionIR[],
): TeachBlockIR[] {
  if (!SYNTH_WORKED_EXAMPLE_COURSES.has(courseKey)) {
    return [...teachBlocks];
  }
  if (practiceQuestions.length === 0) {
    return [...teachBlocks];
  }
  if (teachBlocks.some((b) => b.type === "worked-example")) {
    return [...teachBlocks];
  }

  const mothers = selectMotherQuestions(practiceQuestions);
  if (mothers.length === 0) {
    return [...teachBlocks];
  }

  const synthesized = mothers.map((q, idx) =>
    synthesizeWorkedExampleBlock(courseKey, lessonId, q, idx),
  );

  const result = [...teachBlocks];

  // 1. 若已有「例题」标题（shuliang 47 讲 / xingshi-c2-p3），直接插在标题正下方
  const exampleHeadingIdx = result.findIndex(
    (b) => b.type === "heading" && /例题/u.test(b.title),
  );
  if (exampleHeadingIdx >= 0) {
    result.splice(exampleHeadingIdx + 1, 0, ...synthesized);
    return result;
  }

  // 2. 否则插入在尾部收口块（checklist / cta-panel / 总结）之前
  const insertAt = result.findIndex(
    (b) =>
      (b.type === "callout" && b.tone === "checklist") ||
      (b.type === "interactive-drill" && b.drillKind === "cta-panel") ||
      (b.type === "callout" && /本页总结|只记一句话/u.test(b.title ?? "")),
  );

  const sectionHeading: TeachBlockIR = {
    id: `${lessonId}-synth-we-heading`,
    type: "heading",
    title: `母题精讲（${synthesized.length} 道代表题拆解）`,
    subtitle: "结合本节盲测题库代表题，演练完整审题与排除步骤",
  };

  if (insertAt >= 0) {
    result.splice(insertAt, 0, sectionHeading, ...synthesized);
  } else {
    result.push(sectionHeading, ...synthesized);
  }
  return result;
}
