#!/usr/bin/env node
/**
 * 广东省考申论题库导入器（2024–2026 省市卷 / 县镇卷，共 6 卷 18 题）
 *
 * 输入：外部资料目录（只读）下的 raw/*.json（粉笔导出）+ *·参考答案.docx（小马哥/白鹭/袁东）
 * 输出：
 *  - staging 模式（--write --out-dir <dir>）：papers/ + questions 骨架 + index.json + sources.json
 *  - 正式模式（--write 且无 --out-dir）：校验 source/questions 已完整后，写 papers/index/sources
 *
 * 安全边界：
 *  - 不修改外部资料目录；不执行其中任何脚本；
 *  - 默认 dry-run，不写盘；
 *  - 正式 source/questions 只接受人工补全后的题（rubric 完整、证据非空），
 *    空骨架只允许写入显式指定的 --out-dir；
 *  - 输出无时间戳，字段顺序固定，连续运行字节一致。
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ShenlunBankPaperSource,
  ShenlunBankProvince,
  ShenlunEssayCriterion,
  ShenlunMaterial,
  ShenlunQuestionType,
  ShenlunReference,
  ShenlunWordLimit,
} from "@kg/tutorial";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FORMAL_SOURCE_DIR = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-bank",
  "source",
);
const DEFAULT_SOURCE_DIR =
  "/Users/faust/Downloads/考公资料/广东省考申论真题2024-2026";
const PROVINCE = "guangdong" as const satisfies ShenlunBankProvince;
const RIGHTS_NOTE =
  "题干、作答要求与给定资料据粉笔题库导出；粉笔参考答案来自粉笔题库（已登录账号导出）；小马哥/白鹭小题双版及袁东体系范文为本地学习整理；仅个人本地学习，不公开、不分发。";
const RUBRIC_VERSION = "2026-11-27.1";

export interface GuangdongPaperSpec {
  paperId: string;
  year: 2024 | 2025 | 2026;
  track: "shishi" | "xianzhen";
  trackLabel: "省市卷" | "县镇卷";
  examDate: string;
  theme: string;
  title: string;
  rawFile: string;
  docxFile: string;
  questionTypes: readonly [
    ShenlunQuestionType,
    ShenlunQuestionType,
    ShenlunQuestionType,
  ];
  questionTitles: readonly [string, string, string];
}

export const GUANGDONG_PAPERS: readonly GuangdongPaperSpec[] = [
  {
    paperId: "guangdong-shishi-2026",
    year: 2026,
    track: "shishi",
    trackLabel: "省市卷",
    examDate: "2025-12-07",
    theme: "生态建设",
    title: "2026 年广东省考申论（省市卷）",
    rawFile: "2026_shixian_8485529.json",
    docxFile: "2026年广东省考申论（省市卷）·参考答案.docx",
    questionTypes: ["归纳概括", "提出对策", "综合写作"],
    questionTitles: [
      "归纳概括：“绿色工厂”的“绿”体现在哪些方面",
      "提出对策：S市零碳园区建设的问题梳理与对策建议",
      "大作文：绿色发展是高质量发展的底色",
    ],
  },
  {
    paperId: "guangdong-xianzhen-2026",
    year: 2026,
    track: "xianzhen",
    trackLabel: "县镇卷",
    examDate: "2025-12-07",
    theme: "绿美广东生态建设",
    title: "2026 年广东省考申论（县镇卷）",
    rawFile: "2026_xianzhen_8485530.json",
    docxFile: "2026年广东省考申论（县镇卷）·参考答案.docx",
    questionTypes: ["归纳概括", "提出对策", "综合写作"],
    questionTitles: [
      "归纳概括：“绿色工厂”的“绿”体现在哪些方面",
      "提出对策：S市古树名木保护的问题与对策建议",
      "大作文：绿美广东生态建设与长远发展、民生福祉",
    ],
  },
  {
    paperId: "guangdong-shishi-2025",
    year: 2025,
    track: "shishi",
    trackLabel: "省市卷",
    examDate: "2025-03-15",
    theme: "高质量发展",
    title: "2025 年广东省考申论（省市卷）",
    rawFile: "2025_shixian_7613274.json",
    docxFile: "2025年广东省考申论（省市卷）·参考答案.docx",
    questionTypes: ["归纳概括", "提出对策", "综合写作"],
    questionTitles: [
      "归纳概括：S市强化企业科技创新主体地位的主要做法",
      "提出对策：G市科研成果转化的问题与对策建议",
      "大作文：继续做好创新这篇大文章",
    ],
  },
  {
    paperId: "guangdong-xianzhen-2025",
    year: 2025,
    track: "xianzhen",
    trackLabel: "县镇卷",
    examDate: "2025-03-15",
    theme: "乡村振兴",
    title: "2025 年广东省考申论（县镇卷）",
    rawFile: "2025_xianzhen_4549046.json",
    docxFile: "2025年广东省考申论（县镇卷）·参考答案.docx",
    questionTypes: ["归纳概括", "公文写作", "综合写作"],
    questionTitles: [
      "归纳概括：A县做好荔枝“土特产”文章的主要做法",
      "公文写作：科技赋能农业产业建设调研报告（问题与对策）",
      "大作文：乡村振兴关键在产业振兴",
    ],
  },
  {
    paperId: "guangdong-shishi-2024",
    year: 2024,
    track: "shishi",
    trackLabel: "省市卷",
    examDate: "2024-03-16",
    theme: "科技自立自强",
    title: "2024 年广东省考申论（省市卷）",
    rawFile: "2024_shixian_7528577.json",
    docxFile: "2024年广东省考申论（省市卷）·参考答案.docx",
    questionTypes: ["归纳概括", "提出对策", "综合写作"],
    questionTitles: [
      "归纳概括：广东推进产业科技创新、发展新质生产力的主要举措",
      "提出对策：G市高质量发展座谈会问题梳理与对策建议",
      "大作文：高水平科技自立自强",
    ],
  },
  {
    paperId: "guangdong-xianzhen-2024",
    year: 2024,
    track: "xianzhen",
    trackLabel: "县镇卷",
    examDate: "2024-03-16",
    theme: "高质量发展",
    title: "2024 年广东省考申论（县镇卷）",
    rawFile: "2024_xianzhen_7528573.json",
    docxFile: "2024年广东省考申论（县镇卷）·参考答案.docx",
    questionTypes: ["归纳概括", "公文写作", "综合写作"],
    questionTitles: [
      "归纳概括：广东推进产业科技创新、发展新质生产力的主要举措",
      "公文写作：Z市推进“百千万工程”调研汇报主要内容",
      "大作文：“百千万工程”是广东推动高质量发展的头号工程",
    ],
  },
] as const;

const ESSAY_CRITERIA_BASE = [
  {
    label: "审题与立意",
    description:
      "总论点必须直接回应题干给定话题，联系广东实际，不能只复述材料或泛泛而谈；分论点要能从总论点推出。",
    prompts: [
      "你的总论点是否直接回应题干给定话题，而不是只复述材料？",
      "分论点是否都能从总论点自然推出？",
    ],
  },
  {
    label: "标题与开头",
    description:
      "标题与开头共同交代核心关系，标题不靠空泛口号替代观点，开头尽快亮出总论点。",
    prompts: [
      "标题是否点明核心关系，而不是空泛口号？",
      "开头是否交代背景并亮出总论点？",
    ],
  },
  {
    label: "结构与分论点",
    description:
      "分论点之间要有清楚的并列或递进关系，每段有观点句、论证与回扣，不是把材料话题并排成几段。",
    prompts: [
      "分论点之间是并列还是递进，关系是否清楚？",
      "每个主体段是否都有观点句、论证和回扣？",
    ],
  },
  {
    label: "材料使用与论证",
    description:
      "举例后必须解释例子如何支撑观点，结合广东实践论证，不能停留在材料复述、名言堆叠或例子与观点两张皮。",
    prompts: [
      "举例后是否解释了例子如何支撑观点？",
      "是否避免大段复述材料或堆砌名言？",
    ],
  },
  {
    label: "语言与卷面",
    description:
      "语言准确、句子有主语，避免空泛口号；段落与字数符合广东省考申论书写习惯。",
    prompts: [
      "语言是否准确、句子是否有主语？",
      "段落与字数是否符合申论书写习惯？",
    ],
  },
] as const;

// ---------------------------------------------------------------------------
// 基础工具与 HTML 解析
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(message);
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`${label} 缺失或为空`);
  }
  return value;
}

export function normalizeInline(text: string): string {
  return text.replace(/\u00a0/gu, " ").trim();
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/giu, " ")
    .replace(/&ldquo;/giu, "“")
    .replace(/&rdquo;/giu, "”")
    .replace(/&lsquo;/giu, "‘")
    .replace(/&rsquo;/giu, "’")
    .replace(/&mdash;/giu, "—")
    .replace(/&ndash;/giu, "–")
    .replace(/&hellip;/giu, "…")
    .replace(/&middot;/giu, "·")
    .replace(/&times;/giu, "×")
    .replace(/&divide;/giu, "÷")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#(\d+);/gu, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/giu, (_, h: string) =>
      String.fromCodePoint(Number.parseInt(h, 16)),
    );
}

/** 将 HTML 字符串按块/行拆为纯文本段落，统计被忽略的 img 数。 */
export function extractHtmlParagraphs(html: string): {
  paragraphs: string[];
  images: number;
} {
  const images = (html.match(/<img\b/giu) ?? []).length;
  const normalized = html
    .replace(/\r\n?/gu, "\n")
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<\/p\s*>/giu, "\n")
    .replace(/<p\b[^>]*>/giu, "");
  const paragraphs = normalized
    .split("\n")
    .map((line) => decodeHtmlEntities(line.replace(/<[^>]+>/gu, "")))
    .map(normalizeInline)
    .filter((line) => line.length > 0);
  return { paragraphs, images };
}

function stripRequirementNumbering(text: string): string {
  return text
    .replace(/^（\d+）\s*/u, "")
    .replace(/^\d+[.、]\s*/u, "")
    .trim();
}

export function splitPromptAndRequirements(html: string): {
  prompt: string;
  requirements: string[];
  images: number;
} {
  const { paragraphs, images } = extractHtmlParagraphs(html);
  const requirementIndex = paragraphs.findIndex((paragraph) =>
    paragraph.startsWith("要求"),
  );
  if (requirementIndex < 0) fail("题干中找不到「要求」段");
  const prompt = paragraphs
    .slice(0, requirementIndex)
    .filter((paragraph) => paragraph.length > 0)
    .join("\n");
  if (prompt.length === 0) fail("题干为空");
  const first = (paragraphs[requirementIndex] ?? fail("作答要求为空"))
    .replace(/^要求\s*[:：]?\s*/u, "")
    .trim();
  const requirements = [first, ...paragraphs.slice(requirementIndex + 1)]
    .filter((paragraph) => paragraph.length > 0)
    .map(stripRequirementNumbering)
    .filter((paragraph) => paragraph.length > 0);
  if (requirements.length === 0) fail("作答要求为空");
  return { prompt, requirements, images };
}

/** 从要求原文解析字数口径；支持范围、不超过与「1000字左右」。 */
export function parseWordLimit(
  requirements: readonly string[],
): ShenlunWordLimit {
  const text = requirements.join("\n");
  const range = /(\d+)\s*([~～-])\s*(\d+)\s*字/u.exec(text);
  if (range !== null) {
    const min = Number(range[1]);
    const max = Number(range[3]);
    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min <= 0 ||
      max < min
    ) {
      fail(`字数区间非法：${range[0]}`);
    }
    return { min, max, label: `${min}${range[2]}${max}字` };
  }
  const upper = /(?:字数|篇幅)?不超过\s*(\d+)\s*字/u.exec(text);
  if (upper !== null) {
    const max = Number(upper[1]);
    if (!Number.isInteger(max) || max <= 0) fail(`字数上限非法：${upper[0]}`);
    return { min: null, max, label: `不超过${max}字` };
  }
  const approx = /(\d+)\s*字左右/u.exec(text);
  if (approx !== null) {
    const target = Number(approx[1]);
    if (!Number.isInteger(target) || target <= 0) {
      fail(`字数目标非法：${approx[0]}`);
    }
    return { min: null, max: null, label: `${target}字左右` };
  }
  fail(`无法从作答要求解析字数：${text.slice(0, 80)}`);
}

export function extractPromptMaterialOrdinals(prompt: string): number[] {
  const ordinals = new Set<number>();
  const pattern = /(?:给定)?材料\s*([0-9]+(?:\s*[、,，和]\s*[0-9]+)*)/gu;
  for (const match of prompt.matchAll(pattern)) {
    const group = match[1];
    if (group === undefined) continue;
    for (const part of group.split(/[、,，和\s]+/u)) {
      if (part.length === 0) continue;
      const ordinal = Number(part);
      if (Number.isInteger(ordinal) && ordinal > 0) ordinals.add(ordinal);
    }
  }
  return [...ordinals].sort((a, b) => a - b);
}

export interface RawMaterialLike {
  id: number;
}

export function mapMaterialOrdinals(
  materialIndexes: readonly number[],
  materials: readonly RawMaterialLike[],
): string[] {
  const ordinalById = new Map<number, number>();
  materials.forEach((material, index) => {
    ordinalById.set(material.id, index + 1);
  });
  const ordinals: number[] = [];
  const seen = new Set<number>();
  for (const id of materialIndexes) {
    const ordinal = ordinalById.get(id);
    if (ordinal === undefined) {
      fail(`materialIndexes 含未知材料 id：${id}`);
    }
    if (seen.has(ordinal)) fail(`materialIndexes 重复材料：m${ordinal}`);
    seen.add(ordinal);
    ordinals.push(ordinal);
  }
  return ordinals.sort((a, b) => a - b).map((ordinal) => `m${ordinal}`);
}

export function crossCheckMaterialRange(
  prompt: string,
  materialIds: readonly string[],
): void {
  const promptOrdinals = extractPromptMaterialOrdinals(prompt);
  if (promptOrdinals.length === 0) return;
  const mapped = materialIds
    .map((materialId) => Number(materialId.slice(1)))
    .sort((a, b) => a - b);
  if (promptOrdinals.join(",") !== mapped.join(",")) {
    fail(
      `题干材料范围 ${promptOrdinals.join("/")} 与 materialIndexes ${mapped.join("/")} 不一致`,
    );
  }
}

export interface FenbiReferenceSplit {
  answers: Array<{ label: string | null; paragraphs: string[] }>;
  answerNote: string | null;
  images: number;
}

const REFERENCE_VERSION_HEADING = /^参考答案[一二三四五]$/u;
const SIGNATURE_LINE = /^(?:——\s*)?张小龙/u;

/** 粉笔参考答案拆分：兼容一/二/三版、句内「参考答案说明」与「文章分析」截断。 */
export function splitFenbiReferenceAnswer(html: string): FenbiReferenceSplit {
  const { paragraphs, images } = extractHtmlParagraphs(html);
  const starts: number[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (REFERENCE_VERSION_HEADING.test(paragraph)) {
      starts.push(index);
    }
  });

  const collectedNotes: string[] = [];

  const cleanBlock = (block: string[]): string[] => {
    const kept: string[] = [];
    for (const paragraph of block) {
      if (paragraph.length === 0) continue;
      if (paragraph.startsWith("文章分析") || SIGNATURE_LINE.test(paragraph)) {
        break;
      }
      if (paragraph.startsWith("参考答案说明")) {
        collectedNotes.push(paragraph);
        continue;
      }
      kept.push(paragraph);
    }
    return kept;
  };

  if (starts.length > 0) {
    const answers = starts.map((start, index) => {
      const end = starts[index + 1] ?? paragraphs.length;
      return {
        label: paragraphs[start] ?? null,
        paragraphs: cleanBlock(paragraphs.slice(start + 1, end)),
      };
    });
    return {
      answers,
      answerNote: collectedNotes.length > 0 ? collectedNotes.join("\n") : null,
      images,
    };
  }

  const answers = [{ label: null, paragraphs: cleanBlock(paragraphs) }];
  return {
    answers,
    answerNote: collectedNotes.length > 0 ? collectedNotes.join("\n") : null,
    images,
  };
}

// ---------------------------------------------------------------------------
// Word (.docx) 解析：提取采分点、小马哥/白鹭双版、袁东范文与点评
// ---------------------------------------------------------------------------

interface DocxNode {
  kind: "p" | "tbl";
  text?: string;
  rows?: string[][];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, "&")
    .replace(/&#(\d+);/gu, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/giu, (_, h: string) =>
      String.fromCodePoint(Number.parseInt(h, 16)),
    );
}

function extractWordText(xmlFragment: string): string {
  const parts: string[] = [];
  for (const match of xmlFragment.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gu)) {
    parts.push(decodeXmlEntities(match[1] ?? ""));
  }
  return normalizeInline(parts.join(""));
}

/** 按文档顺序从 word/document.xml 解析顶级段落与表格（忽略表格内部段落重复）。 */
export function parseWordDocumentXml(xml: string): DocxNode[] {
  const bodyMatch = /<w:body\b[^>]*>([\s\S]*)<\/w:body>/u.exec(xml);
  if (!bodyMatch) fail("docx XML 缺少 w:body");
  const body = bodyMatch[1] ?? "";
  const nodes: DocxNode[] = [];

  let pos = 0;
  while (pos < body.length) {
    const nextP = body.indexOf("<w:p", pos);
    const nextTbl = body.indexOf("<w:tbl", pos);
    if (nextP < 0 && nextTbl < 0) break;

    if (nextTbl >= 0 && (nextP < 0 || nextTbl < nextP)) {
      const tagChar = body[nextTbl + 6];
      if (tagChar !== ">" && tagChar !== " " && tagChar !== "/") {
        pos = nextTbl + 6;
        continue;
      }
      const endTbl = body.indexOf("</w:tbl>", nextTbl);
      if (endTbl < 0) break;
      const tblXml = body.slice(nextTbl, endTbl + 8);
      const rows: string[][] = [];
      for (const trMatch of tblXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/gu)) {
        const rowXml = trMatch[1] ?? "";
        const cells: string[] = [];
        for (const tcMatch of rowXml.matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/gu)) {
          const tcXml = tcMatch[1] ?? "";
          const cellLines: string[] = [];
          for (const pMatch of tcXml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gu)) {
            const t = extractWordText(pMatch[1] ?? "");
            if (t.length > 0) cellLines.push(t);
          }
          cells.push(cellLines.join(" "));
        }
        if (cells.some((c) => c.length > 0)) rows.push(cells);
      }
      if (rows.length > 0) nodes.push({ kind: "tbl", rows });
      pos = endTbl + 8;
    } else if (nextP >= 0) {
      const tagChar = body[nextP + 4];
      if (tagChar !== ">" && tagChar !== " " && tagChar !== "/") {
        pos = nextP + 4;
        continue;
      }
      const selfClose = /^<w:p\b[^>]*\/>/u.exec(body.slice(nextP));
      if (selfClose) {
        pos = nextP + selfClose[0].length;
        continue;
      }
      const endP = body.indexOf("</w:p>", nextP);
      if (endP < 0) break;
      const pXml = body.slice(nextP, endP + 6);
      const text = extractWordText(pXml);
      if (text.length > 0) nodes.push({ kind: "p", text });
      pos = endP + 6;
    }
  }

  return nodes;
}

export interface DocxSmallQuestionData {
  scoringPoints: string[];
  xiaomageText: string;
  bailuText: string;
  diffNote: string;
}

export interface DocxEssayData {
  yuandongTitle: string;
  yuandongText: string;
  analysisNote: string;
}

export interface DocxPaperData {
  q1: DocxSmallQuestionData;
  q2: DocxSmallQuestionData;
  q3: DocxEssayData;
}

function formatTableLines(rows: readonly string[][]): string[] {
  if (rows.length === 0) return [];
  const header = rows[0] ?? [];
  const lines: string[] = [];
  for (const row of rows.slice(1)) {
    const pairs = row.map((cell, idx) => {
      const col = header[idx] ?? `列${idx + 1}`;
      return idx === 0 ? `【${cell}】` : `${col}：${cell}`;
    });
    lines.push(pairs.join("｜"));
  }
  return lines;
}

function parseDocxSmallQuestion(
  nodes: readonly DocxNode[],
  label: string,
): DocxSmallQuestionData {
  const scoringPoints: string[] = [];
  const xiaomageLines: string[] = [];
  const bailuLines: string[] = [];
  const noteLines: string[] = [];

  type Section = "header" | "points" | "xiaomage" | "bailu" | "diff";
  let section: Section = "header";

  for (const node of nodes) {
    if (node.kind === "tbl") {
      noteLines.push(...formatTableLines(node.rows ?? []));
      continue;
    }
    const text = node.text ?? "";
    if (/^采分点/u.test(text)) {
      section = "points";
      continue;
    }
    if (/^小马哥版/u.test(text)) {
      section = "xiaomage";
      noteLines.push(text);
      continue;
    }
    if (/^白鹭版/u.test(text)) {
      section = "bailu";
      noteLines.push(text);
      continue;
    }
    if (/^两版差异对照/u.test(text)) {
      section = "diff";
      noteLines.push("【两版差异对照】");
      continue;
    }
    if (section === "header") {
      if (
        !/^第一题|^第二题|^题干[:：]|^要求[:：]/u.test(text)
      ) {
        noteLines.push(text);
      }
      continue;
    }
    if (section === "points") scoringPoints.push(text);
    else if (section === "xiaomage") xiaomageLines.push(text);
    else if (section === "bailu") bailuLines.push(text);
    else if (section === "diff") noteLines.push(text);
  }

  if (scoringPoints.length === 0) fail(`${label} docx 采分点为空`);
  if (xiaomageLines.length === 0) fail(`${label} docx 小马哥版为空`);
  if (bailuLines.length === 0) fail(`${label} docx 白鹭版为空`);

  return {
    scoringPoints,
    xiaomageText: xiaomageLines.join("\n"),
    bailuText: bailuLines.join("\n"),
    diffNote: noteLines.join("\n"),
  };
}

function parseDocxEssay(
  nodes: readonly DocxNode[],
  label: string,
): DocxEssayData {
  const analysisLines: string[] = [];
  const essayLines: string[] = [];

  type Section = "header" | "conception" | "essay" | "breakdown";
  let section: Section = "header";

  for (const node of nodes) {
    if (node.kind === "tbl") {
      analysisLines.push(...formatTableLines(node.rows ?? []));
      continue;
    }
    const text = node.text ?? "";
    if (/^审题立意/u.test(text)) {
      section = "conception";
      analysisLines.push(`【${text}】`);
      continue;
    }
    if (/^结构[:：]/u.test(text) && section === "header") {
      section = "conception";
      analysisLines.push(text);
      continue;
    }
    if (/^袁东版范文/u.test(text)) {
      section = "essay";
      analysisLines.push(text);
      continue;
    }
    if (/^范文拆解/u.test(text)) {
      section = "breakdown";
      analysisLines.push(`【${text}】`);
      continue;
    }
    if (section === "conception" || section === "breakdown") {
      analysisLines.push(text);
    } else if (section === "essay") {
      essayLines.push(text);
    }
  }

  if (essayLines.length < 3) fail(`${label} docx 袁东版范文段落不足`);
  if (analysisLines.length === 0) fail(`${label} docx 审题与公式拆解为空`);

  return {
    yuandongTitle: essayLines[0] ?? "",
    yuandongText: essayLines.join("\n"),
    analysisNote: analysisLines.join("\n"),
  };
}

export function readDocxPaper(docxPath: string, paperId: string): DocxPaperData {
  if (!existsSync(docxPath)) fail(`缺少参考答案 docx：${docxPath}`);
  const xml = execFileSync("unzip", ["-p", docxPath, "word/document.xml"], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  const nodes = parseWordDocumentXml(xml);
  const q1Start = nodes.findIndex(
    (n) => n.kind === "p" && /^第一题（/u.test(n.text ?? ""),
  );
  const q2Start = nodes.findIndex(
    (n) => n.kind === "p" && /^第二题（/u.test(n.text ?? ""),
  );
  const q3Start = nodes.findIndex(
    (n) => n.kind === "p" && /^第三题（/u.test(n.text ?? ""),
  );
  if (q1Start < 0 || q2Start <= q1Start || q3Start <= q2Start) {
    fail(`${paperId} docx 无法切分第一/二/三题`);
  }
  return {
    q1: parseDocxSmallQuestion(nodes.slice(q1Start, q2Start), `${paperId}/q1`),
    q2: parseDocxSmallQuestion(nodes.slice(q2Start, q3Start), `${paperId}/q2`),
    q3: parseDocxEssay(nodes.slice(q3Start), `${paperId}/q3`),
  };
}

// ---------------------------------------------------------------------------
// raw 读取与草稿生成
// ---------------------------------------------------------------------------

interface RawAccessory {
  score?: number;
  wordCount?: number;
  materialIndexes?: number[];
}

interface RawQuestion {
  content?: string;
  accessories?: RawAccessory[];
  solutionAccessories?: Array<{ label?: string; content?: string }>;
}

interface RawPaper {
  name?: string;
  materials?: Array<{ id?: number; content?: string }>;
  questions?: RawQuestion[];
}

export interface GuangdongQuestionDraft {
  schemaVersion: 1;
  paperId: string;
  year: number;
  questionKey: string;
  province: typeof PROVINCE;
  question: {
    questionId: string;
    ordinal: number;
    questionType: ShenlunQuestionType;
    sourceQuestionType: string;
    title: string;
    prompt: string;
    requirements: string[];
    wordLimit: ShenlunWordLimit;
    maxScore: number;
    materialIds: string[];
    references: ShenlunReference[];
    rubric: {
      rubricVersion: string;
      reviewMode: "coverage" | "essay";
      points: unknown[];
      essayCriteria: ShenlunEssayCriterion[];
    };
  };
  answerNote: string | null;
  source: {
    volume: string;
    sourceQuestionLabel: string;
    answerOrigin: "fenbi";
    answerOriginNote: null;
  };
  rightsNote: string;
  docxScoringPoints: string[];
}

export interface GuangdongPaperDraft {
  paper: ShenlunBankPaperSource;
  questions: GuangdongQuestionDraft[];
  audit: {
    paperId: string;
    year: number;
    trackLabel: string;
    rawFile: string;
    docxFile: string;
    materialCount: number;
    paragraphCount: number;
    materialImages: number;
    questionImages: number[];
    referenceImages: number[];
  };
}

export interface BankIndexEntry {
  paperId: string;
  province: ShenlunBankProvince;
  year: number;
  title: string;
  questionIds: string[];
  materialIds: string[];
}

function buildEssayCriteria(
  questionId: string,
  referenceIds: readonly string[],
): ShenlunEssayCriterion[] {
  return ESSAY_CRITERIA_BASE.map((criterion, index) => ({
    criterionId: `${questionId}-e${index + 1}`,
    label: criterion.label,
    description: criterion.description,
    prompts: [...criterion.prompts],
    referenceIds: [...referenceIds],
  }));
}

function readRawPaper(sourceDir: string, rawFile: string): RawPaper {
  const file = path.join(sourceDir, "raw", rawFile);
  if (!existsSync(file)) fail(`缺少 raw 文件：${file}`);
  const raw = readJson(file);
  if (!isRecord(raw)) fail(`${rawFile} 根节点必须是对象`);
  return raw as RawPaper;
}

export function buildGuangdongPaper(
  sourceDir: string,
  spec: GuangdongPaperSpec,
): GuangdongPaperDraft {
  const raw = readRawPaper(sourceDir, spec.rawFile);
  const docx = readDocxPaper(path.join(sourceDir, spec.docxFile), spec.paperId);
  const rawMaterials = Array.isArray(raw.materials) ? raw.materials : [];
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  if (rawQuestions.length !== 3) {
    fail(`${spec.paperId} 题量 ${rawQuestions.length}，期望 3`);
  }

  let materialImages = 0;
  const materials: ShenlunMaterial[] = rawMaterials.map((material, index) => {
    const id = material.id;
    if (typeof id !== "number" || !Number.isInteger(id)) {
      fail(`${spec.paperId} materials[${index}].id 非法`);
    }
    const content = requireString(
      material.content,
      `${spec.paperId} materials[${index}].content`,
    );
    const { paragraphs, images } = extractHtmlParagraphs(content);
    materialImages += images;
    if (paragraphs.length === 0) {
      fail(`${spec.paperId} materials[${index}] 没有自然段`);
    }
    return {
      materialId: `m${index + 1}`,
      ordinal: index + 1,
      label: `给定资料 ${index + 1}`,
      title: null,
      paragraphs: paragraphs.map((text, paragraphIndex) => ({
        paragraphId: `m${index + 1}-p${paragraphIndex + 1}`,
        text,
      })),
    };
  });
  if (materials.length === 0) fail(`${spec.paperId} 没有材料`);

  const materialOrdinals: RawMaterialLike[] = rawMaterials.map((material) => {
    if (typeof material.id !== "number") fail(`${spec.paperId} 材料 id 非法`);
    return { id: material.id };
  });

  const paper: ShenlunBankPaperSource = {
    schemaVersion: 1,
    paperId: spec.paperId,
    year: spec.year,
    title: spec.title,
    province: PROVINCE,
    materials,
    questionIds: ["q1", "q2", "q3"],
    rightsNote: RIGHTS_NOTE,
  };

  const questionImages: number[] = [];
  const referenceImages: number[] = [];

  const questions = rawQuestions.map((rawQuestion, index) => {
    const ordinal = index + 1;
    const questionId = `q${ordinal}`;
    const accessory = rawQuestion.accessories?.[0];
    if (accessory === undefined) {
      fail(`${spec.paperId}/${questionId} 缺少 accessories[0]`);
    }
    const content = requireString(
      rawQuestion.content,
      `${spec.paperId}/${questionId}.content`,
    );
    const { prompt, requirements, images } = splitPromptAndRequirements(content);
    questionImages.push(images);
    const wordLimit = parseWordLimit(requirements);
    const score = accessory.score;
    if (typeof score !== "number" || !Number.isInteger(score) || score <= 0) {
      fail(`${spec.paperId}/${questionId}.score 非法`);
    }
    const materialIndexes = Array.isArray(accessory.materialIndexes)
      ? accessory.materialIndexes
      : [];
    if (materialIndexes.length === 0) {
      fail(`${spec.paperId}/${questionId} materialIndexes 为空`);
    }
    const materialIds = mapMaterialOrdinals(materialIndexes, materialOrdinals);
    crossCheckMaterialRange(prompt, materialIds);

    const fenbiRef = (rawQuestion.solutionAccessories ?? []).find(
      (item) => item.label === "reference",
    );
    if (fenbiRef === undefined || typeof fenbiRef.content !== "string") {
      fail(`${spec.paperId}/${questionId} 缺少粉笔 reference`);
    }
    const split = splitFenbiReferenceAnswer(fenbiRef.content);
    referenceImages.push(split.images);
    if (split.answers.length === 0) {
      fail(`${spec.paperId}/${questionId} 粉笔参考答案为空`);
    }

    const references: ShenlunReference[] = split.answers.map(
      (answer, answerIndex) => {
        const answerText = answer.paragraphs.join("\n");
        if (answerText.trim().length === 0) {
          fail(`${spec.paperId}/${questionId} 粉笔参考答案 ${answerIndex + 1} 为空`);
        }
        return {
          referenceId: `${questionId}-r${answerIndex + 1}`,
          organization: "粉笔题库",
          answerText,
          sourceName: `${spec.year}年广东省公考《申论》题（${spec.trackLabel}）_答案与解析`,
          sourceUrl: null,
          sourceKind: "institution",
          independence: "same-source",
          referenceGroup: "fenbi",
          reviewed: true,
          notes: answer.label,
        };
      },
    );

    const questionType = spec.questionTypes[index];
    if (questionType === undefined) {
      fail(`${spec.paperId} 第 ${ordinal} 题题型未定义`);
    }

    let answerNoteParts: string[] = [];
    if (split.answerNote) answerNoteParts.push(split.answerNote);
    let docxScoringPoints: string[] = [];

    if (ordinal === 1 || ordinal === 2) {
      const smallDocx = ordinal === 1 ? docx.q1 : docx.q2;
      docxScoringPoints = smallDocx.scoringPoints;
      const nextIdx = references.length + 1;
      references.push(
        {
          referenceId: `${questionId}-r${nextIdx}`,
          organization: "粉笔·小马哥",
          answerText: smallDocx.xiaomageText,
          sourceName: "小马哥方法论",
          sourceUrl: null,
          sourceKind: "teacher",
          independence: "same-source",
          referenceGroup: "fenbi",
          reviewed: true,
          notes: "结构固定·要素融合",
        },
        {
          referenceId: `${questionId}-r${nextIdx + 1}`,
          organization: "粉笔·白鹭",
          answerText: smallDocx.bailuText,
          sourceName: "白鹭方法论",
          sourceUrl: null,
          sourceKind: "teacher",
          independence: "same-source",
          referenceGroup: "fenbi",
          reviewed: true,
          notes: "前置提炼·材料原词密集",
        },
      );
      if (smallDocx.diffNote.trim().length > 0) {
        answerNoteParts.push(smallDocx.diffNote);
      }
    } else {
      const nextIdx = references.length + 1;
      references.push({
        referenceId: `${questionId}-r${nextIdx}`,
        organization: "袁东体系范文",
        answerText: docx.q3.yuandongText,
        sourceName: "袁东体系范文",
        sourceUrl: null,
        sourceKind: "teacher",
        independence: "independent",
        referenceGroup: null,
        reviewed: true,
        notes: "审题立意与变体⑤＋四分论点公式示范",
      });
      answerNoteParts = [docx.q3.analysisNote];
    }

    const answerNote =
      answerNoteParts.length > 0 ? answerNoteParts.join("\n\n") : null;

    return {
      schemaVersion: 1 as const,
      paperId: spec.paperId,
      year: spec.year,
      questionKey: `${spec.paperId}/${questionId}`,
      province: PROVINCE,
      question: {
        questionId,
        ordinal,
        questionType,
        sourceQuestionType: questionType,
        title:
          spec.questionTitles[index] ??
          fail(`${spec.paperId} 第 ${ordinal} 题标题未定义`),
        prompt,
        requirements,
        wordLimit,
        maxScore: score,
        materialIds,
        references,
        rubric: {
          rubricVersion: RUBRIC_VERSION,
          reviewMode:
            questionType === "综合写作"
              ? ("essay" as const)
              : ("coverage" as const),
          points: [],
          essayCriteria:
            questionType === "综合写作"
              ? buildEssayCriteria(
                  questionId,
                  references.map((item) => item.referenceId),
                )
              : [],
        },
      },
      answerNote,
      source: {
        volume: `广东${spec.trackLabel}真题`,
        sourceQuestionLabel: `第${ordinal}题`,
        answerOrigin: "fenbi" as const,
        answerOriginNote: null,
      },
      rightsNote: RIGHTS_NOTE,
      docxScoringPoints,
    };
  });

  return {
    paper,
    questions,
    audit: {
      paperId: spec.paperId,
      year: spec.year,
      trackLabel: spec.trackLabel,
      rawFile: spec.rawFile,
      docxFile: spec.docxFile,
      materialCount: materials.length,
      paragraphCount: materials.reduce(
        (sum, material) => sum + material.paragraphs.length,
        0,
      ),
      materialImages,
      questionImages,
      referenceImages,
    },
  };
}

// ---------------------------------------------------------------------------
// 审计与写盘
// ---------------------------------------------------------------------------

const PLACEHOLDER = /(TODO|\[待补充\]|TEST-)/u;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) fail(`${label} 必须是对象`);
  return value;
}

function readExistingQuestion(
  questionKey: string,
): Record<string, unknown> | null {
  const [paperId, questionId] = questionKey.split("/");
  if (paperId === undefined || questionId === undefined) return null;
  const file = path.join(
    FORMAL_SOURCE_DIR,
    "questions",
    `${paperId}-${questionId}.json`,
  );
  if (!existsSync(file)) return null;
  return asRecord(readJson(file), questionKey);
}

export function auditQuestionDraft(
  draft: GuangdongQuestionDraft,
  existing: Record<string, unknown>,
): string[] {
  const problems: string[] = [];
  const question = asRecord(existing.question, `${draft.questionKey}.question`);
  const compare = (label: string, actual: unknown, expected: unknown): void => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${draft.questionKey}.${label} 与 raw/docx 不一致`);
    }
  };
  compare("questionType", question.questionType, draft.question.questionType);
  compare("prompt", question.prompt, draft.question.prompt);
  compare("requirements", question.requirements, draft.question.requirements);
  compare("wordLimit", question.wordLimit, draft.question.wordLimit);
  compare("maxScore", question.maxScore, draft.question.maxScore);
  compare("materialIds", question.materialIds, draft.question.materialIds);
  compare("references", question.references, draft.question.references);
  compare("answerNote", existing.answerNote, draft.answerNote);
  compare(
    "source.answerOrigin",
    asRecord(existing.source, `${draft.questionKey}.source`).answerOrigin,
    "fenbi",
  );

  const rubric = isRecord(question.rubric) ? question.rubric : {};
  const points = Array.isArray(rubric.points) ? rubric.points : [];
  if (points.length < 3) {
    problems.push(
      `${draft.questionKey}.rubric.points ${points.length} 条，至少 3 条`,
    );
  }
  points.forEach((point, index) => {
    if (!isRecord(point)) {
      problems.push(`${draft.questionKey}.rubric.points[${index}] 不是对象`);
      return;
    }
    if (typeof point.label !== "string" || point.label.trim().length === 0) {
      problems.push(`${draft.questionKey}.rubric.points[${index}].label 为空`);
    }
    const evidence = Array.isArray(point.materialEvidence)
      ? point.materialEvidence
      : [];
    if (evidence.length === 0) {
      problems.push(
        `${draft.questionKey}.rubric.points[${index}] 没有材料证据`,
      );
    }
  });
  if (draft.question.questionType === "综合写作") {
    const criteria = Array.isArray(rubric.essayCriteria)
      ? rubric.essayCriteria
      : [];
    if (criteria.length !== 5) {
      problems.push(
        `${draft.questionKey}.essayCriteria ${criteria.length} 条，期望 5`,
      );
    }
  }
  const texts = [
    draft.question.prompt,
    ...draft.question.requirements,
    ...draft.question.references.map((reference) => reference.answerText),
    draft.answerNote ?? "",
  ];
  if (texts.some((text) => PLACEHOLDER.test(text))) {
    problems.push(`${draft.questionKey} 含 TODO/待补充/TEST-`);
  }
  return problems;
}

function mergeIndex(
  existing: unknown,
  entries: readonly BankIndexEntry[],
): { schemaVersion: 1; papers: BankIndexEntry[] } {
  const papers: BankIndexEntry[] = [];
  if (isRecord(existing) && Array.isArray(existing.papers)) {
    for (const item of existing.papers) {
      if (!isRecord(item)) continue;
      const { paperId, province, year, title, questionIds, materialIds } = item;
      if (
        typeof paperId === "string" &&
        !paperId.startsWith(`${PROVINCE}-`) &&
        typeof year === "number" &&
        typeof title === "string" &&
        Array.isArray(questionIds) &&
        Array.isArray(materialIds) &&
        (province === "jiangsu-a" ||
          province === "zhejiang-a" ||
          province === "guangdong")
      ) {
        papers.push({
          paperId,
          province,
          year,
          title,
          questionIds: questionIds.filter(
            (value): value is string => typeof value === "string",
          ),
          materialIds: materialIds.filter(
            (value): value is string => typeof value === "string",
          ),
        });
      }
    }
  }
  return { schemaVersion: 1, papers: [...papers, ...entries] };
}

function sha256File(file: string): { bytes: number; sha256: string } {
  const buf = readFileSync(file);
  return {
    bytes: buf.length,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
}

function mergeSources(
  existing: unknown,
  sourceDir: string,
  audits: readonly GuangdongPaperDraft["audit"][],
): Record<string, unknown> {
  const base = isRecord(existing) ? existing : {};
  const existingProvenance = isRecord(base.provenance) ? base.provenance : {};
  const existingProvinces = isRecord(base.provinces) ? base.provinces : {};

  const files = [
    ...GUANGDONG_PAPERS.map((spec) => {
      const { bytes, sha256 } = sha256File(
        path.join(sourceDir, "raw", spec.rawFile),
      );
      return {
        kind: "json" as const,
        name: spec.rawFile,
        bytes,
        sha256,
        checkedAt: "2026-11-27",
        status: "verified" as const,
      };
    }),
    ...GUANGDONG_PAPERS.map((spec) => {
      const { bytes, sha256 } = sha256File(
        path.join(sourceDir, spec.docxFile),
      );
      return {
        kind: "docx" as const,
        name: spec.docxFile,
        bytes,
        sha256,
        checkedAt: "2026-11-27",
        status: "verified" as const,
      };
    }),
  ];

  return {
    ...base,
    provenance: {
      ...existingProvenance,
      [PROVINCE]: {
        province: PROVINCE,
        sourceKind: "fenbi-export",
        displayName: "粉笔题库 + 三师体系（广东 2024–2026 省市/县镇 6 卷）",
        rightsNote: RIGHTS_NOTE,
        notes:
          "包含 2024–2026 年广东省考申论省市卷与县镇卷共 6 套完整真题（18 题）。小题保留粉笔原答案、小马哥版与白鹭版对照；大作文保留粉笔范文与袁东体系范文及公式拆解。",
        missingYears: [],
        files,
        paperOverrides: {},
      },
    },
    provinces: {
      ...existingProvinces,
      [PROVINCE]: {
        sourceDirectory: path.resolve(sourceDir),
        exportedAt: "2026-11-27",
        rawFiles: audits.map((audit) => ({
          paperId: audit.paperId,
          year: audit.year,
          track: audit.trackLabel,
          file: audit.rawFile,
          docxFile: audit.docxFile,
          materials: audit.materialCount,
          paragraphs: audit.paragraphCount,
          questions: 3,
        })),
        years: [2024, 2025, 2026],
        missingYears: [],
        rightsNote: RIGHTS_NOTE,
      },
    },
  };
}

function toFormalQuestionSource(
  draft: GuangdongQuestionDraft,
): Omit<GuangdongQuestionDraft, "docxScoringPoints"> {
  const { docxScoringPoints: _ignored, ...rest } = draft;
  return rest;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface Args {
  sourceDir: string;
  outDir: string | null;
  write: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    sourceDir: DEFAULT_SOURCE_DIR,
    outDir: null,
    write: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--source-dir") {
      const value = argv[index + 1];
      if (value === undefined) throw new Error("--source-dir 需要路径");
      args.sourceDir = value;
      index += 1;
    } else if (arg === "--out-dir") {
      const value = argv[index + 1];
      if (value === undefined) throw new Error("--out-dir 需要路径");
      args.outDir = value;
      index += 1;
    } else if (arg === "--write") {
      args.write = true;
    } else if (arg === "--dry-run") {
      args.write = false;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：node --experimental-strip-types scripts/import-guangdong-bank.ts \\",
          '  [--source-dir "<广东资料目录>"] [--dry-run | --write [--out-dir <目录>]]',
          "",
          "  --source-dir  广东资料目录（只读），默认 /Users/faust/Downloads/考公资料/广东省考申论真题2024-2026",
          "  --dry-run     默认；只审计，不写盘",
          "  --write       写盘；指定 --out-dir 时生成 staging 骨架（rubric.points 为空）",
          "                不指定 --out-dir 时，先校验 source/questions 已完整，再写 papers/index/sources",
          "  --out-dir     staging 输出目录，不得指向正式 source/questions",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function printAudit(
  drafts: readonly GuangdongPaperDraft[],
  auditsByKey: Map<string, string[]>,
): void {
  console.log("[gd] 卷号 | 材料 | 段落 | 材料img | 题干img | 答案img | 题数");
  for (const draft of drafts) {
    console.log(
      `[gd] ${draft.audit.paperId} | ${draft.audit.materialCount} | ${draft.audit.paragraphCount} | ${draft.audit.materialImages} | ${draft.audit.questionImages.join("/")} | ${draft.audit.referenceImages.join("/")} | ${draft.questions.length}`,
    );
  }
  console.log("");
  console.log(
    "题号 | 题型 | 分值 | 字数 | 材料 | 参考答案 | 答案字数 | note字数 | 审计",
  );
  for (const draft of drafts) {
    for (const question of draft.questions) {
      const q = question.question;
      const answerChars = q.references.reduce(
        (sum, reference) =>
          sum + reference.answerText.replace(/\s+/gu, "").length,
        0,
      );
      const noteChars = (question.answerNote ?? "").replace(/\s+/gu, "").length;
      const problems = auditsByKey.get(question.questionKey) ?? [];
      const status =
        problems.length === 0 ? "一致" : problems.slice(0, 3).join("；");
      console.log(
        `${question.questionKey} | ${q.questionType} | ${q.maxScore} | ${q.wordLimit.label} | ${q.materialIds.join(",")} | ${q.references.length} | ${answerChars} | ${noteChars} | ${status}`,
      );
    }
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourceDir = path.resolve(args.sourceDir);
  if (!existsSync(path.join(sourceDir, "raw"))) {
    throw new Error(`资料源缺少 raw/：${sourceDir}`);
  }
  if (args.write && args.outDir !== null) {
    const outDir = path.resolve(args.outDir);
    const questionsOut = path.join(outDir, "questions");
    const formalQuestions = path.join(FORMAL_SOURCE_DIR, "questions");
    if (questionsOut === formalQuestions) {
      throw new Error(
        "--out-dir 不得指向正式 source/questions；staging 只放临时目录",
      );
    }
  }

  const drafts = GUANGDONG_PAPERS.map((spec) =>
    buildGuangdongPaper(sourceDir, spec),
  );
  const auditsByKey = new Map<string, string[]>();
  for (const draft of drafts) {
    for (const question of draft.questions) {
      if (args.write && args.outDir !== null) {
        auditsByKey.set(question.questionKey, ["staging（rubric 为空）"]);
        continue;
      }
      const existing = readExistingQuestion(question.questionKey);
      if (existing === null) {
        auditsByKey.set(question.questionKey, ["未入库"]);
        continue;
      }
      auditsByKey.set(
        question.questionKey,
        auditQuestionDraft(question, existing),
      );
    }
  }

  const entries: BankIndexEntry[] = drafts.map((draft) => ({
    paperId: draft.paper.paperId,
    province: PROVINCE,
    year: draft.paper.year,
    title: draft.paper.title,
    questionIds: [...draft.paper.questionIds],
    materialIds: draft.paper.materials.map((material) => material.materialId),
  }));

  printAudit(drafts, auditsByKey);

  if (!args.write) {
    const missing = [...auditsByKey.values()].filter((problems) =>
      problems.includes("未入库"),
    ).length;
    const failed = [...auditsByKey.values()].filter(
      (problems) => problems.length > 0 && !problems.includes("未入库"),
    ).length;
    console.log("");
    console.log(
      `[gd] dry-run：18 题中未入库 ${missing}，与 raw/docx 不一致 ${failed}；未写盘`,
    );
    return;
  }

  if (args.outDir !== null) {
    const outDir = path.resolve(args.outDir);
    const papersDir = path.join(outDir, "papers");
    const questionsDir = path.join(outDir, "questions");
    mkdirSync(papersDir, { recursive: true });
    mkdirSync(questionsDir, { recursive: true });
    for (const draft of drafts) {
      writeJson(path.join(papersDir, `${draft.paper.paperId}.json`), draft.paper);
      for (const question of draft.questions) {
        writeJson(
          path.join(
            questionsDir,
            `${draft.paper.paperId}-${question.question.questionId}.json`,
          ),
          toFormalQuestionSource(question),
        );
      }
    }
    const indexFile = path.join(FORMAL_SOURCE_DIR, "index.json");
    const sourcesFile = path.join(FORMAL_SOURCE_DIR, "sources.json");
    writeJson(
      path.join(outDir, "index.json"),
      mergeIndex(
        existsSync(indexFile) ? readJson(indexFile) : null,
        entries,
      ),
    );
    writeJson(
      path.join(outDir, "sources.json"),
      mergeSources(
        existsSync(sourcesFile) ? readJson(sourcesFile) : null,
        sourceDir,
        drafts.map((draft) => draft.audit),
      ),
    );
    console.log("");
    console.log(
      `[gd] staging 已写入 ${outDir}：papers ${drafts.length} / questions ${drafts.reduce((sum, draft) => sum + draft.questions.length, 0)}（rubric.points 为空，仅限临时目录）`,
    );
    return;
  }

  const problems = [...auditsByKey.entries()].flatMap(([key, items]) =>
    items.map((item) => `${key}: ${item}`),
  );
  if (problems.length > 0) {
    console.error(`[gd] 正式写盘中止：${problems.length} 项`);
    for (const problem of problems.slice(0, 30)) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }

  const papersDir = path.join(FORMAL_SOURCE_DIR, "papers");
  const indexFile = path.join(FORMAL_SOURCE_DIR, "index.json");
  const sourcesFile = path.join(FORMAL_SOURCE_DIR, "sources.json");
  mkdirSync(papersDir, { recursive: true });
  for (const draft of drafts) {
    writeJson(path.join(papersDir, `${draft.paper.paperId}.json`), draft.paper);
  }
  writeJson(
    sourcesFile,
    mergeSources(
      existsSync(sourcesFile) ? readJson(sourcesFile) : null,
      sourceDir,
      drafts.map((draft) => draft.audit),
    ),
  );
  writeJson(
    indexFile,
    mergeIndex(existsSync(indexFile) ? readJson(indexFile) : null, entries),
  );
  console.log("");
  console.log(
    `[gd] 正式写盘完成：papers ${drafts.length} / questions 校验 ${auditsByKey.size} / index 追加 ${entries.length}`,
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
