/**
 * 论证逻辑（薛睿）· 作者期生成器公共函数（M12.2a）
 *
 * 只读 content/lunzheng/ 下的审计产物，写 src/*.json。
 * 不参与运行时；不引入 @kg/tutorial，避免把构建逻辑耦合进内容包。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONTENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(CONTENT_DIR, "src");

const inventory = JSON.parse(
  readFileSync(path.join(CONTENT_DIR, "question-inventory.json"), "utf8"),
);
const sourcePages = JSON.parse(
  readFileSync(path.join(CONTENT_DIR, "source-pages.json"), "utf8"),
);
const questionsById = new Map(
  inventory.questions.map((question) => [question.id, question]),
);
const pagesByNumber = new Map(
  sourcePages.pages.map((page) => [page.pdfPage, page]),
);

export function question(id) {
  const found = questionsById.get(id);
  if (!found) throw new Error(`question-inventory 里没有 ${id}`);
  return found;
}

/** 单段富文本 */
export function t(text) {
  return [{ text }];
}

/** 多段富文本 */
export function p(...texts) {
  return texts.map((text) => t(text));
}

export function stripLabels(stem, labels) {
  let out = stem.trim();
  for (const label of labels) {
    const prefix = `【${label}】`;
    if (out.startsWith(prefix)) out = out.slice(prefix.length).trim();
  }
  return out;
}

export function stripOptionKey(text) {
  return text.replace(/^[A-E]\s*[.．、]\s*/u, "").trim();
}

function ocrText(pageNumber) {
  const file = path.join(
    CONTENT_DIR,
    "ocr",
    `p${String(pageNumber).padStart(3, "0")}.json`,
  );
  if (!existsSync(file)) return "";
  const ocr = JSON.parse(readFileSync(file, "utf8"));
  return typeof ocr.text === "string" ? ocr.text.trim() : "";
}

/** 原稿页块：src / pageNumber / width / height 全部来自 source-pages.json */
export function pdfBlock(pageId, pageNumber, index) {
  const meta = pagesByNumber.get(pageNumber);
  if (!meta) throw new Error(`source-pages.json 里没有第 ${pageNumber} 页`);
  return {
    id: `${pageId}-pdf-${String(index + 1).padStart(2, "0")}`,
    type: "pdf-page",
    title: `原稿 p${pageNumber}`,
    src: meta.asset,
    alt: `论证逻辑原稿 PDF 第 ${pageNumber} 页`,
    pageNumber,
    sourceLabel: `原稿 PDF p${pageNumber}`,
    caption: t(`原稿 p${pageNumber}（PDF 顺序页）`),
    ocrText: ocrText(pageNumber),
    width: meta.width,
    height: meta.height,
  };
}

/**
 * 例题块。
 *
 * - q：question-inventory 里的题
 * - answer / analysis / notes 由作者逐题写
 * - notes: { A: ["note", "positive"|"negative"|"neutral"], ... }
 */
export function exampleBlock({
  pageId,
  q,
  answer,
  analysis,
  notes = {},
  answerSource = "highlight+logic",
}) {
  const pageRange =
    q.startPage === q.endPage
      ? `p${q.startPage}`
      : `pp.${q.startPage}–${q.endPage}`;
  const options = q.options.map((option) => {
    const note = notes[option.key];
    return {
      key: option.key,
      text: t(stripOptionKey(option.text)),
      ...(note ? { note: note[0], noteTone: note[1] } : {}),
    };
  });
  return {
    id: `${pageId}-${q.id}`,
    type: "example-reveal",
    source: `${q.labels.join(" / ")} · 原稿 ${pageRange}`,
    isRealQuestion: true,
    stem: t(stripLabels(q.stem, q.labels)),
    options,
    answer,
    analysis: p(...analysis),
    answerVerified: true,
    answerSource,
  };
}

export function accordionBlock({ id, title, items }) {
  return {
    id,
    type: "accordion",
    title,
    items: items.map((item) => ({
      title: item.title,
      summary: item.summary,
      content: p(...item.content),
    })),
  };
}

/** 结构拆解互动块（M12.3） */
export function argumentStructureBlock({
  id,
  title,
  prompt,
  direction,
  segments,
  explanation,
}) {
  return {
    id,
    type: "argument-structure",
    ...(title ? { title } : {}),
    ...(prompt ? { prompt } : {}),
    ...(direction ? { direction } : {}),
    segments: segments.map((segment) => ({
      id: segment.id,
      text: typeof segment.text === "string" ? t(segment.text) : segment.text,
      role: segment.role,
    })),
    explanation: p(...explanation),
  };
}

/** 分类互动块（M12.3） */
export function argumentSortBlock({
  id,
  title,
  prompt,
  buckets,
  items,
  explanation,
}) {
  return {
    id,
    type: "argument-sort",
    ...(title ? { title } : {}),
    ...(prompt ? { prompt } : {}),
    buckets,
    items: items.map((item) => ({
      id: item.id,
      text: typeof item.text === "string" ? t(item.text) : item.text,
      bucket: item.bucket,
      ...(item.note
        ? { note: typeof item.note === "string" ? t(item.note) : item.note }
        : {}),
    })),
    explanation: p(...explanation),
  };
}

export function writePage(page) {
  mkdirSync(SRC_DIR, { recursive: true });
  writeFileSync(
    path.join(SRC_DIR, `${page.id}.json`),
    `${JSON.stringify(page, null, 2)}\n`,
    "utf8",
  );
  console.log(`[gen] ${page.id}: ${page.blocks.length} blocks`);
}
