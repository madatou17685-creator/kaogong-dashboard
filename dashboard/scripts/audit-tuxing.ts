import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content", "tuxing");

interface Asset {
  src: string;
  width: number;
  height: number;
}

interface TextOption {
  key: string;
  text: string;
}

interface Question {
  id: string;
  printedPage: number;
  titlePage?: number;
  number: number | null;
  special?: boolean;
  section: string;
  topic: string;
  answer: string | null;
  answerSource: string | null;
  optionKind: "image" | "text";
  labels: string[];
  options?: TextOption[];
  assets: {
    stem?: Asset;
    options?: Record<string, Asset>;
    analysis?: Asset;
  };
  cropMethod: string;
  crossPage?: boolean;
  warnings?: string[];
}

interface Inventory {
  scope: string;
  questions: Question[];
  pages: Array<{ printedPage: number; expiredPending?: unknown[] }>;
}

interface AnswerRange {
  from: number;
  to: number;
  answers: string;
}

interface AnswerTopic {
  topic: string;
  ranges: AnswerRange[];
}

interface AnswerSection {
  section: string;
  topics: AnswerTopic[];
}

interface AnswerKey {
  sections: AnswerSection[];
  specialAnswers: Array<{
    printedPage: number;
    number?: number | null;
    answer: string;
    answerSource: string;
  }>;
}

interface ExceptionsFile {
  exceptions: Array<{ id: string; kind: string; status: string }>;
}

interface SourcePages {
  pages: Array<{ printedPage: number }>;
}

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, "utf8")) as T;
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      const item = items[index];
      if (item === undefined) return;
      results[index] = await fn(item);
    }
  });
  await Promise.all(workers);
  return results;
}

async function ocr(file: string): Promise<{ text: string; ok: boolean }> {
  try {
    const { stdout } = await execFileAsync(
      "tesseract",
      [file, "stdout", "-l", "chi_sim", "--psm", "6"],
      { maxBuffer: 1024 * 1024 },
    );
    return { text: stdout.replace(/\f/g, "").trim(), ok: true };
  } catch {
    return { text: "", ok: false };
  }
}

function answerSet(key: AnswerKey): Set<string> {
  const set = new Set<string>();
  for (const section of key.sections) {
    for (const topic of section.topics) {
      for (const range of topic.ranges) {
        for (let number = range.from; number <= range.to; number += 1) {
          set.add(`${section.section}|${topic.topic}|${number}`);
        }
      }
    }
  }
  return set;
}

function answerLetter(key: AnswerKey, question: Question): string | null {
  if (question.special) {
    return key.specialAnswers[0]?.answer ?? null;
  }
  for (const section of key.sections) {
    if (section.section !== question.section) continue;
    for (const topic of section.topics) {
      if (topic.topic !== question.topic) continue;
      for (const range of topic.ranges) {
        if (question.number === null) continue;
        if (question.number < range.from || question.number > range.to) continue;
        return range.answers[question.number - range.from] ?? null;
      }
    }
  }
  return null;
}

async function main(): Promise<void> {
  const inventory = await readJson<Inventory>(
    path.join(contentDir, "question-inventory.json"),
  );
  const key = await readJson<AnswerKey>(path.join(contentDir, "answer-key.json"));
  const exceptionsFile = await readJson<ExceptionsFile>(
    path.join(contentDir, "exceptions.json"),
  );
  const sourcePages = await readJson<SourcePages>(
    path.join(contentDir, "source-pages.json"),
  );

  const questions = inventory.questions;
  const numbered = questions.filter((question) => !question.special);
  const special = questions.filter((question) => question.special);
  const keyed = answerSet(key);

  const missingKeys = numbered.filter(
    (question) =>
      !keyed.has(`${question.section}|${question.topic}|${question.number}`),
  );
  const wrongAnswers = questions.filter((question) => {
    const expected = answerLetter(key, question);
    return expected !== null && question.answer !== expected;
  });
  const wrongSource = numbered.filter(
    (question) => question.answerSource !== "answer-key",
  );
  const specialSource = special.filter(
    (question) =>
      question.answerSource !== "red-pen+logic" ||
      question.answer !== "A",
  );

  const missingAssets: string[] = [];
  const assetPaths: Array<{ question: Question; kind: "stem" | "option"; label?: string; src: string }> = [];
  for (const question of questions) {
    if (question.assets.stem) {
      assetPaths.push({
        question,
        kind: "stem",
        src: question.assets.stem.src,
      });
    }
    for (const [label, asset] of Object.entries(question.assets.options ?? {})) {
      assetPaths.push({ question, kind: "option", label, src: asset.src });
    }
  }
  for (const item of assetPaths) {
    if (!(await exists(path.join(contentDir, item.src)))) {
      missingAssets.push(`${item.question.id}:${item.kind}${item.label ?? ""}`);
    }
  }

  const openExceptions = exceptionsFile.exceptions.filter(
    (exception) => exception.status === "open",
  );

  const ocrResults = await mapLimit(assetPaths, 8, async (item) => {
    const result = await ocr(path.join(contentDir, item.src));
    return {
      id: item.question.id,
      kind: item.kind,
      label: item.label,
      text: result.text,
      ok: result.ok,
    };
  });
  const ocrFailures = ocrResults.filter((record) => !record.ok);
  const ocrEmpty = ocrResults.filter(
    (record) => record.ok && record.text.length === 0,
  );
  const ocrWithText = ocrResults.filter(
    (record) => record.ok && record.text.length > 0,
  );

  const keywordHits = ocrResults.filter((record) =>
    /解密|解析|答案/.test(record.text),
  );
  const nextExampleHits = ocrResults.filter((record) => {
    const question = questions.find((item) => item.id === record.id);
    if (!question || question.number === null) return false;
    const number = question.number;
    const matches = [...record.text.matchAll(/例\s*([0-9O]{1,3})/g)];
    return matches.some((match) => {
      const value = Number((match[1] ?? "").replace(/O/g, "0"));
      return value === number + 1;
    });
  });

  const imageOptions = questions.filter(
    (question) => question.optionKind === "image",
  );
  const textOptions = questions.filter(
    (question) => question.optionKind === "text",
  );
  const fourOption = questions.filter((question) => question.labels.length === 4);
  const fiveOption = questions.filter((question) => question.labels.length === 5);

  const sourcePageNumbers = new Set(
    sourcePages.pages.map((page) => page.printedPage),
  );
  const missingSourcePages = Array.from({ length: 132 }, (_, index) => index + 1)
    .filter((page) => !sourcePageNumbers.has(page));
  const expiredPending = inventory.pages.reduce(
    (count, page) => count + (page.expiredPending?.length ?? 0),
    0,
  );

  const failures: string[] = [];
  if (questions.length !== 161) failures.push(`总题数 ${questions.length}/161`);
  if (numbered.length !== 160) failures.push(`编号题 ${numbered.length}/160`);
  if (special.length !== 1) failures.push(`未编号题 ${special.length}/1`);
  if (missingKeys.length > 0) {
    failures.push(`答案键缺失 ${missingKeys.length}`);
  }
  if (wrongAnswers.length > 0) failures.push(`答案不一致 ${wrongAnswers.length}`);
  if (wrongSource.length > 0) {
    failures.push(`answerSource 非 answer-key ${wrongSource.length}`);
  }
  if (specialSource.length > 0) failures.push(`第161题口径异常 ${specialSource.length}`);
  if (missingAssets.length > 0) failures.push(`缺失资产 ${missingAssets.length}`);
  if (openExceptions.length > 0) failures.push(`open exceptions ${openExceptions.length}`);
  if (keywordHits.length > 0) {
    failures.push(`题干/选项 OCR 含解密/解析/答案 ${keywordHits.length}`);
  }
  if (nextExampleHits.length > 0) {
    failures.push(`题干/选项图含下一题例N+1 ${nextExampleHits.length}`);
  }
  if (fiveOption.length > 0) failures.push(`5 选项题 ${fiveOption.length}`);
  if (missingSourcePages.length > 0) {
    failures.push(`source-pages 缺印页 ${missingSourcePages.join(",")}`);
  }
  if (inventory.scope !== "full") failures.push(`scope=${inventory.scope}`);
  if (expiredPending > 0) failures.push(`过期挂起 ${expiredPending}`);
  if (ocrFailures.length > 0) failures.push(`OCR 失败 ${ocrFailures.length}`);

  const methods = questions.reduce<Record<string, number>>((counts, question) => {
    counts[question.cropMethod] = (counts[question.cropMethod] ?? 0) + 1;
    return counts;
  }, {});

  const summary = {
    questions: questions.length,
    numbered: numbered.length,
    special: special.length,
    answerKey: numbered.length - wrongSource.length,
    redPenLogic: special.filter(
      (question) => question.answerSource === "red-pen+logic",
    ).length,
    imageOptions: imageOptions.length,
    textOptions: textOptions.length,
    fourOption: fourOption.length,
    fiveOption: fiveOption.length,
    noStem: questions.filter((question) => !question.assets.stem).length,
    cropMethods: methods,
    openExceptions: openExceptions.length,
    missingAssets: missingAssets.length,
    keywordHits: keywordHits.length,
    nextExampleHits: nextExampleHits.length,
    sourcePages: sourcePages.pages.length,
    missingSourcePages: missingSourcePages.length,
    scope: inventory.scope,
    expiredPending,
    ocrChecked: ocrResults.length,
    ocrWithText: ocrWithText.length,
    ocrEmpty: ocrEmpty.length,
    ocrFailures: ocrFailures.length,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (keywordHits.length > 0) {
    console.log(
      "keywordHits:",
      JSON.stringify(
        keywordHits.map((record) => ({
          id: record.id,
          kind: record.kind,
          label: record.label,
          text: record.text.slice(0, 120),
        })),
        null,
        2,
      ),
    );
  }
  if (nextExampleHits.length > 0) {
    console.log(
      "nextExampleHits:",
      JSON.stringify(
        nextExampleHits.map((record) => ({
          id: record.id,
          kind: record.kind,
          label: record.label,
          text: record.text.slice(0, 120),
        })),
        null,
        2,
      ),
    );
  }
  if (missingAssets.length > 0) console.log("missingAssets:", missingAssets);
  if (openExceptions.length > 0) {
    console.log(
      "openExceptions:",
      openExceptions.map((exception) => exception.id),
    );
  }

  if (failures.length > 0) {
    console.error(`\nFAIL: ${failures.join("; ")}`);
    process.exitCode = 1;
    return;
  }
  console.log("\nPASS: 161/161，0 open exceptions，0 缺失资产，0 泄漏。");
}

await main();
