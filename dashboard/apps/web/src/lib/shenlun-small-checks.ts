import type { ShenlunMethodChecks } from "@kg/tutorial/shenlun-method-model";

export type SmallCheckCategory =
  | "format"
  | "structure"
  | "density"
  | "word-limit";

export type SmallCheckLevel = "ok" | "warn" | "info";

export interface SmallCheckItem {
  id: string;
  category: SmallCheckCategory;
  level: SmallCheckLevel;
  label: string;
  detail: string;
}

export type SmallPointClue =
  | "likely-covered"
  | "likely-partial"
  | "likely-missed"
  | "unknown";

export interface ResolvedShenlunWordLimit {
  min: number | null;
  max: number | null;
  target: number | null;
  isApprox: boolean;
  label: string;
}

/**
 * 统一解析申论字数要求（覆盖“不超过200字”“250字左右”“800-1000字”“1000字左右”等所有考区口径），
 * 修复 26/61 道“XX字左右”题 `wordLimit.max === null` 导致的体检与预判静默失效。
 */
export function resolveShenlunWordLimit(
  wordLimit:
    | { min: number | null; max: number | null; label?: string | null }
    | null
    | undefined,
  opts?: { isEssay?: boolean; province?: string; paperId?: string },
): ResolvedShenlunWordLimit {
  const label = wordLimit?.label?.trim() ?? "";
  let min = wordLimit?.min ?? null;
  let max = wordLimit?.max ?? null;
  let target: number | null = max ?? min;
  let isApprox = /左右|约/u.test(label);

  if (min === null && max === null && label) {
    const rangeMatch = label.match(/(\d{2,4})\s*[-~～—至到]\s*(\d{2,4})/u);
    if (rangeMatch) {
      min = Number(rangeMatch[1]);
      max = Number(rangeMatch[2]);
      target = max;
      isApprox = false;
    } else {
      const maxMatch = label.match(
        /(?:不超过|不多于|限|≤)\s*(\d{2,4})|(\d{2,4})\s*字?(?:以内|以下)/u,
      );
      if (maxMatch) {
        max = Number(maxMatch[1] ?? maxMatch[2]);
        target = max;
        isApprox = false;
      } else {
        const minMatch = label.match(
          /(?:不少于|≥)\s*(\d{2,4})|(\d{2,4})\s*字?以上/u,
        );
        if (minMatch) {
          min = Number(minMatch[1] ?? minMatch[2]);
          max = opts?.isEssay ? Math.round(min * 1.2) : null;
          target = min;
          isApprox = false;
        } else {
          const approxMatch = label.match(/(\d{2,4})\s*字?(?:左右)?/u);
          if (approxMatch) {
            const n = Number(approxMatch[1]);
            target = n;
            isApprox = true;
            if (opts?.isEssay || n >= 800) {
              min = Math.max(800, n - 50);
              max = n + 150;
            } else {
              const tol = Math.max(25, Math.round(n * 0.1));
              min = Math.max(50, n - tol);
              max = n + tol;
            }
          }
        }
      }
    }
  }

  if (opts?.isEssay && min === null && max === null) {
    const isXianzhen =
      opts.province === "guangdong" && Boolean(opts.paperId?.includes("xianzhen"));
    const isZhejiang = opts.province === "zhejiang-a";
    min = isXianzhen ? 800 : isZhejiang ? 1000 : 950;
    max = isXianzhen ? 1000 : isZhejiang ? 1200 : 1150;
    target = isXianzhen ? 900 : isZhejiang ? 1100 : 1000;
  }

  return { min, max, target, isApprox, label };
}

const DEFAULT_WATER_WORDS = [
  "随着",
  "背景下",
  "大力",
  "加大力度",
  "高度重视",
  "众所周知",
  "不难发现",
  "由此可见",
  "值得注意的是",
  "广大人民群众",
  "取得了显著成效",
] as const;

const SUMMARY_ONLY_WATER_WORDS = ["不断", "进一步", "综上所述"] as const;

const POINT_STOP_BIGRAMS = new Set([
  "以及", "通过", "进行", "推动", "加强", "提高", "提升", "实现", "促进",
  "建设", "发展", "工作", "问题", "服务", "管理", "机制", "体系", "方面",
  "有效", "全面", "不断", "进一步", "相关", "主要", "形成", "建立", "完善",
]);

const SECTION_HEADING_PREFIX_RE =
  /^(?:[一二三四五六七八九十\d]+[、.．)）]|（[一二三四五六七八九十\d]+）|存在问题|主要问题|问题梳理|对策建议|整改措施|工作建议|具体做法|主要做法|显著成效|一|二|三|四|问题|对策|建议|原因|意义|成效)[：:\s]?/u;

const STANDALONE_DATE_LINE_RE =
  /^\s*(?:(?:\d{4}|20[×xX]{2}|[×xX]{2,4}|XXXX)年(?:\d{1,2}|[×xX]{1,2}|XX)月(?:(?:\d{1,2}|[×xX]{1,2}|XX)日)?|(?:\d{4}|[×xX]{4})[-/.]\d{1,2}(?:[-/.]\d{1,2})?)\s*$/u;

function detectSalutationLine(lines: readonly string[]): boolean {
  const head = lines.slice(0, 3);
  return head.some((raw) => {
    const ln = raw.trim();
    if (!ln || ln.length > 26 || SECTION_HEADING_PREFIX_RE.test(ln)) {
      return false;
    }
    if (
      /^(?:尊敬的|亲爱的|各位|广大|全市|全县|全镇|全区|亲爱的|同志们|朋友们|市民朋友们|家长朋友们)/u.test(
        ln,
      ) &&
      /[：:]$/u.test(ln)
    ) {
      return true;
    }
    return /^[\u4e00-\u9fa5A-Za-z0-9·]{2,18}(?:领导|同志|同事|市民|朋友|同学|读者|家长|群众|委员|代表|医院|学校|社区|村委|政府|委员会|局|部|委|办|中心|公司)[：:]$/u.test(
      ln,
    );
  });
}

function detectClosingDateLine(lines: readonly string[]): boolean {
  const tail = lines.slice(-3);
  return tail.some((ln) => STANDALONE_DATE_LINE_RE.test(ln.trim()));
}

function detectClosingSignatureLine(lines: readonly string[]): boolean {
  if (lines.length < 2) return false;
  const tail = lines.slice(-3);
  return tail.some((raw) => {
    const ln = raw.trim();
    if (!ln || STANDALONE_DATE_LINE_RE.test(ln) || SECTION_HEADING_PREFIX_RE.test(ln)) {
      return false;
    }
    return (
      ln.length >= 2 &&
      ln.length <= 20 &&
      !/[。！？；，,：:]/u.test(ln) &&
      /(?:组|局|委|办|府|政府|委员会|社区|村|镇|县|市|协会|团|部|院|校|中心|单位|代表|团队|编者|宣|敬上|此致|敬礼|女儿|市民|居民|群众|公司)$/u.test(
        ln,
      )
    );
  });
}

const SUMMARY_CAP_PATTERNS = [
  /^(?:综上所述|由此可见|总而言之|总体来看|具体如下|主要体现在|主要有以下几个方面|取得了以下(?:显著)?成效)/u,
  /^近年来[，,].{0,24}(?:取得了|呈现|如下)/u,
] as const;

const BULLET_OR_NUMBER_RE =
  /(?:^|\n|；|。)\s*(?:[一二三四五六七八九十]+[、.．]|\d+[.、．)）]|（[一二三四五六七八九十\d]+）|\([一二三四五六七八九十\d]+\))/u;

const DEFAULT_SHORT_LINE_MAX: Record<string, number> = {
  归纳概括: 50,
  综合分析: 65,
  提出对策: 65,
  公文写作: 80,
};

function normalizeText(value: string): string {
  return value.normalize("NFKC").replace(/\s+/gu, "");
}

function extractBigrams(text: string): string[] {
  const segments = normalizeText(text)
    .split(/[^\p{Script=Han}a-zA-Z0-9]+/u)
    .filter((s) => s.length > 0);
  const grams: string[] = [];
  for (const seg of segments) {
    if (seg.length < 2) continue;
    for (let i = 0; i <= seg.length - 2; i += 1) {
      grams.push(seg.slice(i, i + 2));
    }
  }
  if (grams.length > 0) return grams;
  const fallback = segments.join("");
  return fallback.length === 1 ? [fallback] : [];
}

/**
 * 判断概括词（4–8 字）是否源自本题材料（整词命中或二字片段覆盖率 ≥ 60%）。
 * 纯确定性启发式，仅作提示，不作评分。
 */
export function checkLeadingWordBasis(
  label: string,
  materialCorpus: string,
): {
  grounded: boolean;
  ratio: number;
  reason: string;
} {
  const cleanLabel = normalizeText(label).replace(
    /[^\p{Script=Han}a-zA-Z0-9]/gu,
    "",
  );
  if (cleanLabel.length < 2) {
    return { grounded: false, ratio: 0, reason: "概括词过短（建议 4–8 字）" };
  }
  const cleanCorpus = normalizeText(materialCorpus);
  if (cleanCorpus.includes(cleanLabel)) {
    return { grounded: true, ratio: 1, reason: "命中材料原词" };
  }
  const grams = extractBigrams(cleanLabel);
  if (grams.length === 0) {
    return { grounded: false, ratio: 0, reason: "未检测到有效词根" };
  }
  const hitCount = grams.filter((g) => cleanCorpus.includes(g)).length;
  const ratio = hitCount / grams.length;
  if (ratio >= 0.6) {
    return {
      grounded: true,
      ratio,
      reason: `材料词根重合度 ${Math.round(ratio * 100)}%（近似材料表达）`,
    };
  }
  return {
    grounded: false,
    ratio,
    reason: `材料词根重合度仅 ${Math.round(ratio * 100)}%，注意避免自造生僻词`,
  };
}

/**
 * 复盘阶段纯本地关键词覆盖线索（去停用词二字片段匹配），绝不替代人工自评，不计分。
 */
export function estimatePointCoverageClue(
  answerText: string,
  pointLabel: string,
  anchorQuotes: readonly string[] = [],
): SmallPointClue {
  const cleanAns = normalizeText(answerText);
  if (cleanAns.length < 4) return "unknown";

  const targets = [pointLabel, ...anchorQuotes]
    .map((t) =>
      t
        .replace(/^[0-9一二三四五六七八九十]+[、.．：:]\s*/u, "")
        .replace(/^(?:格式|总括|背景|做法|成效|问题|原因|对策|意义|结论)[：:]\s*/u, ""),
    )
    .filter((t) => t.trim().length >= 2);
  if (targets.length === 0) return "unknown";

  let bestRatio = 0;
  for (const target of targets) {
    const allGrams = extractBigrams(target);
    if (allGrams.length === 0) continue;
    const informative = allGrams.filter((g) => !POINT_STOP_BIGRAMS.has(g));
    const grams = informative.length >= 2 ? informative : allGrams;
    const hits = grams.filter((g) => cleanAns.includes(g)).length;
    const ratio = hits / grams.length;
    if (ratio > bestRatio) bestRatio = ratio;
  }

  if (bestRatio >= 0.5) return "likely-covered";
  if (bestRatio >= 0.24) return "likely-partial";
  return "likely-missed";
}

export interface PointMatchHighlightSpan {
  start: number;
  end: number;
  pointId: string;
}

export interface PointMatchDetail {
  clue: SmallPointClue;
  matchedTerms: string[];
  spans: PointMatchHighlightSpan[];
}

/**
 * 复盘同屏对照高亮：定位考生作答中命中某采分点（或其锚点）的具体词段区间。
 */
export function extractPointMatchDetails(
  answerText: string,
  pointId: string,
  pointLabel: string,
  anchorQuotes: readonly string[] = [],
): PointMatchDetail {
  const clue = estimatePointCoverageClue(answerText, pointLabel, anchorQuotes);
  if (answerText.trim().length < 4) {
    return { clue, matchedTerms: [], spans: [] };
  }

  const targets = [pointLabel, ...anchorQuotes]
    .map((t) =>
      t
        .replace(/^[0-9一二三四五六七八九十]+[、.．：:]\s*/u, "")
        .replace(/^(?:格式|总括|背景|做法|成效|问题|原因|对策|意义|结论)[：:]\s*/u, ""),
    )
    .filter((t) => t.trim().length >= 2);

  // 抽出 2-4 字候选关键词段（去高频虚词）
  const STOP_BIGRAMS = POINT_STOP_BIGRAMS;

  const rawSpans: PointMatchHighlightSpan[] = [];
  const termSet = new Set<string>();

  for (const target of targets) {
    const segs = target
      .split(/[^\p{Script=Han}a-zA-Z0-9]+/u)
      .filter((s) => s.length >= 2);

    for (const seg of segs) {
      // 优先匹配 3–4 字词，再退化到 2 字非停用词
      const lenOrder = seg.length >= 4 ? [4, 3, 2] : seg.length === 3 ? [3, 2] : [2];
      for (const win of lenOrder) {
        for (let i = 0; i <= seg.length - win; i += 1) {
          const cand = seg.slice(i, i + win);
          if (win === 2 && STOP_BIGRAMS.has(cand)) continue;
          let pos = answerText.indexOf(cand);
          while (pos >= 0) {
            rawSpans.push({ start: pos, end: pos + cand.length, pointId });
            termSet.add(cand);
            pos = answerText.indexOf(cand, pos + cand.length);
          }
        }
      }
    }
  }

  // 合并重叠区间
  rawSpans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: PointMatchHighlightSpan[] = [];
  for (const sp of rawSpans) {
    const last = merged[merged.length - 1];
    if (!last || sp.start > last.end) {
      merged.push({ ...sp });
    } else if (sp.end > last.end) {
      last.end = sp.end;
    }
  }

  return {
    clue,
    matchedTerms: [...termSet].slice(0, 6),
    spans: merged,
  };
}

function inferGenericGongwenItems(
  prompt: string,
  requirements: readonly string[],
  isShortReview: boolean,
): Array<{ label: string; ok: boolean; hint: string }> {
  const full = `${prompt} ${requirements.join(" ")}`;
  const isPartialContent =
    /主要内容|两部分(?:的)?(?:主要)?内容/u.test(full);
  const noFormat = /不必(?:考虑|拘泥|写)(?:行文)?格式|不要求格式/u.test(full);
  if (isShortReview) {
    return [
      {
        label: "自拟标题",
        ok: true,
        hint: "短评建议首行单列克制标题（微评论 200 字可单段直入）",
      },
    ];
  }
  if (isPartialContent) {
    return [
      {
        label: "免完整头尾（仅写主要内容）",
        ok: true,
        hint: "题干只要求写主要内容/两部分内容，不写标题、称谓与落款，把 300 格全留给实质要点",
      },
    ];
  }
  if (noFormat) {
    return [
      {
        label: "简洁标题（免称谓落款）",
        ok: true,
        hint: "题干免除格式，仍建议保留居中简洁标题点明主旨",
      },
    ];
  }
  if (/发言|讲话|致辞|总结|点评/u.test(full)) {
    return [
      { label: "标题", ok: true, hint: "居中点明发言/总结主题" },
      { label: "称谓", ok: true, hint: "顶格称谓如「各位……：」" },
      { label: "致谢收束", ok: true, hint: "现场发言无需落款日期，结尾致谢即可" },
    ];
  }
  if (/简讯|简报|报道|宣传稿|提纲|编者按/u.test(full)) {
    return [
      { label: "标题", ok: true, hint: "点明核心事件或蝶变主题" },
      { label: "导语概况", ok: true, hint: "开头 1–2 句交代活动/背景概况" },
    ];
  }
  if (/倡议书|公开信|感谢信|通知|报告|意见/u.test(full)) {
    return [
      { label: "标题", ok: true, hint: "规范公文标题" },
      { label: "主送/称谓", ok: true, hint: "顶格写清对象称谓" },
      { label: "落款与日期", ok: true, hint: "右下角写清发文主体与日期" },
    ];
  }
  if (/启事|方案/u.test(full)) {
    return [
      { label: "标题", ok: true, hint: "规范公文标题" },
      { label: "落款与日期", ok: true, hint: "文末署发文主体与日期，通常免称谓" },
    ];
  }
  return [];
}

/**
 * 小题写中确定性实时体检引擎（仅提醒形式、结构、字数与水词，不做评分）。
 */
export function runShenlunSmallChecks(input: {
  answerText: string;
  gridCells: number;
  wordLimitMax: number | null;
  wordLimitLabel?: string | null;
  questionType: string;
  isShortReview: boolean;
  prompt: string;
  requirements: readonly string[];
  checks?: ShenlunMethodChecks | null;
}): SmallCheckItem[] {
  const {
    answerText,
    gridCells,
    wordLimitMax,
    wordLimitLabel,
    questionType,
    isShortReview,
    prompt,
    requirements,
    checks,
  } = input;

  const trimmed = answerText.trim();
  const items: SmallCheckItem[] = [];
  const fullPrompt = `${prompt} ${requirements.join(" ")}`;
  const isOneParagraph =
    /一段话/u.test(checks?.formRequirement ?? "") ||
    /一段话/u.test(fullPrompt);

  const resolvedLimit = resolveShenlunWordLimit({
    min: null,
    max: wordLimitMax,
    label: wordLimitLabel ?? requirements.find((r) => /\d{2,4}\s*字/u.test(r)) ?? "",
  });
  const effectiveMax = resolvedLimit.max;

  // 1. 占格字数检查
  if (effectiveMax && effectiveMax > 0) {
    const ratio = gridCells / effectiveMax;
    if (gridCells > effectiveMax) {
      items.push({
        id: "word-limit-over",
        category: "word-limit",
        level: "warn",
        label: `超红线 +${gridCells - effectiveMax} 格`,
        detail: resolvedLimit.isApprox
          ? `当前占 ${gridCells} 格（本题要求「${resolvedLimit.label}」，建议控在 ${resolvedLimit.min ?? ""}–${effectiveMax} 格内），请砍空话或删过程细节。`
          : `当前占 ${gridCells}/${effectiveMax} 格，超格后部分阅卷可能截断不计分，请砍空话或删过程细节。`,
      });
    } else if (ratio >= 0.85) {
      items.push({
        id: "word-limit-sweet",
        category: "word-limit",
        level: "ok",
        label: `占格理想（${Math.round(ratio * 100)}%）`,
        detail: `${gridCells}/${effectiveMax} 格，已进入 85%–100% 高密度区间。`,
      });
    } else if (trimmed.length > 0 && ratio < 0.6) {
      items.push({
        id: "word-limit-short",
        category: "word-limit",
        level: "info",
        label: `占格偏少（${gridCells}/${effectiveMax}）`,
        detail: `距 85% 理想区间还有约 ${Math.round(effectiveMax * 0.85) - gridCells} 格，请核对是否漏段或漏并列要点。`,
      });
    }
  }

  if (trimmed.length === 0) {
    return items;
  }

  // 2. 一段话硬形式校验
  if (isOneParagraph) {
    const hasNewline = /\n\s*\S/u.test(trimmed);
    const hasNumbering = BULLET_OR_NUMBER_RE.test(trimmed);
    if (hasNewline || hasNumbering) {
      const reasons = [
        hasNewline ? "检测到换行分段" : "",
        hasNumbering ? "检测到「1./一、」序号" : "",
      ]
        .filter(Boolean)
        .join("、");
      items.push({
        id: "one-paragraph",
        category: "format",
        level: "warn",
        label: "一段话格式冲突",
        detail: `${reasons}。题干要求「一段话」，建议合并为单个自然段并用分号（；）分隔要点。`,
      });
    } else {
      items.push({
        id: "one-paragraph-ok",
        category: "format",
        level: "ok",
        label: "一段话格式合规",
        detail: "未检测到分段换行与机械序号。",
      });
    }
  }

  // 3. 浙江短评去清单检查
  if (isShortReview) {
    if (BULLET_OR_NUMBER_RE.test(trimmed)) {
      items.push({
        id: "short-review-list",
        category: "format",
        level: "warn",
        label: "短评忌清单体序号",
        detail: "检测到「1./一、」分条标记。新闻短评应改用自然段「段首观点 + 夹叙夹议」衔接，避免像归纳概括清单。",
      });
    } else if (trimmed.length >= 80) {
      items.push({
        id: "short-review-flow",
        category: "format",
        level: "ok",
        label: "自然段评论体",
        detail: "未使用清单体编号，符合短评叙议结合要求。",
      });
    }
  }

  // 4. 公文格式清单检测
  if (questionType === "公文写作" && !isShortReview) {
    const nonEmptyLines = trimmed
      .split(/\n+/u)
      .map((ln) => ln.trim())
      .filter((ln) => ln.length > 0);
    const isPartialContent =
      /主要内容|两部分(?:的)?(?:主要)?内容/u.test(fullPrompt);
    const hasSalutation = detectSalutationLine(nonEmptyLines);
    const hasDate = detectClosingDateLine(nonEmptyLines);
    const hasSignature = detectClosingSignatureLine(nonEmptyLines);

    if (isPartialContent && (hasSalutation || hasDate)) {
      items.push({
        id: "gongwen-partial-overhead",
        category: "format",
        level: "warn",
        label: "局部公文建议删头尾",
        detail:
          "题干仅要求写「主要内容」，建议删去称谓或落款日期，把有限字格全留给存在问题与对策建议。",
      });
    }

    if (checks?.formatChecklist && checks.formatChecklist.length > 0) {
      const firstLine = nonEmptyLines[0] ?? "";
      const missingRequired: string[] = [];
      const hitLabels: string[] = [];
      for (const item of checks.formatChecklist) {
        const keywordHit = item.keywords.some((kw) => trimmed.includes(kw));
        const titleHeuristic =
          /标题/u.test(item.label) &&
          firstLine.length >= 3 &&
          firstLine.length <= 36 &&
          !/[。；]$/u.test(firstLine);
        const salutationHeuristic = /称谓|主送/u.test(item.label) && hasSalutation;
        const closingHeuristic =
          /落款|日期/u.test(item.label) && (hasDate || hasSignature);
        if (keywordHit || titleHeuristic || salutationHeuristic || closingHeuristic) {
          hitLabels.push(item.label);
        } else if (item.required) {
          missingRequired.push(item.label);
        }
      }
      if (missingRequired.length > 0) {
        items.push({
          id: "gongwen-checklist-warn",
          category: "format",
          level: "warn",
          label: `公文待补：${missingRequired.join("、")}`,
          detail: `当前已检出「${hitLabels.join("、") || "正文"}」；请对照核实「${missingRequired.join("、")}」是否完整（仅关键词线索）。`,
        });
      } else if (hitLabels.length > 0 && !isPartialContent) {
        items.push({
          id: "gongwen-checklist-ok",
          category: "format",
          level: "ok",
          label: `公文要素检出 (${hitLabels.length}/${checks.formatChecklist.length})`,
          detail: `已检测到：${hitLabels.join("、")}。`,
        });
      }
    } else if (!isPartialContent) {
      const generic = inferGenericGongwenItems(prompt, requirements, false);
      const firstLine = nonEmptyLines[0] ?? "";
      const hasTitleLine =
        firstLine.length >= 3 &&
        firstLine.length <= 36 &&
        !/[。；]$/u.test(firstLine);
      const warns: string[] = [];
      if (generic.some((g) => g.label.includes("标题")) && !hasTitleLine) {
        warns.push("首行疑似缺独立标题");
      }
      if (generic.some((g) => g.label.includes("称谓")) && !hasSalutation) {
        warns.push("未检出顶格称谓（如「各位……：」）");
      }
      if (generic.some((g) => g.label.includes("落款")) && (!hasDate || !hasSignature)) {
        if (!hasSignature && !hasDate) {
          warns.push("文末未检出独立落款单位与日期");
        } else if (!hasDate) {
          warns.push("文末未检出独立日期行");
        } else {
          warns.push("文末未检出独立发文单位/署名行");
        }
      }
      if (warns.length > 0) {
        items.push({
          id: "gongwen-generic-warn",
          category: "format",
          level: "warn",
          label: "公文格式提示",
          detail: warns.join("；") + "。",
        });
      }
    }
  }

  // 4.5 广东高频「问题 + 对策建议」双要素均衡检测
  const asksProblemAndCountermeasure =
    (questionType === "提出对策" || questionType === "公文写作") &&
    /梳理.{0,12}问题|存在问题|发现的问题/u.test(fullPrompt) &&
    /对策|建议/u.test(fullPrompt);
  if (asksProblemAndCountermeasure && trimmed.length >= 40) {
    const hasProblemCue =
      /问题|不足|短板|缺失|缺乏|薄弱|滞后|脱节|反弹|受限|不畅|繁琐|顾虑|困难|矛盾/u.test(
        trimmed,
      );
    const hasCountermeasureCue =
      /对策|建议|加强|完善|建立|健全|推进|优化|简化|放宽|引导|培育|强化|加大|设立|制定|开展/u.test(
        trimmed,
      );
    if (!hasProblemCue || !hasCountermeasureCue) {
      const missingSide = !hasProblemCue ? "问题梳理" : "对策建议";
      items.push({
        id: "problem-countermeasure-balance",
        category: "structure",
        level: "warn",
        label: `疑似缺「${missingSide}」`,
        detail: `题干要求问题与对策一一对应，当前未检出明显的${missingSide}信号词，注意防止漏掉半边得分。`,
      });
    } else if (trimmed.length >= 80) {
      items.push({
        id: "problem-countermeasure-ok",
        category: "structure",
        level: "ok",
        label: "问题+对策双要素齐备",
        detail: "已检出问题表述与针对性动宾对策词，交卷前再核对是否一一对应。",
      });
    }
  }

  // 5. 总括句规则（归纳概括禁空帽 / 综合分析需总括）
  const firstPart = trimmed.slice(0, 48);
  const summaryRule =
    checks?.summarySentence ??
    (questionType === "归纳概括"
      ? "forbidden"
      : questionType === "综合分析"
        ? "required"
        : "optional");

  if (summaryRule === "forbidden") {
    const capHit = SUMMARY_CAP_PATTERNS.some((re) => re.test(trimmed));
    if (capHit) {
      items.push({
        id: "summary-cap-warn",
        category: "structure",
        level: "warn",
        label: "疑含空总括帽",
        detail: `首句「${firstPart.slice(0, 20)}…」疑似引入套话，归纳概括建议直接进第 1 条实分要点，省出 15–25 字。`,
      });
    }
  } else if (summaryRule === "required" && trimmed.length >= 60) {
    if (BULLET_OR_NUMBER_RE.test(trimmed.slice(0, 10))) {
      items.push({
        id: "analysis-opening-warn",
        category: "structure",
        level: "warn",
        label: "综合分析建议先写总括句",
        detail: "综合分析开篇直接从「1./一、」起手容易丢总括阐释分，建议先用 1 句话点明本质或态度。",
      });
    }
  }

  // 6. 水词扫描（合并题库定制词与默认虚词；综合分析允许“综上所述”作结论收束）
  const waterSet = new Set<string>(DEFAULT_WATER_WORDS);
  if (questionType === "归纳概括") {
    for (const w of SUMMARY_ONLY_WATER_WORDS) waterSet.add(w);
  }
  for (const w of checks?.waterWords ?? []) {
    if (w && !w.includes("…")) waterSet.add(w);
  }
  const hitWater = [...waterSet].filter((w) => trimmed.includes(w));
  if (hitWater.length > 0) {
    items.push({
      id: "water-words",
      category: "density",
      level: "warn",
      label: `含 ${hitWater.length} 处水词`,
      detail: `检出可压缩虚词：「${hitWater.slice(0, 5).join("」「")}」${hitWater.length > 5 ? "等" : ""}，建议删除并换成动宾实词。`,
    });
  }

  // 7. 单句过长检测
  const maxSent =
    checks?.maxSentenceChars ??
    DEFAULT_SHORT_LINE_MAX[questionType] ??
    65;
  const sentences = trimmed
    .split(/[。！？；\n]+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const longSentences = sentences
    .map((s) => ({
      text: s,
      len: s.replace(/\s+/gu, "").length,
    }))
    .filter((s) => s.len > maxSent)
    .sort((a, b) => b.len - a.len);
  if (longSentences.length > 0) {
    const longest = longSentences[0]!;
    items.push({
      id: "long-sentence",
      category: "density",
      level: "info",
      label: `${longSentences.length} 句偏长（>${maxSent}字）`,
      detail: `最长句达 ${longest.len} 字（「${longest.text.slice(0, 22)}…」），建议检查是否夹杂流程细节或可拆为两条。`,
    });
  }

  return items;
}

const ESSAY_CLICHE_PATTERNS: ReadonlyArray<{ re: RegExp; label: string }> = [
  { re: /以.{1,10}为笔.{0,8}绘就/u, label: "以…为笔绘就…" },
  { re: /答好.{1,12}答卷/u, label: "答好…答卷" },
  { re: /共创美好未来/u, label: "共创美好未来" },
  { re: /谱写.{1,10}新篇/u, label: "谱写…新篇" },
  { re: /绘就.{1,12}(?:壮美|美好|新)?画卷/u, label: "绘就…画卷" },
  { re: /雄关漫道真如铁|扬帆起航正当时|追风赶月莫停留/u, label: "万金油过渡套句" },
];

/**
 * 大作文写中确定性实时体检（分省字数带、分段均衡、标题/主题词回扣、反套壳检查）。
 */
export function runShenlunEssayChecks(input: {
  answerText: string;
  gridCells: number;
  province: string;
  paperId: string;
  wordLimitMin: number | null;
  wordLimitMax: number | null;
  wordLimitLabel?: string | null;
  keywords?: { a: string; b?: string; c?: string } | null;
}): SmallCheckItem[] {
  const { answerText, gridCells, province, paperId, keywords } = input;
  const trimmed = answerText.trim();
  const items: SmallCheckItem[] = [];

  const resolved = resolveShenlunWordLimit(
    {
      min: input.wordLimitMin,
      max: input.wordLimitMax,
      label: input.wordLimitLabel ?? "",
    },
    { isEssay: true, province, paperId },
  );
  const minBand = resolved.min ?? 950;
  const maxBand = resolved.max ?? 1150;

  if (gridCells > maxBand) {
    items.push({
      id: "essay-word-over",
      category: "word-limit",
      level: "warn",
      label: `超推荐上限 +${gridCells - maxBand} 格`,
      detail: `当前占 ${gridCells} 格（本省建议 ${minBand}–${maxBand} 格），注意控制结尾篇幅以免超纸张格线。`,
    });
  } else if (gridCells >= minBand) {
    items.push({
      id: "essay-word-ok",
      category: "word-limit",
      level: "ok",
      label: `篇幅达标（${gridCells}/${minBand}–${maxBand} 格）`,
      detail: "已进入本省大作文一类文稳妥字数带。",
    });
  } else if (trimmed.length > 0 && gridCells >= 200) {
    items.push({
      id: "essay-word-short",
      category: "word-limit",
      level: "info",
      label: `距达标线还差 ${minBand - gridCells} 格`,
      detail: `本省大作文推荐写足 ${minBand}–${maxBand} 格，主体段可补充“案例+机理回扣”。`,
    });
  }

  if (trimmed.length === 0) return items;

  const lines = trimmed
    .split(/\n+/u)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const firstLine = lines[0] ?? "";
  const hasTitle =
    firstLine.length >= 3 &&
    firstLine.length <= 36 &&
    !/[。；，]$/u.test(firstLine);
  if (!hasTitle && lines.length >= 2) {
    items.push({
      id: "essay-title-warn",
      category: "format",
      level: "warn",
      label: "首行疑似缺独立标题",
      detail: "大作文应单列首行标题（无标题硬扣 2 分）；建议紧扣题干核心词拟出克制政论标题。",
    });
  }

  const bodyParas = hasTitle ? lines.slice(1) : lines;
  if ((trimmed.length >= 300 || gridCells >= 300) && bodyParas.length < 4) {
    items.push({
      id: "essay-para-few",
      category: "structure",
      level: "info",
      label: `正文仅 ${bodyParas.length} 段（建议 5–6 段）`,
      detail: "议论文/策论文宜按「开头 + 3 个分论点主体段 + 结尾」清晰分段，方便阅卷抓重点。",
    });
  }

  const cleanText = normalizeText(trimmed);
  if (keywords) {
    const reqList = [keywords.a, keywords.b, keywords.c]
      .filter((k): k is string => Boolean(k && k.trim().length > 0))
      .map((k) => k.replace(/（.*?）|\(.*?\)/gu, "").trim())
      .filter((k) => k.length >= 2);
    const missing = reqList.filter((rawKw) => {
      const variants = rawKw
        .split(/[/／、|]/u)
        .map((v) => normalizeText(v))
        .filter((v) => v.length >= 2);
      return !variants.some((v) => {
        if (cleanText.includes(v)) return true;
        const grams = extractBigrams(v);
        if (grams.length === 0) return false;
        const hits = grams.filter((g) => cleanText.includes(g)).length;
        return hits / grams.length >= 0.65;
      });
    });
    if (missing.length > 0 && trimmed.length >= 120) {
      items.push({
        id: "essay-keyword-miss",
        category: "structure",
        level: "warn",
        label: `待回扣关键词：${missing.join("、")}`,
        detail: `全文尚未显式出现「${missing.join("」「")}」的紧密表达，谨防跑题或漏双主题另一端。`,
      });
    }
  }

  const hitCliches = ESSAY_CLICHE_PATTERNS.filter((p) =>
    p.re.test(trimmed),
  ).map((p) => p.label);
  if (hitCliches.length > 0) {
    items.push({
      id: "essay-cliche-warn",
      category: "density",
      level: "info",
      label: `检出套壳表达（${hitCliches.length}）`,
      detail: `发现「${hitCliches.join("」「")}」，建议替换为具体动作与材料实词，提升一类文质感。`,
    });
  }

  return items;
}

export type SmallAssembleFormat =
  | "one-paragraph"
  | "bullets"
  | "official-doc"
  | "short-review";

export interface SmallGroupDraftItem {
  label: string;
  content: string;
}

/**
 * 将归并后的要点组按目标题型格式拼装为小题初稿。
 */
export function assembleSmallQuestionDraft(input: {
  groups: readonly SmallGroupDraftItem[];
  format: SmallAssembleFormat;
  docTitle?: string;
  docSalutation?: string;
  docEnding?: string;
  analysisSummary?: string;
}): string {
  const valid = input.groups
    .map((g) => ({
      label: g.label.trim().replace(/[：:]+$/u, ""),
      content: g.content
        .trim()
        .replace(/^[0-9一二三四五六七八九十]+[、.．)）]\s*/u, "")
        .replace(/[；;。]+$/u, ""),
    }))
    .filter((g) => g.label.length > 0 || g.content.length > 0);

  if (valid.length === 0) return "";

  const formatLine = (g: { label: string; content: string }) => {
    if (g.label && g.content) return `${g.label}：${g.content}`;
    return g.label || g.content;
  };

  if (input.format === "one-paragraph") {
    const prefix = input.analysisSummary?.trim()
      ? `${input.analysisSummary.trim().replace(/[。；]+$/u, "")}：`
      : "";
    return `${prefix}${valid.map(formatLine).join("；")}。`;
  }

  if (input.format === "bullets") {
    const lines: string[] = [];
    if (input.analysisSummary?.trim()) {
      lines.push(input.analysisSummary.trim());
    }
    valid.forEach((g, idx) => {
      lines.push(`${idx + 1}. ${formatLine(g)}。`);
    });
    return lines.join("\n");
  }

  if (input.format === "short-review") {
    const blocks: string[] = [];
    if (input.docTitle?.trim()) blocks.push(input.docTitle.trim());
    if (input.analysisSummary?.trim()) blocks.push(input.analysisSummary.trim());
    valid.forEach((g) => {
      blocks.push(`${g.label ? `${g.label}。` : ""}${g.content}。`);
    });
    if (input.docEnding?.trim()) blocks.push(input.docEnding.trim());
    return blocks.join("\n\n");
  }

  // official-doc
  const blocks: string[] = [];
  if (input.docTitle?.trim()) blocks.push(input.docTitle.trim());
  if (input.docSalutation?.trim()) {
    const sal = input.docSalutation.trim().replace(/[：:]*$/u, "：");
    blocks.push(sal);
  }
  if (input.analysisSummary?.trim()) blocks.push(input.analysisSummary.trim());
  valid.forEach((g, idx) => {
    const num = ["一", "二", "三", "四", "五", "六", "七", "八"][idx] ?? String(idx + 1);
    blocks.push(`${num}是${formatLine(g)}。`);
  });
  if (input.docEnding?.trim()) blocks.push(input.docEnding.trim());
  return blocks.join("\n");
}
