#!/usr/bin/env node
/**
 * 申论小题方法模型 · 脚手架（M65）
 *
 * 从题库单题生成一份「结构合法」的草稿，人工只需补：
 *  - audit.chunks 的角色与 note；
 *  - 干扰项 note、commonTraps；
 *  - shapes 的 structure / sentencePattern / risk / bestFor；
 *  - 自动锚点的人工核对。
 *
 * 生成物写到 content/shenlun/method-model-drafts/，不直接进作者态。
 *
 * 用法：
 *   npm run shenlun:method:scaffold -- --question=jiangsu-a-2024/q1
 *   npm run shenlun:method:scaffold -- --question=... --dry-run
 *   npm run shenlun:method:scaffold -- --question=... --force
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  readShenlunBankManifest,
  readShenlunBankPaper,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";
import type {
  ShenlunBankManifestQuestion,
  ShenlunBankPaper,
  ShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank";
import type {
  ShenlunAuditRole,
  ShenlunCandidateRole,
  ShenlunMethodAnswerForm,
  ShenlunMethodCandidate,
  ShenlunMethodChecks,
  ShenlunMethodModel,
  ShenlunMethodQuestionType,
  ShenlunMethodShape,
  ShenlunMethodBucket,
} from "@kg/tutorial/shenlun-method-model";
import { validateShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import { auditShenlunMethodModel } from "@kg/tutorial/shenlun-method-model-audit";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT = path.join(
  ROOT,
  "content",
  "shenlun",
  "method-model-drafts",
);
const NEW_METHOD_VERSION = "2026-11-20.1";

const WORKBENCH_QUESTION_TYPES = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
] as const;

function isWorkbenchQuestionType(
  value: string,
): value is ShenlunMethodQuestionType {
  return (WORKBENCH_QUESTION_TYPES as readonly string[]).includes(value);
}

const WATER_WORDS = [
  "随着",
  "背景下",
  "不断",
  "进一步",
  "加大力度",
  "高度重视",
  "众所周知",
  "不难发现",
  "综上所述",
  "由此可见",
  "值得注意的是",
];

interface Args {
  questionKey: string;
  outDir: string;
  dryRun: boolean;
  force: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    questionKey: "",
    outDir: DEFAULT_OUT,
    dryRun: false,
    force: false,
  };
  for (const arg of argv) {
    if (arg.startsWith("--question=")) {
      args.questionKey = arg.slice("--question=".length).trim();
    } else if (arg.startsWith("--out=")) {
      args.outDir = path.resolve(ROOT, arg.slice("--out=".length).trim());
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--force") {
      args.force = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run shenlun:method:scaffold -- --question=<paperId>/<questionId>",
          "",
          "  --question=...  必填，例如 jiangsu-a-2024/q1",
          "  --out=...       输出目录；默认 content/shenlun/method-model-drafts",
          "  --dry-run       只打印 JSON，不写盘",
          "  --force         覆盖已有草稿",
          "  --help          显示本帮助",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!args.questionKey) {
    throw new Error("缺少 --question=<paperId>/<questionId>");
  }
  return args;
}

function normalize(value: string): string {
  return value.replace(/\s+/gu, "");
}

function countChars(value: string): number {
  return normalize(value).length;
}

function bigramCoverage(label: string, text: string): number {
  const a = normalize(label);
  const b = normalize(text);
  if (a.length < 2) return 0;
  const total = a.length - 1;
  let matched = 0;
  for (let index = 0; index < total; index += 1) {
    if (b.includes(a.slice(index, index + 2))) matched += 1;
  }
  return total === 0 ? 0 : matched / total;
}

function firstSentence(text: string, max = 80): string | null {
  const match = text.match(/^[^。！？]{8,80}[。！？]?/u);
  if (match) return match[0].replace(/[。！？]$/u, "").trim();
  const slice = text.slice(0, max).trim();
  return slice.length >= 8 ? slice : null;
}

function splitReferenceSentences(text: string): string[] {
  return text
    .split(/[。；\n]/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 6);
}

function splitClauses(quote: string): string[] {
  const parts = quote
    .split(/[，；。]/u)
    .map((part) => part.trim())
    .filter((part) => part.length >= 6);
  return parts.length > 0 ? parts : [quote.trim()];
}

function inferRole(label: string, quote: string): ShenlunCandidateRole {
  const text = `${label}${quote}`;
  if (/成效|效果|提升|增强|促进|带动|实现|赢得|树立|增长|改善/u.test(text)) {
    return "effect";
  }
  if (/问题|不足|短板|困境|难题|缺口/u.test(text)) return "problem";
  if (/原因|由于|因为|根源/u.test(text)) return "cause";
  if (/对策|建议|措施|加强|完善|推动|需要/u.test(text)) {
    return "countermeasure";
  }
  if (/意义|价值|作用|启示/u.test(text)) return "meaning";
  if (/背景|现状|随着|近年来/u.test(text)) return "background";
  return "measure";
}

function inferAnswerForm(
  prompt: string,
  requirements: readonly string[],
): ShenlunMethodAnswerForm {
  const text = `${prompt}${requirements.join("")}`;
  if (/一段话|一段式|不分条|不分点|不分段/u.test(text)) return "one-paragraph";
  if (/分条|分点|条理|序号|列出|逐条/u.test(text)) return "bullets";
  if (
    /简讯|简报|通知|通告|报告|总结|倡议书|公开信|短评|新闻稿|提纲|方案|启事|点评|发言稿|讲话稿|公文|文种|格式/u.test(
      text,
    )
  ) {
    return "official-doc";
  }
  return "free";
}

function answerFormLabel(form: ShenlunMethodAnswerForm): string {
  if (form === "one-paragraph") return "一段话";
  if (form === "bullets") return "分条";
  if (form === "official-doc") return "公文格式";
  return "自由形式";
}

function isFormatPoint(label: string, evidenceCount: number): boolean {
  return label.startsWith("格式") || evidenceCount === 0;
}

interface PromptSpan {
  start: number;
  end: number;
  role: ShenlunAuditRole;
  text: string;
}

function matchSpans(
  prompt: string,
  pattern: RegExp,
  role: ShenlunAuditRole,
): PromptSpan[] {
  const spans: PromptSpan[] = [];
  pattern.lastIndex = 0;
  for (const match of prompt.matchAll(pattern)) {
    if (match.index === undefined || match[0].trim().length === 0) continue;
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      role,
      text: match[0],
    });
  }
  return spans;
}

function splitPrompt(
  prompt: string,
  questionType: ShenlunMethodQuestionType,
): PromptSpan[] {
  const verbPattern =
    questionType === "综合分析"
      ? /综合分析|分析|理解|谈谈|评析|认识|阐释|看待/gu
      : questionType === "公文写作"
        ? /撰写|起草|拟写|编写|写一份|写一则|写一篇|制作/gu
        : questionType === "提出对策"
          ? /提出|对策|建议|措施/gu
          : /归纳概括|概括|归纳|总结|梳理|简述|概述/gu;

  const candidates = [
    ...matchSpans(
      prompt,
      /不超过\s*\d+\s*字|不少于\s*\d+\s*字|\d+\s*字左右|字数\s*(?:不超过|不少于)?\s*\d+\s*字/gu,
      "word-limit",
    ),
    ...matchSpans(prompt, /\d+(?:\.\d+)?\s*分/gu, "score"),
    ...matchSpans(
      prompt,
      /给定资料\s*[一二三四五六七八九十0-9]+(?:\s*[-–—至]\s*[一二三四五六七八九十0-9]+)?/gu,
      "scope",
    ),
    ...matchSpans(
      prompt,
      /材料\s*[一二三四五六七八九十0-9]+(?:\s*[-–—至]\s*[一二三四五六七八九十0-9]+)?/gu,
      "scope",
    ),
    ...matchSpans(prompt, verbPattern, "verb"),
  ].sort((left, right) => {
    if (left.start !== right.start) return left.start - right.start;
    const roleRank: Record<string, number> = {
      score: 4,
      "word-limit": 3,
      scope: 2,
      verb: 1,
    };
    const rankDelta = (roleRank[right.role] ?? 0) - (roleRank[left.role] ?? 0);
    if (rankDelta !== 0) return rankDelta;
    return right.end - right.start - (left.end - left.start);
  });

  const selected: PromptSpan[] = [];
  for (const candidate of candidates) {
    if (
      selected.some(
        (span) => candidate.start < span.end && candidate.end > span.start,
      )
    ) {
      continue;
    }
    selected.push(candidate);
  }
  selected.sort((left, right) => left.start - right.start);

  const spans: PromptSpan[] = [];
  let cursor = 0;
  for (const span of selected) {
    if (span.start > cursor) {
      spans.push({
        start: cursor,
        end: span.start,
        role: "noun",
        text: prompt.slice(cursor, span.start),
      });
    }
    spans.push(span);
    cursor = span.end;
  }
  if (cursor < prompt.length) {
    spans.push({
      start: cursor,
      end: prompt.length,
      role: "noun",
      text: prompt.slice(cursor),
    });
  }

  if (spans.length === 1) {
    const mid = Math.floor(prompt.length / 2);
    spans.splice(
      0,
      spans.length,
      {
        start: 0,
        end: mid,
        role: "noun",
        text: prompt.slice(0, mid),
      },
      {
        start: mid,
        end: prompt.length,
        role: "verb",
        text: prompt.slice(mid),
      },
    );
  }

  if (!spans.some((span) => span.role === "verb")) {
    const noun = spans
      .filter((span) => span.role === "noun" && span.text.trim().length > 0)
      .sort((left, right) => right.text.length - left.text.length)[0];
    if (noun) noun.role = "verb";
  }
  if (!spans.some((span) => span.role === "noun")) {
    const nonVerb = spans
      .filter((span) => span.role !== "verb" && span.text.trim().length > 0)
      .sort((left, right) => right.text.length - left.text.length)[0];
    if (nonVerb) nonVerb.role = "noun";
  }

  // 最后兜底：无论模式匹配成什么，都必须同时有 verb 与 noun。
  if (
    !spans.some((span) => span.role === "verb") ||
    !spans.some((span) => span.role === "noun")
  ) {
    if (spans.length >= 2) {
      const nounSpan = spans.find((span) => span.role !== "verb") ?? spans[0];
      const verbSpan =
        spans.find((span) => span !== nounSpan) ?? spans[spans.length - 1];
      if (nounSpan) nounSpan.role = "noun";
      if (verbSpan) verbSpan.role = "verb";
    } else if (spans.length === 1) {
      const span = spans[0];
      if (span) {
        const mid = span.start + Math.floor(span.text.length / 2);
        spans.splice(
          0,
          1,
          {
            start: span.start,
            end: mid,
            role: "noun",
            text: prompt.slice(span.start, mid),
          },
          {
            start: mid,
            end: span.end,
            role: "verb",
            text: prompt.slice(mid, span.end),
          },
        );
      }
    }
  }

  return spans;
}

function chunkNote(
  role: ShenlunAuditRole,
  text: string,
  question: ShenlunBankQuestion,
): string {
  if (role === "scope") {
    return `材料范围锁定为「${text.trim()}」；先确认只读这几份，别把范围外材料写进答案。`;
  }
  if (role === "verb") {
    return `动词定题型：${question.question.questionType}；先确认问的是概括、分析、对策还是公文。`;
  }
  if (role === "noun") {
    return `作答对象：${text.trim()}；先确认问的是谁、问什么，要素要不要成对。`;
  }
  if (role === "score") {
    return `分值「${text.trim()}」；按 ${question.question.rubric.points.length} 个采分点准备，先不要估分。`;
  }
  if (role === "word-limit") {
    return `字数「${text.trim()}」；成句阶段按上限的 85%–95% 写。`;
  }
  return "格式/形式要求；成句阶段按题干要求组装。";
}

function makeCandidates(
  question: ShenlunBankQuestion,
): ShenlunMethodCandidate[] {
  const candidates: ShenlunMethodCandidate[] = [];
  const counterByPoint = new Map<string, number>();
  const addCandidate = (
    candidate: Omit<ShenlunMethodCandidate, "candidateId">,
    prefix: string,
  ): void => {
    const count = counterByPoint.get(prefix) ?? 0;
    counterByPoint.set(prefix, count + 1);
    candidates.push({
      ...candidate,
      candidateId: `${prefix}-${count + 1}`,
    });
  };

  for (const point of question.question.rubric.points) {
    if (isFormatPoint(point.label, point.materialEvidence.length)) continue;
    for (const evidence of point.materialEvidence) {
      const paragraph = findParagraph(
        question,
        evidence.materialId,
        evidence.paragraphId,
      );
      if (!paragraph) continue;
      for (const clause of splitClauses(evidence.quote)) {
        addCandidate(
          {
            materialId: evidence.materialId,
            paragraphId: evidence.paragraphId,
            quote: clause,
            role: inferRole(point.label, clause),
            pointId: point.pointId,
            trap: null,
            note: `${point.label} · 材料证据`,
          },
          `c-${point.pointId}`,
        );
      }
    }
  }

  const positiveParagraphIds = new Set(
    question.question.rubric.points.flatMap((point) =>
      point.materialEvidence.map((evidence) => evidence.paragraphId),
    ),
  );
  let trapCount = 0;
  for (const material of question.materials) {
    if (trapCount >= 3) break;
    for (const paragraph of material.paragraphs) {
      if (trapCount >= 3) break;
      if (positiveParagraphIds.has(paragraph.paragraphId)) continue;
      const quote = firstSentence(paragraph.text);
      if (!quote) continue;
      if (
        candidates.some(
          (candidate) => normalize(candidate.quote) === normalize(quote),
        )
      ) {
        continue;
      }
      const trap = /通过|首先|然后|启动|召开|组织|开展/u.test(quote)
        ? "process"
        : "background";
      addCandidate(
        {
          materialId: material.materialId,
          paragraphId: paragraph.paragraphId,
          quote,
          role: trap === "process" ? "measure" : "background",
          pointId: null,
          trap,
          note:
            "脚手架自动选的干扰项，请人工确认：它是不是背景/流程/重复，再决定保留或替换。",
        },
        `t-${trap}`,
      );
      trapCount += 1;
    }
  }

  return candidates;
}

function findParagraph(
  question: ShenlunBankQuestion,
  materialId: string,
  paragraphId: string,
): { materialId: string; paragraphId: string; text: string } | null {
  for (const material of question.materials) {
    if (material.materialId !== materialId) continue;
    const paragraph = material.paragraphs.find(
      (entry) => entry.paragraphId === paragraphId,
    );
    if (paragraph) {
      return {
        materialId,
        paragraphId,
        text: paragraph.text,
      };
    }
  }
  return null;
}

function makeBuckets(
  question: ShenlunBankQuestion,
  candidates: readonly ShenlunMethodCandidate[],
): ShenlunMethodBucket[] {
  return question.question.rubric.points.map((point, index) => {
    const label = point.label.trim();
    const materialTexts = question.materials.flatMap((material) =>
      material.paragraphs.map((paragraph) => paragraph.text),
    );
    const labelSource = materialTexts.some((text) =>
      normalize(text).includes(normalize(label)),
    )
      ? "material"
      : "derived";
    return {
      bucketId: `b-${point.pointId}`,
      label,
      labelSource,
      rationale:
        point.note?.trim() ||
        "由采分点材料证据生成；请人工补一句归并理由（为什么这些证据是一组）。",
      candidateIds: candidates
        .filter((candidate) => candidate.pointId === point.pointId)
        .map((candidate) => candidate.candidateId),
      order: index + 1,
      pointId: point.pointId,
    };
  });
}

function makeShapes(
  question: ShenlunBankQuestion,
  buckets: readonly ShenlunMethodBucket[],
): ShenlunMethodShape[] {
  const bucketOrder = buckets
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((bucket) => bucket.bucketId);
  const wordCount = countChars(
    question.question.references[0]?.answerText ?? "",
  );
  const placeholder = {
    sentencePattern: "（待补：从参考答案提炼句式，不要整段照抄）",
    risk: "（待补：这一版最容易出的问题）",
    bestFor: "（待补：这一版适合什么材料/题干）",
  };
  if (question.question.references.length <= 1) {
    return [
      {
        version: "single",
        label: "单版本结构（待改）",
        structure:
          "按采分点顺序成条；每条先写方式/做法，再写成效/落点（待人工改写）。",
        bucketOrder,
        wordCount,
        ...placeholder,
      },
    ];
  }
  return [
    {
      version: "xiaoma",
      label: "小马哥结构（待改）",
      structure:
        "按采分点顺序成条；每条=上位概括词+具体做法+成效（待人工改写成本题的真实结构）。",
      bucketOrder,
      wordCount,
      ...placeholder,
    },
    {
      version: "bailu",
      label: "白鹭结构（待改）",
      structure:
        "按题干要素/材料骨架分栏；要素要成对出现（待人工改写成本题的真实结构）。",
      bucketOrder,
      wordCount,
      ...placeholder,
    },
  ];
}

function makeAnchors(
  question: ShenlunBankQuestion,
): ShenlunMethodModel["referenceAnchors"] {
  const anchors: ShenlunMethodModel["referenceAnchors"] = [];
  for (const point of question.question.rubric.points) {
    const formatPoint = isFormatPoint(
      point.label,
      point.materialEvidence.length,
    );
    for (const reference of question.question.references) {
      const sentences = splitReferenceSentences(reference.answerText);
      if (sentences.length === 0) continue;
      let best: { quote: string; score: number } | null = null;
      for (const sentence of sentences) {
        const labelScore = bigramCoverage(point.label, sentence);
        const evidenceScore = Math.max(
          0,
          ...point.materialEvidence.map((evidence) =>
            bigramCoverage(evidence.quote, sentence),
          ),
        );
        const score = Math.max(labelScore, evidenceScore * 0.8);
        if (score >= 0.3 && (!best || score > best.score)) {
          best = { quote: sentence, score };
        }
      }
      if (!best && formatPoint && sentences[0]) {
        // 格式点没匹配到关键词时，用参考首句（通常是标题/称谓）兜底，人工核对。
        best = { quote: sentences[0], score: 0 };
      }
      if (!best) continue;
      anchors.push({
        pointId: point.pointId,
        referenceId: reference.referenceId,
        quote: best.quote,
        note:
          best.score > 0
            ? `脚手架自动匹配（二字片段覆盖 ${Math.round(best.score * 100)}%），请核对。`
            : "格式点用参考首句兜底，请核对是否为标题/称谓。",
      });
    }
  }
  return anchors;
}

function makeChecks(
  question: ShenlunBankQuestion,
  answerForm: ShenlunMethodAnswerForm,
): ShenlunMethodChecks {
  const questionType = question.question.questionType;
  const summarySentence =
    questionType === "综合分析"
      ? "required"
      : questionType === "归纳概括"
        ? "forbidden"
        : "optional";
  const wordLimitLabel = question.question.wordLimit?.label ?? "按题干字数";
  const checks: ShenlunMethodChecks = {
    summarySentence,
    leadingWordChars: [4, 8],
    maxSentenceChars: 40,
    formRequirement: `${answerFormLabel(answerForm)}；${wordLimitLabel}。`,
    waterWords: [...WATER_WORDS],
  };
  if (answerForm === "official-doc") {
    checks.formatChecklist = makeFormatChecklist(question);
  }
  return checks;
}

function makeFormatChecklist(
  question: ShenlunBankQuestion,
): NonNullable<ShenlunMethodChecks["formatChecklist"]> {
  const text = `${question.question.title}${question.question.prompt}`;
  if (/简讯|简报/u.test(text)) {
    return [
      {
        label: "标题",
        keywords: ["关于", "简讯", "简报", "：", "——"],
        required: true,
      },
      {
        label: "导语要素",
        keywords: ["为", "近日", "月", "日", "召开", "举办"],
        required: true,
        note: "时间、地点、事件、与会人员尽量齐全。",
      },
      {
        label: "主体亮点",
        keywords: ["一是", "二是", "三是", "同时", "此外"],
        required: true,
      },
      {
        label: "意义收束",
        keywords: ["意义", "推动", "促进", "为", "助力"],
        required: false,
      },
    ];
  }
  if (/点评/u.test(text)) {
    return [
      {
        label: "标题",
        keywords: ["关于", "点评", "：", "——"],
        required: true,
      },
      {
        label: "观点",
        keywords: ["值得", "亮点", "好", "肯定", "认为"],
        required: true,
      },
      {
        label: "分析",
        keywords: ["因为", "原因", "体现", "说明", "在于"],
        required: true,
      },
      {
        label: "结论",
        keywords: ["因此", "建议", "希望", "可以"],
        required: false,
      },
    ];
  }
  if (/启事/u.test(text)) {
    return [
      { label: "标题", keywords: ["启事", "关于", "："], required: true },
      { label: "目的", keywords: ["为", "为了", "拟", "面向"], required: true },
      {
        label: "事项",
        keywords: ["要求", "内容", "时间", "方式", "报送"],
        required: true,
      },
      {
        label: "落款/日期",
        keywords: ["年", "月", "日", "联系"],
        required: true,
      },
    ];
  }
  if (/通知/u.test(text)) {
    return [
      { label: "标题", keywords: ["通知", "关于", "："], required: true },
      {
        label: "称谓",
        keywords: ["各位", "各单位", "同志们", "："],
        required: true,
      },
      {
        label: "事项",
        keywords: ["一", "二", "要求", "请", "于"],
        required: true,
      },
      {
        label: "落款/日期",
        keywords: ["年", "月", "日"],
        required: true,
      },
    ];
  }
  if (/报告|总结/u.test(text)) {
    return [
      { label: "标题", keywords: ["报告", "总结", "关于", "："], required: true },
      {
        label: "称谓",
        keywords: ["各位", "领导", "同志们", "："],
        required: true,
      },
      {
        label: "主体",
        keywords: ["一", "二", "三", "做法", "成效"],
        required: true,
      },
      {
        label: "结尾",
        keywords: ["下一步", "谢谢", "请指示", "以上"],
        required: true,
      },
      {
        label: "落款/日期",
        keywords: ["年", "月", "日"],
        required: true,
      },
    ];
  }
  if (/倡议书|公开信/u.test(text)) {
    return [
      { label: "标题", keywords: ["倡议书", "公开信", "关于", "："], required: true },
      {
        label: "称谓",
        keywords: ["各位", "广大", "朋友们", "："],
        required: true,
      },
      {
        label: "背景/倡议",
        keywords: ["为了", "当前", "倡议", "希望"],
        required: true,
      },
      {
        label: "号召",
        keywords: ["让我们", "行动起来", "共同", "从"],
        required: true,
      },
      {
        label: "落款/日期",
        keywords: ["年", "月", "日"],
        required: true,
      },
    ];
  }
  if (/发言稿|讲话稿/u.test(text)) {
    return [
      { label: "标题", keywords: ["在", "发言", "讲话", "："], required: true },
      {
        label: "称谓",
        keywords: ["各位", "领导", "同志们", "："],
        required: true,
      },
      {
        label: "主体",
        keywords: ["一", "二", "三", "第一", "第二"],
        required: true,
      },
      {
        label: "结尾",
        keywords: ["谢谢", "以上", "希望"],
        required: true,
      },
    ];
  }
  return [
    { label: "标题", keywords: ["关于", "：", "——"], required: true },
    { label: "称谓", keywords: ["各位", "领导", "同志们"], required: false },
    { label: "落款/日期", keywords: ["年", "月", "日"], required: false },
  ];
}

function makeNextQuestions(
  question: ShenlunBankQuestion,
  allQuestions: readonly ShenlunBankManifestQuestion[],
): string[] {
  const { questionType } = question.question;
  return allQuestions
    .filter(
      (entry) =>
        entry.questionKey !== question.questionKey &&
        entry.questionType === questionType &&
        entry.province === question.province,
    )
    .sort((left, right) => {
      const leftDelta = Math.abs(left.year - question.year);
      const rightDelta = Math.abs(right.year - question.year);
      if (leftDelta !== rightDelta) return leftDelta - rightDelta;
      return right.year - left.year;
    })
    .slice(0, 3)
    .map((entry) => entry.questionKey);
}

function buildDraft(
  question: ShenlunBankQuestion,
  allQuestions: readonly ShenlunBankManifestQuestion[],
): ShenlunMethodModel {
  const questionType = question.question.questionType;
  if (!isWorkbenchQuestionType(questionType)) {
    throw new Error(
      `${question.questionKey} 是${questionType}，小题工作台不支持；请改走大作文模型。`,
    );
  }
  const spans = splitPrompt(question.question.prompt, questionType);
  const chunks = spans.map((span) => ({
    text: span.text,
    role: span.role,
    note: chunkNote(span.role, span.text, question),
  }));
  const nounObject = spans
    .filter((span) => span.role === "noun")
    .sort((left, right) => right.text.length - left.text.length)[0]?.text;
  const answerForm = inferAnswerForm(
    question.question.prompt,
    question.question.requirements,
  );
  const points = question.question.rubric.points;
  const scopeMaterialIds =
    question.question.materialIds.length > 0
      ? question.question.materialIds
      : question.materials.map((material) => material.materialId);
  const candidates = makeCandidates(question);
  const buckets = makeBuckets(question, candidates);
  const shapes = makeShapes(question, buckets);
  const referenceAnchors = makeAnchors(question);
  const checks = makeChecks(question, answerForm);

  return {
    schemaVersion: 1,
    methodVersion: NEW_METHOD_VERSION,
    questionKey: question.questionKey,
    questionType,
    audit: {
      chunks,
      expected: {
        questionType,
        object:
          (nounObject ?? question.question.prompt)
            .replace(/^[，。；：、\s]+|[，。；：、\s]+$/gu, "")
            .slice(0, 80) || question.question.prompt.slice(0, 80),
        scopeMaterialIds,
        answerForm,
        sentenceRange: [3, Math.max(4, points.length + 1)],
        pointCountRange: [points.length, points.length + 1],
      },
      traps: [],
    },
    candidates,
    buckets,
    shapes,
    referenceAnchors,
    checks,
    commonTraps: [],
    nextQuestions: makeNextQuestions(question, allQuestions),
  };
}

function printTodo(questionKey: string): void {
  console.log(
    [
      "",
      `草稿：${questionKey}`,
      "人工待办：",
      "  1. 核对 audit.chunks 的角色与 note，尤其是动词/对象/范围；",
      "  2. 核对 traps：脚手架自动选的干扰项是否真是背景/流程/重复；",
      "  3. 改写 shapes 的 structure / sentencePattern / risk / bestFor；",
      "  4. 补 commonTraps 与 audit.traps；",
      "  5. 核对 referenceAnchors 是否真是该参考中的连续原句；",
      "  6. 跑 npm run shenlun:method:build，再跑 shenlun:method:audit -- --strict。",
    ].join("\n"),
  );
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const [paperId, questionId] = args.questionKey.split("/");
  if (!paperId || !questionId) {
    throw new Error("--question 必须是 <paperId>/<questionId>");
  }
  const questionResult = readShenlunBankQuestion(paperId, questionId);
  if (!questionResult.data) {
    throw new Error(questionResult.error ?? "题库单题读取失败");
  }
  const paperResult = readShenlunBankPaper(paperId);
  if (!paperResult.data) {
    throw new Error(paperResult.error ?? "题库试卷读取失败");
  }
  const manifest = readShenlunBankManifest();
  if (!manifest.data) {
    throw new Error(manifest.error ?? "题库 manifest 读取失败");
  }

  const question = questionResult.data;
  const draft = buildDraft(question, manifest.data.questions);
  const validation = validateShenlunMethodModel(draft, {
    question,
    paper: paperResult.data,
  });
  if (!validation.ok) {
    console.error("草稿结构校验失败：");
    for (const error of validation.errors) console.error(`  ✗ ${error}`);
    process.exitCode = 1;
    return;
  }
  const audit = auditShenlunMethodModel(draft, question);

  if (args.dryRun) {
    console.log(JSON.stringify(draft, null, 2));
    console.error(
      `\n[dry-run] ${draft.questionKey} · 点 ${audit.points} · 候选 ${audit.candidates} · 陷阱 ${audit.traps} · 锚点 ${audit.anchors} · hard ${audit.hardIssueCount} · soft ${audit.softIssueCount}`,
    );
    return;
  }

  const outFile = path.join(args.outDir, paperId, `${questionId}.json`);
  if (existsSync(outFile) && !args.force) {
    throw new Error(`草稿已存在：${path.relative(ROOT, outFile)}（用 --force 覆盖）`);
  }
  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  console.log(
    `写入草稿：${path.relative(ROOT, outFile)} · 点 ${audit.points} · 候选 ${audit.candidates} · 陷阱 ${audit.traps} · 锚点 ${audit.anchors} · hard ${audit.hardIssueCount} · soft ${audit.softIssueCount}`,
  );
  printTodo(draft.questionKey);
}

main();
