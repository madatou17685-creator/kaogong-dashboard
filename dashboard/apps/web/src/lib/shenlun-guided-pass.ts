import {
  estimatePointCoverageClue,
  type PointCoverageContext,
} from "./shenlun-small-checks.ts";

export interface GuidedPassPointRef {
  label: string;
  anchorQuotes?: readonly string[];
}

export interface GuidedPassGateInput {
  kind: "small" | "essay";
  inputMedium: "keyboard" | "paper";
  draftText: string;
  effectiveSubmittedChars: number;
  minPassChars: number;
  isSmallOverRedLine: boolean;
  checkedCount: number;
  totalCheckItems: number;
  points?: readonly GuidedPassPointRef[];
  coverageContext?: PointCoverageContext;
  essayKeywords?: readonly string[];
}

export interface GuidedPassGateResult {
  canPass: boolean;
  meetsCharFloor: boolean;
  withinGridLimit: boolean;
  notRepetitiveSpam: boolean;
  repetitionRatio: number;
  meetsPointCoverage: boolean;
  matchedPointCount: number;
  distinctPointStemHits: number;
  meetsSelfCheck: boolean;
  requiredSelfCheckCount: number;
  blockingReasons: string[];
}

const MAX_ALLOWED_4GRAM_DUP_RATIO = 0.5;
const MIN_SELF_CHECK_RATIO = 0.6;

const GUIDED_STOP_BIGRAMS = new Set([
  "以及", "通过", "进行", "推动", "加强", "提高", "提升", "实现", "促进",
  "建设", "发展", "工作", "问题", "服务", "管理", "机制", "体系", "方面",
  "有效", "全面", "不断", "进一步", "相关", "主要", "形成", "建立", "完善",
  "政策", "措施", "落实", "创新", "水平", "效率", "质量", "治理", "能力",
  "保障", "优化", "强化", "深化", "加大", "力度", "重视", "开展", "推进",
  "注重", "积极", "大力", "高度", "切实", "充分", "良好", "规范", "健全",
  "做法", "要点", "材料", "给定", "资料", "产业", "政府", "部门", "社会",
]);

function normalizeAlphaNumHan(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, "");
}

/**
 * 计算中文/字母数字 4-gram 重复率（拦截复制粘贴循环水字绕过过关门禁）。
 * 正常申论答卷 4-gram 重复率通常 < 15%，循环粘贴 2–4 遍通常会超过 50%。
 */
export function computeText4GramRepetitionRatio(text: string): number {
  const clean = normalizeAlphaNumHan(text);
  if (clean.length < 16) return 0;
  const total = clean.length - 3;
  const seen = new Set<string>();
  for (let i = 0; i < total; i += 1) {
    seen.add(clean.slice(i, i + 4));
  }
  return Math.round((1 - seen.size / total) * 1000) / 1000;
}

function extractSubstantiveBigrams(text: string): string[] {
  const clean = normalizeAlphaNumHan(
    text
      .replace(/^[0-9一二三四五六七八九十]+[、.．：:]\s*/u, "")
      .replace(/^(?:格式|总括|背景|做法|成效|问题|原因|对策|意义|结论)[：:]\s*/u, ""),
  );
  const out = new Set<string>();
  for (let i = 0; i <= clean.length - 2; i += 1) {
    const g = clean.slice(i, i + 2);
    if (!GUIDED_STOP_BIGRAMS.has(g)) out.add(g);
  }
  return [...out];
}

function matchesEssayKeywordStem(cleanDraft: string, kw: string): boolean {
  const cleanKw = normalizeAlphaNumHan(kw);
  if (cleanKw.length < 2) return true;
  if (cleanDraft.includes(cleanKw)) return true;
  if (cleanKw.length >= 4) {
    for (let i = 0; i <= cleanKw.length - 3; i += 1) {
      if (cleanDraft.includes(cleanKw.slice(i, i + 3))) return true;
    }
  }
  return false;
}

/**
 * 申论课节例题带练「已过关」确定性守卫：
 * 1. 篇幅达标 + 小题不超红线；
 * 2. 电脑作答防重复水字（4-gram 重复率 ≤ 50%）；
 * 3. 小题电脑作答须命中至少 1 条核心采分点线索（或跨 ≥2 条要点命中实质词根），大作文须命中核心主题词（双主题不可漏一端）；
 * 4. 自查清单须勾选至少 60%（而非仅勾 1 项）。
 */
export function evaluateGuidedPassGate(
  input: GuidedPassGateInput,
): GuidedPassGateResult {
  const meetsCharFloor = input.effectiveSubmittedChars >= input.minPassChars;
  const withinGridLimit = !input.isSmallOverRedLine;

  const isKeyboard = input.inputMedium === "keyboard";
  const repetitionRatio =
    isKeyboard && input.draftText.trim().length >= 20
      ? computeText4GramRepetitionRatio(input.draftText)
      : 0;
  const notRepetitiveSpam =
    !isKeyboard || repetitionRatio <= MAX_ALLOWED_4GRAM_DUP_RATIO;

  let matchedPointCount = 0;
  let distinctPointStemHits = 0;
  let meetsPointCoverage = true;
  let missingEssayKeywords: string[] = [];

  if (
    input.kind === "small" &&
    isKeyboard &&
    input.points &&
    input.points.length > 0
  ) {
    const cleanDraft = normalizeAlphaNumHan(input.draftText);
    for (const pt of input.points) {
      const clue = estimatePointCoverageClue(
        input.draftText,
        pt.label,
        pt.anchorQuotes ?? [],
        input.coverageContext,
      );
      if (clue === "likely-covered" || clue === "likely-partial") {
        matchedPointCount += 1;
      }
      const grams = extractSubstantiveBigrams(pt.label);
      if (grams.filter((g) => cleanDraft.includes(g)).length >= 2) {
        distinctPointStemHits += 1;
      }
    }
    const minDistinct = Math.min(2, input.points.length);
    meetsPointCoverage =
      matchedPointCount >= 1 || distinctPointStemHits >= minDistinct;
  } else if (
    input.kind === "essay" &&
    isKeyboard &&
    input.essayKeywords &&
    input.essayKeywords.length > 0
  ) {
    const cleanEssayKws = [
      ...new Set(
        input.essayKeywords
          .map((k) => k.replace(/（.*?）|\(.*?\)/gu, "").trim())
          .flatMap((k) => k.split(/[/／]/u).map((x) => x.trim()))
          .filter((k) => k.length >= 2),
      ),
    ].slice(0, 4);

    if (cleanEssayKws.length > 0) {
      const cleanDraft = normalizeAlphaNumHan(input.draftText);
      const hitKws = cleanEssayKws.filter((kw) =>
        matchesEssayKeywordStem(cleanDraft, kw),
      );
      missingEssayKeywords = cleanEssayKws.filter(
        (kw) => !hitKws.includes(kw),
      );
      matchedPointCount = hitKws.length;
      distinctPointStemHits = hitKws.length;
      const requiredHits =
        cleanEssayKws.length <= 2
          ? cleanEssayKws.length
          : Math.min(2, cleanEssayKws.length);
      meetsPointCoverage = hitKws.length >= requiredHits;
    }
  }

  const requiredSelfCheckCount =
    input.totalCheckItems <= 0
      ? 0
      : Math.max(1, Math.ceil(input.totalCheckItems * MIN_SELF_CHECK_RATIO));
  const meetsSelfCheck =
    input.totalCheckItems <= 0 || input.checkedCount >= requiredSelfCheckCount;

  const blockingReasons: string[] = [];
  if (!meetsCharFloor) {
    blockingReasons.push(
      `篇幅尚差 ${Math.max(1, input.minPassChars - input.effectiveSubmittedChars)} 字`,
    );
  }
  if (!withinGridLimit) {
    blockingReasons.push("物理占格超出红线，请先压字");
  }
  if (!notRepetitiveSpam) {
    blockingReasons.push(
      `检测到高度重复文本（重复率 ${Math.round(repetitionRatio * 100)}%），请据实独立成稿`,
    );
  }
  if (!meetsPointCoverage) {
    blockingReasons.push(
      input.kind === "essay" && missingEssayKeywords.length > 0
        ? `作答未命中大作文核心主题词（缺失：「${missingEssayKeywords.join(" / ")}」），严防跑题或双主题漏一端`
        : "作答尚未命中本题核心材料采分点（请对照材料补写实质要点，不可用无关占位文过关）",
    );
  }
  if (!meetsSelfCheck) {
    blockingReasons.push(
      `逐点自查至少需核对勾选 ${requiredSelfCheckCount}/${input.totalCheckItems} 条（当前 ${input.checkedCount} 条）`,
    );
  }

  return {
    canPass:
      meetsCharFloor &&
      withinGridLimit &&
      notRepetitiveSpam &&
      meetsPointCoverage &&
      meetsSelfCheck,
    meetsCharFloor,
    withinGridLimit,
    notRepetitiveSpam,
    repetitionRatio,
    meetsPointCoverage,
    matchedPointCount,
    distinctPointStemHits,
    meetsSelfCheck,
    requiredSelfCheckCount,
    blockingReasons,
  };
}

export interface GuidedDraftPayloadState {
  text: string;
  checkedPoints: string[];
  /** 首答未达标后用户主动放弃盲测查看示范复盘的本地日期（YYYY-MM-DD） */
  blindAbandonedDate: string | null;
}

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function decodeGuidedDraftPayload(raw: string): GuidedDraftPayloadState {
  if (!raw) return { text: "", checkedPoints: [], blindAbandonedDate: null };
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as {
        v?: number;
        text?: unknown;
        checkedPoints?: unknown;
        blindAbandonedDate?: unknown;
      };
      if (parsed && parsed.v === 2 && typeof parsed.text === "string") {
        const pts = Array.isArray(parsed.checkedPoints)
          ? parsed.checkedPoints.filter((x): x is string => typeof x === "string")
          : [];
        const blindAbandonedDate =
          typeof parsed.blindAbandonedDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/u.test(parsed.blindAbandonedDate)
            ? parsed.blindAbandonedDate
            : null;
        return { text: parsed.text, checkedPoints: pts, blindAbandonedDate };
      }
    } catch {
      // fall back to raw plain string
    }
  }
  return { text: raw, checkedPoints: [], blindAbandonedDate: null };
}

export function encodeGuidedDraftPayload(
  text: string,
  checkedPoints: readonly string[],
  blindAbandonedDate: string | null = null,
): string {
  if (checkedPoints.length === 0 && !blindAbandonedDate) return text;
  return JSON.stringify({
    v: 2,
    text,
    checkedPoints,
    ...(blindAbandonedDate ? { blindAbandonedDate } : {}),
  });
}

export interface GuidedBlindGateDecision {
  /** 是否允许提交后直接解锁参考答案与三层复盘（未命中要点或水字时不解锁，提示回看材料补写） */
  canUnlockReference: boolean;
  /** 是否允许在当前状态下点亮「已过关」（放弃盲测当日需先完成本讲 Tab 3 任意 1 道独立真题或隔日再写） */
  canMarkMastered: boolean;
  /** 若被门禁拦截，返回原因说明 */
  reason: string | null;
}

/**
 * 带练防剧透与防虚假过关门禁（方案 A）：
 * 1. 首答未命中核心要点或疑似重复水字时，不解锁参考答案并提示回看材料补写；
 * 2. 若主动点「放弃盲测，直接看示范复盘」，则仅记为「已学方法（对照复盘）」，
 *    需完成本讲 Tab 3 任意 1 道独立真题或隔日独立重写才可标记已过关。
 */
export function evaluateGuidedBlindGate(input: {
  passGate: Pick<
    GuidedPassGateResult,
    "notRepetitiveSpam" | "meetsPointCoverage" | "repetitionRatio"
  >;
  blindAbandonedDate: string | null;
  practicedBankCount: number;
  todayDateKey?: string;
}): GuidedBlindGateDecision {
  const { passGate, blindAbandonedDate, practicedBankCount } = input;
  const todayKey = input.todayDateKey ?? getLocalDateKey();

  const canUnlockReference =
    passGate.notRepetitiveSpam && passGate.meetsPointCoverage;

  if (!blindAbandonedDate) {
    return {
      canUnlockReference,
      canMarkMastered: canUnlockReference,
      reason: canUnlockReference
        ? null
        : !passGate.notRepetitiveSpam
          ? `检测到高度重复文本（重复率 ${Math.round(passGate.repetitionRatio * 100)}%），参考答案暂未解锁，请回看材料独立作答`
          : "首答暂未命中本题核心要点/主题词，参考答案暂未解锁，请先回看左侧材料补写实质要点",
    };
  }

  const unlockedByBank = practicedBankCount >= 1;
  const unlockedByNextDay = blindAbandonedDate !== todayKey;
  const canMarkMastered = unlockedByBank || unlockedByNextDay;

  return {
    canUnlockReference: true,
    canMarkMastered,
    reason: canMarkMastered
      ? null
      : "你今日已主动放弃盲测查看示范复盘，本讲暂记为「已学方法（对照复盘）」；完成本讲「3 · 真题实战」任意 1 道独立真题，或隔日再独立重写后即可标为已过关。",
  };
}
