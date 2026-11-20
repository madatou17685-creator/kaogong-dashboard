#!/usr/bin/env node
/**
 * 前四讲内容一致性审计（M65.1）
 *
 * 对比 content/tuxing/import/shanganla-2027/pages/*.json（上岸啦原始页）
 * 与 content/tuxing/src/tuxing-c1-p0 … c4-p5.json（本地作者稿）：
 *   - 页面 title/subtitle/intro
 *   - 块顺序与块类型
 *   - 富文本、要点、表格、脑图、清单、解析、选项、补充图
 *   - 生效答案（解析里写出的答案优先）
 *
 * 本地化字段（id / 图片路径 / 题号标题 / source / answerNote）不参与比较。
 *
 * 用法：
 *   node --experimental-strip-types scripts/audit-tuxing-shanganla.ts --check
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type JsonRecord = Record<string, unknown>;

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const CONTENT_ROOT = path.join(DASHBOARD_ROOT, "content", "tuxing");
const SRC_DIR = path.join(CONTENT_ROOT, "src");
const IMPORT_DIR = path.join(CONTENT_ROOT, "import", "shanganla-2027");
const IMPORT_PAGES_DIR = path.join(IMPORT_DIR, "pages");

const SKIP_KEYS = new Set([
  "id",
  "targetPageId",
  "targetBlockId",
  "answerVerified",
  "answerSource",
  "answerNote",
  "nodeId",
  "sectionNav",
  "renderProfile",
]);

const MARKDOWN_IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/gu;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function markdownTokens(value: string): JsonRecord[] {
  const tokens: JsonRecord[] = [];
  let lastIndex = 0;
  for (const match of value.matchAll(MARKDOWN_IMAGE_RE)) {
    const start = match.index ?? 0;
    if (start > lastIndex) tokens.push({ text: value.slice(lastIndex, start) });
    tokens.push({
      text: "",
      media: { src: "__img__", alt: match[1] ?? "", maxWidth: "__width__" },
    });
    lastIndex = start + match[0].length;
  }
  if (lastIndex < value.length) tokens.push({ text: value.slice(lastIndex) });
  return tokens;
}

function normalize(value: unknown, skipMeta = false): unknown {
  if (typeof value === "string") {
    return value.includes("![") ? markdownTokens(value) : value;
  }
  if (Array.isArray(value)) return value.map((item) => normalize(item));
  if (!isRecord(value)) return value;

  const out: JsonRecord = {};
  for (const [key, child] of Object.entries(value)) {
    if (SKIP_KEYS.has(key)) continue;
    if (skipMeta && (key === "title" || key === "source" || key === "answer")) {
      continue;
    }
    if (key === "src" || key.endsWith("Src")) {
      out[key] = "__img__";
      continue;
    }
    if (key === "maxWidth" || key === "imageMaxWidth") {
      out[key] = "__width__";
      continue;
    }
    if (key === "analysisSupplements" && Array.isArray(child)) {
      out[key] = child.map((supplement) => {
        if (!isRecord(supplement)) return normalize(supplement);
        const item: JsonRecord = {};
        for (const [suppKey, suppValue] of Object.entries(supplement)) {
          if (suppKey === "id") continue;
          item[suppKey] = normalize(suppValue);
        }
        return item;
      });
      continue;
    }
    out[key] = normalize(child);
  }
  return out;
}

function analysisText(block: JsonRecord): string {
  const analysis = block.analysis;
  if (!Array.isArray(analysis)) return "";
  const parts: string[] = [];
  for (const paragraph of analysis) {
    if (typeof paragraph === "string") {
      parts.push(paragraph);
      continue;
    }
    if (!Array.isArray(paragraph)) continue;
    for (const token of paragraph) {
      if (isRecord(token) && typeof token.text === "string") {
        parts.push(token.text);
      }
    }
  }
  return parts.join("");
}

function effectiveAnswer(block: JsonRecord): string {
  const text = analysisText(block);
  const matches = [
    ...text.matchAll(/选\s*([A-E])\s*[。.]?/gu),
    ...text.matchAll(/答案\s*[：:]?\s*([A-E])\b/gu),
  ];
  const last = matches.at(-1);
  return last?.[1] ?? String(block.answer ?? "");
}

function blocksOf(page: JsonRecord): JsonRecord[] {
  return Array.isArray(page.blocks)
    ? page.blocks.filter((block): block is JsonRecord => isRecord(block))
    : [];
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function diff(value: unknown, expected: unknown, at: string, out: string[]): void {
  if (deepEqual(value, expected)) return;
  if (isRecord(value) && isRecord(expected)) {
    const keys = new Set([...Object.keys(value), ...Object.keys(expected)]);
    for (const key of keys) {
      if (!(key in value) || !(key in expected)) {
        out.push(`${at}.${key}：本地${key in value ? "有" : "缺"} / 上岸啦${key in expected ? "有" : "缺"}`);
        continue;
      }
      diff(value[key], expected[key], `${at}.${key}`, out);
    }
    return;
  }
  if (Array.isArray(value) && Array.isArray(expected)) {
    if (value.length !== expected.length) {
      out.push(`${at}：数组长度 本地 ${value.length} / 上岸啦 ${expected.length}`);
    }
    const length = Math.max(value.length, expected.length);
    for (let index = 0; index < length; index += 1) {
      diff(value[index], expected[index], `${at}[${index}]`, out);
    }
    return;
  }
  out.push(`${at}：本地 ${JSON.stringify(value)} / 上岸啦 ${JSON.stringify(expected)}`);
}

interface MappingFile {
  pagePairs: Array<{ source: string; local: string }>;
}

function main(): void {
  const args = process.argv.slice(2);
  if (!args.includes("--check")) {
    console.error("用法：--check");
    process.exitCode = 1;
    return;
  }

  const mapping = readJson(path.join(IMPORT_DIR, "mapping.json")) as MappingFile;
  const problems: string[] = [];
  let pages = 0;
  let blocks = 0;
  let questions = 0;

  for (const pair of mapping.pagePairs) {
    const sourceFile = path.join(IMPORT_PAGES_DIR, `${pair.source}.json`);
    const localFile = path.join(SRC_DIR, `${pair.local}.json`);
    if (!existsSync(sourceFile) || !existsSync(localFile)) {
      problems.push(`${pair.local}：缺少快照或本地页`);
      continue;
    }
    const sourcePage = readJson(sourceFile);
    const localPage = readJson(localFile);
    if (!isRecord(sourcePage) || !isRecord(localPage)) {
      problems.push(`${pair.local}：页面不是对象`);
      continue;
    }
    pages += 1;

    if (sourcePage.title !== localPage.title) {
      problems.push(
        `${pair.local}：title 本地 ${JSON.stringify(localPage.title)} / 上岸啦 ${JSON.stringify(sourcePage.title)}`,
      );
    }
    if (
      typeof sourcePage.subtitle === "string" &&
      sourcePage.subtitle !== localPage.subtitle
    ) {
      problems.push(
        `${pair.local}：subtitle 本地 ${JSON.stringify(localPage.subtitle)} / 上岸啦 ${JSON.stringify(sourcePage.subtitle)}`,
      );
    }
    if (sourcePage.intro !== undefined) {
      const localIntro = normalize(localPage.intro);
      const sourceIntro = normalize(sourcePage.intro);
      if (!deepEqual(localIntro, sourceIntro)) {
        problems.push(`${pair.local}：intro 不一致`);
      }
    }

    const sourceBlocks = blocksOf(sourcePage);
    const localBlocks = blocksOf(localPage).filter(
      (block) =>
        !(
          pair.local === "tuxing-c2-p4" &&
          typeof block.title === "string" &&
          block.title.startsWith("第161题")
        ),
    );

    if (sourceBlocks.length !== localBlocks.length) {
      problems.push(
        `${pair.local}：块数 本地 ${localBlocks.length}（已去掉第161题）/ 上岸啦 ${sourceBlocks.length}`,
      );
    }
    const count = Math.min(sourceBlocks.length, localBlocks.length);
    for (let index = 0; index < count; index += 1) {
      const sourceBlock = sourceBlocks[index];
      const localBlock = localBlocks[index];
      if (!sourceBlock || !localBlock) continue;
      blocks += 1;
      if (sourceBlock.type !== localBlock.type) {
        problems.push(
          `${pair.local} 第 ${index + 1} 块：type 本地 ${String(localBlock.type)} / 上岸啦 ${String(sourceBlock.type)}`,
        );
        continue;
      }
      if (sourceBlock.type === "example-reveal") {
        questions += 1;
        const expectedAnswer = effectiveAnswer(sourceBlock);
        if (expectedAnswer !== localBlock.answer) {
          problems.push(
            `${pair.local} 第 ${index + 1} 块：answer 本地 ${String(localBlock.answer)} / 上岸啦解析 ${expectedAnswer}`,
          );
        }
      } else {
        if (sourceBlock.title !== localBlock.title) {
          problems.push(
            `${pair.local} 第 ${index + 1} 块 title：本地 ${JSON.stringify(localBlock.title)} / 上岸啦 ${JSON.stringify(sourceBlock.title)}`,
          );
        }
        if (sourceBlock.source !== localBlock.source) {
          problems.push(
            `${pair.local} 第 ${index + 1} 块 source：本地 ${JSON.stringify(localBlock.source)} / 上岸啦 ${JSON.stringify(sourceBlock.source)}`,
          );
        }
      }
      const localNormalized = normalize(
        localBlock,
        sourceBlock.type === "example-reveal",
      );
      const sourceNormalized = normalize(
        sourceBlock,
        sourceBlock.type === "example-reveal",
      );
      const diffs: string[] = [];
      diff(localNormalized, sourceNormalized, `${pair.local}[${index + 1}]`, diffs);
      problems.push(...diffs.slice(0, 5));
    }
  }

  if (problems.length > 0) {
    console.error(`审计失败：${problems.length} 处不一致`);
    for (const problem of problems.slice(0, 40)) console.error(`  ✗ ${problem}`);
    if (problems.length > 40) console.error(`  … 其余 ${problems.length - 40} 处省略`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `审计通过：${pages} 页 / ${blocks} 块 / ${questions} 题；正文、块顺序、解析、选项、补充图与上岸啦一致。`,
  );
}

main();
