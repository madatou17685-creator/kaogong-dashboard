import type { ShenlunAnnotationTag } from "@kg/db";
import type { ShenlunWordLimit } from "@kg/tutorial";
import { resolveShenlunWordLimit } from "./shenlun-small-checks.ts";

export interface BailuRequirementHint {
  keyword: string;
  action: string;
}

export interface BailuAuditPrediction {
  questionTypeLabel: string;
  maxChars: number | null;
  estimatedLines: number | null;
  estimatedSentences: string;
  anomalyNote: string | null;
  mantra: string;
  requirementHints: BailuRequirementHint[];
  needsProblemSection: boolean;
  isComprehensive3W: boolean;
  isOfficialDoc: boolean;
  skipFullFormat: boolean;
}

/**
 * 白鹭 60 天审题预判引擎：
 * 根据题干、作答要求与字数上限，即时计算行数/句数、要求翻译与本型口诀。
 */
export function predictBailuAudit(input: {
  questionType: string;
  isShortReview?: boolean;
  prompt: string;
  requirements: readonly string[];
  wordLimit: ShenlunWordLimit | null;
}): BailuAuditPrediction {
  const { questionType, isShortReview, prompt, requirements, wordLimit } = input;
  const fullReq = `${prompt} ${requirements.join(" ")}`;
  const resolvedLimit = resolveShenlunWordLimit(wordLimit);
  const maxChars = resolvedLimit.target ?? resolvedLimit.max ?? resolvedLimit.min ?? null;
  const estimatedLines = maxChars ? Math.max(1, Math.round(maxChars / 25)) : null;

  const isCountermeasure = questionType === "提出对策";
  const isComprehensive3W = questionType === "综合分析";
  const isOfficialDoc = questionType === "公文写作" && !isShortReview;

  let estimatedSentences = "3–6 句";
  let anomalyNote: string | null = null;
  if (maxChars !== null && estimatedLines !== null) {
    if (maxChars <= 160) {
      estimatedSentences = "3 句（极少 4–5 句）";
      anomalyNote = "150 字铁律：事出反常必为妖，绝大多数为 3 句话，务必狠砍废话留原词。";
    } else if (maxChars >= 550) {
      estimatedSentences = isShortReview ? "3–4 自然段（叙议结合）" : "分大层 6–10 句";
      anomalyNote = "600 字左右绝非傻抄：务必先划清材料总分与并列层次，再分大段/大条展开。";
    } else if (isCountermeasure) {
      const low = Math.max(3, Math.floor(estimatedLines / 4));
      const high = Math.max(low + 1, Math.round(estimatedLines / 3));
      estimatedSentences = `${low}–${high} 句（对策约 3–4 行/句）`;
    } else {
      const low = Math.max(3, Math.floor(estimatedLines / 2.4));
      const high = Math.max(low + 1, Math.round(estimatedLines / 1.8));
      estimatedSentences = `${low}–${high} 句（常规约 2 行/句）`;
    }
  }

  const requirementHints: BailuRequirementHint[] = [];
  if (/全面/u.test(fullReq)) {
    requirementHints.push({
      keyword: "全面",
      action: "句数范围内有效材料关键词尽量多，别漏隐含段",
    });
  }
  if (/准确|紧扣材料|符合实际/u.test(fullReq)) {
    requirementHints.push({
      keyword: "准确/紧扣",
      action: "保留材料原词，关键词所在半句可直接照抄",
    });
  }
  if (/简明|简洁|凝练/u.test(fullReq)) {
    requirementHints.push({
      keyword: "简明",
      action: "写前置提炼词 + 精炼短句，砍掉故事修饰",
    });
  }
  if (/内容具体|具体/u.test(fullReq)) {
    requirementHints.push({
      keyword: "内容具体",
      action: "戴帽（加主语）+ 穿靴（补细节）+ 披风衣（插简例）",
    });
  }
  if (/条理|层次|逻辑/u.test(fullReq)) {
    requirementHints.push({
      keyword: "条理/逻辑",
      action: isComprehensive3W
        ? "综合分析=按「中 → 好 → 坏 → 策」顺序排"
        : isOfficialDoc
          ? "应用文=务必分段（用五把钥匙分层）"
          : "概括/对策=就近合并 + 前置提炼",
    });
  }
  if (/分条|分类/u.test(fullReq)) {
    requirementHints.push({
      keyword: "分条",
      action: "就近合并（一段内/两段接/同词源）后标号列条",
    });
  }
  if (/一段话/u.test(fullReq)) {
    requirementHints.push({
      keyword: "一段话",
      action: "不分段，用前置短词+分号串联，极度压字",
    });
  }

  const asksProblemAndCountermeasure =
    /先指出问题|指出.*问题|问题.*对策|存在问题.*(?:对策|建议)|有针对性|面临.*问题|梳理.*问题/u.test(
      fullReq,
    );
  const needsProblemSection =
    (isCountermeasure && asksProblemAndCountermeasure) ||
    (isOfficialDoc &&
      asksProblemAndCountermeasure &&
      /对策|建议/u.test(fullReq));

  if (needsProblemSection) {
    requirementHints.push({
      keyword: "先写问题",
      action:
        "常规题问题:对策 ≈ 1:2–1:3（问题简写避危害）；广东 Q2 若材料分板块对应，可按板块逐条配对，交卷前连连看核销",
    });
  }

  const skipFullFormat =
    /不考虑格式|不必考虑格式|只写要点|主要内容|发言提纲|提纲/u.test(fullReq);

  if (isOfficialDoc) {
    if (/格式规范|符合文体|文体正确/u.test(fullReq)) {
      requirementHints.push({
        keyword: "格式规范",
        action: "标题 + 称谓 + 发文单位 + 日期四点全写",
      });
    } else if (skipFullFormat) {
      requirementHints.push({
        keyword: "轻格式",
        action: "免繁琐称谓落款，居中保留标题（或直接分大条），把格子全给干货",
      });
    } else {
      requirementHints.push({
        keyword: "常规格式",
        action: "标题必写，称谓/落款视格子余量决定",
      });
    }
    if (/生动|号召|感染力/u.test(fullReq)) {
      requirementHints.push({
        keyword: "生动/号召",
        action: "结尾补 1 句结合主题词的简短号召或祝福",
      });
    }
    if (/得体/u.test(fullReq)) {
      requirementHints.push({
        keyword: "得体",
        action: "开头简短交代身份与发言/发文目的",
      });
    }
  }

  const mantra = isShortReview
    ? "浙江短评：去死板编号，自然段推进「亮观点 → 叙材料事例 → 评本质意义 → 瞻未来」。"
    : isComprehensive3W
      ? "中好坏策，有谁写谁，不必求全，依序排列；普遍要解释，关注周围句（≤200字不分段）。"
      : isCountermeasure
        ? "对策详细问题简，形式要求别走眼；材料已给无需疑，围点打援不冒险（连连看核销）。"
        : isOfficialDoc
          ? "前提要点聚段，点齐逻辑自现；对策写成大条，答题务必分段（逻辑/顺序/过渡/故事/规矩五钥匙）。"
          : "就近合并（一段内/两段接/同词源）+ 前置提炼三步（首尾中观词 → 原词前置 → 慎自拟）。";

  return {
    questionTypeLabel: isShortReview ? "公文 · 浙江短评" : questionType,
    maxChars,
    estimatedLines,
    estimatedSentences,
    anomalyNote,
    mantra,
    requirementHints,
    needsProblemSection,
    isComprehensive3W,
    isOfficialDoc,
    skipFullFormat,
  };
}

export type BailuSignalKind =
  | "transition"
  | "progression"
  | "conclusion"
  | "parallel";

export interface BailuSignalSpan {
  start: number;
  end: number;
  kind: BailuSignalKind;
  label: string;
}

const SIGNAL_RULES: ReadonlyArray<{
  kind: BailuSignalKind;
  label: string;
  regex: RegExp;
}> = [
  {
    kind: "transition",
    label: "转折",
    regex: /但是|然而|不过|反之|可是|(?<![冷退忘却])却(?![步])|尽管|虽然|事实上|实际上|问题在于/gu,
  },
  {
    kind: "progression",
    label: "递进/关键",
    regex: /更重要的是|更重要|进一步|尤其是|特别是|最关键|最根本|核心在于|关键在于|首要|根本上|不仅|而且|更为/gu,
  },
  {
    kind: "conclusion",
    label: "结论/观点",
    regex: /因此|所以|故此|总之|由此可见|综上所述|换言之|这意味着|强调|指出|认为|总结道|数据显示|据统计/gu,
  },
  {
    kind: "parallel",
    label: "并列",
    regex: /同时|另外|此外|一方面|另一方面|不仅如此|与此同时|一是|二是|三是|四是|首先|其次|再次|最后(?!一公里)/gu,
  },
];

/**
 * 白鹭关键词信号词雷达：纯确定性正则扫描，练习态辅助定位高价值句子。
 */
export function detectBailuSignalSpans(text: string): BailuSignalSpan[] {
  if (!text) return [];
  const raw: BailuSignalSpan[] = [];
  for (const rule of SIGNAL_RULES) {
    rule.regex.lastIndex = 0;
    let m: RegExpExecArray | null = rule.regex.exec(text);
    while (m !== null) {
      raw.push({
        start: m.index,
        end: m.index + m[0].length,
        kind: rule.kind,
        label: rule.label,
      });
      m = rule.regex.exec(text);
    }
  }
  raw.sort((a, b) => a.start - b.start || b.end - a.end);
  const deduped: BailuSignalSpan[] = [];
  let cursor = -1;
  for (const sp of raw) {
    if (sp.start >= cursor) {
      deduped.push(sp);
      cursor = sp.end;
    }
  }
  return deduped;
}

export interface BailuTagDisplay {
  tag: ShenlunAnnotationTag;
  label: string;
  shortLabel: string;
  shortcut: string;
  order: number;
}

/**
 * 按题型自适应返回白鹭划词标签（综合分析自动切为「中 / 好 / 坏 / 因 / 策」，零数据库迁移）
 */
export function getBailuAnnotationTags(
  questionType: string,
): readonly BailuTagDisplay[] {
  if (questionType === "综合分析") {
    return [
      { tag: "quote", label: "中 · 本质/解释", shortLabel: "中", shortcut: "1", order: 1 },
      { tag: "effect", label: "好 · 积极意义", shortLabel: "好", shortcut: "2", order: 2 },
      { tag: "problem", label: "坏 · 问题/危害", shortLabel: "坏", shortcut: "3", order: 3 },
      { tag: "cause", label: "因 · 背景/原因", shortLabel: "因", shortcut: "4", order: 4 },
      { tag: "measure", label: "策 · 尾段对策", shortLabel: "策", shortcut: "5", order: 5 },
    ];
  }
  return [
    { tag: "quote", label: "核心词/首尾", shortLabel: "核心", shortcut: "1", order: 1 },
    { tag: "problem", label: "问题/短板", shortLabel: "问题", shortcut: "2", order: 2 },
    { tag: "cause", label: "原因/背景", shortLabel: "背景", shortcut: "3", order: 3 },
    { tag: "measure", label: "做法/对策", shortLabel: "对策", shortcut: "4", order: 4 },
    { tag: "effect", label: "成效/意义", shortLabel: "成效", shortcut: "5", order: 5 },
  ];
}
