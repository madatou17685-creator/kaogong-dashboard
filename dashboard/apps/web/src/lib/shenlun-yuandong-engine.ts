import type { ShenlunWordLimit } from "@kg/tutorial";

export type YuanDongGenre = "议论文" | "策论文" | "政论文";
export type YuanDongStructureMode =
  | "yd-5"
  | "yd-6"
  | "bl-two-point"
  | "bl-vertical";

export type YuanDongPolishStyle =
  | "standard"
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
 * 袁东 200×5/200×6 配重 + 防跑题检测 + 白鹭 DAY51 病文体检引擎
 */
export function analyzeEssayDraftYuanDong(input: {
  answerText: string;
  wordLimit: ShenlunWordLimit | null;
  keywords?: readonly string[];
}): EssayYuanDongDiagnosis {
  const { answerText, wordLimit, keywords = [] } = input;
  const rawParas = splitNonEmptyParagraphs(answerText);
  const totalChars = cleanChars(answerText);

  // 第一行若 ≤ 36 字且不以句号结尾，判定为标题
  const first = rawParas[0] ?? "";
  const hasTitle =
    rawParas.length >= 2 &&
    cleanChars(first) <= 36 &&
    !/[。！？]$/u.test(first);

  const titleText = hasTitle ? first : "";
  const bodyParas = hasTitle ? rawParas.slice(1) : rawParas;
  const bodyCount = bodyParas.length;

  const targetMaxTotal = wordLimit?.max ?? 1200;
  const targetMinTotal = wordLimit?.min ?? 1000;
  const isSixPara = targetMinTotal >= 1100 || bodyCount >= 6;

  const paragraphs: EssayParagraphWeight[] = bodyParas.map((p, idx) => {
    const chars = cleanChars(p);
    let role = `主体段 ${idx}`;
    let tMin = 170;
    let tMax = 260;
    if (idx === 0) {
      role = "开头段";
      tMin = 130;
      tMax = 220;
    } else if (idx === bodyCount - 1 && bodyCount >= 3) {
      role = "结尾段";
      tMin = 120;
      tMax = 210;
    } else {
      role = `分论点段 ${idx}`;
      tMin = 175;
      tMax = 280;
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
    .map((k) => k.replace(/（.*?）/gu, "").trim())
    .flatMap((k) => k.split(/[\/／]/u).map((x) => x.trim()))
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

  // 白鹭 DAY51 病文检测：纯对策占比估算
  const sentences = bodyParas
    .join("。")
    .split(/[。！？；]/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  const countermeasureSentences = sentences.filter((s) =>
    /(?:应该|应当|必须|需要|要加强|要完善|要推动|要建立|要加大|应加强|应完善|应推动)/u.test(
      s,
    ),
  );
  const countermeasureRatio =
    sentences.length > 0 ? countermeasureSentences.length / sentences.length : 0;

  const checks: EssayHealthCheck[] = [];

  // 1. 标题检测
  if (!hasTitle) {
    checks.push({
      id: "title",
      level: "danger",
      label: "缺少独立标题",
      detail: "袁东红线：必须独立成行拟定标题（标题 = 总论点 = 对策 + 影响）。",
    });
  } else {
    const titleHitAny =
      uniqueKws.length === 0 || keywordHits.some((k) => k.inTitle);
    checks.push({
      id: "title",
      level: titleHitAny ? "ok" : "warn",
      label: titleHitAny ? "标题扣住核心词" : "标题未直接出现题干核心词",
      detail: titleHitAny
        ? `已识别标题《${titleText}》`
        : `建议按袁东近取原则，在标题中直接嵌入「${uniqueKws.join(" / ")}」防跑题。`,
    });
  }

  // 2. 段数与袁东 200×5 / 200×6 配重
  const idealMinParas = 5;
  const idealMaxParas = isSixPara ? 7 : 6;
  if (bodyCount < idealMinParas) {
    checks.push({
      id: "structure",
      level: "warn",
      label: `正文仅 ${bodyCount} 段（偏少）`,
      detail:
        "袁东规范：1000 字建议 5 段（开头+3分论点+结尾），1200 字建议 6 段；或白鹭纵式 5 段。",
    });
  } else if (bodyCount > idealMaxParas) {
    checks.push({
      id: "structure",
      level: "warn",
      label: `正文 ${bodyCount} 段（偏碎）`,
      detail: "段落过多易显散乱，建议收敛为 5–6 个饱满自然段。",
    });
  } else {
    checks.push({
      id: "structure",
      level: "ok",
      label: `结构完整（正文 ${bodyCount} 段）`,
      detail: "符合袁东 5/6 段或白鹭纵式 5 段黄金骨架。",
    });
  }

  // 3. 开头行数红线（白鹭 ≤8 行 / 220 字）
  const openingChars = cleanChars(openingText);
  if (openingChars > 230) {
    checks.push({
      id: "opening",
      level: "warn",
      label: `开头偏长（${openingChars} 字）`,
      detail: "白鹭病文提醒：开头控制在 6–8 行（约 160–210 字）最佳，避免头重脚轻。",
    });
  } else if (openingChars > 0 && openingChars < 100) {
    checks.push({
      id: "opening",
      level: "warn",
      label: `开头偏单薄（${openingChars} 字）`,
      detail: "可按袁东四步补齐：名言 + 五位一体影响 + 过渡句 + 总论点。",
    });
  } else if (openingChars > 0) {
    checks.push({
      id: "opening",
      level: "ok",
      label: `开头篇幅得当（${openingChars} 字）`,
      detail: "建议核对第一段最后一句是否与标题构成完整总论点。",
    });
  }

  // 4. 白鹭对策占比红线（议论文说理占 5–8 成）
  if (sentences.length >= 6 && countermeasureRatio > 0.55) {
    checks.push({
      id: "argument-ratio",
      level: "warn",
      label: `对策句占比偏高（约 ${Math.round(countermeasureRatio * 100)}%）`,
      detail:
        "白鹭 DAY51 病文警示：议论文应以说理议论占 5–8 成，避免通篇“要…应…必须…”沦为纯对策文；可补充要素分析、事例或 10 哲理/10 效应理证。",
    });
  } else if (sentences.length >= 6) {
    checks.push({
      id: "argument-ratio",
      level: "ok",
      label: "说理与对策比例合理",
      detail: "未出现通篇纯对策化倾向，保持议论为主体。",
    });
  }

  // 5. 字数红线
  if (totalChars > 0) {
    if (totalChars < targetMinTotal - 100) {
      checks.push({
        id: "wordcount",
        level: "danger",
        label: `字数不足（当前 ${totalChars} 字）`,
        detail: `目标 ${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}，不足下限易被直接降档。`,
      });
    } else if (totalChars > targetMaxTotal + 120) {
      checks.push({
        id: "wordcount",
        level: "warn",
        label: `字数偏超（当前 ${totalChars} 字）`,
        detail: `建议精简赘句，贴近 ${wordLimit?.label ?? `${targetMinTotal}–${targetMaxTotal}字`}。`,
      });
    } else {
      checks.push({
        id: "wordcount",
        level: "ok",
        label: `字数达标（${totalChars} 字）`,
        detail: `贴合要求（${wordLimit?.label ?? "1000–1200字"}）。`,
      });
    }
  }

  const dangerCount = checks.filter((c) => c.level === "danger").length;
  const warnCount = checks.filter((c) => c.level === "warn").length;
  const estimatedTierHint =
    totalChars < 200
      ? "待成文后做形式体检"
      : dangerCount > 0
        ? "形式体检存在硬伤（优先修复红色项，严防因缺题/字数/跑词被降档）"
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

const THREE_VERB_SLOTS = ["上动真格", "上下功夫", "上做文章", "上求实效"] as const;
const HEART_HAND_SLOTS = ["放在心上", "抓在手上", "扛在肩上", "落到实处"] as const;
const DIM_SLOTS = [
  ["加大", "力度"],
  ["提高", "温度"],
  ["挖掘", "深度"],
  ["拓展", "广度"],
] as const;
const METAPHOR_SLOTS = ["压舱石", "定盘星", "新引擎", "助推器"] as const;

export const YUANDONG_POLISH_STYLES: ReadonlyArray<{
  id: YuanDongPolishStyle;
  label: string;
  sample: string;
}> = [
  { id: "standard", label: "袁东标准式", sample: "推进X，需坚持A，从而B。" },
  { id: "three-verbs", label: "动真格/下功夫/做文章", sample: "在A上动真格/下功夫/做文章" },
  { id: "heart-hand-shoulder", label: "心上/手上/肩上", sample: "把A放在心上/抓在手上/扛在肩上" },
  { id: "dimensions", label: "力度/温度/深度", sample: "加大A力度 / 提高A温度 / 挖掘A深度" },
  { id: "metaphor", label: "压舱石/定盘星/新引擎", sample: "A是实现X的压舱石/定盘星/新引擎" },
];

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
  const e = input.effect.trim() || "绘就发展新篇";
  const idx = Math.max(0, Math.min(3, input.index));

  if (input.genre === "政论文") {
    if (input.style === "metaphor") {
      return `${m}，是${t}的${METAPHOR_SLOTS[idx]}，有利于${e}。`;
    }
    return `${t}，有利于${e}。`;
  }

  if (input.genre === "策论文") {
    if (input.style === "three-verbs") {
      return `${t}，需要我们在${m}${THREE_VERB_SLOTS[idx]}。`;
    }
    if (input.style === "heart-hand-shoulder") {
      return `${t}，需要我们把${m}${HEART_HAND_SLOTS[idx]}。`;
    }
    if (input.style === "dimensions") {
      const [v, n] = DIM_SLOTS[idx]!;
      return `${t}，需要我们${v}${m}的${n}。`;
    }
    return `${t}，需要${m}。`;
  }

  // 默认议论文：总论点 + 分论点对策 + 分论点影响
  if (input.style === "three-verbs") {
    return `${t}，需在${m}${THREE_VERB_SLOTS[idx]}，${e}。`;
  }
  if (input.style === "heart-hand-shoulder") {
    return `${t}，需把${m}${HEART_HAND_SLOTS[idx]}，${e}。`;
  }
  if (input.style === "dimensions") {
    const [v, n] = DIM_SLOTS[idx]!;
    return `${t}，需${v}${m}的${n}，${e}。`;
  }
  if (input.style === "metaphor") {
    return `${m}是${t}的${METAPHOR_SLOTS[idx]}，唯有精准发力，方能${e}。`;
  }
  return `${t}，需${m}，${e}。`;
}
