/**
 * 数量关系（小P）· 作者稿公共工具（第 1–4 讲共用）
 *
 * 不参与运行时；由 content/shuliang/gen-c*.mjs 调用，读取审计产物
 * source-pages.json / ocr/pNNN.json，生成 src/shuliang-cN-pM.json。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DIR = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(DIR, "src");
mkdirSync(SRC_DIR, { recursive: true });

const sourcePages = JSON.parse(
  readFileSync(path.join(DIR, "source-pages.json"), "utf8"),
);
const questionInventory = JSON.parse(
  readFileSync(path.join(DIR, "question-inventory.json"), "utf8"),
);
const questionById = new Map(
  questionInventory.questions.map((item) => [item.tutorialBlockId, item]),
);

/** 按累计印刷页 1–144 取页；source-pages.json 的唯一权威是 printedPage */
export function pageMeta(printedPage) {
  const page = sourcePages.pages.find(
    (item) => item.printedPage === printedPage,
  );
  if (!page) {
    throw new Error(`source-pages.json 缺少 printedPage ${printedPage}`);
  }
  return page;
}

export const assetOf = (printedPage) => pageMeta(printedPage).asset;

export function ocrOf(printedPage) {
  const page = pageMeta(printedPage);
  const ocrPath = path.join(DIR, page.ocr);
  if (!existsSync(ocrPath)) {
    throw new Error(`OCR 缺失：${page.ocr}（先运行 tutorial:audit:shuliang）`);
  }
  const text = JSON.parse(readFileSync(ocrPath, "utf8")).text;
  return text.trim().length > 0 ? text : "OCR 未识别，仅保留原稿图";
}

/** 段落数组（每段一个 token） */
export const rt = (...paragraphs) => paragraphs.map((text) => [{ text }]);

export const block = (pageId, index) => `${pageId}-b${index}`;

export function pdfPage(pageId, index, printedPage, alt) {
  const page = pageMeta(printedPage);
  return {
    id: `${pageId}-pdf-${String(index).padStart(2, "0")}`,
    type: "pdf-page",
    src: assetOf(printedPage),
    alt,
    pageNumber: printedPage,
    sourceLabel: `原稿 p.${printedPage}（第 ${page.chapter} 讲 · ${page.topic}）`,
    ocrText: ocrOf(printedPage),
    width: page.width,
    height: page.height,
  };
}

/**
 * 互动题。
 * options: [[key, text, note?, tone?], ...]
 * 本轮答案口径统一为「解析原文+复算」。
 */
export function question(pageId, index, data) {
  return {
    id: `${pageId}-q${String(index).padStart(2, "0")}`,
    type: "example-reveal",
    source: data.source,
    title: data.title,
    isRealQuestion: data.isRealQuestion ?? false,
    wrongNotebookEligible: false,
    ...(data.reviewOf ? { reviewOf: data.reviewOf } : {}),
    stem: data.stem,
    ...(data.stemMedia ? { stemMedia: data.stemMedia } : {}),
    options: data.options.map(([key, text, note, tone]) => ({
      key,
      text: [{ text }],
      ...(note ? { note } : {}),
      ...(tone ? { noteTone: tone } : {}),
    })),
    answer: data.answer,
    answerVerified: true,
    answerSource: "解析原文+复算",
    analysis: rt(...data.analysis),
    showAnalysisToggle: true,
    defaultShowAnalysis: false,
  };
}

/** 从 question-inventory.json 取题；blockId 必须与 tutorialBlockId 一致 */
export function inventoryQuestion(blockId) {
  const data = questionById.get(blockId);
  if (!data) throw new Error(`question-inventory.json 缺少 ${blockId}`);
  const sourcePages = Array.isArray(data.sourcePages) ? data.sourcePages : [];
  const pageLabel =
    sourcePages.length > 1
      ? `pp.${sourcePages[0]}–${sourcePages[sourcePages.length - 1]}`
      : `p.${data.printedPage}`;
  return {
    id: blockId,
    type: "example-reveal",
    source: `${data.sourceLabel} · 原稿 ${pageLabel}`,
    title: data.title,
    isRealQuestion: true,
    wrongNotebookEligible: false,
    stem: data.stem,
    ...(data.stemMedia ? { stemMedia: data.stemMedia } : {}),
    options: data.options.map((option) => ({
      key: option.key,
      text: [{ text: option.text }],
      ...(data.optionNotes?.[option.key]
        ? { note: data.optionNotes[option.key] }
        : {}),
      ...(data.optionNotes?.[option.key]
        ? {
            noteTone:
              option.key === data.answer ? "positive" : "negative",
          }
        : {}),
    })),
    answer: data.answer,
    answerVerified: true,
    answerSource: "解析原文+复算",
    analysis: rt(...data.analysis.split("\n").filter(Boolean)),
    showAnalysisToggle: true,
    defaultShowAnalysis: false,
  };
}

export function sectionNav(pageId, items) {
  return {
    title: "本页导航",
    items: items.map(([id, label, target]) => ({
      id: `${pageId}-nav-${id}`,
      label,
      targetBlockId: target,
    })),
  };
}

export function ctaPanel(pageId, actions, content) {
  return {
    id: `${pageId}-cta`,
    type: "cta-panel",
    title: "下一讲",
    content: rt(...content),
    actions,
  };
}

export function writePage(page) {
  const file = path.join(SRC_DIR, `${page.id}.json`);
  writeFileSync(file, `${JSON.stringify(page, null, 2)}\n`, "utf8");
  const questions = page.blocks.filter(
    (item) => item.type === "example-reveal",
  ).length;
  console.log(
    `[gen] ${page.id}: ${page.blocks.length} blocks / ${questions} 题`,
  );
}

/** 只生成指定页（--page N） */
export function wantedPage() {
  const index = process.argv.indexOf("--page");
  return index >= 0 ? Number(process.argv[index + 1]) : null;
}
