#!/usr/bin/env node
/**
 * 浙江 A 申论题库一次性导入器（M30.2）
 *
 * 输入：外部资料目录（只读）下的 raw/*.json（粉笔导出，5 卷）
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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ShenlunBankPaperSource,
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
const PROVINCE = "zhejiang-a" as const;
const RIGHTS_NOTE =
  "题干、作答要求与给定资料据粉笔题库导出；参考答案与解析来自粉笔题库（已登录账号导出）；仅个人本地学习，不公开、不分发。";
const RUBRIC_VERSION = "2026-11-12.1";

const ZHEJIANG_YEARS = [2021, 2023, 2024, 2025, 2026] as const;
type ZhejiangYear = (typeof ZHEJIANG_YEARS)[number];

const RAW_FILES: Record<ZhejiangYear, string> = {
  2021: "2021_102329.json",
  2023: "2023_209063.json",
  2024: "2024_4508683.json",
  2025: "2025_6758563.json",
  2026: "2026_5254748.json",
};

const PAPER_TITLES: Record<ZhejiangYear, string> = {
  2021: "2021 年浙江省考申论 A 卷",
  2023: "2023 年浙江省考申论 A 卷",
  2024: "2024 年浙江省考申论 A 卷",
  2025: "2025 年浙江省考申论 A 卷",
  2026: "2026 年浙江省考申论 A 卷",
};

/** 已审计的题型映射；不靠 keypoints 自动分类。 */
const QUESTION_TYPES: Record<
  ZhejiangYear,
  readonly [ShenlunQuestionType, ShenlunQuestionType, ShenlunQuestionType]
> = {
  2021: ["归纳概括", "综合分析", "综合写作"],
  2023: ["公文写作", "公文写作", "综合写作"],
  2024: ["公文写作", "公文写作", "综合写作"],
  2025: ["公文写作", "公文写作", "综合写作"],
  2026: ["公文写作", "公文写作", "综合写作"],
};

const QUESTION_TITLES: Record<ZhejiangYear, readonly [string, string, string]> = {
  2021: [
    "归纳概括：浙江产业创新服务综合体建设的主要做法",
    "综合分析：对新型举国体制的理解",
    "大作文：梦想、创新、实干",
  ],
  2023: [
    "公文写作：座谈会结束前对应届毕业生的发言",
    "公文写作：为《N市日报》新闻报道配发短评",
    "大作文：就业选择与择业观",
  ],
  2024: [
    "公文写作：关于杭州亚运的微评论",
    "公文写作：数字乡村建设公众号文章",
    "大作文：科技造福社会",
  ],
  2025: [
    "公文写作：以旧换新献策约稿",
    "公文写作：服务型制造的浙江实践短评",
    "大作文：做强生产性服务业 赋能新质生产力",
  ],
  2026: [
    "公文写作：浙江电力蝶变简报",
    "公文写作：中国电力“扬帆出海”短评",
    "大作文：“电力自由”带来产业竞争优势",
  ],
};

const ESSAY_CRITERIA_BASE = [
  {
    label: "审题与立意",
    description:
      "总论点必须直接回应题干给定话题，不能只复述材料或只谈其中一个词；分论点要能从总论点推出。",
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
      "分论点之间要有清楚的并列或递进关系，每段有观点句、论证与回扣，不是把材料话题并排成三段。",
    prompts: [
      "分论点之间是并列还是递进，关系是否清楚？",
      "每个主体段是否都有观点句、论证和回扣？",
    ],
  },
  {
    label: "材料使用与论证",
    description:
      "举例后必须解释例子如何支撑观点，不能停留在材料复述、名言堆叠或例子与观点两张皮。",
    prompts: [
      "举例后是否解释了例子如何支撑观点？",
      "是否避免大段复述材料或堆砌名言？",
    ],
  },
  {
    label: "语言与卷面",
    description:
      "语言准确、句子有主语，避免空泛口号；段落与字数符合申论书写习惯。",
    prompts: [
      "语言是否准确、句子是否有主语？",
      "段落与字数是否符合申论书写习惯？",
    ],
  },
] as const;

// ---------------------------------------------------------------------------
// 基础工具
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

/** 只把 NBSP 换成普通空格并去掉首尾空白；不做全半角、标点、繁简或语义转换。 */
export function normalizeInline(text: string): string {
  return text.replace(/\u00a0/gu, " ").trim();
}

export interface FlattenedRichText {
  text: string;
  images: number;
}

/** 递归拍平富文本 AST 的 txt 节点；img 只计数，不产生文字。 */
export function flattenRichText(node: unknown): FlattenedRichText {
  let text = "";
  let images = 0;
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (!isRecord(value)) return;
    if (value.name === "txt" && typeof value.value === "string") {
      text += value.value;
    }
    if (value.name === "img") images += 1;
    walk(value.children);
  };
  walk(node);
  return { text, images };
}

/** 递归统计整棵富文本 AST 的 img 数量（含 p 之外、doc 级图片）。 */
function countImages(node: unknown): number {
  let images = 0;
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (!isRecord(value)) return;
    if (value.name === "img") images += 1;
    walk(value.children);
  };
  walk(node);
  return images;
}

/** 按 p 节点切段；每段递归拍平 txt，忽略 img 但返回整棵 AST 的忽略数量。 */
export function extractParagraphs(content: string): {
  paragraphs: string[];
  images: number;
} {
  const doc = JSON.parse(content) as unknown;
  if (!isRecord(doc)) fail("富文本根节点必须是对象");
  const children = Array.isArray(doc.children) ? doc.children : [];
  const paragraphs: string[] = [];
  for (const child of children) {
    if (!isRecord(child) || child.name !== "p") continue;
    const flat = flattenRichText(child);
    paragraphs.push(normalizeInline(flat.text));
  }
  return { paragraphs, images: countImages(doc) };
}

function stripRequirementNumbering(text: string): string {
  return text
    .replace(/^（\d+）\s*/u, "")
    .replace(/^\d+[.、]\s*/u, "")
    .trim();
}

/** 题干与要求：按首个以「要求」开头的 p 切分，不改写正文。 */
export function splitPromptAndRequirements(content: string): {
  prompt: string;
  requirements: string[];
  images: number;
} {
  const { paragraphs, images } = extractParagraphs(content);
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

/** 从要求原文解析字数口径；label 保留原文写法（~ 或 -）。 */
export function parseWordLimit(
  requirements: readonly string[],
): ShenlunWordLimit {
  const text = requirements.join("\n");
  const range = /(\d+)\s*([~～-])\s*(\d+)\s*字/u.exec(text);
  if (range !== null) {
    const min = Number(range[1]);
    const max = Number(range[3]);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min <= 0 || max < min) {
      fail(`字数区间非法：${range[0]}`);
    }
    return { min, max, label: `${min}${range[2]}${max}字` };
  }
  const upper = /(?:字数)?不超过\s*(\d+)\s*字/u.exec(text);
  if (upper !== null) {
    const max = Number(upper[1]);
    if (!Number.isInteger(max) || max <= 0) fail(`字数上限非法：${upper[0]}`);
    return { min: null, max, label: `不超过${max}字` };
  }
  fail(`无法从作答要求解析字数：${text.slice(0, 80)}`);
}

/** 题干里显式提到的「资料N」；没有数字时返回空数组。 */
export function extractPromptMaterialOrdinals(prompt: string): number[] {
  const ordinals = new Set<number>();
  const pattern = /(?:给定)?资料\s*([0-9]+(?:\s*[、,，和]\s*[0-9]+)*)/gu;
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

/** materialIndexes 是材料 id（不是 globalId）；映射为 m{ordinal} 并升序。 */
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
  return ordinals
    .sort((a, b) => a - b)
    .map((ordinal) => `m${ordinal}`);
}

/** 题干「资料X」与 accessories.materialIndexes 交叉校验。 */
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
      `题干资料范围 ${promptOrdinals.join("/")} 与 materialIndexes ${mapped.join("/")} 不一致`,
    );
  }
}

export interface ReferenceSplit {
  answers: Array<{ label: string | null; paragraphs: string[] }>;
  answerNote: string | null;
  images: number;
}

/** 参考答案拆分：小题说明进 answerNote；作文截掉文章分析；一/二分开。 */
export function splitReferenceAnswer(content: string): ReferenceSplit {
  const { paragraphs, images } = extractParagraphs(content);
  const starts: number[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (paragraph === "参考答案一" || paragraph === "参考答案二") {
      starts.push(index);
    }
  });

  const cutBlock = (block: string[]): string[] => {
    const cut = block.findIndex(
      (paragraph) =>
        paragraph.startsWith("文章分析") || /^张小龙/u.test(paragraph),
    );
    return (cut < 0 ? block : block.slice(0, cut)).filter(
      (paragraph) => paragraph.length > 0,
    );
  };

  if (starts.length > 0) {
    const answers = starts.map((start, index) => {
      const end = starts[index + 1] ?? paragraphs.length;
      return {
        label: paragraphs[start] ?? null,
        paragraphs: cutBlock(paragraphs.slice(start + 1, end)),
      };
    });
    return { answers, answerNote: null, images };
  }

  const noteIndex = paragraphs.findIndex((paragraph) =>
    paragraph.startsWith("参考答案说明"),
  );
  if (noteIndex >= 0) {
    const answers = [
      {
        label: null,
        paragraphs: paragraphs
          .slice(0, noteIndex)
          .filter((paragraph) => paragraph.length > 0),
      },
    ];
    const answerNote = paragraphs[noteIndex] ?? null;
    return { answers, answerNote, images };
  }

  return {
    answers: [{ label: null, paragraphs: cutBlock(paragraphs) }],
    answerNote: null,
    images,
  };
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

// ---------------------------------------------------------------------------
// raw 读取与草稿生成
// ---------------------------------------------------------------------------

interface RawAccessory {
  score?: number;
  wordCount?: number;
  materialIndexes?: number[];
}

interface RawSolution {
  content?: string;
  accessories?: RawAccessory[];
  solutionAccessories?: Array<{ label?: string; content?: string }>;
}

interface RawPaper {
  name?: string;
  materials?: Array<{ id?: number; content?: string }>;
  solutions?: RawSolution[];
}

export interface ZhejiangQuestionDraft {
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
}

export interface ZhejiangPaperDraft {
  paper: ShenlunBankPaperSource;
  questions: ZhejiangQuestionDraft[];
  audit: {
    year: number;
    materialCount: number;
    paragraphCount: number;
    materialImages: number;
    questionImages: number[];
    referenceImages: number[];
  };
}

export interface ZhejiangIndexEntry {
  paperId: string;
  province: "jiangsu-a" | "zhejiang-a";
  year: number;
  title: string;
  questionIds: string[];
  materialIds: string[];
}

function readRawPaper(sourceDir: string, year: ZhejiangYear): RawPaper {
  const file = path.join(sourceDir, "raw", RAW_FILES[year]);
  if (!existsSync(file)) fail(`缺少 raw 文件：${file}`);
  const raw = readJson(file);
  if (!isRecord(raw)) fail(`${RAW_FILES[year]} 根节点必须是对象`);
  return raw as RawPaper;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`${label} 缺失或为空`);
  }
  return value;
}

export function buildZhejiangPaper(
  sourceDir: string,
  year: ZhejiangYear,
): ZhejiangPaperDraft {
  const raw = readRawPaper(sourceDir, year);
  const rawMaterials = Array.isArray(raw.materials) ? raw.materials : [];
  const rawSolutions = Array.isArray(raw.solutions) ? raw.solutions : [];
  if (rawSolutions.length !== 3) {
    fail(`${year} 题量 ${rawSolutions.length}，期望 3`);
  }

  const materials: ShenlunMaterial[] = rawMaterials.map((material, index) => {
    const id = material.id;
    if (typeof id !== "number" || !Number.isInteger(id)) {
      fail(`${year} materials[${index}].id 非法`);
    }
    const content = requireString(
      material.content,
      `${year} materials[${index}].content`,
    );
    const { paragraphs, images } = extractParagraphs(content);
    if (paragraphs.length === 0) {
      fail(`${year} materials[${index}] 没有自然段`);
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
  if (materials.length === 0) fail(`${year} 没有材料`);

  const materialOrdinals: RawMaterialLike[] = rawMaterials.map((material) => {
    if (typeof material.id !== "number") fail(`${year} 材料 id 非法`);
    return { id: material.id };
  });

  const paperId = `${PROVINCE}-${year}`;
  const paper: ShenlunBankPaperSource = {
    schemaVersion: 1,
    paperId,
    year,
    title: PAPER_TITLES[year],
    province: PROVINCE,
    materials,
    questionIds: ["q1", "q2", "q3"],
    rightsNote: RIGHTS_NOTE,
  };

  const questionImages: number[] = [];
  const referenceImages: number[] = [];
  const questions = rawSolutions.map((solution, index) => {
    const ordinal = index + 1;
    const questionId = `q${ordinal}`;
    const accessory = solution.accessories?.[0];
    if (accessory === undefined) fail(`${paperId}/${questionId} 缺少 accessories[0]`);
    const content = requireString(
      solution.content,
      `${paperId}/${questionId}.content`,
    );
    const { prompt, requirements, images } = splitPromptAndRequirements(content);
    questionImages.push(images);
    const wordLimit = parseWordLimit(requirements);
    const score = accessory.score;
    if (typeof score !== "number" || !Number.isInteger(score) || score <= 0) {
      fail(`${paperId}/${questionId}.score 非法`);
    }
    const materialIndexes = Array.isArray(accessory.materialIndexes)
      ? accessory.materialIndexes
      : [];
    if (materialIndexes.length === 0) {
      fail(`${paperId}/${questionId} materialIndexes 为空`);
    }
    const materialIds = mapMaterialOrdinals(materialIndexes, materialOrdinals);
    crossCheckMaterialRange(prompt, materialIds);

    const reference = (solution.solutionAccessories ?? []).find(
      (item) => item.label === "reference",
    );
    if (reference === undefined || typeof reference.content !== "string") {
      fail(`${paperId}/${questionId} 缺少 reference`);
    }
    const split = splitReferenceAnswer(reference.content);
    referenceImages.push(split.images);
    if (split.answers.length === 0) {
      fail(`${paperId}/${questionId} 参考答案为空`);
    }
    const references: ShenlunReference[] = split.answers.map(
      (answer, answerIndex) => {
        const answerText = answer.paragraphs.join("\n");
        if (answerText.trim().length === 0) {
          fail(`${paperId}/${questionId} 参考答案 ${answerIndex + 1} 为空`);
        }
        return {
          referenceId: `${questionId}-r${answerIndex + 1}`,
          organization: "粉笔题库",
          answerText,
          sourceName: `${year}年浙江省公考《申论》题（A卷）_答案与解析`,
          sourceUrl: null,
          sourceKind: "institution",
          independence: "same-source",
          referenceGroup: "fenbi",
          reviewed: true,
          notes: answer.label,
        };
      },
    );
    const questionType = QUESTION_TYPES[year][index];
    if (questionType === undefined) fail(`${year} 第 ${ordinal} 题题型未定义`);

    return {
      schemaVersion: 1 as const,
      paperId,
      year,
      questionKey: `${paperId}/${questionId}`,
      province: PROVINCE,
      question: {
        questionId,
        ordinal,
        questionType,
        sourceQuestionType: questionType,
        title: QUESTION_TITLES[year][index] ?? fail(`${year} 第 ${ordinal} 题标题未定义`),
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
      answerNote: split.answerNote,
      source: {
        volume: "浙江A真题",
        sourceQuestionLabel: `第${ordinal}题`,
        answerOrigin: "fenbi" as const,
        answerOriginNote: null,
      },
      rightsNote: RIGHTS_NOTE,
    };
  });

  return {
    paper,
    questions,
    audit: {
      year,
      materialCount: materials.length,
      paragraphCount: materials.reduce(
        (sum, material) => sum + material.paragraphs.length,
        0,
      ),
      materialImages: rawMaterials.reduce((sum, material) => {
        const content = typeof material.content === "string" ? material.content : "";
        return sum + extractParagraphs(content).images;
      }, 0),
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

/** 校验正式 source 中的题与 raw 草稿一致，且 rubric 完整。 */
export function auditQuestionDraft(
  draft: ZhejiangQuestionDraft,
  existing: Record<string, unknown>,
): string[] {
  const problems: string[] = [];
  const question = asRecord(existing.question, `${draft.questionKey}.question`);
  const compare = (label: string, actual: unknown, expected: unknown): void => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${draft.questionKey}.${label} 与 raw 不一致`);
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
    problems.push(`${draft.questionKey}.rubric.points ${points.length} 条，至少 3 条`);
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
      problems.push(`${draft.questionKey}.rubric.points[${index}] 没有材料证据`);
    }
  });
  if (draft.question.questionType === "综合写作") {
    const criteria = Array.isArray(rubric.essayCriteria)
      ? rubric.essayCriteria
      : [];
    if (criteria.length !== 5) {
      problems.push(`${draft.questionKey}.essayCriteria ${criteria.length} 条，期望 5`);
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

function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function mergeIndex(
  existing: unknown,
  entries: readonly ZhejiangIndexEntry[],
): { schemaVersion: 1; papers: ZhejiangIndexEntry[] } {
  const papers: ZhejiangIndexEntry[] = [];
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
        (province === "jiangsu-a" || province === "zhejiang-a")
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

function mergeSources(
  existing: unknown,
  sourceDir: string,
  audits: readonly ZhejiangPaperDraft["audit"][],
): Record<string, unknown> {
  const base = isRecord(existing) ? existing : {};
  const legacyJiangsu = {
    sourceDirectory:
      typeof base.sourceDirectory === "string" ? base.sourceDirectory : null,
    exportedAt: typeof base.exportedAt === "string" ? base.exportedAt : null,
    volumes: Array.isArray(base.volumes) ? base.volumes : [],
    rightsNote: typeof base.rightsNote === "string" ? base.rightsNote : null,
  };
  return {
    ...base,
    provinces: {
      "jiangsu-a": legacyJiangsu,
      [PROVINCE]: {
        sourceDirectory: path.resolve(sourceDir),
        exportedAt: "2026-11-12",
        rawFiles: ZHEJIANG_YEARS.map((year) => {
          const audit = audits.find((item) => item.year === year);
          return {
            year,
            file: RAW_FILES[year],
            materials: audit?.materialCount ?? 0,
            paragraphs: audit?.paragraphCount ?? 0,
            questions: 3,
          };
        }),
        years: [...ZHEJIANG_YEARS],
        missingYears: [2022],
        rightsNote: RIGHTS_NOTE,
        notes:
          "2022 年 A 卷粉笔题库无收录，以 2021 补足五套；2024 年第 3 题粉笔未提供「规范词积累」，如实缺省；2025/2026 第 3 题参考答案含「参考答案一/二」，均按同源答案保留。",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface Args {
  sourceDir: string | null;
  outDir: string | null;
  write: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { sourceDir: null, outDir: null, write: false };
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
          "用法：node --experimental-strip-types scripts/import-zhejiang-bank.ts \\",
          '  --source-dir "<浙江资料目录>" [--dry-run | --write [--out-dir <目录>]]',
          "",
          "  --source-dir  浙江资料目录（只读），必须含 raw/*.json",
          "  --dry-run     默认；只审计，不写盘",
          "  --write       写盘；指定 --out-dir 时生成 staging 骨架（rubric 为空）",
          "                不指定 --out-dir 时，先校验 source/questions 已完整，再写 papers/index/sources",
          "  --out-dir     staging 输出目录，可指向 /tmp，不得指向正式 source/questions",
          "",
          "安全：不修改外部资料目录；不写空 rubric 到正式 source；正式写盘要求 15 题 rubric 完整。",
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
  drafts: readonly ZhejiangPaperDraft[],
  auditsByKey: Map<string, string[]>,
): void {
  console.log("[zj] 年份 | 材料 | 段落 | 材料img | 题干img | 答案img | 题数");
  for (const draft of drafts) {
    console.log(
      `[zj] ${draft.audit.year} | ${draft.audit.materialCount} | ${draft.audit.paragraphCount} | ${draft.audit.materialImages} | ${draft.audit.questionImages.join("/")} | ${draft.audit.referenceImages.join("/")} | ${draft.questions.length}`,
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
        (sum, reference) => sum + reference.answerText.replace(/\s+/gu, "").length,
        0,
      );
      const noteChars = (question.answerNote ?? "").replace(/\s+/gu, "").length;
      const problems = auditsByKey.get(question.questionKey) ?? [];
      const status =
        problems.length === 0 ? "一致" : problems.slice(0, 3).join("；");
      console.log(
        `${question.questionKey} | ${q.questionType} | ${q.maxScore} | ${q.wordLimit?.label ?? "—"} | ${q.materialIds.join(",")} | ${q.references.length} | ${answerChars} | ${noteChars} | ${status}`,
      );
    }
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.sourceDir === null) {
    throw new Error("必须传入 --source-dir");
  }
  const sourceDir = path.resolve(args.sourceDir);
  if (!existsSync(path.join(sourceDir, "raw"))) {
    throw new Error(`资料源缺少 raw/：${sourceDir}`);
  }
  if (args.write && args.outDir !== null) {
    const outDir = path.resolve(args.outDir);
    const questionsOut = path.join(outDir, "questions");
    const formalQuestions = path.join(FORMAL_SOURCE_DIR, "questions");
    if (questionsOut === formalQuestions) {
      throw new Error("--out-dir 不得指向正式 source/questions；staging 只放临时目录");
    }
  }

  const drafts = ZHEJIANG_YEARS.map((year) =>
    buildZhejiangPaper(sourceDir, year),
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

  const entries: ZhejiangIndexEntry[] = drafts.map((draft) => ({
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
      `[zj] dry-run：15 题中未入库 ${missing}，与 raw 不一致 ${failed}；未写盘`,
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
          question,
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
      `[zj] staging 已写入 ${outDir}：papers ${drafts.length} / questions ${drafts.reduce((sum, draft) => sum + draft.questions.length, 0)}（rubric 为空，仅限临时目录）`,
    );
    return;
  }

  const problems = [...auditsByKey.entries()].flatMap(([key, items]) =>
    items.map((item) => `${key}: ${item}`),
  );
  if (problems.length > 0) {
    console.error(`[zj] 正式写盘中止：${problems.length} 项`);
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
  // index 最后写：只有 15 题都通过完整性与 raw 一致性校验才登记。
  writeJson(
    indexFile,
    mergeIndex(existsSync(indexFile) ? readJson(indexFile) : null, entries),
  );
  console.log("");
  console.log(
    `[zj] 正式写盘完成：papers ${drafts.length} / questions 校验 ${auditsByKey.size} / index 追加 ${entries.length}`,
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
