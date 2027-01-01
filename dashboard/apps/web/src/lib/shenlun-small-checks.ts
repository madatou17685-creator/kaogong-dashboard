import type { ShenlunMethodChecks } from "@kg/tutorial/shenlun-method-model";
import {
  detectCountermeasureOverreach,
  detectEssayCliches,
  detectHollowCountermeasures,
} from "./shenlun-cliche-rules.ts";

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
  "资金", "人才", "投入", "宣传", "引导", "政策", "措施", "落实", "创新",
  "水平", "效率", "质量", "治理", "能力", "保障", "优化", "强化", "深化",
  "加大", "力度", "重视", "组织", "领导", "监督", "氛围", "开展", "推进",
  "注重", "积极", "大力", "高度", "切实", "充分", "良好", "规范", "健全",
  "解决", "应对", "情况", "过程", "现象", "要求", "目标", "任务", "办法",
  "途径", "方式", "手段", "条件", "环境", "基础", "重点", "难点", "痛点",
  "短板", "不足", "建议", "对策", "效果", "成效", "作用", "意义", "价值",
  "影响", "制度", "企业", "政府", "部门", "社会", "群众", "市民", "人民",
  "地方", "全国", "国家", "持续", "长期", "共同",
]);

const SECTION_HEADING_PREFIX_RE =
  /^(?:[一二三四五六七八九十\d]+[、.．)）：:]|（[一二三四五六七八九十\d]+）|(?:存在问题|主要问题|问题梳理|对策建议|整改措施|工作建议|具体做法|主要做法|显著成效|问题|对策|建议|原因|意义|成效)[：:])/u;

const STANDALONE_DATE_LINE_RE =
  /^\s*(?:(?:\d{4}|20[×xX]{2}|[×xX]{2,4}|XXXX)年(?:\d{1,2}|[×xX]{1,2}|XX)月(?:(?:\d{1,2}|[×xX]{1,2}|XX)日)?|(?:\d{4}|[×xX]{4})[-/.]\d{1,2}(?:[-/.]\d{1,2})?)\s*$/u;

function detectSalutationLine(lines: readonly string[]): boolean {
  const head = lines.slice(0, 3);
  return head.some((raw, idx) => {
    const ln = raw.trim();
    if (!ln || SECTION_HEADING_PREFIX_RE.test(ln)) {
      return false;
    }
    if (
      idx <= 1 &&
      /^(?:尊敬的|亲爱的|各位|广大|全市|全县|全镇|全区|同志们|朋友们|市民朋友们|家长朋友们)[^。！？\n]{0,18}(?:领导|同志|同事|市民|朋友|朋友们|同学|读者|家长|群众|委员|代表|来宾|工友|女士|先生|同志们)[：:]/u.test(
        ln,
      )
    ) {
      return true;
    }
    if (ln.length > 26) {
      return false;
    }
    if (
      /^(?:尊敬的|亲爱的|各位|广大|全市|全县|全镇|全区|同志们|朋友们|市民朋友们|家长朋友们)/u.test(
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
  /^根据(?:给定)?(?:材料|资料)/u,
  /^.{0,24}(?:起到了|发挥了|呈现了|取得了|产生了|体现了).{0,12}(?:作用|成效|做法|特点|变化|效果)[：:，,]/u,
  /^.{0,18}如下[：:]/u,
] as const;

const BULLET_EMPTY_CAP_RE =
  /(?:^|\n)\s*(?:[一二三四五六七八九十\d]+[、.．)）]|（[一二三四五六七八九十\d]+）)\s*(?:关于.{4,26}(?:方面|工作|领域|情况)|在.{4,26}(?:方面|工作上))[：:]/u;

/** 2–6 字空洞无实质对象总括小帽（如「一、加强建设。」「二、推进发展。」「1. 制度方面：」），不误伤带具体领域名词的动宾前置词 */
const SHORT_VACUOUS_BULLET_CAP_RE =
  /(?:^|\n)\s*(?:[一二三四五六七八九十\d]+[、.．)）]|（[一二三四五六七八九十\d]+）)\s*(?:(?:加强|推进|推动|促进|优化|深化|提升|完善|强化)(?:建设|发展|管理|治理|服务|工作|落实|创新|保障)|(?:制度|政策|管理|机制|服务|思想|宣传|工作|发展|建设)方面)(?:[：:。；]|\s|$)/u;

const SUMMARY_EFFECT_DRIFT_RE =
  /取得了.{0,20}(?:辉煌成效|显著成效|丰硕成果|明显成效|新突破|新跨越)|连续.{0,6}年.{0,10}(?:居|位居|排名|第一|前列)|(?:开创|展现).{0,12}(?:新格局|新局面|新篇章)|作出更大贡献/u;

const JOURNALIST_VOICE_RE =
  /据记者(?:了解|调查|采访|统计|悉)|记者[^。！？\n]{0,14}(?:采访|了解到|走访|发现|获悉|看到|得知)|向记者(?:介绍|表示|透露|反映|说)|受访(?:专家|者|群众|人士|代表|人员)(?:表示|认为|指出|称|介绍)|据悉|据报道|采访得知|本报记者/u;

const GONGWEN_FIRST_PERSON_ROLE_PROMPT_RE =
  /(?:假如|假设|如果)你是|以[^。！？\n]{0,14}(?:身份|名义)|代表[^。！？\n]{0,12}(?:撰写|起草|发言|汇报|致辞)/u;

const GONGWEN_DETACHED_THIRD_PERSON_RE =
  /该(?:局|部门|单位|委|办|厅|镇|县|市|区|社区|村|中心|机构)(?:应当|应该|要|需|开展|采取|已)?|政府应当|相关部门应当|广大群众对此表示满意|当地群众对此表示满意/gu;

const GONGWEN_FIRST_PERSON_VOICE_RE =
  /我(?:局|部|办|委|厅|镇|县|市|区|省|社区|村|单位|校|院|们)|本(?:局|部门|单位|人|镇|县|市|区|社区|村)/u;

export interface CountermeasureLineInspection {
  status: "empty" | "overreach" | "hollow" | "short" | "ok";
  message: string;
  matched?: string;
}

/**
 * 单条对策即时排雷（供第 05 讲「问题↔对策连连看核销板」实时检测越权与空话套词）
 */
export function inspectCountermeasureLine(
  rawText: string,
): CountermeasureLineInspection {
  const text = rawText.trim();
  if (!text) {
    return { status: "empty", message: "待填写对应实策（主体+具体抓手）" };
  }
  const overreach = detectCountermeasureOverreach(text);
  if (overreach) {
    return {
      status: "overreach",
      matched: overreach,
      message: `疑似越权（${overreach}）：请改写为本级可执行抓手`,
    };
  }
  const compact = text.replace(/\s+/gu, "");
  const hollowHits = detectHollowCountermeasures(compact);
  const hollow = hollowHits[0];
  if (hollow && compact.length < 22) {
    return {
      status: "hollow",
      matched: hollow,
      message: `空洞套话（${hollow}）：请补充具体动作、平台或对象`,
    };
  }
  if (compact.length < 8) {
    return {
      status: "short",
      message: "偏短，建议补齐「动作 + 对象/抓手」",
    };
  }
  return {
    status: "ok",
    message: hollow
      ? `已展开抓手（建议把「${hollow}」进一步换为实词）`
      : "实策具象 · 可核销",
  };
}

/**
 * 检测考生作答与给定资料的连续照抄度（纯确定性滑动窗口，仅抓连续 ≥ minSpan 字整句照抄）。
 */
export function measureMaterialVerbatimCopy(
  answerText: string,
  materialCorpus: string,
  minSpan = 28,
): { copiedChars: number; totalChars: number; copyRatio: number; maxRunLen: number } {
  const cleanAns = answerText
    .normalize("NFKC")
    .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
  const cleanCorpus = materialCorpus
    .normalize("NFKC")
    .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");

  if (cleanAns.length < minSpan || cleanCorpus.length < minSpan) {
    return {
      copiedChars: 0,
      totalChars: cleanAns.length,
      copyRatio: 0,
      maxRunLen: 0,
    };
  }

  let copiedChars = 0;
  let maxRunLen = 0;
  let i = 0;
  while (i <= cleanAns.length - minSpan) {
    const seed = cleanAns.slice(i, i + minSpan);
    if (cleanCorpus.includes(seed)) {
      let len = minSpan;
      while (
        i + len < cleanAns.length &&
        cleanCorpus.includes(cleanAns.slice(i, i + len + 1))
      ) {
        len += 1;
      }
      copiedChars += len;
      if (len > maxRunLen) maxRunLen = len;
      i += len;
    } else {
      i += 1;
    }
  }

  return {
    copiedChars,
    totalChars: cleanAns.length,
    copyRatio: cleanAns.length > 0 ? copiedChars / cleanAns.length : 0,
    maxRunLen,
  };
}

const EXPLICIT_COUNTERMEASURE_HEADER_RE =
  /(?:^|\n)\s*(?:[二三四234][、.．)）]\s*)?(?:对策建议|具体对策|整改措施|改进措施|工作建议|对策|建议)(?:如下)?[：:\s\n]/u;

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

export interface PointCoverageContext {
  questionType?: string;
  prompt?: string;
}

function evaluateCountermeasureSectionOnly(
  answerText: string,
  targets: readonly string[],
  pointLabel: string,
  ctx?: PointCoverageContext,
): { problemOnly: boolean } {
  const isCompositeCountermeasure =
    ctx?.questionType === "提出对策" ||
    Boolean(
      ctx?.prompt &&
        /梳理.{0,12}问题|存在问题|发现的问题/u.test(ctx.prompt) &&
        /对策|建议/u.test(ctx.prompt),
    );
  if (!isCompositeCountermeasure) return { problemOnly: false };
  // 纯问题采分点不强制要求在对策段复述
  if (/^(?:[0-9一二三四五六七八九十]+[、.．：:]\s*)?问题[：:]/u.test(pointLabel.trim())) {
    return { problemOnly: false };
  }
  const cmHeaderMatch = EXPLICIT_COUNTERMEASURE_HEADER_RE.exec(answerText.trim());
  if (!cmHeaderMatch || cmHeaderMatch.index < Math.floor(answerText.trim().length * 0.12)) {
    return { problemOnly: false };
  }
  const cleanCm = normalizeText(answerText.trim().slice(cmHeaderMatch.index));
  if (cleanCm.length < 4) return { problemOnly: true };

  for (const target of targets) {
    const cleanTarget = normalizeText(target).replace(
      /[^\p{Script=Han}a-zA-Z0-9]/gu,
      "",
    );
    const allGrams = [...new Set(extractBigrams(target))];
    const informative = allGrams.filter((g) => !POINT_STOP_BIGRAMS.has(g));
    if (informative.length === 0) {
      if (cleanTarget.length >= 4 && cleanCm.includes(cleanTarget)) {
        return { problemOnly: false };
      }
      continue;
    }
    const cmHits = informative.filter((g) => cleanCm.includes(g)).length;
    const minNeeded = Math.min(2, informative.length);
    if (cmHits >= minNeeded) {
      return { problemOnly: false };
    }
  }
  return { problemOnly: true };
}

/**
 * 复盘阶段纯本地关键词覆盖线索（去停用词二字片段匹配），绝不替代人工自评，不计分。
 */
export function estimatePointCoverageClue(
  answerText: string,
  pointLabel: string,
  anchorQuotes: readonly string[] = [],
  ctx?: PointCoverageContext,
): SmallPointClue {
  const cleanAns = normalizeText(answerText);
  if (cleanAns.length < 4) return "unknown";

  // 格式采分点（如「格式：标题/称谓/落款」）不能靠正文词汇重合推断覆盖，一律交由人工与格式体检核对
  if (/^格式[：:]/u.test(pointLabel.trim())) {
    return "unknown";
  }

  const stripPrefix = (t: string) =>
    t
      .replace(/^[0-9一二三四五六七八九十]+[、.．：:]\s*/u, "")
      .replace(/^(?:格式|总括|背景|做法|成效|问题|原因|对策|意义|结论)[：:]\s*/u, "")
      .trim();

  const labelTarget = stripPrefix(pointLabel);
  // 过滤长度过短的碎锚点（如 4 字「共同联办。」），避免误触发整条采分点疑似命中
  const validAnchors = anchorQuotes
    .map(stripPrefix)
    .filter((t) => normalizeText(t).replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "").length >= 5);

  const targets = [labelTarget, ...validAnchors].filter((t) => t.length >= 2);
  if (targets.length === 0) return "unknown";

  let bestScore = 0;
  let bestHits = 0;
  let exactSubstantiveHit = false;

  for (const target of targets) {
    const cleanTarget = normalizeText(target).replace(
      /[^\p{Script=Han}a-zA-Z0-9]/gu,
      "",
    );
    const allGrams = [...new Set(extractBigrams(target))];
    if (allGrams.length === 0) continue;
    const informative = allGrams.filter((g) => !POINT_STOP_BIGRAMS.has(g));
    if (informative.length === 0) {
      if (cleanTarget.length >= 4 && cleanAns.includes(cleanTarget)) {
        exactSubstantiveHit = true;
      }
      continue;
    }
    const hits = informative.filter((g) => cleanAns.includes(g)).length;
    const ratio = hits / informative.length;
    if (
      ratio > bestScore ||
      (ratio === bestScore && hits > bestHits)
    ) {
      bestScore = ratio;
      bestHits = hits;
    }
  }

  let clue: SmallPointClue = "likely-missed";
  if (
    exactSubstantiveHit ||
    (bestHits >= 2 && bestScore >= 0.55) ||
    (bestHits >= 4 && bestScore >= 0.45)
  ) {
    clue = "likely-covered";
  } else if (bestHits >= 2 && bestScore >= 0.32) {
    clue = "likely-partial";
  }

  if (clue === "likely-covered") {
    const { problemOnly } = evaluateCountermeasureSectionOnly(
      answerText,
      targets,
      pointLabel,
      ctx,
    );
    if (problemOnly) {
      return "likely-partial";
    }
  }

  return clue;
}

export interface PointMatchHighlightSpan {
  start: number;
  end: number;
  pointId: string;
}

export interface PointMatchDetail {
  clue: SmallPointClue;
  clueNote?: string;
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
  ctx?: PointCoverageContext,
): PointMatchDetail {
  const clue = estimatePointCoverageClue(answerText, pointLabel, anchorQuotes, ctx);
  if (
    clue === "likely-missed" ||
    clue === "unknown" ||
    answerText.trim().length < 4 ||
    /^格式[：:]/u.test(pointLabel.trim())
  ) {
    return { clue, matchedTerms: [], spans: [] };
  }

  const stripPrefix = (t: string) =>
    t
      .replace(/^[0-9一二三四五六七八九十]+[、.．：:]\s*/u, "")
      .replace(/^(?:格式|总括|背景|做法|成效|问题|原因|对策|意义|结论)[：:]\s*/u, "")
      .trim();

  const targets = [
    stripPrefix(pointLabel),
    ...anchorQuotes
      .map(stripPrefix)
      .filter(
        (t) =>
          normalizeText(t).replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "").length >= 5,
      ),
  ].filter((t) => t.length >= 2);

  const { problemOnly } = evaluateCountermeasureSectionOnly(
    answerText,
    targets,
    pointLabel,
    ctx,
  );
  const clueNote =
    clue === "likely-partial" && problemOnly ? "仅问题段提及" : undefined;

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
    clueNote,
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
  materialCorpus?: string | null;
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
    materialCorpus,
  } = input;

  const trimmed = answerText.trim();
  const netChars = trimmed.replace(/\s+/gu, "").length;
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

  // 1. 占格字数检查（明确区分「净字超限」与「换行缩进吃格」）
  if (effectiveMax && effectiveMax > 0) {
    const ratio = gridCells / effectiveMax;
    if (gridCells > effectiveMax) {
      const overheadCells = Math.max(0, gridCells - netChars);
      const isLayoutInduced = netChars <= effectiveMax && overheadCells > 0;
      items.push({
        id: "word-limit-over",
        category: "word-limit",
        level: "warn",
        label: isLayoutInduced
          ? `换行吃格超红线 +${gridCells - effectiveMax} 格`
          : `纸面超红线 +${gridCells - effectiveMax} 格`,
        detail: isLayoutInduced
          ? `净字未超限（净字 ${netChars} ≤ ${effectiveMax}），但因多次分段换行与首行缩进额外吃掉 ${overheadCells} 个空尾格（共占 ${gridCells} 格）。建议合并碎段、去掉多余空行即可轻松回红线内！`
          : resolvedLimit.isApprox
            ? `净字已超上限（净字 ${netChars} 字，换行/缩进另占 ${overheadCells} 格，共占 ${gridCells} 格；本题要求「${resolvedLimit.label}」，建议控在 ${resolvedLimit.min ?? ""}–${effectiveMax} 格内），请优先砍空话或删过程细节。`
            : `净字已超上限（净字 ${netChars} > ${effectiveMax}，换行/缩进另占 ${overheadCells} 格，共占 ${gridCells}/${effectiveMax} 格），超格后部分阅卷可能截断不计分，请优先砍空话或删过程细节。`,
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

  // 4. 公文格式清单检测（支持双向检测：缺必写项报漏 + 分项禁写称谓/落款错档报冗余 + 记者第三人称口吻拦截）
  if (questionType === "公文写作" && !isShortReview) {
    const nonEmptyLines = trimmed
      .split(/\n+/u)
      .map((ln) => ln.trim())
      .filter((ln) => ln.length > 0);
    const firstLine = nonEmptyLines[0] ?? "";
    const isPartialContent =
      /主要内容|两部分(?:的)?(?:主要)?内容/u.test(fullPrompt);
    const isIdeaOrOutlineNoFormat =
      /谈谈.{0,12}思路|列出.{0,12}思路|主要思路|不必(?:考虑|拘泥|写)(?:行文)?格式|不要求格式|无需格式/u.test(
        fullPrompt,
      );
    const formReq = checks?.formRequirement ?? "";
    const hasExplicitChecklist = Boolean(
      checks?.formatChecklist && checks.formatChecklist.length > 0,
    );
    const checklistAllowsSalutation = Boolean(
      checks?.formatChecklist?.some((item) => /称谓|主送/u.test(item.label)),
    );
    const checklistAllowsClosing = Boolean(
      checks?.formatChecklist?.some((item) => /落款|日期/u.test(item.label)),
    );
    const formForbidsBoth = /免头尾|免完整.{0,4}头尾|无头尾/u.test(formReq);
    const formForbidsSalutation =
      formForbidsBoth || /无称谓|免称谓|不写称谓/u.test(formReq);
    const formForbidsClosing =
      formForbidsBoth || /无落款|免落款|不写落款/u.test(formReq);
    const genericItems = hasExplicitChecklist
      ? []
      : inferGenericGongwenItems(prompt, requirements, false);
    const genericAllowsSalutation = genericItems.some((g) =>
      /称谓|主送/u.test(g.label),
    );
    const genericAllowsClosing = genericItems.some((g) =>
      /落款|日期/u.test(g.label),
    );

    const forbidsSalutation =
      isPartialContent ||
      formForbidsSalutation ||
      (hasExplicitChecklist
        ? !checklistAllowsSalutation
        : isIdeaOrOutlineNoFormat ||
          (genericItems.length > 0 && !genericAllowsSalutation));
    const forbidsClosing =
      isPartialContent ||
      formForbidsClosing ||
      (hasExplicitChecklist
        ? !checklistAllowsClosing
        : isIdeaOrOutlineNoFormat ||
          (genericItems.length > 0 && !genericAllowsClosing));
    const forbidsOverhead = forbidsSalutation && forbidsClosing;

    const hasSalutation = detectSalutationLine(nonEmptyLines);
    const hasDate = detectClosingDateLine(nonEmptyLines);
    const hasSignature = detectClosingSignatureLine(nonEmptyLines);

    const extraParts = [
      forbidsSalutation && hasSalutation ? "称谓" : "",
      forbidsClosing && hasSignature ? "落款单位/敬语" : "",
      forbidsClosing && hasDate ? "落款日期" : "",
    ].filter(Boolean);

    if (extraParts.length > 0) {
      items.push({
        id: "gongwen-partial-overhead",
        category: "format",
        level: "warn",
        label: isPartialContent
          ? "局部公文建议删头尾"
          : `公文错档：本题免写${extraParts.join("/")}，建议删除`,
        detail: isPartialContent
          ? "题干仅要求写「主要内容」，建议删去称谓或落款日期，把有限字格全留给实质要点。"
          : `检出多余「${extraParts.join("、")}」。请按公文 5 档格式对号入座（如公众号/简报/简讯仅留标题、工作方案/启事免称谓、现场发言免落款日期），删去错档头尾可多留 2–3 行写采分实词。`,
      });
    }

    // 记者第三人称口吻检测（仅真正要求撰写新闻简讯/消息稿/通讯或记者角色时豁免，避免题干提及“材料是相关报道”误豁免）
    const isNewsRole =
      /(?:写|拟写|撰写|起草|编发|配发)(?:一[则篇份])?[^。！？\n]{0,14}(?:简讯|新闻报道|通讯|消息稿)/u.test(
        fullPrompt,
      ) ||
      /(?:以|作为)[^。！？\n]{0,10}记者[^。！？\n]{0,8}(?:身份|名义)/u.test(
        fullPrompt,
      );
    if (!isNewsRole) {
      const journalistHit = trimmed.match(JOURNALIST_VOICE_RE);
      if (journalistHit) {
        items.push({
          id: "gongwen-journalist-voice",
          category: "format",
          level: "warn",
          label: "疑含记者第三人称口吻",
          detail: `检出「${journalistHit[0]}」。本题须代入题干指定身份（如主办方、宣传部门、发言人或工作组）以第一人称或本单位口吻行文，切忌以旁观记者视角转述材料。`,
        });
      }

      // 公文主体抽离检测（题干指派了具体部门/工作人员身份，却通篇写「该局应当…」「广大群众对此表示满意」且无第一人称）
      if (
        GONGWEN_FIRST_PERSON_ROLE_PROMPT_RE.test(fullPrompt) &&
        netChars >= 40
      ) {
        const detachedHits = [...trimmed.matchAll(GONGWEN_DETACHED_THIRD_PERSON_RE)].map(
          (m) => m[0],
        );
        const hasFirstPerson = GONGWEN_FIRST_PERSON_VOICE_RE.test(trimmed);
        if (detachedHits.length >= 2 || (detachedHits.length >= 1 && !hasFirstPerson)) {
          items.push({
            id: "gongwen-detached-voice",
            category: "format",
            level: "warn",
            label: "公文疑似第三人称主体抽离",
            detail: `题干明确了你的单位/工作人员身份，但正文出现「${[...new Set(detachedHits)].slice(0, 3).join("」「")}」等旁观抽离表达。建议代入角色改用「我局/本单位/我们」第一人称口吻。`,
          });
        }
      }
    }

    const looksLikeStandaloneTitle =
      nonEmptyLines.length >= 2 &&
      firstLine.length >= 3 &&
      firstLine.length <= 36 &&
      !/[。；：:]$/u.test(firstLine) &&
      !SECTION_HEADING_PREFIX_RE.test(firstLine) &&
      !detectSalutationLine([firstLine]);

    if (checks?.formatChecklist && checks.formatChecklist.length > 0) {
      const missingRequired: string[] = [];
      const hitRequired: string[] = [];
      const hitLabels: string[] = [];
      const requiredItems = checks.formatChecklist.filter((i) => i.required);
      for (const item of checks.formatChecklist) {
        const isTitleItem = /标题/u.test(item.label);
        const keywordHit = isTitleItem
          ? looksLikeStandaloneTitle &&
            item.keywords.some((kw) => firstLine.includes(kw))
          : item.keywords.some((kw) => trimmed.includes(kw));
        const titleHeuristic =
          isTitleItem &&
          looksLikeStandaloneTitle &&
          !/给定标题/u.test(item.label);
        const salutationHeuristic = /称谓|主送/u.test(item.label) && hasSalutation;
        const closingHeuristic =
          /落款|日期/u.test(item.label) && (hasDate || hasSignature);
        if (keywordHit || titleHeuristic || salutationHeuristic || closingHeuristic) {
          hitLabels.push(item.label);
          if (item.required) hitRequired.push(item.label);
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
          detail: `当前已检出「${hitLabels.join("、") || "正文"}」；请对照核实必写项「${missingRequired.join("、")}」是否完整（仅关键词线索）。`,
        });
      } else if (
        hitLabels.length > 0 &&
        !items.some(
          (i) =>
            i.id === "gongwen-partial-overhead" ||
            i.id === "gongwen-journalist-voice",
        )
      ) {
        const denom =
          requiredItems.length > 0
            ? requiredItems.length
            : checks.formatChecklist.length;
        const numer =
          requiredItems.length > 0 ? hitRequired.length : hitLabels.length;
        items.push({
          id: "gongwen-checklist-ok",
          category: "format",
          level: "ok",
          label:
            requiredItems.length > 0
              ? `公文必写项齐备 (${numer}/${denom})`
              : `公文要素检出 (${numer}/${denom})`,
          detail: `已检测到：${hitLabels.join("、")}。`,
        });
      }
    } else if (!forbidsOverhead) {
      const warns: string[] = [];
      if (
        genericItems.some((g) => g.label.includes("标题")) &&
        !looksLikeStandaloneTitle
      ) {
        warns.push("首行疑似缺独立标题");
      }
      if (genericAllowsSalutation && !hasSalutation) {
        warns.push("未检出顶格称谓（如「各位……：」）");
      }
      if (genericAllowsClosing && (!hasDate || !hasSignature)) {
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

  // 4.5 提出对策 / 「问题 + 对策建议」双要素均衡、反空洞套话与反越权检测
  const isCountermeasureTask =
    questionType === "提出对策" ||
    (questionType === "公文写作" &&
      /对策|建议|措施|思路/u.test(fullPrompt));
  const asksProblemAndCountermeasure =
    (questionType === "提出对策" || questionType === "公文写作") &&
    /梳理.{0,12}问题|存在问题|发现的问题/u.test(fullPrompt) &&
    /对策|建议/u.test(fullPrompt);

  let hasCountermeasureDefect = false;
  if (isCountermeasureTask && trimmed.length >= 30) {
    const hitHollow = detectHollowCountermeasures(trimmed);
    if (hitHollow.length >= 2) {
      hasCountermeasureDefect = true;
      items.push({
        id: "countermeasure-hollow",
        category: "density",
        level: "warn",
        label: `对策空洞套话偏多（${hitHollow.length} 处）`,
        detail: `检出泛化口号：「${hitHollow.slice(0, 4).join("」「")}」。高分对策须落到「具体主体 + 动作抓手 + 对应痛点」，删掉万金油口号。`,
      });
    }
    const overreachHit = detectCountermeasureOverreach(trimmed);
    if (overreachHit) {
      hasCountermeasureDefect = true;
      items.push({
        id: "countermeasure-overreach",
        category: "structure",
        level: "warn",
        label: "疑似越权或超纲对策",
        detail: `检出「${overreachHit}」。申论提对策严守「主体权限与可行性」红线（基层/地方单位不可修国家法律、越权免征国税、跨级撤职或没收财产）。`,
      });
    }
  }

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
    } else {
      // 计算「问题 vs 对策」篇幅占比（严守问题≤1/3、对策≥2/3的 1:2 铁律）
      let problemChars = 0;
      let countermeasureChars = 0;
      const cmHeaderMatch = EXPLICIT_COUNTERMEASURE_HEADER_RE.exec(trimmed);
      if (cmHeaderMatch && cmHeaderMatch.index >= Math.floor(trimmed.length * 0.12)) {
        problemChars = trimmed.slice(0, cmHeaderMatch.index).replace(/\s+/gu, "").length;
        countermeasureChars = trimmed.slice(cmHeaderMatch.index).replace(/\s+/gu, "").length;
      } else {
        const parts = trimmed.split(/[。！？；\n]+/u).filter((s) => s.trim().length > 0);
        for (const s of parts) {
          const len = s.replace(/\s+/gu, "").length;
          const isCm = /对策|建议|加强|完善|建立|健全|推进|优化|简化|放宽|引导|培育|设立|制定|开展|强化/u.test(s);
          const isProb = /问题|不足|短板|缺失|缺乏|薄弱|滞后|脱节|困难|矛盾|偏低|严重|繁琐|受限/u.test(s);
          if (isProb && !isCm) problemChars += len;
          else if (isCm && !isProb) countermeasureChars += len;
        }
      }
      const totalClassified = problemChars + countermeasureChars;
      const problemRatio = totalClassified > 0 ? problemChars / totalClassified : 0;

      if (totalClassified >= 60 && problemRatio > 0.45) {
        hasCountermeasureDefect = true;
        items.push({
          id: "problem-countermeasure-ratio",
          category: "structure",
          level: "warn",
          label: `问题偏长・对策偏薄（约 ${Math.round(problemRatio * 100)}%:${Math.round((1 - problemRatio) * 100)}%）`,
          detail:
            "「问题+对策」题分值大头在对策，建议严守「问题 1/3、对策 2/3」配比：问题用短词高度概括，省出字格写实具体对策。",
        });
      } else if (trimmed.length >= 80 && !hasCountermeasureDefect) {
        items.push({
          id: "problem-countermeasure-ok",
          category: "structure",
          level: "ok",
          label: "问题+对策配比均衡",
          detail: "已检出问题表述与针对性动宾对策词且未触发空话/越权红线，交卷前再核对是否一一对应。",
        });
      }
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
    const bulletCapMatch = BULLET_EMPTY_CAP_RE.exec(trimmed);
    const vacuousCapMatch = SHORT_VACUOUS_BULLET_CAP_RE.exec(trimmed);
    if (capHit || bulletCapMatch || vacuousCapMatch) {
      const snippet = bulletCapMatch
        ? bulletCapMatch[0].trim().slice(0, 22)
        : vacuousCapMatch
          ? vacuousCapMatch[0].trim().slice(0, 22)
          : firstPart.slice(0, 20);
      items.push({
        id: "summary-cap-warn",
        category: "structure",
        level: "warn",
        label: bulletCapMatch
          ? "疑含逐条长空帽"
          : vacuousCapMatch
            ? "疑含空泛小帽"
            : "疑含空总括帽",
        detail: bulletCapMatch
          ? `检出虚空长小标题「${snippet}…」，建议砍为 4–8 字动宾前置词（如「建强人才梯队：」），把格子全留给采分实词。`
          : vacuousCapMatch
            ? `检出无实质对象的空泛总括小帽「${snippet}」，建议换为带具体领域对象的 4–8 字前置词（如「盘活闲置农房：」），避免把核心概括词写成万金油。`
            : `首句「${snippet}…」疑似引入套话，归纳概括建议直接进第 1 条实分要点，省出 15–25 字。`,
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

  // 5.5 归纳概括「问做法/举措防成效串台」提示
  const asksMeasuresOnly =
    questionType === "归纳概括" &&
    /(?:主要)?(?:做法|举措|措施|经验)/u.test(prompt) &&
    !/(?:成效|效果|成绩|作用|意义|变化|影响)/u.test(prompt);
  if (asksMeasuresOnly) {
    const driftHit = trimmed.match(SUMMARY_EFFECT_DRIFT_RE);
    if (driftHit) {
      items.push({
        id: "summary-element-drift",
        category: "structure",
        level: "warn",
        label: "疑含成效串台（本题问做法/举措）",
        detail: `检出成效/结果类表述「${driftHit[0]}」。题干限定概括「做法/举措」，结果夸赞与排名成就不计做法分，建议删除并换回具体动作抓手。`,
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

  // 7.5 原文连续照抄度预警（连续 ≥28 字整句照抄且总照抄占比 > 45%）
  if (materialCorpus && materialCorpus.length >= 60 && netChars >= 60) {
    const copy = measureMaterialVerbatimCopy(trimmed, materialCorpus, 28);
    if (copy.maxRunLen >= 28 && copy.copyRatio > 0.45) {
      items.push({
        id: "material-copy-heavy",
        category: "density",
        level: "warn",
        label: `疑似大段照抄原文（${Math.round(copy.copyRatio * 100)}%）`,
        detail: `检出与给定资料连续完全重合片段（最长连续 ${copy.maxRunLen} 字，整段照抄占比约 ${Math.round(copy.copyRatio * 100)}%）。建议删除举例细节与过程铺垫，压缩为高密度动宾短语。`,
      });
    }
  }

  return items;
}

export type EssayCheckScope =
  | "full"
  | "thesis"
  | "subpoints"
  | "opening"
  | "argument"
  | "ending"
  | "revision";

/**
 * 大作文写中确定性实时体检（分省字数带、分段均衡、标题/主题词回扣、反套壳检查；
 * 支持带练定向微写 scope，避免定向写开头/主体段时误弹「距达标线还差 730 格」）。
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
  scope?: EssayCheckScope;
  minPassChars?: number | null;
}): SmallCheckItem[] {
  const {
    answerText,
    gridCells,
    province,
    paperId,
    keywords,
    scope = "full",
    minPassChars = null,
  } = input;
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
  const charCount = trimmed.replace(/\s+/gu, "").length;
  // 若带练微写已续写至全篇 70% 以上，自动切换为全篇口径体检
  const isMicroWrite =
    scope !== "full" && gridCells < Math.round(minBand * 0.7);

  if (isMicroWrite) {
    const floor = minPassChars ?? 120;
    if (charCount >= floor) {
      items.push({
        id: "essay-micro-ok",
        category: "word-limit",
        level: "ok",
        label: `本讲微写篇幅达标（${charCount} 字 / ${gridCells} 格）`,
        detail: `已满足本讲核心模块要求（≥${floor} 字）；如需挑战整篇大作文，可继续在同一张格纸续写至 ${minBand}–${maxBand} 格。`,
      });
    } else if (charCount > 0) {
      items.push({
        id: "essay-micro-short",
        category: "word-limit",
        level: "info",
        label: `距本讲微写门槛还差 ${floor - charCount} 字`,
        detail: `本讲微写目标 ≥${floor} 字（当前 ${charCount} 字），完成后即可解锁自查过关，也可自由续写全篇。`,
      });
    }
  } else if (gridCells > maxBand) {
    items.push({
      id: "essay-word-over",
      category: "word-limit",
      level: "warn",
      label: `超推荐上限 +${gridCells - maxBand} 格`,
      detail: `当前占 ${gridCells} 格（建议 ${minBand}–${maxBand} 格），注意控制结尾篇幅以免超纸张格线。`,
    });
  } else if (gridCells >= minBand) {
    items.push({
      id: "essay-word-ok",
      category: "word-limit",
      level: "ok",
      label: `篇幅达标（${gridCells}/${minBand}–${maxBand} 格）`,
      detail: "已进入大作文一类文稳妥字数带。",
    });
  } else if (trimmed.length > 0 && gridCells >= 200) {
    items.push({
      id: "essay-word-short",
      category: "word-limit",
      level: "info",
      label: `距达标线还差 ${minBand - gridCells} 格`,
      detail: `整篇大作文推荐写足 ${minBand}–${maxBand} 格，主体段可补充「案例 + 机理回扣」。`,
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
  const needsTitle =
    !isMicroWrite ||
    scope === "thesis" ||
    scope === "subpoints" ||
    scope === "opening";
  if (needsTitle && !hasTitle && lines.length >= 2) {
    items.push({
      id: "essay-title-warn",
      category: "format",
      level: "warn",
      label: "首行疑似缺独立标题",
      detail: "大作文应单列首行标题（无标题硬扣 2 分）；建议紧扣题干核心词拟出克制政论标题。",
    });
  }

  const bodyParas = hasTitle ? lines.slice(1) : lines;
  if (isMicroWrite && scope === "opening" && bodyParas.length >= 1) {
    const openingChars = (bodyParas[0] ?? "").replace(/\s+/gu, "").length;
    if (openingChars > 220) {
      items.push({
        id: "essay-opening-long",
        category: "structure",
        level: "warn",
        label: `开头偏长（${openingChars} 字）`,
        detail: "开头建议控在 5–7 行（120–200 字），迅速破题并亮出总论点。",
      });
    } else if (openingChars >= 120) {
      items.push({
        id: "essay-opening-ok",
        category: "structure",
        level: "ok",
        label: `开头控在 5–7 行（${openingChars} 字）`,
        detail: "篇幅干脆利落，核对末句是否与标题同向咬合。",
      });
    }
  } else if (
    !isMicroWrite &&
    (trimmed.length >= 300 || gridCells >= 300) &&
    bodyParas.length < 4
  ) {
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

  const hitCliches = detectEssayCliches(trimmed);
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
