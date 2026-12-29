import type { ShenlunWordLimit } from "@kg/tutorial";
import { detectEssayCliches } from "./shenlun-cliche-rules.ts";
import {
  resolveShenlunWordLimit,
  type EssayCheckScope,
} from "./shenlun-small-checks.ts";

export type YuanDongGenre = "议论文" | "策论文" | "政论文";
export type YuanDongStructureMode =
  | "yd-5"
  | "yd-6"
  | "bl-two-point"
  | "bl-vertical";

export type YuanDongPolishStyle =
  | "standard"
  | "action"
  | "dialectic"
  | "mechanism"
  | "three-verbs"
  | "heart-hand-shoulder"
  | "dimensions"
  | "metaphor";

export interface EssayParagraphWeight {
  index: number;
  role: string;
  charCount: number;
  targetMin: number;
  targetMax: number;
  status: "ok" | "short" | "long";
  preview: string;
}

export interface EssayHealthCheck {
  id: string;
  level: "ok" | "warn" | "danger";
  label: string;
  detail: string;
}

export interface EssayYuanDongDiagnosis {
  totalChars: number;
  hasTitle: boolean;
  titleText: string;
  bodyParagraphCount: number;
  paragraphs: EssayParagraphWeight[];
  keywordHits: Array<{
    keyword: string;
    inTitle: boolean;
    inOpening: boolean;
    inBodyCount: number;
    inEnding: boolean;
  }>;
  countermeasureRatio: number;
  checks: EssayHealthCheck[];
  estimatedTierHint: string;
}

function cleanChars(s: string): number {
  return s.replace(/\s+/gu, "").length;
}

function splitNonEmptyParagraphs(text: string): string[] {
  return text
    .split(/\n+/u)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * 大作文结构配重、防跑题关键词四维核查与文体比例体检引擎（纯确定性形式体检，非内容评分）
 */
export function analyzeEssayDraftYuanDong(input: {
  answerText: string;
  wordLimit: ShenlunWordLimit | null;
  keywords?: readonly string[];
  genre?: YuanDongGenre | string | null;
  province?: string;
  paperId?: string;
  scope?: EssayCheckScope;
  minPassChars?: number | null;
  gridCells?: number | null;
}): EssayYuanDongDiagnosis {
  const {
    answerText,
    wordLimit,
    keywords = [],
    genre = null,
    province,
    paperId,
    scope = "full",
    minPassChars = null,
    gridCells = null,
  } = input;
  const rawParas = splitNonEmptyParagraphs(answerText);
  const totalChars = cleanChars(answerText);

  // 第一行若 3–36 字且不以句号/分号/逗号结尾，判定为独立标题（支持问号/感叹号设问式政论标题）
  const first = rawParas[0] ?? "";
  const hasTitle =
    rawParas.length >= 2 &&
    cleanChars(first) >= 3 &&
    cleanChars(first) <= 36 &&
    !/[。；，]$/u.test(first);

  const titleText = hasTitle ? first : "";
  const bodyParas = hasTitle ? rawParas.slice(1) : rawParas;
  const bodyCount = bodyParas.length;

  const resolvedLimit = resolveShenlunWordLimit(wordLimit, {
    isEssay: true,
    province,
    paperId,
  });
  const targetMaxTotal = resolvedLimit.max ?? 1150;
  const targetMinTotal = resolvedLimit.min ?? 950;
  const isMicroWrite =
    scope !== "full" && totalChars < Math.round(targetMinTotal * 0.7);
  const isSixPara = targetMinTotal >= 1100 || bodyCount >= 6;
  const bodyParaMax = targetMaxTotal >= 1150 && bodyCount <= 5 ? 320 : 280;

  const paragraphs: EssayParagraphWeight[] = bodyParas.map((p, idx) => {
    const chars = cleanChars(p);
    let role = `主体段 ${idx}`;
    let tMin = 170;
    let tMax = bodyParaMax;
    if (idx === 0) {
      role = "开头段";
      tMin = 120;
      tMax = 200;
    } else if (idx === bodyCount - 1 && bodyCount >= 3) {
      role = "结尾段";
      tMin = 100;
      tMax = 180;
    } else {
      role = `分论点段 ${idx}`;
      tMin = 175;
      tMax = bodyParaMax;
    }
    const status: EssayParagraphWeight["status"] =
      chars < tMin ? "short" : chars > tMax ? "long" : "ok";
    return {
      index: idx + 1,
      role,
      charCount: chars,
      targetMin: tMin,
      targetMax: tMax,
      status,
      preview: p.slice(0, 26) + (p.length > 26 ? "…" : ""),
    };
  });

  // 关键词防跑题检测
  const cleanKeywords = keywords
    .map((k) => k.replace(/（.*?）|\(.*?\)/gu, "").trim())
    .flatMap((k) => k.split(/[/／]/u).map((x) => x.trim()))
    .filter((k) => k.length >= 2);
  const uniqueKws = [...new Set(cleanKeywords)].slice(0, 4);

  const openingText = bodyParas[0] ?? "";
  const endingText = bodyCount >= 2 ? (bodyParas[bodyCount - 1] ?? "") : "";
  const midParas = bodyCount >= 3 ? bodyParas.slice(1, -1) : [];

  const keywordHits = uniqueKws.map((kw) => ({
    keyword: kw,
    inTitle: titleText.includes(kw),
    inOpening: openingText.includes(kw),
    inBodyCount: midParas.filter((p) => p.includes(kw)).length,
    inEnding: endingText.includes(kw),
  }));

  // 纯对策/空口号占比估算（去除容易误伤“人民需要/社会需要”的泛词“需要”，同时覆盖空泛口号句式）
  const sentences = bodyParas
    .join("。")
    .split(/[。！？；]/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  const countermeasureSentences = sentences.filter((s) =>
    /(?:应该|应当|必须|须要|亟须|要加强|要完善|要推动|要建立|要加大|要深化|要健全|要强化|要大力|要积极|要全面|要不断|要努力|要切实|要高度重视|应加强|应完善|应推动|应建立|应健全|应积极|需要加强|需要完善|需要建立|需要推动|共同努力)/u.test(
      s,
    ),
  );
  const countermeasureRatio =
    sentences.length > 0 ? countermeasureSentences.length / sentences.length : 0;

  const checks: EssayHealthCheck[] = [];
  const needsTitleCheck =
    !isMicroWrite ||
    scope === "thesis" ||
    scope === "subpoints" ||
    scope === "opening";

  // 1. 标题检测（多主题/双主题要求全部关键词回扣，严防偏题漏一端）
  if (needsTitleCheck) {
    if (!hasTitle) {
      checks.push({
        id: "title",
        level: "danger",
        label: "缺少独立标题",
        detail: "阅卷硬红线：大作文无独立标题直接扣 2 分；建议紧扣题干核心词拟出克制政论标题。",
      });
    } else {
      const missingInTitle = keywordHits.filter((k) => !k.inTitle);
      const titleHitAll = uniqueKws.length === 0 || missingInTitle.length === 0;
      const titleHitSome =
        uniqueKws.length > 0 && missingInTitle.length < uniqueKws.length;
      checks.push({
        id: "title",
        level: titleHitAll ? "ok" : "warn",
        label: titleHitAll
          ? "标题扣全核心词"
          : titleHitSome
            ? `标题漏扣「${missingInTitle.map((k) => k.keyword).join(" / ")}」`
            : "标题未直接出现题干核心词",
        detail: titleHitAll
          ? `已识别标题《${titleText}》`
          : `双主题/多主题若只顾一端易落三类文，建议在标题或副标题中回扣「${missingInTitle.map((k) => k.keyword).join(" / ")}」。`,
      });
    }
  }

  // 1.5 全文跑题 / 双主题漏一端硬伤检测（四维关键词全灭或双主题缺一端直接升级 danger）
  if (uniqueKws.length > 0 && totalChars >= 40) {
    const missingEverywhere = keywordHits.filter(
      (k) => !k.inTitle && !k.inOpening && k.inBodyCount === 0 && !k.inEnding,
    );
    if (missingEverywhere.length === uniqueKws.length) {
      checks.push({
        id: "topic-drift",
        level: "danger",
        label: "严重跑题：全文未出现题干核心词",
        detail: `标题、开头、主体与结尾均未回扣核心词「${uniqueKws.join(" / ")}」，存在落入三/四类文硬风险，请紧扣题干重写立意。`,
      });
    } else if (uniqueKws.length >= 2 && missingEverywhere.length > 0) {
      checks.push({
        id: "topic-drift",
        level: "danger",
        label: `双主题漏一端：全文缺失「${missingEverywhere.map((k) => k.keyword).join(" / ")}」`,
        detail: `双主题/多主题大作文必须同时贯穿两端关系，全文缺失「${missingEverywhere.map((k) => k.keyword).join(" / ")}」易被判偏题落入三类文。`,
      });
    }
  }

  // 2. 段数与均衡配重（定向微写时跳过整篇 5–6 段告警）
  if (!isMicroWrite) {
    const idealMinParas = 5;
    const idealMaxParas = isSixPara ? 7 : 6;
    if (bodyCount < idealMinParas) {
      checks.push({
        id: "structure",
        level: "warn",
        label: `正文仅 ${bodyCount} 段（偏少）`,
        detail:
          "1000 字左右建议 5 段（开头 + 3 个分论点段 + 结尾），1200 字可 5–6 段；遇抽象思辨题亦可用 5 段纵式结构。",
      });
    } else if (bodyCount > idealMaxParas) {
      checks.push({
        id: "structure",
        level: "warn",
        label: `正文 ${bodyCount} 段（偏碎）`,
        detail: "段落过多易显散乱，建议收敛为 5–6 个饱满自然段。",
      });
    } else if (totalChars >= Math.round(targetMinTotal * 0.6)) {
      checks.push({
        id: "structure",
        level: "ok",
        label: `结构完整（正文 ${bodyCount} 段）`,
        detail: "段落层次清晰，便于阅卷快速捕捉总分论点。",
      });
    } else {
      checks.push({
        id: "structure",
        level: "warn",
        label: `虽分 ${bodyCount} 段但各段单薄`,
        detail: "目前总字数未达整篇 60%，各段尚未充分展开说理与案例剖析，暂不计为结构完整。",
      });
    }
  }

  // 3. 开头篇幅红线（统一口径：120–200 字稳控，低于 115 字偏薄，超过 220 字偏长）
  if (!isMicroWrite || scope === "opening") {
    const openingChars = cleanChars(openingText);
    if (openingChars > 220) {
      checks.push({
        id: "opening",
        level: "warn",
        label: `开头偏长（${openingChars} 字）`,
        detail: "开头建议控在 5–7 行（约 120–200 字），迅速破题亮明总论点，避免头重脚轻或空转。",
      });
    } else if (openingChars > 0 && openingChars < 115) {
      checks.push({
        id: "opening",
        level: "warn",
        label: `开头偏单薄（${openingChars} 字）`,
        detail: "可补足「题干/材料切入 → 现实意义或问题过渡 → 鲜明总论点」三层，控制在 120–200 字。",
      });
    } else if (openingChars > 0) {
      checks.push({
        id: "opening",
        level: "ok",
        label: `开头篇幅得当（${openingChars} 字）`,
        detail: "请核对第一段末句是否与标题中心思想完全一致。",
      });
    }
  }

  // 4. 说理与对策比例体检（尊重策论文文体，不误伤策论文；全篇字数严重不足时不发绿色通行证）
  const isPolicyEssay = genre === "策论文";
  const minSentencesForRatio = isMicroWrite ? 3 : 6;
  if (sentences.length >= minSentencesForRatio) {
    if (isPolicyEssay) {
      checks.push({
        id: "argument-ratio",
        level: "ok",
        label: `策论文模式（对策句约 ${Math.round(countermeasureRatio * 100)}%）`,
        detail: "本题为策论文，请确保每条对策都有具体主体、抓手与材料痛点呼应，避免空喊口号。",
      });
    } else if (countermeasureRatio > 0.5) {
      checks.push({
        id: "argument-ratio",
        level: "warn",
        label: `对策/口号句占比偏高（约 ${Math.round(countermeasureRatio * 100)}%）`,
        detail:
          "议论文应以“为什么/深层机理/事实论证”为主（占 5–8 成），避免通篇“要…应…必须…”沦为纯对策罗列。",
      });
    } else if (isMicroWrite || totalChars >= Math.round(targetMinTotal * 0.6)) {
      checks.push({
        id: "argument-ratio",
        level: "ok",
        label: "说理与对策比例合理",
        detail: "未出现通篇纯对策化倾向，保持论证分析为主体。",
      });
    }
  }

  // 5. 字数红线（全篇口径 vs 微写模块口径）
  if (isMicroWrite) {
    const floor = minPassChars ?? 120;
    if (totalChars >= floor) {
      checks.push({
        id: "wordcount",
        level: "ok",
        label: `微写篇幅达标（${totalChars} 字）`,
        detail: `已满足本讲核心模块门槛（≥${floor} 字）；可继续补齐其余段落完成整篇大作文。`,
      });
    } else if (totalChars > 0) {
      checks.push({
        id: "wordcount",
        level: "warn",
        label: `微写字数不足（${totalChars}/${floor} 字）`,
        detail: `还差 ${floor - totalChars} 字满足本讲核心模块过关门槛。`,
      });
    }
  } else if (totalChars > 0) {
    if (totalChars < targetMinTotal) {
      checks.push({
        id: "wordcount",
        level: totalChars < targetMinTotal - 80 ? "danger" : "warn",
        label: `字数不足（当前 ${totalChars} 字）`,
        detail: `目标 ${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}，不足下限易按每少 50 字扣 1 分甚至降档。`,
      });
    } else if (
      totalChars > targetMaxTotal ||
      (typeof gridCells === "number" && gridCells > targetMaxTotal)
    ) {
      const effectiveOver = Math.max(
        totalChars - targetMaxTotal,
        typeof gridCells === "number" ? gridCells - targetMaxTotal : 0,
      );
      const isSevereOver = effectiveOver > 100;
      checks.push({
        id: "wordcount",
        level: isSevereOver ? "danger" : "warn",
        label: isSevereOver
          ? `严重超格（${typeof gridCells === "number" && gridCells > totalChars ? `占 ${gridCells} 格` : `${totalChars} 字`}，超上限 ${effectiveOver}）`
          : `字数偏超（当前 ${totalChars} 字）`,
        detail: isSevereOver
          ? `已超出上限超过 100 格，考场答题卡格纸必然写不下或被迫挤写收尾，必须大幅压字至 ${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}。`
          : `建议精简赘句，贴近 ${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}（防超出答题卡格线）。`,
      });
    } else {
      checks.push({
        id: "wordcount",
        level: "ok",
        label: `字数达标（${totalChars} 字）`,
        detail: `贴合要求（${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}）。`,
      });
    }
  }

  // 6. 反八股套壳表达体检（走全仓唯一事实源，与写中体检严格同口径）
  const clicheHits = detectEssayCliches(answerText);
  if (clicheHits.length > 0) {
    checks.push({
      id: "cliche",
      level: "warn",
      label: `检出八股套壳（${clicheHits.length} 处）`,
      detail: `发现「${clicheHits.join("」「")}」，建议替换为克制政论实词与具体材料对象。`,
    });
  }

  const dangerCount = checks.filter((c) => c.level === "danger").length;
  const warnCount = checks.filter((c) => c.level === "warn").length;
  const hasTopicDriftDanger = checks.some(
    (c) => c.id === "topic-drift" && c.level === "danger",
  );
  const estimatedTierHint = isMicroWrite
    ? hasTopicDriftDanger
      ? "疑似严重跑题/漏双主题一端，存在落入三/四类文风险（先补扣题干核心词）"
      : dangerCount > 0
        ? "本讲定向微写存在硬伤（先修复红色提示，再对照自检）"
        : warnCount === 0
          ? "本讲定向微写形式体检通过（可继续在同一格纸续写整篇大作文）"
          : "本讲定向微写基本达标（建议处理黄色优化提醒）"
    : totalChars < 200
      ? hasTopicDriftDanger
        ? "疑似严重跑题/漏双主题一端，存在落入三/四类文风险（请先紧扣核心词起笔）"
        : "待成文后做形式体检"
      : hasTopicDriftDanger
        ? "疑似严重跑题/漏双主题一端，存在落入三/四类文风险（必须回扣全部核心主题词）"
        : dangerCount > 0
          ? "形式体检存在硬伤（优先修复红色项，严防因缺题/严重超格/缺字被降档）"
          : warnCount === 0
            ? "形式体检通过（字数、分段与主题词回扣齐备；实际档位需结合立意与论证质量评判）"
            : "形式框架基本齐备（建议先处理黄色提醒；实际档位请结合内容深度复核）";

  return {
    totalChars,
    hasTitle,
    titleText,
    bodyParagraphCount: bodyCount,
    paragraphs,
    keywordHits,
    countermeasureRatio,
    checks,
    estimatedTierHint,
  };
}

const ACTION_CONNECTORS = [
  "关键在于",
  "根本抓手在于",
  "着力点在于",
  "重要依托在于",
] as const;

const DIALECTIC_OPENERS = [
  "唯有",
  "只有",
  "必须",
  "亟须",
] as const;

const MECHANISM_SLOTS = [
  "筑牢根基的关键支撑",
  "破解瓶颈的务实路径",
  "激活内生动力的核心引擎",
  "实现长效提质的制度保障",
] as const;

export const YUANDONG_POLISH_STYLES: ReadonlyArray<{
  id: YuanDongPolishStyle;
  label: string;
  sample: string;
}> = [
  { id: "standard", label: "克制政论标准式", sample: "推进X，需以A为抓手，从而B。" },
  { id: "action", label: "动宾对策落地式", sample: "推进X，关键在于抓实A，切实B。" },
  { id: "dialectic", label: "辩证条件递进式", sample: "唯有抓实A，方能推动X，实现B。" },
  { id: "mechanism", label: "因果机理剖析式", sample: "A是X的关键支撑，以此发力方能B。" },
];

const VERB_LEADING_MEASURE_RE =
  /^(?:加强|强化|提升|提高|优化|完善|健全|推动|推进|深化|加快|拓展|拓宽|加大|夯实|筑牢|搭建|激发|培育|营造|畅通|破解|统筹)/u;

export function polishSubpointYuanDong(input: {
  thesis: string;
  measure: string;
  effect: string;
  genre: YuanDongGenre;
  style: YuanDongPolishStyle;
  index: number;
}): string {
  const t = input.thesis.trim() || "推动高质量发展";
  const m = input.measure.trim() || "夯实关键举措";
  const e = input.effect.trim() || "推动长效提质增效";
  const idx = Math.max(0, Math.min(3, input.index));
  const isVerbPhrase = VERB_LEADING_MEASURE_RE.test(m);

  // 兼容旧草稿持久化样式 ID，统一收敛为克制、无八股套话的规范政论句式
  const normalizedStyle: "standard" | "action" | "dialectic" | "mechanism" =
    input.style === "action" || input.style === "three-verbs"
      ? "action"
      : input.style === "dialectic" ||
          input.style === "heart-hand-shoulder" ||
          input.style === "dimensions"
        ? "dialectic"
        : input.style === "mechanism" || input.style === "metaphor"
          ? "mechanism"
          : "standard";

  if (input.genre === "政论文") {
    if (normalizedStyle === "mechanism") {
      return `${m}是${t}${MECHANISM_SLOTS[idx]}，有利于${e}。`;
    }
    if (normalizedStyle === "dialectic") {
      return `${DIALECTIC_OPENERS[idx]}${m}，方能更好${t}，进而${e}。`;
    }
    if (normalizedStyle === "action") {
      return `${t}，${ACTION_CONNECTORS[idx]}${m}，从而${e}。`;
    }
    return `${t}，立足${m}，有利于${e}。`;
  }

  if (input.genre === "策论文") {
    if (normalizedStyle === "action") {
      return `${t}，${ACTION_CONNECTORS[idx]}${isVerbPhrase ? m : `抓实${m}`}。`;
    }
    if (normalizedStyle === "dialectic") {
      return `${DIALECTIC_OPENERS[idx]}${isVerbPhrase ? m : `夯实${m}`}，方能推动${t}落地见效。`;
    }
    if (normalizedStyle === "mechanism") {
      return `${t}，须以${m}破解现实堵点，切实${e}。`;
    }
    return `${t}，需要${m}。`;
  }

  // 默认议论文：总论点 + 分论点抓手 + 价值影响
  if (normalizedStyle === "action") {
    return `${t}，${ACTION_CONNECTORS[idx]}${isVerbPhrase ? m : `抓实${m}`}，从而${e}。`;
  }
  if (normalizedStyle === "dialectic") {
    return `${DIALECTIC_OPENERS[idx]}${isVerbPhrase ? m : `夯实${m}`}，方能赋能${t}，${e}。`;
  }
  if (normalizedStyle === "mechanism") {
    return `${m}是${t}${MECHANISM_SLOTS[idx]}，以此持续发力，方能${e}。`;
  }
  return `${t}，需${m}，${e}。`;
}

export interface SubpointOverlapPair {
  indexA: number;
  indexB: number;
  overlapRatio: number;
  sharedBigrams: string[];
}

export interface SubpointOverlapReport {
  hasHighOverlap: boolean;
  maxOverlapRatio: number;
  pairs: SubpointOverlapPair[];
}

const SUBPOINT_STOP_BIGRAMS = new Set([
  "我们", "推进", "推动", "加强", "强化", "提升", "提高", "完善", "健全",
  "建立", "优化", "深化", "发展", "建设", "实现", "促进", "助力", "需要",
  "关键", "在于", "抓实", "夯实", "筑牢", "唯有", "只有", "必须", "方能",
  "从而", "进而", "以此", "持续", "有效", "切实", "全面", "不断", "工作",
  "机制", "体系", "方面", "维度", "能力", "水平", "质量", "效率", "基础",
  "支撑", "保障", "作用", "意义", "价值", "高质", "量发", "分论",
]);

/**
 * 大作文分论点反交叉自检（跃迁 #5）：
 * 剔除序数前缀、虚词及题干共享主关键词后，计算任意两条分论点的二字片段重叠率；
 * 当重叠率 > 40% 时给出温和提醒，防止 3 条分论点写成车轱辘话。
 */
export function analyzeSubpointOverlap(
  points: readonly string[],
  topicKeywords: readonly string[] = [],
): SubpointOverlapReport {
  const topicBigrams = new Set<string>();
  for (const kw of topicKeywords) {
    const cleanKw = kw
      .replace(/（.*?）|\(.*?\)/gu, "")
      .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
    for (let i = 0; i <= cleanKw.length - 2; i += 1) {
      topicBigrams.add(cleanKw.slice(i, i + 2));
    }
  }

  const parsed = points.map((raw, index) => {
    const stripped = raw
      .replace(/^\s*(?:[一二三四五六七八九十\d]+[、.．:：]|分论点\s*\d+[：:])/u, "")
      .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
    const grams = new Set<string>();
    if (stripped.length >= 6) {
      for (let i = 0; i <= stripped.length - 2; i += 1) {
        const g = stripped.slice(i, i + 2);
        if (SUBPOINT_STOP_BIGRAMS.has(g)) continue;
        if (topicBigrams.has(g)) continue;
        grams.add(g);
      }
    }
    return { index, grams };
  });

  const pairs: SubpointOverlapPair[] = [];
  let maxOverlapRatio = 0;

  for (let i = 0; i < parsed.length; i += 1) {
    for (let j = i + 1; j < parsed.length; j += 1) {
      const a = parsed[i]!;
      const b = parsed[j]!;
      const minSize = Math.min(a.grams.size, b.grams.size);
      if (minSize < 3) continue;
      const shared: string[] = [];
      for (const g of a.grams) {
        if (b.grams.has(g)) shared.push(g);
      }
      const ratio = shared.length / minSize;
      if (ratio > maxOverlapRatio) maxOverlapRatio = ratio;
      if (ratio > 0.4) {
        pairs.push({
          indexA: a.index,
          indexB: b.index,
          overlapRatio: Math.round(ratio * 100) / 100,
          sharedBigrams: shared.slice(0, 6),
        });
      }
    }
  }

  return {
    hasHighOverlap: pairs.length > 0,
    maxOverlapRatio: Math.round(maxOverlapRatio * 100) / 100,
    pairs,
  };
}
