/**
 * 论证逻辑 · 源 PDF 提取结果的纯函数（作者工具，不参与运行时）
 *
 * 输入来自 scripts/pdf/extract-lunzheng.py 的 JSON：
 *  - 印刷层 / 手写层已按字体拆开
 *  - 所有矢量 stroke 带 bbox / color / width（答案白名单在这里筛）
 *
 * 这里只做「题面切分 / 选项切分 / 红笔命中 / 章节归属 / 标记」，
 * 不读文件、不写文件，便于 node --test 直接覆盖。
 *
 * 口径（任务书 §8 M12.0）：
 *  - 题首：`^【20\d\d…】` 或 `^【例题】`；
 *  - 1998/1999 年标签单独标记 pre2000，不混入 20xx 口径；
 *  - p5 的「标签 + 单个正确选项」是答案汇总，不是完整题，标记 answerSummary；
 *  - 红笔：红色系 stroke、宽度 >= 5、只命中一个选项行；
 *  - 选项异常：A–E 不连续（本册唯一一处 p63–64 缺 A）。
 */

export type BBox = [number, number, number, number];

export interface ExtractedLine {
  kind: "printed" | "hand";
  text: string;
  bbox: BBox;
  size: number;
  font: string;
  color: string;
}

export interface ExtractedStroke {
  bbox: BBox;
  color: string;
  width: number;
}

export interface ExtractedPage {
  pdfPage: number;
  widthPt: number;
  heightPt: number;
  printedPage: number | null;
  printedPageRaw: string | null;
  text: string;
  hasText?: boolean;
  imageOnly?: boolean;
  imageCount?: number;
  lines: ExtractedLine[];
  strokes: ExtractedStroke[];
}

export interface FlatLine {
  pdfPage: number;
  text: string;
  bbox: BBox;
  size: number;
  color: string;
  y: number;
  x: number;
}

export interface InventoryOption {
  key: string;
  text: string;
  bboxes: BBox[];
}

export interface OptionMark {
  key: string;
  colors: string[];
}

export type QuestionKind = "exam" | "example" | "summary";

export interface InventoryQuestion {
  id: string;
  index: number;
  kind: QuestionKind;
  /** 题首的全部标签；双标签题会有两个 */
  labels: string[];
  /** 主标签（第一个） */
  label: string;
  startPage: number;
  endPage: number;
  chapter: number | null;
  stem: string;
  options: InventoryOption[];
  hasOptions: boolean;
  marks: OptionMark[];
  /** 红笔命中的选项 key；恰好一个时才是唯一答案候选 */
  candidates: string[];
  /** 选项之后的讲解/追问，只供写作参考 */
  trailing: string[];
  duplicateOf: string | null;
  preview: string;
  /** 1998/1999 等非 20xx 标签；不混入任务书 20xx 口径 */
  pre2000: boolean;
  /** p5 的「标签 + 单个正确选项」答案汇总，不是完整题 */
  answerSummary: boolean;
  /** A–E 不连续或超过 5 个选项 */
  optionAnomaly: boolean;
}

export interface ChapterRange {
  chapter: number;
  title: string;
  startPage: number;
  endPage: number;
}

export interface HeadingHit {
  pdfPage: number;
  y: number;
  size: number;
  text: string;
  kind: "chapter" | "section";
  chapter: number | null;
  section: string | null;
}

export interface PageMeta {
  pdfPage: number;
  printedPage: number | null;
  chapter: number | null;
  section: string | null;
}

/** 任务书 §1.4 的章节页码；原稿标题行也在这个范围内 */
export const LUNZHENG_CHAPTERS: ChapterRange[] = [
  { chapter: 0, title: "导学", startPage: 1, endPage: 9 },
  { chapter: 1, title: "论证推理解题方法概论", startPage: 10, endPage: 14 },
  { chapter: 2, title: "二句式推理结构", startPage: 15, endPage: 38 },
  { chapter: 3, title: "因果推理", startPage: 39, endPage: 132 },
  { chapter: 4, title: "由果推因", startPage: 133, endPage: 143 },
  { chapter: 5, title: "秒杀思路", startPage: 144, endPage: 165 },
  { chapter: 6, title: "解释题型", startPage: 166, endPage: 170 },
  { chapter: 7, title: "选非题型", startPage: 171, endPage: 182 },
  { chapter: 8, title: "引入前提", startPage: 183, endPage: 187 },
  { chapter: 9, title: "结论推出", startPage: 188, endPage: 192 },
  { chapter: 10, title: "评价题型", startPage: 193, endPage: 200 },
];

/** 红色系答案荧光笔白名单（任务书 §1.5） */
export const RED_HIGHLIGHT_COLORS: ReadonlySet<string> = new Set([
  "#e34040",
  "#fe9090",
  "#d76e6e",
  "#e47f7f",
  "#ff7474",
  "#d23232",
  "#de6c6c",
]);

/** 正文里出现的章节标题（用于 source-pages.json 的 section 字段） */
const CHAPTER_HEADING = /^第\s*([一二三四五六七八九十]+)\s*章/u;
const SECTION_HEADING = /^(\d+)\.(\d+)(?:\.(\d+))?\s+/u;
const BLUE_HEADING = "#0070c0";
const HEADING_MIN_SIZE = 13.5;

const QUESTION_LABEL_ITEM = /【\s*((?:19|20)\d\d[^】]*|例题(?!讲解))】/gu;
const QUESTION_LABEL_LINE =
  /^(?:【\s*(?:(?:19|20)\d\d[^】]*|例题(?!讲解))】\s*)+/u;

const NOISE_TEXTS = new Set(["笔记：", "笔记", "笔记:"]);
const PAGE_NUMBER = /^\s*\d{1,3}\s*$/u;
const OPTION_END = /[。！？；：”’」』）)\]]$/u;
const BACK_TO_STEM =
  /^(问\s*\d*\s*[：:]|问[：:]|（\d+）|Ⅰ\.|Ⅱ\.|Ⅲ\.|Ⅳ\.|通过以上|注意|【)/u;
const QUESTION_WORDS = /[？?]|以下哪项|最能|上述|下列|哪项/u;

const CJK_NUM: Record<string, number> = {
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

export function chineseNumber(value: string): number {
  if (value.length === 1) return CJK_NUM[value] ?? 0;
  const head = CJK_NUM[value[0] ?? ""] ?? 0;
  const tail = CJK_NUM[value[1] ?? ""] ?? 0;
  return head * 10 + tail;
}

export function chapterForPage(pdfPage: number): ChapterRange | null {
  return (
    LUNZHENG_CHAPTERS.find(
      (entry) => pdfPage >= entry.startPage && pdfPage <= entry.endPage,
    ) ?? null
  );
}

/**
 * 章节 / 小节标题。
 *
 * 本册的标题写法：
 *  - `2.2 第二章：二句式推理结构`（16pt 蓝）→ section=2.2
 *  - `2.3.1 建立联系`（14pt 蓝）→ section=2.3.1
 *  - `【加更】`（16pt 蓝）→ section=加更
 *  - `【例题讲解】`（14pt 蓝）→ section=例题讲解
 *
 * 章归属仍以任务书 §1.4 的固定页码范围为准（chapterForPage），
 * 不从标题里的「第 N 章」反推，避免目录页的「第 3 章」干扰。
 */
export function detectHeadings(
  pages: readonly ExtractedPage[],
): HeadingHit[] {
  const hits: HeadingHit[] = [];
  for (const page of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    for (const line of page.lines) {
      if (line.kind !== "printed") continue;
      if (line.color !== BLUE_HEADING || line.size < HEADING_MIN_SIZE) {
        continue;
      }
      const text = line.text.trim();
      if (text.length === 0) continue;
      const sectionMatch = text.match(SECTION_HEADING);
      if (sectionMatch) {
        const section = sectionMatch[3]
          ? `${sectionMatch[1]}.${sectionMatch[2]}.${sectionMatch[3]}`
          : `${sectionMatch[1]}.${sectionMatch[2]}`;
        const chapterMatch = text.match(CHAPTER_HEADING);
        hits.push({
          pdfPage: page.pdfPage,
          y: line.bbox[1],
          size: line.size,
          text,
          kind: "section",
          chapter: chapterMatch
            ? chineseNumber(chapterMatch[1] ?? "")
            : Number(sectionMatch[1]),
          section,
        });
        continue;
      }
      const chapterMatch = text.match(CHAPTER_HEADING);
      if (chapterMatch) {
        hits.push({
          pdfPage: page.pdfPage,
          y: line.bbox[1],
          size: line.size,
          text,
          kind: "chapter",
          chapter: chineseNumber(chapterMatch[1] ?? ""),
          section: null,
        });
        continue;
      }
      if (text.startsWith("【加更】")) {
        hits.push({
          pdfPage: page.pdfPage,
          y: line.bbox[1],
          size: line.size,
          text,
          kind: "section",
          chapter: null,
          section: "加更",
        });
        continue;
      }
      if (text.startsWith("【例题讲解】")) {
        hits.push({
          pdfPage: page.pdfPage,
          y: line.bbox[1],
          size: line.size,
          text,
          kind: "section",
          chapter: null,
          section: "例题讲解",
        });
      }
    }
  }
  return hits.sort(
    (a, b) => a.pdfPage - b.pdfPage || a.y - b.y,
  );
}

/** 每页的 chapter / section；section 取本页第一个标题，没有则沿用上一页 */
export function buildPageMeta(
  pages: readonly ExtractedPage[],
  headings: readonly HeadingHit[],
): PageMeta[] {
  const sectionHits = headings
    .filter((heading) => heading.section !== null)
    .sort((a, b) => a.pdfPage - b.pdfPage || a.y - b.y);
  const sectionsByPage = new Map<number, HeadingHit[]>();
  for (const hit of sectionHits) {
    const list = sectionsByPage.get(hit.pdfPage) ?? [];
    list.push(hit);
    sectionsByPage.set(hit.pdfPage, list);
  }

  return [...pages]
    .sort((a, b) => a.pdfPage - b.pdfPage)
    .map((page) => {
      const chapter = chapterForPage(page.pdfPage)?.chapter ?? null;
      const onPage = sectionsByPage.get(page.pdfPage) ?? [];
      const previous = [...sectionHits]
        .filter((hit) => hit.pdfPage < page.pdfPage)
        .at(-1);
      const section =
        onPage[0]?.section ??
        previous?.section ??
        (chapter === 0 ? "导学" : null);
      return {
        pdfPage: page.pdfPage,
        printedPage: page.printedPage,
        chapter,
        section,
      };
    });
}

export function isRedHighlight(stroke: ExtractedStroke): boolean {
  return (
    stroke.width >= 5 && RED_HIGHLIGHT_COLORS.has(stroke.color.toLowerCase())
  );
}

function isNoiseLine(line: FlatLine, page: ExtractedPage | undefined): boolean {
  const text = line.text.trim();
  if (text.length === 0) return true;
  if (NOISE_TEXTS.has(text)) return true;
  if (text.startsWith("笔记：")) return true;
  if (PAGE_NUMBER.test(text)) {
    const height = page?.heightPt ?? 842;
    if (line.y > height * 0.86) return true;
    if (page?.printedPageRaw && text === page.printedPageRaw.trim()) return true;
  }
  return false;
}

/** 把逐页提取结果摊平成阅读序的印刷行（去掉页脚页码 / 笔记栏标签 / 手写层） */
export function flattenPrintedLines(
  pages: readonly ExtractedPage[],
): FlatLine[] {
  const byPage = new Map(pages.map((page) => [page.pdfPage, page]));
  const out: FlatLine[] = [];
  for (const page of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    for (const line of page.lines) {
      if (line.kind !== "printed") continue;
      const flat: FlatLine = {
        pdfPage: page.pdfPage,
        text: line.text,
        bbox: line.bbox,
        size: line.size,
        color: line.color,
        y: line.bbox[1],
        x: line.bbox[0],
      };
      if (isNoiseLine(flat, byPage.get(page.pdfPage))) continue;
      out.push(flat);
    }
  }
  return out.sort(
    (a, b) =>
      a.pdfPage - b.pdfPage ||
      Math.round(a.y) - Math.round(b.y) ||
      a.x - b.x,
  );
}

/** 手写批注摊平（只用于写作参照与搜索，不进题面） */
export function flattenHandLines(
  pages: readonly ExtractedPage[],
): Array<FlatLine & { font: string }> {
  const out: Array<FlatLine & { font: string }> = [];
  for (const page of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    for (const line of page.lines) {
      if (line.kind !== "hand") continue;
      out.push({
        pdfPage: page.pdfPage,
        text: line.text,
        bbox: line.bbox,
        size: line.size,
        color: line.color,
        y: line.bbox[1],
        x: line.bbox[0],
        font: line.font,
      });
    }
  }
  return out;
}

/** 一行是否以题目标签开头；`【例题讲解】` 不算 */
export function questionLabels(text: string): string[] | null {
  const trimmed = text.trim();
  if (!QUESTION_LABEL_LINE.test(trimmed)) return null;
  const labels: string[] = [];
  for (const match of trimmed.matchAll(QUESTION_LABEL_ITEM)) {
    labels.push((match[1] ?? "").trim());
  }
  return labels.length > 0 ? labels : null;
}

function isHeading(line: FlatLine): boolean {
  if (line.size < HEADING_MIN_SIZE || line.color !== BLUE_HEADING) return false;
  const text = line.text.trim();
  return (
    CHAPTER_HEADING.test(text) ||
    SECTION_HEADING.test(text) ||
    text.startsWith("【例题讲解】")
  );
}

/** 把「一行里并排多个选项」拆开：A.只有Ⅰ。      B.只有Ⅱ。 */
export function splitOptionLine(
  text: string,
  bbox: BBox,
): Array<{ key: string; text: string; bbox: BBox }> {
  const trimmed = text.trim();
  const positions: Array<{ key: string; index: number }> = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i] ?? "";
    if (!/[A-E]/.test(char)) continue;
    // 原稿里有 `A .`（字母与点之间有空格）的写法，不能漏
    let dot = i + 1;
    while (dot < trimmed.length && /\s/u.test(trimmed[dot] ?? "")) dot += 1;
    if (!/[.．、]/.test(trimmed[dot] ?? "")) continue;
    if (i > 0) {
      const prev = trimmed[i - 1] ?? "";
      if (!/[\s。；！？，、）)]/.test(prev)) continue;
    }
    positions.push({ key: char, index: i });
  }
  if (positions.length === 0) return [];
  if (positions[0]?.index !== 0) return [];

  const pieces: Array<{ key: string; text: string; bbox: BBox }> = [];
  const total = trimmed.length;
  const width = bbox[2] - bbox[0];
  for (let i = 0; i < positions.length; i += 1) {
    const current = positions[i];
    if (!current) continue;
    const start = current.index;
    const end = positions[i + 1]?.index ?? total;
    const piece = trimmed.slice(start, end).trim();
    const pieceBox: BBox =
      positions.length === 1
        ? bbox
        : [
            bbox[0] + (start / total) * width,
            bbox[1],
            bbox[0] + (end / total) * width,
            bbox[3],
          ];
    pieces.push({ key: current.key, text: piece, bbox: pieceBox });
  }
  return pieces;
}

function isPre2000(labels: readonly string[]): boolean {
  return (
    labels.length > 0 &&
    labels.every((label) => /^19\d\d/u.test(label)) &&
    !labels.some((label) => /^20\d\d/u.test(label))
  );
}

function isAnswerSummary(
  stem: string,
  options: readonly InventoryOption[],
): boolean {
  return (
    options.length === 1 &&
    stem.trim().length < 120 &&
    !QUESTION_WORDS.test(stem)
  );
}

function expectedOptionKeys(count: number): string[] {
  return ["A", "B", "C", "D", "E"].slice(0, count);
}

function hasOptionAnomaly(
  options: readonly InventoryOption[],
  answerSummary: boolean,
): boolean {
  if (answerSummary || options.length === 0) return false;
  const keys = options.map((option) => option.key);
  if (keys.length > 5) return true;
  const expected = expectedOptionKeys(keys.length);
  return keys.some((key, index) => key !== expected[index]);
}

export interface ParseOptions {
  /** 与之前题干重复度阈值（0–1），默认 0.98；仅标记，不删除 */
  duplicateThreshold?: number;
}

/**
 * 按阅读序切分题目。
 *
 * 规则：
 *  - 题目从 `【20xx…】` / `【例题】` / `【19xx…】` 开始；
 *  - 双标签 `【2016.省联考】【2016.浙江】` 只算一题，labels 保留两个；
 *  - 选项行可并排多个，也可跨行续写；
 *  - 下一题 / 章节标题 / `【例题讲解】` 结束当前题；
 *  - p5 的「标签 + 单选项」标记 answerSummary，不当作完整题。
 */
export function parseQuestions(
  lines: readonly FlatLine[],
  options: ParseOptions = {},
): InventoryQuestion[] {
  const threshold = options.duplicateThreshold ?? 0.98;
  const questions: InventoryQuestion[] = [];

  let current: {
    labels: string[];
    startPage: number;
    endPage: number;
    stemParts: string[];
    stemBoxes: BBox[];
    options: InventoryOption[];
    inOptions: boolean;
    trailing: string[];
  } | null = null;

  const flush = (): void => {
    if (!current) return;
    const stem = current.stemParts.join("").trim();
    if (stem.length > 0) {
      const answerSummary = isAnswerSummary(stem, current.options);
      const labels = current.labels;
      questions.push({
        id: "",
        index: questions.length,
        kind: answerSummary
          ? "summary"
          : labels.some((label) => label.startsWith("例题"))
            ? "example"
            : "exam",
        labels,
        label: labels[0] ?? "",
        startPage: current.startPage,
        endPage: current.endPage,
        chapter: chapterForPage(current.startPage)?.chapter ?? null,
        stem,
        options: current.options,
        hasOptions: current.options.length > 0,
        marks: [],
        candidates: [],
        trailing: current.trailing,
        duplicateOf: null,
        preview: stem.slice(0, 64),
        pre2000: isPre2000(labels),
        answerSummary,
        optionAnomaly: hasOptionAnomaly(current.options, answerSummary),
      });
    }
    current = null;
  };

  for (const line of lines) {
    const text = line.text.trim();
    if (text.length === 0) continue;
    const labels = questionLabels(text);
    if (labels) {
      flush();
      current = {
        labels,
        startPage: line.pdfPage,
        endPage: line.pdfPage,
        stemParts: [text],
        stemBoxes: [line.bbox],
        options: [],
        inOptions: false,
        trailing: [],
      };
      continue;
    }
    if (isHeading(line)) {
      flush();
      continue;
    }
    if (!current) continue;

    current.endPage = line.pdfPage;

    const pieces = splitOptionLine(text, line.bbox);
    if (pieces.length > 0) {
      current.inOptions = true;
      for (const piece of pieces) {
        const existing = current.options.find(
          (option) => option.key === piece.key,
        );
        if (existing) {
          existing.text += piece.text;
          existing.bboxes.push(piece.bbox);
        } else {
          current.options.push({
            key: piece.key,
            text: piece.text,
            bboxes: [piece.bbox],
          });
        }
      }
      continue;
    }

    if (current.inOptions) {
      const lastOption = current.options[current.options.length - 1];
      const complete =
        lastOption !== undefined && OPTION_END.test(lastOption.text.trim());
      if (lastOption && !complete && !BACK_TO_STEM.test(text)) {
        lastOption.text += text;
        lastOption.bboxes.push(line.bbox);
        continue;
      }
      current.trailing.push(text);
      continue;
    }
    current.stemParts.push(text);
    current.stemBoxes.push(line.bbox);
  }
  flush();

  const withIds: InventoryQuestion[] = questions.map((question, index) => ({
    ...question,
    id: `q${String(index + 1).padStart(3, "0")}`,
    index,
  }));

  const seen: InventoryQuestion[] = [];
  for (const question of withIds) {
    const normalized = normalizeStem(question.stem);
    for (const previous of seen) {
      if (
        normalized.length > 0 &&
        similarity(normalized, normalizeStem(previous.stem)) >= threshold
      ) {
        question.duplicateOf = previous.id;
        break;
      }
    }
    seen.push(question);
  }

  return withIds;
}

export function normalizeStem(stem: string): string {
  return stem
    .replace(/\s+/gu, "")
    .replace(/[，。；：、“”‘’（）()【】《》！？,.!:;"'<>]/gu, "")
    .toLowerCase();
}

/** 归一化前缀相似度（0–1）；用于「修改版」/重复题识别 */
export function similarity(a: string, b: string): number {
  if (a.length === 0 || b.length === 0) return 0;
  const length = Math.min(a.length, b.length, 80);
  let same = 0;
  for (let i = 0; i < length; i += 1) {
    if (a[i] === b[i]) same += 1;
  }
  return same / length;
}

function inflate(bbox: BBox, by: number): BBox {
  return [bbox[0] - by, bbox[1] - by, bbox[2] + by, bbox[3] + by];
}

function intersects(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/**
 * 红笔 × 选项命中（按 PDF 页归属）。
 *
 * 笔迹 bbox 的 y 常常是一条零高度的线（highlighter stroke 的中心线），
 * 因此按线宽的一半上下扩张后再求交。
 *
 * 只有「该 stroke 只命中一个选项 key」才记为候选；一个 stroke 同时压中
 * 两个选项时视为批注/跨行标记，不计入答案。
 */
export function matchHighlights(
  questions: readonly InventoryQuestion[],
  pages: readonly ExtractedPage[],
): InventoryQuestion[] {
  const strokesByPage = new Map<number, ExtractedStroke[]>(
    pages.map((page) => [page.pdfPage, page.strokes.filter(isRedHighlight)]),
  );

  return questions.map((question) => {
    const relevant: ExtractedStroke[] = [];
    for (let page = question.startPage; page <= question.endPage; page += 1) {
      relevant.push(...(strokesByPage.get(page) ?? []));
    }
    const marks: OptionMark[] = [];
    for (const option of question.options) {
      const colors = new Set<string>();
      for (const stroke of relevant) {
        const inflated = inflate(
          stroke.bbox,
          Math.max(4, stroke.width / 2),
        );
        const hit = option.bboxes.some((bbox) => intersects(inflated, bbox));
        if (!hit) continue;
        const hitKeys = new Set(
          question.options
            .filter((candidate) =>
              candidate.bboxes.some((bbox) => intersects(inflated, bbox)),
            )
            .map((candidate) => candidate.key),
        );
        if (hitKeys.size === 1) colors.add(stroke.color);
      }
      if (colors.size > 0) {
        marks.push({ key: option.key, colors: [...colors] });
      }
    }
    return {
      ...question,
      marks,
      candidates: marks.map((mark) => mark.key),
    };
  });
}

/** 选项命中摘要（清单里用） */
export function summarizeMarks(question: InventoryQuestion): string {
  if (question.marks.length === 0) return "—";
  return question.marks
    .map((mark) => `${mark.key}(${mark.colors.join("/")})`)
    .join(" ");
}

/** 按章统计（题单/验收摘要用） */
export function countByChapter(
  questions: readonly InventoryQuestion[],
): Array<{
  chapter: number;
  title: string;
  complete: number;
  withOptions: number;
  noOptions: number;
  summaries: number;
  pre2000: number;
  candidates: number;
  noRed: number;
}> {
  return LUNZHENG_CHAPTERS.map((range) => {
    const inChapter = questions.filter(
      (question) => question.chapter === range.chapter,
    );
    const complete = inChapter.filter(
      (question) => !question.answerSummary && !question.pre2000,
    );
    const pre2000 = inChapter.filter((question) => question.pre2000);
    const withOptions = complete.filter((question) => question.hasOptions);
    return {
      chapter: range.chapter,
      title: range.title,
      complete: complete.length,
      withOptions: withOptions.length,
      noOptions: complete.filter((question) => !question.hasOptions).length,
      summaries: inChapter.filter((question) => question.answerSummary).length,
      pre2000: pre2000.length,
      candidates: withOptions.filter(
        (question) => question.candidates.length > 0,
      ).length,
      noRed: withOptions.filter((question) => question.candidates.length === 0)
        .length,
    };
  });
}
