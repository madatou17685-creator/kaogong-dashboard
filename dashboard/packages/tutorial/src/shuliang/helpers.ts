import crypto from "node:crypto";
import type {
  RawAccordionBlock,
  RawAccordionItem,
  RawBlock,
  RawCalloutBlock,
  RawCardGridBlock,
  RawChecklistBlock,
  RawCompareBlock,
  RawCtaPanelBlock,
  RawExampleRevealBlock,
  RawFlowBlock,
  RawFormulaBlock,
  RawKeyPointBlock,
  RawMedia,
  RawMediaBlock,
  RawMindMapBlock,
  RawMindMapNode,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawRichToken,
  RawSectionHeadingBlock,
  RawStepDrillBlock,
  RawStepDrillStep,
  RawTableBlock,
  RawTableCell,
  RawTableData,
  RawVisualLabBlock,
  RawWorkedExampleBlock,
  RawWorkedExampleVisual,
  VisualLabKind,
} from "../raw-types.ts";

const RICH_INLINE_RE =
  /(【[^】]{1,22}】|「[^」]{1,26}」|^(?:第[一二三四五六七八九十\d]+步|优先秒杀|常规兜底|双路径|结论|核心|口诀|避坑|红线|提示|速算|思路|判断|计算|验证|判型|拆解|定位|对照|代入)[：:])/gu;

function styleForInlineSegment(seg: string): string | undefined {
  if (seg.startsWith("【") && seg.endsWith("】")) {
    if (/红线|坑|陷阱|误区|易错|注意|严禁|禁止|雷区|战略舍弃|战略放弃/u.test(seg)) {
      return "concept-rose";
    }
    if (/口诀|核心|公式|定理|速算|结论|原则|秒杀|优先秒杀|必拿送分|稳拿/u.test(seg)) {
      return "concept-blue";
    }
    if (/技巧|策略|提速|检验|验证|适用|触发|实战|兜底|常规兜底|考场/u.test(seg)) {
      return "concept-green";
    }
    return "strong";
  }
  if (seg.startsWith("「") && seg.endsWith("」")) {
    return "strong";
  }
  if (/^(?:避坑|红线)[：:]/u.test(seg)) {
    return "highlight-rose";
  }
  if (/^(?:优先秒杀|秒杀)[：:]/u.test(seg)) {
    return "concept-blue";
  }
  if (/^(?:常规兜底)[：:]/u.test(seg)) {
    return "concept-green";
  }
  return "strong";
}

export function p(text: string): RawRichParagraph {
  if (!text) return [{ text: "" }];
  const tokens: RawRichToken[] = [];
  let lastIndex = 0;
  RICH_INLINE_RE.lastIndex = 0;
  for (const match of text.matchAll(RICH_INLINE_RE)) {
    const start = match.index ?? 0;
    const seg = match[0];
    if (start > lastIndex) {
      tokens.push({ text: text.slice(lastIndex, start) });
    }
    const style = styleForInlineSegment(seg);
    tokens.push(style ? { text: seg, style } : { text: seg });
    lastIndex = start + seg.length;
  }
  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex) });
  }
  return tokens.length > 0 ? tokens : [{ text }];
}

export function ps(...lines: string[]): RawRichParagraphs {
  return lines.map((line) => p(line));
}

export interface ShuliangOptionSpec {
  key: "A" | "B" | "C" | "D";
  text: string;
  note: string;
}

export type ShuliangRecognitionKey =
  | "sl-div-ratio"
  | "sl-eq"
  | "sl-seq-extreme"
  | "sl-inclusion"
  | "sl-work"
  | "sl-profit"
  | "sl-mix"
  | "sl-travel"
  | "sl-perm"
  | "sl-prob"
  | "sl-geo"
  | "sl-cycle-special";

export interface QuestionSpec {
  id: string;
  title: string;
  source: string;
  isRealQuestion?: boolean;
  stem: string;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  stemHints?: readonly string[];
  recognitionCategoryKey: ShuliangRecognitionKey;
  reviewOf?: string;
  options: readonly [
    ShuliangOptionSpec,
    ShuliangOptionSpec,
    ShuliangOptionSpec,
    ShuliangOptionSpec,
  ];
  answer: "A" | "B" | "C" | "D";
  analysis: string | readonly string[];
}

const MATH_DOMAIN_HINT_TERMS: readonly string[] = [
  "最小公倍数",
  "最大公约数",
  "等差数列",
  "公差",
  "中项",
  "和定最值",
  "至多",
  "至少",
  "最多",
  "最少",
  "互不相同",
  "正整数",
  "最不利",
  "至少保证",
  "一定有",
  "同时",
  "都不",
  "只参加",
  "仅参加",
  "工作效率",
  "效率比",
  "合作",
  "交替",
  "提前",
  "延期",
  "牛吃草",
  "利润率",
  "打折",
  "售价",
  "进价",
  "定价",
  "成本",
  "销售额",
  "总利润",
  "浓度",
  "蒸发",
  "加水",
  "稀释",
  "混合",
  "溶质",
  "相遇",
  "追及",
  "相向而行",
  "背向而行",
  "同向而行",
  "往返",
  "环形",
  "顺水",
  "逆水",
  "匀加速",
  "匀减速",
  "平均速度",
  "火车",
  "时钟",
  "时针",
  "分针",
  "发车间隔",
  "周期",
  "星期",
  "闰年",
  "相邻",
  "不相邻",
  "捆绑",
  "插空",
  "隔板",
  "错位",
  "环形排列",
  "至少分",
  "概率",
  "独立",
  "恰好",
  "连续",
  "直角三角形",
  "等腰",
  "等边",
  "相似",
  "平行",
  "中点",
  "对角线",
  "周长",
  "面积",
  "表面积",
  "体积",
  "圆柱",
  "圆锥",
  "正方体",
  "长方体",
  "球体",
  "植树",
  "方阵",
  "空瓶",
  "称重",
  "博弈",
  "盈亏",
  "剩余",
  "单独完成",
  "同向",
  "隧道",
  "桥梁",
  "轮流",
  "骰子",
  "同一排",
  "随机",
  "立方体",
  "正立方体",
  "涂上颜色",
  "染色",
  "梯形",
  "矩形",
  "扇形",
  "阴影",
  "直角",
  "正东",
  "正北",
  "东北",
  "对角",
  "检票口",
  "排队",
  "套餐",
  "平均数",
  "不少于",
  "不超过",
  "抽签",
  "围坐",
  "坐在一起",
  "两面",
  "一面",
  "青菜",
  "毛豆",
  "番茄",
  "茄子",
  "涉密",
  "生产区",
  "休闲区",
  "单价",
  "笔盒",
  "皮球",
  "杯子",
  "社工",
  "档案",
  "后勤",
  "小轿车",
  "大卡车",
  "志愿者",
  "盒饭",
  "礼盒",
  "道次",
  "路线",
  "课题",
  "巡查",
  "扑克牌",
  "击球手",
  "投球手",
  "面试题",
  "浇水",
  "打扫卫生",
  "值班",
  "追上",
  "出发点",
  "输电线",
  "草坪",
  "奖金",
  "苹果",
  "草莓",
  "蓝莓",
  "燕尾夹",
  "水彩笔",
  "墨水",
  "笔记本",
  "期刊",
  "零件",
  "百分点",
  "货物箱",
  "金字塔",
  "排在一起",
  "周四",
  "周五",
  "支教",
  "培训名额",
  "科室",
  "宇航员",
  "开发区",
  "居民楼",
  "消防员",
  "座位",
  "学号",
  "女性",
  "投手",
  "篝火",
  "小立方体",
  "边长",
  "阅读资料",
  "问卷考试",
  "论坛交流",
];

const NUM_RATIO_HINT_RE =
  /\d+(?:\.\d+)?%|\d+\s*[:：∶]\s*\d+(?:\s*[:：∶]\s*\d+)?|\d+\/\d+|\d+(?:\.\d+)?\s*(?:倍|折|天|小时|分钟|秒|米|千米|公里|元|万元|个|人|名|支|所|年|盒|排|张|道|种|条|圈|周|项|面|层|棵|只|座|本|件|克|千克|吨|升|毫升|平方厘米|平方米|立方厘米|度|°|次|套|辆|台|组|页|枚|块|箱|袋|瓶|份|颗|杯|栋|批|位|门)|-?\d+\.\d+|\d{2,}/gu;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function isNumericHint(term: string): boolean {
  return /^[\d.-]/u.test(term);
}

function buildHintMatchRegex(term: string, global = false): RegExp {
  const escaped = escapeRegex(term);
  const flags = global ? "gu" : "u";
  if (isNumericHint(term)) {
    const tailGuard = /[%\u4e00-\u9fa5°]$/u.test(term) ? "" : "(?![\\d.%])";
    return new RegExp(`(?<![\\d.-])${escaped}${tailGuard}`, flags);
  }
  return new RegExp(escaped, flags);
}

function extractAutoHintTerms(
  spec: QuestionSpec,
  analysisLines: readonly string[],
): string[] {
  const sourceText = spec.stem;
  const analysisText = analysisLines.join("\n");

  const explicit = (spec.stemHints ?? [])
    .map((h) => h.trim())
    .filter((h) => h.length > 0 && sourceText.includes(h));

  const numericCandidates = new Set<string>();
  for (const m of sourceText.matchAll(NUM_RATIO_HINT_RE)) {
    const tok = m[0].trim();
    if (tok.length < 2) continue;
    if (/^(?:19|20)\d{2}$/u.test(tok)) continue;
    if (buildHintMatchRegex(tok).test(analysisText)) {
      numericCandidates.add(tok);
    }
  }

  const domainCandidates: string[] = [];
  for (const term of MATH_DOMAIN_HINT_TERMS) {
    if (sourceText.includes(term) && analysisText.includes(term)) {
      domainCandidates.push(term);
    }
  }

  const sortedNumeric = [...numericCandidates].sort((a, b) => {
    const score = (s: string) =>
      (s.includes("%") || s.includes(":") || s.includes("：") || s.includes("/") ? 4 : 0) +
      (/[\u4e00-\u9fa5°]/u.test(s) ? 3 : 0) +
      (s.includes(".") ? 2 : 0) +
      s.length * 0.1;
    return score(b) - score(a);
  });

  const selected: string[] = [];
  const tryAdd = (term: string, limit: number) => {
    if (selected.length >= limit) return;
    if (selected.some((e) => e === term || e.includes(term))) return;
    const idx = selected.findIndex((e) => term.includes(e));
    if (idx !== -1) {
      selected[idx] = term;
      return;
    }
    selected.push(term);
  };

  for (const term of explicit) tryAdd(term, 8);
  for (const term of sortedNumeric) tryAdd(term, 5);
  for (const term of domainCandidates) tryAdd(term, 7);

  return selected;
}

function tokenizeAnalysisLineWithHints(
  line: string,
  hints: readonly string[],
): RawRichParagraph {
  if (hints.length === 0) return p(line);
  const sorted = [...hints].sort((a, b) => b.length - a.length);
  const matches: Array<{ start: number; end: number; term: string }> = [];
  for (const term of sorted) {
    const re = buildHintMatchRegex(term, true);
    for (const m of line.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (!matches.some((e) => !(end <= e.start || start >= e.end))) {
        matches.push({ start, end, term: m[0] });
      }
    }
  }
  if (matches.length === 0) return p(line);
  matches.sort((a, b) => a.start - b.start);

  const tokens: RawRichToken[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      tokens.push(...p(line.slice(cursor, m.start)));
    }
    tokens.push({ text: m.term, style: "highlight", hintTerms: [m.term] });
    cursor = m.end;
  }
  if (cursor < line.length) {
    tokens.push(...p(line.slice(cursor)));
  }
  return tokens.length > 0 ? tokens : p(line);
}

function extractYear(source: string): number | undefined {
  const m = /(?:19|20)\d{2}/u.exec(source);
  return m ? Number(m[0]) : undefined;
}

function normalizeSourceSpacing(source: string): string {
  return source
    .replace(/(\d{4})年/gu, "$1 年")
    .replace(/^\s*(\d{2})\s+(国考|联考|广东|江苏|浙江|山东|四川|北京|上海|深圳|广州|新疆|事业|事考|选调|福建|安徽|河南|河北|湖北|湖南|山西|陕西|辽宁|吉林|黑龙江|云南|贵州|广西|海南|江西|天津|重庆)/u, "20$1 年 $2");
}

function deriveExamTag(
  source: string,
  isRealQuestion: boolean,
): { examTag: string; examTagLabel: string } | null {
  if (!isRealQuestion) return null;
  if (/广东|深圳|广州/u.test(source)) {
    return { examTag: "guangdong", examTagLabel: "广东真题" };
  }
  if (/国考|国家/u.test(source)) {
    return { examTag: "guokao", examTagLabel: "国考真题" };
  }
  if (/联考/u.test(source)) {
    return { examTag: "liankao", examTagLabel: "联考真题" };
  }
  if (/江苏/u.test(source)) {
    return { examTag: "jiangsu", examTagLabel: "江苏真题" };
  }
  if (/浙江/u.test(source)) {
    return { examTag: "zhejiang", examTagLabel: "浙江真题" };
  }
  return null;
}

const TRACEABLE_EXAM_RE =
  /国考|省考|市考|联考|事业单位|事业编|事业|选调|管综|多省|军队文职|公安|法检|人民银行/u;
const TRACEABLE_REGION_RE =
  /水利部|国家|北京|上海|天津|重庆|河北|河南|山东|山西|江苏|浙江|安徽|福建|江西|湖北|湖南|广东|广西|海南|四川|贵州|云南|陕西|甘肃|青海|宁夏|新疆|西藏|内蒙古|辽宁|吉林|黑龙江|深圳|广州/u;

function hasTraceableRealSource(source: string): boolean {
  if (TRACEABLE_EXAM_RE.test(source)) return true;
  if (/(?:19|20)\d{2}/u.test(source) && TRACEABLE_REGION_RE.test(source)) {
    return true;
  }
  return false;
}

export function q(spec: QuestionSpec): RawExampleRevealBlock {
  const analysisLines: string[] =
    typeof spec.analysis === "string"
      ? spec.analysis.split(/\n+/).filter((line) => line.trim().length > 0)
      : [...spec.analysis];
  const source = normalizeSourceSpacing(spec.source);
  const isRealQuestion = spec.isRealQuestion ?? hasTraceableRealSource(source);
  const examYear = extractYear(source);
  const derivedTag = deriveExamTag(source, isRealQuestion);
  const hints = extractAutoHintTerms(spec, analysisLines);
  return {
    id: spec.id,
    type: "example-reveal",
    title: spec.title,
    source,
    isRealQuestion,
    ...(derivedTag ?? {}),
    ...(examYear !== undefined ? { examYear } : {}),
    stem: hints.length > 0 ? [{ text: spec.stem }] : spec.stem,
    ...(spec.stemTable ? { stemTable: spec.stemTable } : {}),
    ...(spec.stemMedia ? { stemMedia: spec.stemMedia } : {}),
    ...(hints.length > 0 ? { hintTerms: { stem: hints } } : {}),
    recognitionCategoryKey: spec.recognitionCategoryKey,
    ...(spec.reviewOf ? { reviewOf: spec.reviewOf } : {}),
    options: spec.options.map((opt) => ({
      key: opt.key,
      text: opt.text,
      note: opt.note,
      noteTone: opt.key === spec.answer ? "positive" : "negative",
    })),
    answer: spec.answer,
    analysis: analysisLines.map((line) =>
      tokenizeAnalysisLineWithHints(line, hints),
    ),
  };
}

export function headingBlock(
  id: string,
  title: string,
  subtitle?: string,
): RawSectionHeadingBlock {
  return {
    id,
    type: "section-heading",
    title,
    ...(subtitle ? { subtitle } : {}),
  };
}

export function proseBlock(
  id: string,
  lines: readonly string[],
  title?: string,
): RawProseBlock {
  return {
    id,
    type: "prose",
    ...(title ? { title } : {}),
    paragraphs: ps(...lines),
  };
}

export function tableBlock(
  id: string,
  columns: string[],
  rows: RawTableCell[][],
  title?: string,
  extra?: Partial<RawTableData>,
): RawTableBlock {
  return {
    id,
    type: "table",
    ...(title ? { title } : {}),
    columns,
    rows,
    ...extra,
  };
}

export function mediaBlock(
  id: string,
  media: RawMedia,
  title?: string,
): RawMediaBlock {
  return {
    id,
    type: "media",
    ...(title ? { title } : {}),
    ...media,
  };
}

export interface FormulaItemSpec {
  label?: string;
  formula: string;
  note?: string;
}

export function formulaBlock(
  id: string,
  title: string,
  items: readonly FormulaItemSpec[],
): RawFormulaBlock {
  return {
    id,
    type: "formula",
    title,
    items: items.map((item) => ({
      ...(item.label ? { label: item.label } : {}),
      formula: item.formula,
      ...(item.note ? { note: p(item.note) } : {}),
    })),
  };
}

export interface KeyPointItemSpec {
  label?: string;
  text: string;
}

export function keyPointBlock(
  id: string,
  title: string,
  points: readonly KeyPointItemSpec[],
): RawKeyPointBlock {
  return {
    id,
    type: "key-point",
    title,
    points: points.map((pt) => ({
      ...(pt.label ? { label: pt.label } : {}),
      content: p(pt.text),
    })),
  };
}

export function warningBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "warning",
    title,
    content: ps(...lines),
  };
}

export function noteBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "note",
    title,
    content: ps(...lines),
  };
}

export function tipBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "tip",
    title,
    content: ps(...lines),
  };
}

export function checklistBlock(
  id: string,
  title: string,
  items: readonly string[],
): RawChecklistBlock {
  return {
    id,
    type: "checklist",
    title,
    items: items.map((text, idx) => ({
      id: `${id}-item-${idx + 1}`,
      checked: true,
      content: p(text),
    })),
  };
}

export function flowBlock(
  id: string,
  title: string,
  steps: ReadonlyArray<{ title: string; desc: string }>,
  layout: "horizontal" | "vertical" = "horizontal",
): RawFlowBlock {
  return {
    id,
    type: "flow",
    title,
    layout,
    steps: steps.map((s) => ({
      title: s.title,
      description: p(s.desc),
    })),
  };
}

export function compareBlock(
  id: string,
  spec: {
    title: string;
    leftTitle: string;
    rightTitle: string;
    leftItems: readonly string[];
    rightItems: readonly string[];
  },
): RawCompareBlock {
  return {
    id,
    type: "compare",
    title: spec.title,
    leftTitle: spec.leftTitle,
    rightTitle: spec.rightTitle,
    leftItems: spec.leftItems.map((text) => ({ content: p(text) })),
    rightItems: spec.rightItems.map((text) => ({ content: p(text) })),
  };
}

export function accordionBlock(
  id: string,
  title: string,
  items: ReadonlyArray<{
    title: string;
    summary?: string;
    lines: readonly string[];
  }>,
  allowMultiple = true,
): RawAccordionBlock {
  const mapped: RawAccordionItem[] = items.map((item, idx) => ({
    id: `${id}-item-${idx + 1}`,
    title: item.title,
    ...(item.summary ? { summary: item.summary } : {}),
    content: ps(...item.lines),
  }));
  return {
    id,
    type: "accordion",
    title,
    allowMultiple,
    items: mapped,
  };
}

export function cardGridBlock(
  id: string,
  title: string,
  cards: ReadonlyArray<{
    title: string;
    tone?: string;
    points: readonly string[];
  }>,
  columns = 2,
): RawCardGridBlock {
  return {
    id,
    type: "card-grid",
    title,
    columns,
    cards: cards.map((card, idx) => ({
      id: `${id}-card-${idx + 1}`,
      title: card.title,
      ...(card.tone ? { tone: card.tone } : {}),
      points: card.points.map((pt) => p(pt)),
    })),
  };
}

export function stepDrillBlock(
  id: string,
  spec: {
    title: string;
    intro?: readonly string[];
    steps: ReadonlyArray<{
      id?: string;
      prompt: string;
      options: ReadonlyArray<{ key: string; text: string; note?: string }>;
      answer: string;
      explanation: readonly string[];
    }>;
    summary?: readonly string[];
  },
): RawStepDrillBlock {
  const mappedSteps: RawStepDrillStep[] = spec.steps.map((s, idx) => ({
    id: s.id ?? `${id}-s${idx + 1}`,
    prompt: s.prompt,
    options: s.options.map((o) => ({
      key: o.key,
      text: o.text,
      ...(o.note ? { note: o.note } : {}),
    })),
    answer: s.answer,
    explanation: ps(...s.explanation),
  }));
  return {
    id,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    ...(spec.intro ? { intro: ps(...spec.intro) } : {}),
    steps: mappedSteps,
    ...(spec.summary ? { summary: ps(...spec.summary) } : {}),
  };
}

export interface MindMapChildSpec {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: string;
  compactHidden?: boolean;
}

export interface MindMapBranchSpec {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: string;
  compactHidden?: boolean;
  children?: readonly MindMapChildSpec[];
}

export function mindMapBlock(
  id: string,
  spec: {
    title: string;
    rootTitle: string;
    rootSubtitle?: string;
    rootTone?: string;
    branches: readonly MindMapBranchSpec[];
    footerFlow?: {
      title?: string;
      steps: ReadonlyArray<{ title: string; tone?: string }>;
    };
    withToggle?: boolean;
  },
): RawMindMapBlock {
  const branches: RawMindMapNode[] = spec.branches.map((b, bIdx) => ({
    id: b.id ?? `${id}-b${bIdx + 1}`,
    title: b.title,
    ...(b.subtitle ? { subtitle: p(b.subtitle) } : {}),
    ...(b.badge ? { badge: b.badge } : {}),
    ...(b.tone ? { tone: b.tone } : {}),
    ...(b.compactHidden ? { compactHidden: true } : {}),
    ...(b.children
      ? {
          children: b.children.map((c, cIdx) => ({
            id: c.id ?? `${id}-b${bIdx + 1}-c${cIdx + 1}`,
            title: c.title,
            ...(c.subtitle ? { subtitle: p(c.subtitle) } : {}),
            ...(c.badge ? { badge: c.badge } : {}),
            ...(c.tone ? { tone: c.tone } : {}),
            ...(c.compactHidden ? { compactHidden: true } : {}),
          })),
        }
      : {}),
  }));

  const hasCompactHidden = spec.branches.some(
    (b) => b.compactHidden || b.children?.some((c) => c.compactHidden),
  );

  return {
    id,
    type: "mind-map",
    title: spec.title,
    rootTitle: spec.rootTitle,
    ...(spec.rootSubtitle ? { rootSubtitle: p(spec.rootSubtitle) } : {}),
    rootTone: spec.rootTone ?? "orange",
    branches,
    ...(spec.footerFlow
      ? {
          footerFlow: {
            ...(spec.footerFlow.title ? { title: spec.footerFlow.title } : {}),
            steps: [...spec.footerFlow.steps],
          },
        }
      : {}),
    ...(spec.withToggle || hasCompactHidden
      ? {
          modeToggle: {
            defaultMode: "compact",
            compactLabel: "精简口诀",
            fullLabel: "完整细节",
          },
        }
      : {}),
  };
}

export function ctaNextLesson(
  id: string,
  title: string,
  description: string,
  actions: ReadonlyArray<{ label: string; targetPageId?: string; href?: string }>,
): RawCtaPanelBlock {
  return {
    id,
    type: "cta-panel",
    title,
    content: [p(description)],
    actions: [...actions],
  };
}

export interface WorkedExampleStepSpec {
  title: string;
  ruleTag?: string;
  lines: readonly string[];
  visual?: RawWorkedExampleVisual;
}

export function workedExampleBlock(
  id: string,
  spec: {
    title: string;
    sourceQuestionId: string;
    teachingFocus: string;
    entryPoint?: string;
    steps: readonly WorkedExampleStepSpec[];
    takeaway: string;
  },
): RawWorkedExampleBlock {
  return {
    id,
    type: "worked-example",
    title: spec.title,
    sourceQuestionId: spec.sourceQuestionId,
    teachingFocus: spec.teachingFocus,
    ...(spec.entryPoint ? { entryPoint: spec.entryPoint } : {}),
    steps: spec.steps.map((s) => ({
      title: s.title,
      ...(s.ruleTag ? { ruleTag: s.ruleTag } : {}),
      content: ps(...s.lines),
      ...(s.visual ? { visual: s.visual } : {}),
    })),
    takeaway: spec.takeaway,
  };
}

export interface ShuliangSvgAsset {
  id: string;
  fileName: string;
  src: string;
  svgContent: string;
}

export function createSvgAsset(
  id: string,
  alt: string,
  caption: string,
  viewBox: string,
  svgBody: string,
  maxWidth = "560px",
): { asset: ShuliangSvgAsset; media: RawMedia } {
  const parts = viewBox.trim().split(/\s+/);
  const w = parts[2] ?? "560";
  const h = parts[3] ?? "240";
  const svgContent = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${alt}">`,
    `  <rect width="${w}" height="${h}" rx="8" fill="#FAF9F5" stroke="#E6E4DC" stroke-width="1"/>`,
    svgBody,
    `</svg>`,
    "",
  ].join("\n");
  const hash = crypto
    .createHash("sha256")
    .update(svgContent, "utf8")
    .digest("hex");
  const fileName = `${hash}.svg`;
  const src = `assets/${fileName}`;
  return {
    asset: { id, fileName, src, svgContent },
    media: {
      src,
      alt,
      caption,
      maxWidth,
      mediaType: "image/svg+xml",
    },
  };
}

export function visualLabBlock(
  id: string,
  labKind: VisualLabKind,
  title?: string,
): RawVisualLabBlock {
  return {
    id,
    type: "visual-lab",
    labKind,
    ...(title ? { title } : {}),
  };
}

export interface ShuliangLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock, RawMedia, RawPage, RawTableData };
