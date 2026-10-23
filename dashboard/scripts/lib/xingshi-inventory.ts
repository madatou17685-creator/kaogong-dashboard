/**
 * 形式逻辑 · 源 PDF 提取结果的纯函数（作者工具，不参与运行时）
 *
 * 输入来自 scripts/pdf/extract-xingshi.py 的 JSON：
 *  - 印刷层 / 手写 OCR 层已按字体拆开
 *  - 荧光笔笔迹（矢量 stroke）带 bbox 与颜色
 *
 * 这里只做「题面切分 / 选项切分 / 荧光笔命中 / 去重 / 章节映射」，
 * 不读文件、不写文件，便于 node --test 直接覆盖。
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

export interface ExtractedHighlight {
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
  lines: ExtractedLine[];
  highlights: ExtractedHighlight[];
}

export interface FlatLine {
  pdfPage: number;
  text: string;
  bbox: BBox;
  size: number;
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

export type QuestionKind = "example" | "exam" | "drill";

export interface InventoryQuestion {
  id: string;
  index: number;
  kind: QuestionKind;
  label: string;
  startPage: number;
  endPage: number;
  stem: string;
  options: InventoryOption[];
  hasOptions: boolean;
  marks: OptionMark[];
  /** 荧光笔命中的选项 key；恰好一个时即答案候选 */
  candidates: string[];
  /** 选项之后的讲解/追问（问 1：… / （1）…），只供写作参考 */
  trailing: string[];
  /** 与前面某题题干高度重复时指向那题的 id */
  duplicateOf: string | null;
  /** 截断后的题干，供清单/写作参照 */
  preview: string;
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

const NOISE_TEXTS = new Set(["笔记：", "笔记", "笔记:"]);

/** 行首的题目标记：例题 / 范例 / 问 / 年份地区 */
const QUESTION_START =
  /^【\s*(例题\s*\d*(?:\.\d+)?|范例\s*[\d.]*|问\s*\d+|\d{4}\s*[.．·—-]?\s*[^】]{0,16})\s*】/u;

/** 选项之后的「问 N：」/「（1）」/「Ⅰ.」/讲解段落，不再并入选项 */
const BACK_TO_STEM =
  /^(问\s*\d*\s*[：:]|问[：:]|（\d+）|Ⅰ\.|Ⅱ\.|Ⅲ\.|Ⅳ\.|通过以上|注意|【)/u;

/** 选项文本以这些标点收尾时，认为该选项已完整 */
const OPTION_END = /[。！？；：”’」』）)\]]$/u;

/** 纯数字页脚 */
const PAGE_NUMBER = /^\s*\d{1,3}\s*$/u;

/** 章节 / 小节标题 */
const CHAPTER_HEADING = /^第([一二三四五六七八九十]+)章/u;
const SECTION_HEADING = /^(\d+)\.(\d+)(?:\s|$)/u;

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

function unionBBox(boxes: BBox[]): BBox {
  const first = boxes[0];
  if (!first) return [0, 0, 0, 0];
  let [x0, y0, x1, y1] = first;
  for (const box of boxes.slice(1)) {
    x0 = Math.min(x0, box[0]);
    y0 = Math.min(y0, box[1]);
    x1 = Math.max(x1, box[2]);
    y1 = Math.max(y1, box[3]);
  }
  return [x0, y0, x1, y1];
}

function isNoiseLine(line: FlatLine, page: ExtractedPage | undefined): boolean {
  const text = line.text.trim();
  if (text.length === 0) return true;
  if (NOISE_TEXTS.has(text)) return true;
  if (text.startsWith("笔记：")) return true;
  if (PAGE_NUMBER.test(text)) {
    const height = page?.heightPt ?? 842;
    if (line.y > height * 0.86) return true;
    // 页码行也可能被归到别的 y；只过滤与 page.printedPage 文本一致的行
    if (page?.printedPageRaw && text === page.printedPageRaw.trim()) return true;
  }
  return false;
}

/** 把逐页提取结果摊平成阅读序的印刷行（去掉页脚页码 / 笔记栏标签） */
export function flattenPrintedLines(pages: readonly ExtractedPage[]): FlatLine[] {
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
        y: line.bbox[1],
        x: line.bbox[0],
      };
      if (isNoiseLine(flat, byPage.get(page.pdfPage))) continue;
      out.push(flat);
    }
  }
  // 同一行内多个文本块：按 y 再按 x；y 容差 1pt，避免基线微差打乱顺序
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
): Array<FlatLine & { color: string }> {
  const out: Array<FlatLine & { color: string }> = [];
  for (const page of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    for (const line of page.lines) {
      if (line.kind !== "hand") continue;
      out.push({
        pdfPage: page.pdfPage,
        text: line.text,
        bbox: line.bbox,
        size: line.size,
        y: line.bbox[1],
        x: line.bbox[0],
        color: line.color,
      });
    }
  }
  return out;
}

function isQuestionStart(text: string): boolean {
  return QUESTION_START.test(text.trim());
}

function isChapterHeading(line: FlatLine): boolean {
  return CHAPTER_HEADING.test(line.text.trim()) && line.size >= 15;
}

function isSectionHeading(line: FlatLine): boolean {
  return SECTION_HEADING.test(line.text.trim()) && line.size >= 14.5;
}

/** 题干/选项里出现这些行时视为结构边界 */
function isStructuralLine(line: FlatLine): boolean {
  return isChapterHeading(line) || isSectionHeading(line);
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
    const next = trimmed[i + 1] ?? "";
    if (!/[.．、]/.test(next)) continue;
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
    // 并排选项共享同一行 bbox：按字符位置估算各自横向范围，供荧光笔匹配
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

/** 一行是否以选项字母开头（含并排选项） */
export function startsWithOption(text: string): boolean {
  return splitOptionLine(text, [0, 0, 0, 0]).length > 0;
}

function labelOf(startText: string): { kind: QuestionKind; label: string } {
  const match = startText.trim().match(QUESTION_START);
  const inner = (match?.[1] ?? "").trim();
  if (inner.startsWith("例题")) {
    return { kind: "example", label: inner };
  }
  if (inner.startsWith("范例")) {
    return { kind: "drill", label: inner };
  }
  if (inner.startsWith("问")) {
    return { kind: "drill", label: inner };
  }
  return { kind: "exam", label: inner };
}

export interface ParseOptions {
  /** 与之前题干重复度阈值（0–1），默认 0.9 */
  duplicateThreshold?: number;
}

/**
 * 按阅读序切分题目。
 *
 * 规则：
 *  - 题目从 `【例题…】/【范例…】/【问N】/【年份.地区】` 开始；
 *  - 选项行可并排多个，也可跨行续写；
 *  - 下一题 / 章节标题 结束当前题；
 *  - 无选项的范例保留 hasOptions=false（写作时降级为讲解块）。
 */
export function parseQuestions(
  lines: readonly FlatLine[],
  options: ParseOptions = {},
): InventoryQuestion[] {
  const threshold = options.duplicateThreshold ?? 0.9;
  const questions: InventoryQuestion[] = [];

  let current: {
    kind: QuestionKind;
    label: string;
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
      questions.push({
        id: "",
        index: questions.length,
        kind: current.kind,
        label: current.label,
        startPage: current.startPage,
        endPage: current.endPage,
        stem,
        options: current.options,
        hasOptions: current.options.length > 0,
        trailing: current.trailing,
        marks: [],
        candidates: [],
        duplicateOf: null,
        preview: stem.slice(0, 64),
      });
    }
    current = null;
  };

  for (const line of lines) {
    const text = line.text.trim();
    if (text.length === 0) continue;
    if (isStructuralLine(line)) {
      flush();
      continue;
    }
    if (isQuestionStart(text)) {
      flush();
      const meta = labelOf(text);
      current = {
        kind: meta.kind,
        label: meta.label,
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
        // 折行续写：选项还没收尾，接到上一个选项
        lastOption.text += text;
        lastOption.bboxes.push(line.bbox);
        continue;
      }
      // 选项之后的追问 / 讲解：单独记录，不并入选项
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

  // 去重：题干归一化后比较前缀相似度，指向更早的那道题
  const seen: InventoryQuestion[] = [];
  for (const question of withIds) {
    const normalized = normalizeStem(question.stem);
    for (const previous of seen) {
      if (similarity(normalized, normalizeStem(previous.stem)) >= threshold) {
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

/** 归一化前缀相似度（0–1）；用于「修改版」重复题识别 */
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
 * 荧光笔 × 选项命中（按 PDF 页归属）。
 *
 * 笔迹 bbox 的 y 常常是一条零高度的线（highlighter stroke 的中心线），
 * 因此按线宽的一半上下扩张后再求交。
 */
export function matchHighlights(
  questions: readonly InventoryQuestion[],
  pages: readonly ExtractedPage[],
): InventoryQuestion[] {
  const highlightsByPage = new Map<number, ExtractedHighlight[]>(
    pages.map((page) => [page.pdfPage, page.highlights]),
  );

  return questions.map((question) => {
    const relevant: ExtractedHighlight[] = [];
    for (let page = question.startPage; page <= question.endPage; page += 1) {
      relevant.push(...(highlightsByPage.get(page) ?? []));
    }
    const marks: OptionMark[] = [];
    for (const option of question.options) {
      const colors = new Set<string>();
      for (const highlight of relevant) {
        const inflated = inflate(
          highlight.bbox,
          Math.max(4, highlight.width / 2),
        );
        const hit = option.bboxes.some((bbox) => intersects(inflated, bbox));
        if (hit) colors.add(highlight.color);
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

/** 章节 / 小节标题 */
export function detectHeadings(pages: readonly ExtractedPage[]): HeadingHit[] {
  const hits: HeadingHit[] = [];
  for (const page of [...pages].sort((a, b) => a.pdfPage - b.pdfPage)) {
    for (const line of page.lines) {
      if (line.kind !== "printed") continue;
      const text = line.text.trim();
      const chapterMatch = text.match(CHAPTER_HEADING);
      if (chapterMatch && line.size >= 15 && !text.includes("课程章节")) {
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
      const sectionMatch = text.match(SECTION_HEADING);
      if (sectionMatch && line.size >= 14.5) {
        hits.push({
          pdfPage: page.pdfPage,
          y: line.bbox[1],
          size: line.size,
          text,
          kind: "section",
          chapter: Number(sectionMatch[1]),
          section: `${sectionMatch[1]}.${sectionMatch[2]}`,
        });
      }
    }
  }
  return hits;
}

export interface ChapterRange {
  chapter: number;
  title: string;
  startPage: number;
  endPage: number;
  questionCount: number;
  sections: Array<{ section: string; title: string; pages: number[] }>;
}

/** 章节 → PDF 页码范围 + 题数；标题取章节标题行去掉「第 N 章：」 */
export function buildChapterRanges(
  pages: readonly ExtractedPage[],
  questions: readonly InventoryQuestion[],
  headings: readonly HeadingHit[],
): ChapterRange[] {
  const chapters = headings
    .filter((heading) => heading.kind === "chapter" && heading.chapter !== null)
    .sort((a, b) => a.pdfPage - b.pdfPage);
  const lastPage = pages.reduce((max, page) => Math.max(max, page.pdfPage), 0);

  return chapters.map((heading, index) => {
    const next = chapters[index + 1];
    const startPage = heading.pdfPage;
    const endPage = next ? next.pdfPage - 1 : lastPage;
    const title = heading.text.replace(/^第[一二三四五六七八九十]+章\s*[：:]?/u, "").trim();
    const sections = headings
      .filter(
        (item) =>
          item.kind === "section" &&
          item.pdfPage >= startPage &&
          item.pdfPage <= endPage,
      )
      .map((item) => ({
        section: item.section ?? "",
        title: item.text.replace(/^\d+\.\d+\s*/u, "").trim(),
        pages: [item.pdfPage],
      }));
    const merged: Array<{ section: string; title: string; pages: number[] }> = [];
    for (const section of sections) {
      const previous = merged[merged.length - 1];
      if (previous && previous.section === section.section) {
        previous.pages.push(...section.pages);
      } else {
        merged.push(section);
      }
    }
    const questionCount = questions.filter(
      (question) =>
        question.startPage >= startPage && question.startPage <= endPage,
    ).length;
    return {
      chapter: heading.chapter ?? 0,
      title,
      startPage,
      endPage,
      questionCount,
      sections: merged,
    };
  });
}

export interface PageMeta {
  pdfPage: number;
  printedPage: number | null;
  part: number;
  chapter: number | null;
  section: string | null;
}

/**
 * 每一页的册/章/节归属。
 * 页脚页码重排 → 新的一册（part +1）。
 */
export function buildPageMeta(
  pages: readonly ExtractedPage[],
  headings: readonly HeadingHit[],
): PageMeta[] {
  const sorted = [...pages].sort((a, b) => a.pdfPage - b.pdfPage);
  const chapterHits = headings.filter((heading) => heading.kind === "chapter");
  const sectionHits = headings.filter((heading) => heading.kind === "section");

  let part = 1;
  let previousPrinted: number | null = null;
  const out: PageMeta[] = [];

  for (const page of sorted) {
    // 页脚页码只增不减；一旦回退就是新的一册
    if (
      previousPrinted !== null &&
      page.printedPage !== null &&
      page.printedPage < previousPrinted
    ) {
      part += 1;
    }
    if (page.printedPage !== null) previousPrinted = page.printedPage;

    const chapterHit = [...chapterHits]
      .filter((hit) => hit.pdfPage <= page.pdfPage)
      .at(-1);
    const sectionHit = [...sectionHits]
      .filter((hit) => hit.pdfPage <= page.pdfPage)
      .at(-1);

    out.push({
      pdfPage: page.pdfPage,
      printedPage: page.printedPage,
      part,
      chapter: chapterHit?.chapter ?? null,
      section: sectionHit?.section ?? null,
    });
  }
  return out;
}

/** 选项命中摘要（清单里用） */
export function summarizeMarks(question: InventoryQuestion): string {
  if (question.marks.length === 0) return "—";
  return question.marks
    .map((mark) => `${mark.key}(${mark.colors.join("/")})`)
    .join(" ");
}
