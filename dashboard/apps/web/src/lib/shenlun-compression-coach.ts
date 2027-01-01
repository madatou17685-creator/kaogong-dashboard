/**
 * 写中「四刀压字教练」纯计算引擎（跃迁 #2）
 *
 * 联动现有 80 组规范词库（`@kg/tutorial/shenlun-expressions`）与材料原文语料，
 * 给出可定位、可一键删水/替换的精准压缩建议，并估算物理 25 格「预计可省 X 格」。
 */
import { SHENLUN_PHRASE_CONVERSIONS } from "@kg/tutorial/shenlun-expressions";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";

export type CompressionCutKind = "water" | "lexicon" | "verbatim" | "structure";

export interface CompressionOpportunity {
  id: string;
  kind: CompressionCutKind;
  badge: string;
  title: string;
  originalSnippet: string;
  replacement: string | null;
  reason: string;
  start: number;
  end: number;
  estimatedSavedCells: number;
}

export interface CompressionCoachReport {
  currentCells: number;
  wordLimitMax: number | null;
  items: CompressionOpportunity[];
  waterCount: number;
  lexiconCount: number;
  verbatimCount: number;
  structureCount: number;
  totalEstimatedSavedCells: number;
  canReturnWithinRedLine: boolean;
}

const WATER_REPLACEMENTS: ReadonlyArray<{
  word: string;
  replacement: string;
  reason: string;
}> = [
  { word: "广大人民群众", replacement: "群众", reason: "冗长群体修饰语，直接压为「群众」立省 4 格" },
  { word: "取得了显著成效", replacement: "成效显著", reason: "虚化动宾拖尾，压为 4 字结果词" },
  { word: "值得注意的是", replacement: "", reason: "空转衔接语，直陈事实即可" },
  { word: "众所周知", replacement: "", reason: "无信息量垫话，申论作答必删" },
  { word: "不难发现", replacement: "", reason: "口语过渡语，不占得分点" },
  { word: "由此可见", replacement: "", reason: "空转收束词，删后更干脆" },
  { word: "加大力度", replacement: "加强", reason: "虚词冗余，直接用实义动词" },
  { word: "高度重视", replacement: "重视", reason: "程度副词删水，保留核心动词" },
  { word: "综上所述", replacement: "", reason: "小题无须总括垫词，删去省 4 格" },
  { word: "背景下", replacement: "", reason: "背景虚字，直写核心对象" },
  { word: "进一步", replacement: "", reason: "高频虚修饰，不影响得分含义" },
  { word: "随着", replacement: "", reason: "时间引入水词，直入主干" },
  { word: "大力", replacement: "", reason: "空泛副词，删去无损实意" },
  { word: "不断", replacement: "", reason: "高频虚副词，必要时留 1 处即可" },
];

const STOP_BIGRAMS = new Set([
  "我们", "他们", "自己", "这个", "那个", "一些", "很多", "非常", "特别",
  "进行", "开展", "工作", "问题", "方面", "情况", "方式", "时候", "因为",
  "所以", "而且", "但是", "如果", "虽然", "以及", "通过", "可以", "能够",
  "已经", "正在", "成为", "实现", "推进", "推动", "加强", "提高", "提升",
  "不断", "更加", "十分", "真正", "开始", "出来", "起来", "下来", "上去",
]);

const GRID_PROFILE = createDefaultProfile();

function computeCells(text: string): number {
  if (!text.trim()) return 0;
  return layoutBlock(
    { blockId: "coach", blockTitle: "coach", text, capacity: 2400 },
    GRID_PROFILE,
  ).physicalCellCount;
}

function extractBigrams(text: string): Set<string> {
  const clean = text.normalize("NFKC").replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
  const out = new Set<string>();
  for (let i = 0; i <= clean.length - 2; i += 1) {
    const g = clean.slice(i, i + 2);
    if (!STOP_BIGRAMS.has(g)) out.add(g);
  }
  return out;
}

interface ClauseSpan {
  start: number;
  end: number;
  text: string;
}

function splitClausesWithOffsets(text: string): ClauseSpan[] {
  const spans: ClauseSpan[] = [];
  const re = /[^。！？；\n]+[。！？；]?/gu;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    const leadTrim = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const start = match.index + leadTrim;
    spans.push({ start, end: start + trimmed.length, text: trimmed });
  }
  return spans;
}

function buildCleanIndexMap(text: string): { clean: string; rawIndices: number[] } {
  const rawIndices: number[] = [];
  let clean = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (/[\p{Script=Han}a-zA-Z0-9]/u.test(ch)) {
      clean += ch.normalize("NFKC");
      rawIndices.push(i);
    }
  }
  return { clean, rawIndices };
}

function overlapsExisting(
  items: readonly CompressionOpportunity[],
  start: number,
  end: number,
): boolean {
  return items.some((it) => start < it.end && end > it.start);
}

/**
 * 执行写中四刀压字分析（默认仅去通用水词 + 材料照抄与结构压字提示，绝不剧透官方规范词；
 * 仅在交卷后复盘/精修等明确传入 `allowPhraseUpgrade: true` 时启用规范词库替换）。
 */
export function analyzeCompressionOpportunities(input: {
  answerText: string;
  materialCorpus?: string | null;
  wordLimitMax?: number | null;
  customWaterWords?: readonly string[];
  allowPhraseUpgrade?: boolean;
}): CompressionCoachReport {
  const {
    answerText,
    materialCorpus,
    wordLimitMax = null,
    customWaterWords = [],
    allowPhraseUpgrade = false,
  } = input;
  const currentCells = computeCells(answerText);

  if (answerText.trim().length === 0) {
    return {
      currentCells: 0,
      wordLimitMax,
      items: [],
      waterCount: 0,
      lexiconCount: 0,
      verbatimCount: 0,
      structureCount: 0,
      totalEstimatedSavedCells: 0,
      canReturnWithinRedLine: false,
    };
  }

  const waterItems: CompressionOpportunity[] = [];
  const waterList = [...WATER_REPLACEMENTS];
  const seenWords = new Set(waterList.map((w) => w.word));
  for (const w of customWaterWords) {
    const clean = w.trim();
    if (clean && !clean.includes("…") && !seenWords.has(clean)) {
      seenWords.add(clean);
      waterList.push({
        word: clean,
        replacement: "",
        reason: "本题方法模型标定的低效水词，建议直接删去",
      });
    }
  }

  for (const rule of waterList) {
    let cursor = 0;
    while (waterItems.length < 8) {
      const idx = answerText.indexOf(rule.word, cursor);
      if (idx < 0) break;
      const end = idx + rule.word.length;
      if (!overlapsExisting(waterItems, idx, end)) {
        const savedChars = Math.max(1, rule.word.length - rule.replacement.length);
        waterItems.push({
          id: `water-${idx}-${rule.word}`,
          kind: "water",
          badge: "刀 1 · 去水",
          title: rule.replacement ? `「${rule.word}」→「${rule.replacement}」` : `删除水词「${rule.word}」`,
          originalSnippet: rule.word,
          replacement: rule.replacement,
          reason: rule.reason,
          start: idx,
          end,
          estimatedSavedCells: savedChars,
        });
      }
      cursor = idx + rule.word.length;
    }
  }

  // 刀 2：80 组规范词库匹配 —— 严格仅在 allowPhraseUpgrade=true（交卷后）启用，
  // 交卷前（默认 false）彻底禁止匹配 SHENLUN_PHRASE_CONVERSIONS，杜绝剧透官方规范词及题源标签。
  const lexiconItems: CompressionOpportunity[] = [];
  const clauses = splitClausesWithOffsets(answerText).filter(
    (c) => c.text.replace(/\s+/gu, "").length >= 12,
  );
  if (allowPhraseUpgrade) {
    const usedLexiconIds = new Set<string>();

    for (const clause of clauses) {
      if (lexiconItems.length >= 4) break;
      const cGrams = extractBigrams(clause.text);
      if (cGrams.size < 3) continue;

      let best: {
        id: string;
        formal: string;
        theme: string;
        score: number;
        hitCount: number;
        savedCells: number;
      } | null = null;

      for (const conv of SHENLUN_PHRASE_CONVERSIONS) {
        if (conv.theme === "公文与短评衔接") continue;
        if (usedLexiconIds.has(conv.id)) continue;
        const cleanFormal = conv.formal.replace(/[（(][^）)]*[）)]/gu, "").trim();
        if (!cleanFormal || answerText.includes(cleanFormal)) continue;
        const sourceText = [
          conv.colloquial,
          conv.beforeAfterContrast?.bloated ?? "",
        ].join(" ");
        const sGrams = extractBigrams(sourceText);
        let hits = 0;
        for (const g of cGrams) {
          if (sGrams.has(g)) hits += 1;
        }
        if (hits < 3) continue;
        const score = hits / Math.min(cGrams.size, Math.max(4, sGrams.size));
        if (score < 0.22) continue;

        const candidateCompact = conv.beforeAfterContrast?.compact ?? cleanFormal;
        const clauseLen = clause.text.replace(/\s+/gu, "").length;
        const targetLen = candidateCompact.replace(/\s+/gu, "").length;
        // 只有目标表述明显更精炼（或能高密度提炼时至少省 2 格）才推荐
        const savedCells = Math.max(0, clauseLen - targetLen);
        if (savedCells < 2 && score < 0.35) continue;

        if (!best || hits > best.hitCount || (hits === best.hitCount && score > best.score)) {
          best = {
            id: conv.id,
            formal: candidateCompact,
            theme: conv.theme,
            score,
            hitCount: hits,
            savedCells: Math.max(2, savedCells),
          };
        }
      }

      if (best) {
        usedLexiconIds.add(best.id);
        lexiconItems.push({
          id: `lex-${best.id}-${clause.start}`,
          kind: "lexicon",
          badge: "刀 2 · 换规范词",
          title: `凝练表达（预计省 ${best.savedCells} 格）`,
          originalSnippet: clause.text,
          replacement: best.formal,
          reason: `对应「${best.theme}」高频规范表达，精修对照时可酌情压缩改写`,
          start: clause.start,
          end: clause.end,
          estimatedSavedCells: best.savedCells,
        });
      }
    }
  }

  // 刀 3：材料连续照抄片段精准定位（保留原始字符偏移）
  const verbatimItems: CompressionOpportunity[] = [];
  if (materialCorpus && materialCorpus.trim().length >= 40) {
    const { clean: cleanAns, rawIndices } = buildCleanIndexMap(answerText);
    const cleanCorpus = materialCorpus
      .normalize("NFKC")
      .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
    const minRun = 24;
    let i = 0;
    while (i <= cleanAns.length - minRun && verbatimItems.length < 4) {
      const seed = cleanAns.slice(i, i + minRun);
      if (cleanCorpus.includes(seed)) {
        let len = minRun;
        while (
          i + len < cleanAns.length &&
          cleanCorpus.includes(cleanAns.slice(i, i + len + 1))
        ) {
          len += 1;
        }
        const rawStart = rawIndices[i] ?? 0;
        const rawEnd = (rawIndices[i + len - 1] ?? rawStart) + 1;
        const snippet = answerText.slice(rawStart, rawEnd);
        const estSaved = Math.max(6, Math.round(len * 0.4));
        verbatimItems.push({
          id: `verb-${rawStart}-${rawEnd}`,
          kind: "verbatim",
          badge: "刀 3 · 砍照抄",
          title: `连续照抄原文 ${len} 字（可压约 ${estSaved} 格）`,
          originalSnippet: snippet,
          replacement: null,
          reason: "四刀法：保留主体与核心动宾原词，删去背景故事、具体数字与修饰铺垫。",
          start: rawStart,
          end: rawEnd,
          estimatedSavedCells: estSaved,
        });
        i += len;
      } else {
        i += 1;
      }
    }
  }

  // 刀 4：无剧透结构压字提示（换行吃格预警 + 过长单句提醒，绝不做破坏性整句覆盖）
  const structureItems: CompressionOpportunity[] = [];
  const netChars = answerText.replace(/\s+/gu, "").length;
  const overheadCells = Math.max(0, currentCells - netChars);
  const firstNewlineIdx = answerText.indexOf("\n");
  if (
    wordLimitMax &&
    wordLimitMax > 0 &&
    currentCells > wordLimitMax &&
    overheadCells >= 15 &&
    firstNewlineIdx >= 0
  ) {
    const estSaved = Math.max(8, Math.round(overheadCells * 0.6));
    const lineStart = Math.max(0, firstNewlineIdx - 12);
    const lineEnd = Math.min(answerText.length, firstNewlineIdx + 12);
    structureItems.push({
      id: `struct-newlines-${firstNewlineIdx}`,
      kind: "structure",
      badge: "刀 4 · 压结构",
      title: `分段换行额外吃格 ${overheadCells} 格（合并碎段可省约 ${estSaved} 格）`,
      originalSnippet: answerText.slice(lineStart, lineEnd).replace(/\n/g, "↵"),
      replacement: null,
      reason: "每多回车分段 1 次会吃掉尾行空格；合并同主题碎段或改用分号串联，可无损省格。",
      start: firstNewlineIdx,
      end: Math.min(answerText.length, firstNewlineIdx + 1),
      estimatedSavedCells: estSaved,
    });
  }

  for (const clause of clauses) {
    if (structureItems.length >= 3) break;
    const clauseLen = clause.text.replace(/\s+/gu, "").length;
    if (clauseLen < 65) continue;
    if (overlapsExisting(verbatimItems, clause.start, clause.end)) continue;
    const estSaved = Math.max(8, Math.round(clauseLen * 0.25));
    structureItems.push({
      id: `struct-long-${clause.start}-${clause.end}`,
      kind: "structure",
      badge: "刀 4 · 压结构",
      title: `单句偏长 ${clauseLen} 字（精简修饰可省约 ${estSaved} 格）`,
      originalSnippet: clause.text,
      replacement: null,
      reason: "单句过长易混入过程铺垫与冗余定语：建议保留「主体 + 核心动宾 + 关键结果」，手动压短。",
      start: clause.start,
      end: clause.end,
      estimatedSavedCells: estSaved,
    });
  }

  // 合计可省格数（规避重叠区间双倍计入）
  const allItems = [...waterItems, ...lexiconItems, ...verbatimItems, ...structureItems];
  const acceptedSpans: Array<{ start: number; end: number; saved: number }> = [];
  // 优先级：verbatim / lexicon / structure 整段压缩优先于单水词，保证预告值不虚高
  for (const item of [...verbatimItems, ...lexiconItems, ...structureItems, ...waterItems]) {
    if (acceptedSpans.some((sp) => item.start < sp.end && item.end > sp.start)) {
      continue;
    }
    acceptedSpans.push({
      start: item.start,
      end: item.end,
      saved: item.estimatedSavedCells,
    });
  }
  const totalEstimatedSavedCells = acceptedSpans.reduce((s, sp) => s + sp.saved, 0);
  const canReturnWithinRedLine = Boolean(
    wordLimitMax &&
      wordLimitMax > 0 &&
      currentCells > wordLimitMax &&
      currentCells - totalEstimatedSavedCells <= wordLimitMax,
  );

  return {
    currentCells,
    wordLimitMax,
    items: allItems,
    waterCount: waterItems.length,
    lexiconCount: lexiconItems.length,
    verbatimCount: verbatimItems.length,
    structureCount: structureItems.length,
    totalEstimatedSavedCells,
    canReturnWithinRedLine,
  };
}
