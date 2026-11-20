/**
 * 审题对照（M64 修正）
 *
 * M63 的审题反馈把 2025 Q1 的对象/范围/字数写死在组件里，
 * 换成其他题（2023 Q2、2025 Q3、2026 Q1）仍会拿“文化创意与旅游融合”
 * 和“资料 1–4”去对照。这里改成从模型 `audit.expected` + 题库单题元数据
 * 推导，保证每道题只对照自己的约束，不产生跨题误导。
 */

export type ShenlunAuditFieldKey =
  | "questionType"
  | "object"
  | "scope"
  | "form"
  | "score"
  | "wordLimit";

export interface ShenlunAuditExpected {
  questionType: string;
  object: string;
  scopeMaterialIds: readonly string[];
  answerForm: "one-paragraph" | "bullets" | "official-doc" | "free";
}

export interface ShenlunAuditQuestionMeta {
  maxScore: number | null;
  wordLimitLabel: string | null;
}

export interface ShenlunAuditFieldResult {
  status: "match" | "close" | "off" | "empty";
  note: string;
}

const CJK_DIGITS: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function normalizeText(value: string): string {
  return value
    .replace(/\s+/gu, "")
    .replace(/[“”"'‘’（）()、，。；;：:·—–\-]/gu, "");
}

function bigrams(value: string): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < value.length - 1; index += 1) {
    chunks.push(value.slice(index, index + 2));
  }
  return chunks;
}

function overlapRatio(value: string, expected: string): number {
  const normalizedValue = normalizeText(value);
  const normalizedExpected = normalizeText(expected);
  if (normalizedValue.length === 0 || normalizedExpected.length === 0) return 0;
  if (
    normalizedValue.includes(normalizedExpected) ||
    normalizedExpected.includes(normalizedValue)
  ) {
    return 1;
  }
  const chunks = bigrams(normalizedExpected);
  if (chunks.length === 0) return 0;
  const matched = chunks.filter((chunk) =>
    normalizedValue.includes(chunk),
  ).length;
  return matched / chunks.length;
}

/** 从「资料 1–4」「材料 5」「1、2、3」里提取材料序号；支持 1-4 / 一至四。 */
export function parseShenlunMaterialOrdinals(value: string): Set<number> {
  const normalized = value
    .replace(/[０-９]/gu, (digit) =>
      String(digit.charCodeAt(0) - 0xfee0),
    )
    .replace(/[一二三四五六七八九十]/gu, (digit) =>
      CJK_DIGITS[digit] === undefined ? digit : String(CJK_DIGITS[digit]),
    );
  const ordinals = new Set<number>();
  let rest = normalized;
  rest = rest.replace(
    /(\d+)\s*[-–—~～至到]\s*(\d+)/gu,
    (_match, start: string, end: string) => {
      const first = Number(start);
      const last = Number(end);
      if (
        Number.isInteger(first) &&
        Number.isInteger(last) &&
        first > 0 &&
        last >= first &&
        last - first <= 30
      ) {
        for (let ordinal = first; ordinal <= last; ordinal += 1) {
          ordinals.add(ordinal);
        }
      }
      return " ";
    },
  );
  for (const match of rest.matchAll(/\d+/gu)) {
    const ordinal = Number(match[0]);
    if (ordinal > 0 && ordinal <= 99) ordinals.add(ordinal);
  }
  return ordinals;
}

export function formatShenlunMaterialScope(
  materialIds: readonly string[],
): string {
  const ordinals = [
    ...new Set(
      materialIds
        .map((materialId) => Number(materialId.replace(/^m/u, "")))
        .filter((ordinal) => Number.isInteger(ordinal) && ordinal > 0),
    ),
  ].sort((left, right) => left - right);
  if (ordinals.length === 0) return "材料范围未登记";
  if (ordinals.length === 1) return `资料 ${ordinals[0]}`;
  const contiguous = ordinals.every(
    (ordinal, index) => index === 0 || ordinal === ordinals[index - 1]! + 1,
  );
  if (contiguous) {
    return `资料 ${ordinals[0]}–${ordinals[ordinals.length - 1]}`;
  }
  return `资料 ${ordinals.join("、")}`;
}

function compareQuestionType(
  value: string,
  expected: ShenlunAuditExpected,
): ShenlunAuditFieldResult {
  return value === expected.questionType
    ? { status: "match", note: "题型判断正确。" }
    : {
        status: "off",
        note: `参考是「${expected.questionType}」；动词决定题型。`,
      };
}

function compareObject(
  value: string,
  expected: ShenlunAuditExpected,
): ShenlunAuditFieldResult {
  const ratio = overlapRatio(value, expected.object);
  if (ratio >= 0.6) {
    return {
      status: "match",
      note: `对象抓住了「${expected.object}」的核心。`,
    };
  }
  if (ratio >= 0.3) {
    return {
      status: "close",
      note: `方向接近；参考对象是「${expected.object}」，补上限定词。`,
    };
  }
  return {
    status: "off",
    note: `题干要的是「${expected.object}」，不是做法或原因。`,
  };
}

function compareScope(
  value: string,
  expected: ShenlunAuditExpected,
): ShenlunAuditFieldResult {
  const expectedOrdinals = new Set(
    expected.scopeMaterialIds
      .map((materialId) => Number(materialId.replace(/^m/u, "")))
      .filter((ordinal) => Number.isInteger(ordinal) && ordinal > 0),
  );
  const userOrdinals = parseShenlunMaterialOrdinals(value);
  const expectedLabel = formatShenlunMaterialScope(
    expected.scopeMaterialIds,
  );
  const missing = [...expectedOrdinals].filter(
    (ordinal) => !userOrdinals.has(ordinal),
  );
  const extra = [...userOrdinals].filter(
    (ordinal) => !expectedOrdinals.has(ordinal),
  );
  if (missing.length === 0 && extra.length === 0) {
    return { status: "match", note: `范围覆盖${expectedLabel}。` };
  }
  if (missing.length === 0 && extra.length > 0) {
    return {
      status: "close",
      note: `范围多读了资料 ${extra.join("、")}；参考只读${expectedLabel}。`,
    };
  }
  return {
    status: "off",
    note: `参考范围是${expectedLabel}；范围外的材料本题不读。`,
  };
}

const OFFICIAL_DOC_HINTS = [
  "公文",
  "简讯",
  "通知",
  "总结",
  "讲话",
  "发言",
  "倡议",
  "报告",
  "提纲",
  "公开信",
  "短评",
  "宣传",
  "简报",
  "方案",
];

function compareForm(
  value: string,
  expected: ShenlunAuditExpected,
): ShenlunAuditFieldResult {
  switch (expected.answerForm) {
    case "one-paragraph":
      return value.includes("一段") || value.includes("不分条")
        ? {
            status: "match",
            note: "形式要求抓住了「一段话」，不分条、不加序号。",
          }
        : {
            status: "off",
            note: "题干要求「用一段话」；不分条、不加序号。",
          };
    case "bullets":
      return /分条|条目|序号|要点|[0-9]+[.、]/u.test(value)
        ? { status: "match", note: "形式要求抓住了「分条/条目」。" }
        : {
            status: "off",
            note: "题干要求分条作答；每条一个要点。",
          };
    case "official-doc":
      return OFFICIAL_DOC_HINTS.some((hint) => value.includes(hint))
        ? {
            status: "match",
            note: "文种判断接上了公文；记得再核对标题、对象和落款。",
          }
        : {
            status: "off",
            note: "本题是公文写作；先定文种，再套对应格式。",
          };
    case "free":
      return value.includes("一段") ||
        value.includes("分条") ||
        value.includes("自由") ||
        value.includes("不限")
        ? {
            status: "match",
            note: "形式判断合理；本题可一段或分条，重点是表态—分析—结论。",
          }
        : {
            status: "close",
            note: "本题未强制一段或分条；写清「表态—分析—结论」即可。",
          };
  }
}

function parseFirstNumber(value: string): number | null {
  const match = value.replace(/[０-９]/gu, (digit) =>
    String(digit.charCodeAt(0) - 0xfee0),
  ).match(/\d+/u);
  return match ? Number(match[0]) : null;
}

function compareScore(
  value: string,
  meta: ShenlunAuditQuestionMeta,
): ShenlunAuditFieldResult {
  if (meta.maxScore === null) {
    return {
      status: "close",
      note: "题库未登记分值；确认题干即可。",
    };
  }
  return parseFirstNumber(value) === meta.maxScore
    ? { status: "match", note: `分值 ${meta.maxScore} 分。` }
    : { status: "off", note: `参考分值 ${meta.maxScore} 分。` };
}

function compareWordLimit(
  value: string,
  meta: ShenlunAuditQuestionMeta,
): ShenlunAuditFieldResult {
  const expectedNumber = meta.wordLimitLabel
    ? parseFirstNumber(meta.wordLimitLabel)
    : null;
  if (expectedNumber === null) {
    return {
      status: "close",
      note: "题库未登记字数；以题干要求为准。",
    };
  }
  return parseFirstNumber(value) === expectedNumber
    ? {
        status: "match",
        note: `字数要求 ${meta.wordLimitLabel}。`,
      }
    : {
        status: "off",
        note: `参考字数要求 ${meta.wordLimitLabel}。`,
      };
}

export function compareShenlunAuditField(
  field: ShenlunAuditFieldKey,
  userValue: string,
  expected: ShenlunAuditExpected,
  meta: ShenlunAuditQuestionMeta,
): ShenlunAuditFieldResult {
  const value = userValue.trim();
  if (value.length === 0) return { status: "empty", note: "还没填。" };
  switch (field) {
    case "questionType":
      return compareQuestionType(value, expected);
    case "object":
      return compareObject(value, expected);
    case "scope":
      return compareScope(value, expected);
    case "form":
      return compareForm(value, expected);
    case "score":
      return compareScore(value, meta);
    case "wordLimit":
      return compareWordLimit(value, meta);
  }
}
