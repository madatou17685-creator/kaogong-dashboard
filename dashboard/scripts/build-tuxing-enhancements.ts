/**
 * 图形推理（tuxing）· 深化层生成器（M60）
 *
 * 作者数据（可读、可审）：
 *   content/tuxing/deepening/source-compare.json   TX-D1：36 页来源对照
 *   content/tuxing/deepening/step-drills.json      TX-D2：24 页分步推演
 *   content/tuxing/deepening/option-notes.json     TX-D3：161 题选项 note
 *
 * 产物：
 *   content-enhancements/tuxing/{pageId}.json
 *   content-enhancements/tuxing/manifest.json
 *
 * 只生成增强层，不碰 content/tuxing/src；构建时由 build-tuxing.ts 应用。
 *
 * 用法：
 *   node --experimental-strip-types scripts/build-tuxing-enhancements.ts
 *   node --experimental-strip-types scripts/build-tuxing-enhancements.ts --check
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "tuxing");
const SRC_DIR = path.join(CONTENT_DIR, "src");
const DEEPENING_DIR = path.join(CONTENT_DIR, "deepening");
const ENHANCE_DIR = path.join(ROOT, "content-enhancements", "tuxing");
const MANIFEST = path.join(ENHANCE_DIR, "manifest.json");

const SOURCE_QUOTE_MAX_CHARS = 80;
const SOURCE_QUOTE_RECOMMENDED_CHARS = 60;
const STEP_DRILL_MIN_PAGES = 24;
const STEP_DRILL_MIN_STEPS = 80;

interface SourceQuoteEntry {
  locator: string;
  text: string;
  note?: string;
}

interface SourceCompareEntry {
  pageId: string;
  title: string;
  lecture: SourceQuoteEntry;
  notes: SourceQuoteEntry;
  ourReading: string[];
  difference: string;
}

interface StepOption {
  key: string;
  text: string;
}

interface StepEntry {
  id?: string;
  prompt: string;
  options: StepOption[];
  answer: string;
  explanation: string;
}

interface StepDrillEntry {
  pageId: string;
  title: string;
  intro: string;
  /** "firstQuestionStem"：复用本页首题题干图做参考图；不写则不插参考图 */
  media?: "firstQuestionStem";
  steps: StepEntry[];
  summary?: string;
}

type OptionTone = "positive" | "negative" | "neutral";

interface OptionNote {
  note: string;
  tone: OptionTone;
}

type OptionNotes = Record<string, Record<string, OptionNote>>;

interface RawBlockLike {
  id?: unknown;
  type?: unknown;
  answer?: unknown;
  stemMedia?: { src?: unknown; alt?: unknown } | null;
  [key: string]: unknown;
}

interface RawPageLike {
  id?: unknown;
  blocks?: RawBlockLike[];
  sectionNav?: { items?: Array<{ id?: unknown; [key: string]: unknown }> };
  [key: string]: unknown;
}

type Operation = Record<string, unknown>;

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function textLength(value: string): number {
  return [...value.trim()].length;
}

function paragraphs(lines: readonly string[]): Array<Array<{ text: string }>> {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => [{ text: line }]);
}

function readSourcePages(): Map<string, RawPageLike> {
  const pages = new Map<string, RawPageLike>();
  for (const name of readdirSync(SRC_DIR)
    .filter((item) => item.endsWith(".json"))
    .sort()) {
    const page = readJson<RawPageLike>(path.join(SRC_DIR, name));
    if (typeof page.id !== "string" || page.id.length === 0) {
      throw new Error(`${name}: page.id 缺失`);
    }
    pages.set(page.id, page);
  }
  return pages;
}

function pageBlockIds(page: RawPageLike): Set<string> {
  return new Set(
    (page.blocks ?? [])
      .map((block) => block.id)
      .filter((id): id is string => typeof id === "string"),
  );
}

function pageNavIds(page: RawPageLike): Set<string> {
  return new Set(
    (page.sectionNav?.items ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === "string"),
  );
}

function pickAnchor(page: RawPageLike): {
  op: "insertBefore" | "insertAfter";
  blockId: string;
} {
  const blocks = page.blocks ?? [];
  const firstQuestion = blocks.find((block) => block.type === "example-reveal");
  if (firstQuestion?.id) {
    return { op: "insertBefore", blockId: String(firstQuestion.id) };
  }
  const tip = blocks.find((block) => block.type === "tip");
  if (tip?.id) {
    return { op: "insertBefore", blockId: String(tip.id) };
  }
  const last = blocks[blocks.length - 1];
  if (!last?.id) {
    throw new Error(`${String(page.id)}: 找不到插入锚点`);
  }
  return { op: "insertAfter", blockId: String(last.id) };
}

function validateSourceEntry(entry: SourceCompareEntry): string[] {
  const problems: string[] = [];
  if (typeof entry.pageId !== "string" || entry.pageId.length === 0) {
    problems.push("pageId 为空");
    return problems;
  }
  if (typeof entry.title !== "string" || entry.title.trim().length === 0) {
    problems.push(`${entry.pageId}: title 为空`);
  }
  for (const [key, quote] of [
    ["lecture", entry.lecture],
    ["notes", entry.notes],
  ] as const) {
    if (!quote || typeof quote !== "object") {
      problems.push(`${entry.pageId}: ${key} 不是对象`);
      continue;
    }
    if (typeof quote.locator !== "string" || quote.locator.trim().length === 0) {
      problems.push(`${entry.pageId}: ${key}.locator 为空`);
    }
    if (typeof quote.text !== "string" || quote.text.trim().length === 0) {
      problems.push(`${entry.pageId}: ${key}.text 为空`);
      continue;
    }
    const length = textLength(quote.text);
    if (length > SOURCE_QUOTE_MAX_CHARS) {
      problems.push(
        `${entry.pageId}: ${key}.text ${length} 字，超过 ${SOURCE_QUOTE_MAX_CHARS} 字上限`,
      );
    } else if (length > SOURCE_QUOTE_RECOMMENDED_CHARS) {
      console.warn(
        `[warn] ${entry.pageId}: ${key}.text ${length} 字，建议 ≤${SOURCE_QUOTE_RECOMMENDED_CHARS} 字`,
      );
    }
  }
  if (!Array.isArray(entry.ourReading) || entry.ourReading.length === 0) {
    problems.push(`${entry.pageId}: ourReading 为空`);
  }
  if (typeof entry.difference !== "string" || entry.difference.trim().length === 0) {
    problems.push(`${entry.pageId}: difference 为空`);
  }
  return problems;
}

function validateStepEntry(entry: StepDrillEntry, page: RawPageLike | undefined): string[] {
  const problems: string[] = [];
  if (typeof entry.pageId !== "string" || entry.pageId.length === 0) {
    problems.push("pageId 为空");
    return problems;
  }
  if (!page) {
    problems.push(`${entry.pageId}: src 页面不存在`);
  }
  if (typeof entry.title !== "string" || entry.title.trim().length === 0) {
    problems.push(`${entry.pageId}: title 为空`);
  }
  if (typeof entry.intro !== "string" || entry.intro.trim().length === 0) {
    problems.push(`${entry.pageId}: intro 为空`);
  }
  if (!Array.isArray(entry.steps) || entry.steps.length < 2) {
    problems.push(`${entry.pageId}: steps 少于 2 步`);
    return problems;
  }
  if (entry.steps.length > 12) {
    problems.push(`${entry.pageId}: steps 超过 12 步`);
  }
  const stepIds = new Set<string>();
  const answers: string[] = [];
  for (const [index, step] of entry.steps.entries()) {
    if (!step || typeof step !== "object") {
      problems.push(`${entry.pageId}: steps[${index}] 不是对象`);
      continue;
    }
    if (step.id !== undefined) {
      if (typeof step.id !== "string" || step.id.trim().length === 0) {
        problems.push(`${entry.pageId}: steps[${index}].id 为空`);
      } else if (stepIds.has(step.id)) {
        problems.push(`${entry.pageId}: steps[${index}].id 重复：${step.id}`);
      } else {
        stepIds.add(step.id);
      }
    }
    if (typeof step.prompt !== "string" || step.prompt.trim().length === 0) {
      problems.push(`${entry.pageId}: steps[${index}].prompt 为空`);
    }
    const options = Array.isArray(step.options) ? step.options : [];
    if (options.length < 2 || options.length > 5) {
      problems.push(`${entry.pageId}: steps[${index}].options 必须 2–5 个`);
    }
    const keys = new Set<string>();
    for (const [optionIndex, option] of options.entries()) {
      if (!option || typeof option !== "object") {
        problems.push(`${entry.pageId}: steps[${index}].options[${optionIndex}] 不是对象`);
        continue;
      }
      if (typeof option.key !== "string" || option.key.trim().length === 0) {
        problems.push(`${entry.pageId}: steps[${index}].options[${optionIndex}].key 为空`);
      } else if (keys.has(option.key)) {
        problems.push(`${entry.pageId}: steps[${index}] 选项 key 重复：${option.key}`);
      } else {
        keys.add(option.key);
      }
      if (typeof option.text !== "string" || option.text.trim().length === 0) {
        problems.push(`${entry.pageId}: steps[${index}].options[${optionIndex}].text 为空`);
      }
    }
    if (typeof step.answer !== "string" || !keys.has(step.answer)) {
      problems.push(`${entry.pageId}: steps[${index}].answer 不在 options[].key`);
    } else {
      answers.push(step.answer);
    }
    if (
      typeof step.explanation !== "string" ||
      step.explanation.trim().length === 0
    ) {
      problems.push(`${entry.pageId}: steps[${index}].explanation 为空`);
    }
  }
  if (answers.length >= 2 && answers.every((answer) => answer === answers[0])) {
    problems.push(`${entry.pageId}: 所有步骤答案都是 ${answers[0]}（要求轮转）`);
  }
  if (entry.media !== undefined && entry.media !== "firstQuestionStem") {
    problems.push(`${entry.pageId}: media 只支持 "firstQuestionStem"`);
  }
  if (entry.media === "firstQuestionStem") {
    const hasStem = (page?.blocks ?? []).some(
      (block) =>
        block.type === "example-reveal" &&
        typeof block.stemMedia?.src === "string" &&
        typeof block.stemMedia?.alt === "string",
    );
    if (!hasStem) {
      problems.push(`${entry.pageId}: media=firstQuestionStem，但首题没有 stemMedia`);
    }
  }
  return problems;
}

function validateOptionNotes(
  notes: OptionNotes,
  questionPage: Map<string, RawPageLike>,
): string[] {
  const problems: string[] = [];
  const entries = Object.entries(notes);
  if (entries.length !== 161) {
    problems.push(`option-notes 覆盖 ${entries.length} 题，期望 161`);
  }
  for (const [blockId, options] of entries) {
    const page = questionPage.get(blockId);
    if (!page) {
      problems.push(`${blockId}: 不是有效的 example-reveal block`);
      continue;
    }
    const block = (page.blocks ?? []).find((item) => item.id === blockId);
    if (!block) {
      problems.push(`${blockId}: src 页面里找不到该 block`);
      continue;
    }
    const keys = Object.keys(options).sort().join("");
    if (keys !== "ABCD") {
      problems.push(`${blockId}: 选项 key=${keys}，期望 ABCD`);
    }
    const positiveKeys: string[] = [];
    for (const [key, value] of Object.entries(options)) {
      if (!value || typeof value !== "object") {
        problems.push(`${blockId} ${key}: note 不是对象`);
        continue;
      }
      if (typeof value.note !== "string" || value.note.trim().length === 0) {
        problems.push(`${blockId} ${key}: note 为空`);
        continue;
      }
      if (textLength(value.note) > 60) {
        problems.push(`${blockId} ${key}: note ${textLength(value.note)} 字，超过 60`);
      }
      if (
        value.tone !== "positive" &&
        value.tone !== "negative" &&
        value.tone !== "neutral"
      ) {
        problems.push(`${blockId} ${key}: tone 非法`);
      }
      if (value.tone === "positive") positiveKeys.push(key);
    }
    if (positiveKeys.length !== 1) {
      problems.push(
        `${blockId}: positive ${positiveKeys.length} 个（期望 1 个）`,
      );
    } else if (
      typeof block.answer === "string" &&
      positiveKeys[0] !== block.answer
    ) {
      problems.push(
        `${blockId}: positive=${positiveKeys[0]} 与 answer=${block.answer} 不一致`,
      );
    }
  }
  return problems;
}

function buildSourceOps(
  entry: SourceCompareEntry,
  page: RawPageLike,
): Operation[] {
  const blockId = `${entry.pageId}-sc01`;
  const existing = pageBlockIds(page);
  if (existing.has(blockId)) {
    throw new Error(`${entry.pageId}: 生成的 block id 与页面冲突：${blockId}`);
  }

  const navId = `${entry.pageId}-nav-source`;
  const navItems = page.sectionNav?.items ?? [];
  if (pageNavIds(page).has(navId)) {
    throw new Error(`${entry.pageId}: 生成的 nav id 与页面冲突：${navId}`);
  }

  const anchor = pickAnchor(page);
  const block = {
    id: blockId,
    type: "source-compare",
    title: entry.title,
    leftTitle: "两本原稿怎么说",
    rightTitle: "本站怎么讲",
    quotes: [
      {
        sourceName: "刘义恒讲义",
        sourceKind: "primary",
        locator: entry.lecture.locator,
        text: entry.lecture.text,
        ...(entry.lecture.note ? { note: entry.lecture.note } : {}),
      },
      {
        sourceName: "刘义恒笔记",
        sourceKind: "secondary",
        locator: entry.notes.locator,
        text: entry.notes.text,
        ...(entry.notes.note ? { note: entry.notes.note } : {}),
      },
    ],
    ourReading: paragraphs(entry.ourReading),
    difference: paragraphs([entry.difference]),
  };

  const firstNavId = navItems[0]?.id;
  return [
    { op: anchor.op, blockId: anchor.blockId, blocks: [block] },
    {
      op: "navInsert",
      ...(typeof firstNavId === "string" ? { after: firstNavId } : {}),
      item: {
        id: navId,
        label: "来源对照",
        targetBlockId: blockId,
      },
    },
  ];
}

function buildStepDrillOps(
  entry: StepDrillEntry,
  page: RawPageLike,
  sourceBlockId: string,
): Operation[] {
  const drillId = `${entry.pageId}-sd01`;
  const existing = pageBlockIds(page);
  if (existing.has(drillId)) {
    throw new Error(`${entry.pageId}: 生成的 block id 与页面冲突：${drillId}`);
  }
  const navId = `${entry.pageId}-nav-drill`;
  if (pageNavIds(page).has(navId)) {
    throw new Error(`${entry.pageId}: 生成的 nav id 与页面冲突：${navId}`);
  }

  const blocks: Record<string, unknown>[] = [];
  if (entry.media === "firstQuestionStem") {
    const question = (page.blocks ?? []).find(
      (block) =>
        block.type === "example-reveal" &&
        typeof block.stemMedia?.src === "string" &&
        typeof block.stemMedia?.alt === "string",
    );
    const media = question?.stemMedia;
    if (!media || typeof media.src !== "string" || typeof media.alt !== "string") {
      throw new Error(`${entry.pageId}: 找不到首题 stemMedia`);
    }
    blocks.push({
      id: `${entry.pageId}-sdref01`,
      type: "media",
      title: "推演参考图（首题题干）",
      src: media.src,
      alt: media.alt,
      caption: "先对照这张图，再逐步判断；每步只回答一个问题。",
      maxWidth: "min(44rem, 100%)",
    });
  }

  blocks.push({
    id: drillId,
    type: "step-drill",
    title: entry.title,
    intro: paragraphs([entry.intro]),
    steps: entry.steps.map((step, index) => ({
      id: step.id ?? `s${index + 1}`,
      prompt: step.prompt,
      options: step.options.map((option) => ({
        key: option.key,
        text: option.text,
      })),
      answer: step.answer,
      explanation: paragraphs([step.explanation]),
    })),
    ...(entry.summary ? { summary: paragraphs([entry.summary]) } : {}),
  });

  return [
    {
      op: "insertAfter",
      blockId: sourceBlockId,
      blocks,
    },
    {
      op: "navInsert",
      after: `${entry.pageId}-nav-source`,
      item: {
        id: navId,
        label: "跟做推演",
        targetBlockId: drillId,
      },
    },
  ];
}

function main(): void {
  const check = process.argv.includes("--check");
  const sourceFile = path.join(DEEPENING_DIR, "source-compare.json");
  const stepFile = path.join(DEEPENING_DIR, "step-drills.json");
  if (!existsSync(sourceFile)) {
    throw new Error(`缺少作者数据：${sourceFile}`);
  }
  const sourceEntries = readJson<SourceCompareEntry[]>(sourceFile);
  if (!Array.isArray(sourceEntries)) {
    throw new Error("source-compare.json 必须是数组");
  }
  if (sourceEntries.length !== 36) {
    throw new Error(`source-compare 条目 ${sourceEntries.length}，期望 36`);
  }
  const stepEntries = existsSync(stepFile)
    ? readJson<StepDrillEntry[]>(stepFile)
    : [];
  if (!Array.isArray(stepEntries)) {
    throw new Error("step-drills.json 必须是数组");
  }
  const optionFile = path.join(DEEPENING_DIR, "option-notes.json");
  const optionNotes = existsSync(optionFile)
    ? readJson<OptionNotes>(optionFile)
    : {};
  if (
    optionNotes !== null &&
    (typeof optionNotes !== "object" || Array.isArray(optionNotes))
  ) {
    throw new Error("option-notes.json 必须是对象");
  }

  const pages = readSourcePages();
  const questionPage = new Map<string, RawPageLike>();
  for (const page of pages.values()) {
    for (const block of page.blocks ?? []) {
      if (block.type === "example-reveal" && typeof block.id === "string") {
        questionPage.set(block.id, page);
      }
    }
  }
  const problems: string[] = [];
  const sourceSeen = new Set<string>();
  for (const entry of sourceEntries) {
    if (sourceSeen.has(entry.pageId)) problems.push(`${entry.pageId}: 来源对照重复`);
    sourceSeen.add(entry.pageId);
    if (!pages.has(entry.pageId)) {
      problems.push(`${entry.pageId}: src 页面不存在`);
    }
    problems.push(...validateSourceEntry(entry));
  }
  const stepSeen = new Set<string>();
  for (const entry of stepEntries) {
    if (stepSeen.has(entry.pageId)) problems.push(`${entry.pageId}: 分步推演重复`);
    stepSeen.add(entry.pageId);
    problems.push(...validateStepEntry(entry, pages.get(entry.pageId)));
  }
  if (stepEntries.length < STEP_DRILL_MIN_PAGES) {
    problems.push(
      `分步推演 ${stepEntries.length} 页，期望 ≥${STEP_DRILL_MIN_PAGES} 页`,
    );
  }
  const totalSteps = stepEntries.reduce((sum, entry) => sum + entry.steps.length, 0);
  if (totalSteps < STEP_DRILL_MIN_STEPS) {
    problems.push(`分步推演 ${totalSteps} 步，期望 ≥${STEP_DRILL_MIN_STEPS} 步`);
  }
  problems.push(...validateOptionNotes(optionNotes, questionPage));
  if (problems.length > 0) {
    console.error("作者数据校验失败：");
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }

  const opsByPage = new Map<string, Operation[]>();
  const addOps = (pageId: string, ops: Operation[]) => {
    const current = opsByPage.get(pageId) ?? [];
    current.push(...ops);
    opsByPage.set(pageId, current);
  };

  for (const entry of sourceEntries) {
    const page = pages.get(entry.pageId);
    if (!page) throw new Error(`${entry.pageId}: src 页面不存在`);
    addOps(entry.pageId, buildSourceOps(entry, page));
  }
  for (const entry of stepEntries) {
    const page = pages.get(entry.pageId);
    if (!page) throw new Error(`${entry.pageId}: src 页面不存在`);
    const sourceBlockId = `${entry.pageId}-sc01`;
    if (!pageBlockIds(page).has(sourceBlockId)) {
      // source-compare 由增强层插入，不在 src 里；这里只确认有来源对照条目
      if (!sourceSeen.has(entry.pageId)) {
        throw new Error(`${entry.pageId}: 分步推演页没有来源对照，缺少插入锚点`);
      }
    }
    addOps(entry.pageId, buildStepDrillOps(entry, page, sourceBlockId));
  }
  for (const [blockId, options] of Object.entries(optionNotes)) {
    const page = questionPage.get(blockId);
    if (!page || typeof page.id !== "string") {
      throw new Error(`${blockId}: 选项 note 找不到页面`);
    }
    addOps(
      page.id,
      Object.entries(options).map(([optionKey, value]) => ({
        op: "updateOption",
        blockId,
        optionKey,
        set: { note: value.note, noteTone: value.tone },
      })),
    );
  }

  const files = sourceEntries.map((entry) => `${entry.pageId}.json`);
  for (const [pageId, operations] of opsByPage) {
    if (!check) {
      writeJson(path.join(ENHANCE_DIR, `${pageId}.json`), {
        pageId,
        operations,
      });
    }
  }
  if (!check) {
    writeJson(MANIFEST, files);
  }

  const noQuestion = sourceEntries.filter((entry) => {
    const page = pages.get(entry.pageId);
    return !(page?.blocks ?? []).some((block) => block.type === "example-reveal");
  });
  const optionCount = Object.values(optionNotes).reduce(
    (sum, options) => sum + Object.keys(options).length,
    0,
  );
  console.log(
    `${check ? "[check] " : ""}source-compare ${sourceEntries.length}/36 页；` +
      `step-drill ${stepEntries.length}/${pages.size} 页 / ${totalSteps} 步；` +
      `option-note ${Object.keys(optionNotes).length}/161 题 / ${optionCount} 条；` +
      `无例题页按 tip 前插入 ${noQuestion.length} 页：` +
      noQuestion.map((entry) => entry.pageId).join("、"),
  );
  if (!check) {
    console.log(`manifest: ${files.length} 个文件 → ${MANIFEST}`);
  }
}

main();
