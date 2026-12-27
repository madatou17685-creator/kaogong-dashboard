#!/usr/bin/env node
/**
 * 《资料分析 600 题》题库构建编排脚本（支持断点续跑与 --skip-pdf）
 *
 * 用法：
 *   npm run qbank:build:zlx600 -- --skip-pdf
 *   npm run qbank:build:zlx600 -- --question-pdf /path/to/题目.pdf --answer-pdf /path/to/解析.pdf --sets 1-2
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { RawTableData } from "@kg/tutorial";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  getQbankDefinition,
  isQbankPitfallQuestion,
  normalizeQbankCategory,
  padSetNo,
  validateQbankBank,
  type QbankManifest,
  type QbankMaterial,
  type QbankMaterialBlock,
  type QbankMaterialLocator,
  type QbankMedia,
  type QbankOption,
  type QbankPeanutNote,
  type QbankQuestion,
  type QbankSetData,
  type QbankSetSummary,
} from "@kg/qbank";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(SCRIPT_DIR, "..");
const BANK_KEY = "ziliaofenxi-600";
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "qbank", BANK_KEY);

/** 解析.pdf 第 1–2 页目录印刷页码（+2 为 PDF 页码） */
const TOC_PRINTED_PAGES: readonly number[] = [
  1, 13, 25, 39, 53, 66, 79, 91, 103, 117,
  131, 145, 159, 171, 183, 197, 211, 223, 235, 249,
  263, 275, 287, 301, 313, 325, 337, 351, 363, 377,
];
const ANSWER_PDF_OFFSET = 2;
const ANSWER_PDF_TOTAL_PAGES = 392;

interface AssetManifestEntry {
  id: string;
  setNo: number;
  src: string;
  sha256: string;
  width: number;
  height: number;
  mediaType: string;
}

interface RawMediaRef {
  cropId?: string;
  src?: string;
  alt: string;
  caption?: string;
  maxWidth?: string;
}

type RawBlock =
  | { type: "paragraph"; text: string }
  | { type: "table"; table: RawTableData }
  | { type: "figure"; cropId?: string; src?: string; alt: string; caption?: string; maxWidth?: string }
  | { type: "note"; text: string };

interface RawQuestion {
  questionNo: number;
  stem: string;
  stemMedia?: RawMediaRef;
  options: Array<{ key: "A" | "B" | "C" | "D"; text?: string; media?: RawMediaRef }>;
  answer: "A" | "B" | "C" | "D";
  referenceAccuracy: number;
  questionType: string;
  tags: string[];
  analysis: string[];
  peanutNotes: Array<{
    ref: string;
    title: string;
    body: string;
    diagramText?: string;
    diagramMedia?: RawMediaRef;
  }>;
  materialHints: string[];
  crossCheck: QbankQuestion["crossCheck"];
}

interface RawMaterial {
  materialNo: number;
  title: string;
  questionRange: [number, number];
  sourceExam: string;
  fullAnswerKey: string;
  blocks: RawBlock[];
  locators: QbankMaterialLocator[];
  questions: RawQuestion[];
}

interface RawSetFile {
  bankKey: string;
  setNo: number;
  title: string;
  recommendedMinutes: number;
  benchmark: { peanutAvgCorrect: number; peanutAvgWrong: number };
  sourcePages: { questionPdf: [number, number]; answerPdf: [number, number] };
  materials: RawMaterial[];
}

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function resolveMedia(
  ref: RawMediaRef,
  assetsManifest: Record<string, AssetManifestEntry>,
): QbankMedia {
  if (ref.cropId) {
    const entry = assetsManifest[ref.cropId];
    if (entry) {
      return {
        src: entry.src,
        alt: ref.alt,
        ...(ref.caption ? { caption: ref.caption } : {}),
        ...(ref.maxWidth ? { maxWidth: ref.maxWidth } : {}),
        width: entry.width,
        height: entry.height,
        mediaType: entry.mediaType,
      };
    }
    if (!ref.src) {
      throw new Error(`assets-manifest.json 中缺少 cropId=${ref.cropId}，且未提供回退 src，请先运行 PDF 裁切`);
    }
  }
  if (!ref.src) {
    throw new Error(`图片引用必须提供 cropId 或 src (alt=${ref.alt})`);
  }
  return {
    src: ref.src,
    alt: ref.alt,
    ...(ref.caption ? { caption: ref.caption } : {}),
    ...(ref.maxWidth ? { maxWidth: ref.maxWidth } : {}),
  };
}

function compileSet(
  raw: RawSetFile,
  assetsManifest: Record<string, AssetManifestEntry>,
): QbankSetData {
  const setPad = padSetNo(raw.setNo);
  const materials: QbankMaterial[] = raw.materials.map((m) => {
    const blocks: QbankMaterialBlock[] = m.blocks.map((b) => {
      if (b.type === "figure") {
        return {
          type: "figure",
          media: resolveMedia(
            {
              cropId: b.cropId,
              src: b.src,
              alt: b.alt,
              caption: b.caption,
              maxWidth: b.maxWidth,
            },
            assetsManifest,
          ),
        };
      }
      return b;
    });

    const questions: QbankQuestion[] = m.questions.map((q) => {
      const qPad = padSetNo(q.questionNo);
      const options: QbankOption[] = q.options.map((opt) => ({
        key: opt.key,
        ...(opt.text !== undefined ? { text: opt.text } : {}),
        ...(opt.media ? { media: resolveMedia(opt.media, assetsManifest) } : {}),
      }));
      const peanutNotes: QbankPeanutNote[] = q.peanutNotes.map((pn) => ({
        ref: pn.ref,
        title: pn.title,
        body: pn.body,
        ...(pn.diagramText ? { diagramText: pn.diagramText } : {}),
        ...(pn.diagramMedia
          ? { diagramMedia: resolveMedia(pn.diagramMedia, assetsManifest) }
          : {}),
      }));
      return {
        id: `zlx600-s${setPad}-q${qPad}`,
        bankKey: BANK_KEY,
        setNo: raw.setNo,
        materialNo: m.materialNo,
        questionNo: q.questionNo,
        globalNo: (raw.setNo - 1) * 20 + q.questionNo,
        stem: q.stem,
        ...(q.stemMedia
          ? { stemMedia: resolveMedia(q.stemMedia, assetsManifest) }
          : {}),
        options,
        answer: q.answer,
        referenceAccuracy: q.referenceAccuracy,
        questionType: q.questionType,
        category: normalizeQbankCategory(q.questionType),
        tags: q.tags,
        analysis: q.analysis,
        peanutNotes,
        materialHints: q.materialHints,
        crossCheck: q.crossCheck,
      };
    });

    return {
      id: `zlx600-s${setPad}-m${m.materialNo}`,
      materialNo: m.materialNo,
      title: m.title,
      questionRange: m.questionRange,
      sourceExam: m.sourceExam,
      fullAnswerKey: m.fullAnswerKey,
      blocks,
      locators: m.locators,
      questions,
    };
  });

  return {
    bankKey: BANK_KEY,
    setNo: raw.setNo,
    title: raw.title,
    status: "ready",
    recommendedMinutes: raw.recommendedMinutes,
    benchmark: raw.benchmark,
    sourcePages: raw.sourcePages,
    materials,
  };
}

function main(): void {
  const def = getQbankDefinition(BANK_KEY);
  if (!def) throw new Error(`未注册题库: ${BANK_KEY}`);

  const skipPdf = process.argv.includes("--skip-pdf");
  const qPdf = getArg("--question-pdf");
  const aPdf = getArg("--answer-pdf");
  const setsArg = getArg("--sets") ?? "1-2";

  if (!skipPdf && qPdf && aPdf) {
    console.log(`[qbank] 调用 qbank-pdf-extract.py (--sets ${setsArg})...`);
    execFileSync(
      "python3",
      [
        path.join(SCRIPT_DIR, "qbank-pdf-extract.py"),
        "--question-pdf",
        qPdf,
        "--answer-pdf",
        aPdf,
        "--out-dir",
        CONTENT_DIR,
        "--crop-specs",
        path.join(CONTENT_DIR, "crop-specs.json"),
        "--sets",
        setsArg,
        "--dpi",
        "300",
        "--resume",
      ],
      { stdio: "inherit" },
    );
  } else if (!skipPdf) {
    console.log("[qbank] 未传入 --question-pdf/--answer-pdf，按已有缓存资产构建（可加 --skip-pdf）");
  }

  const assetsManifestPath = path.join(
    CONTENT_DIR,
    ".cache",
    "assets-manifest.json",
  );
  const assetsManifest: Record<string, AssetManifestEntry> = existsSync(
    assetsManifestPath,
  )
    ? (JSON.parse(readFileSync(assetsManifestPath, "utf8")) as Record<
        string,
        AssetManifestEntry
      >)
    : {};

  const rawDir = path.join(CONTENT_DIR, "raw");
  const setsOutDir = path.join(CONTENT_DIR, "sets");
  mkdirSync(setsOutDir, { recursive: true });

  const rawFiles = existsSync(rawDir)
    ? readdirSync(rawDir)
        .filter((f) => /^set-\d{2}\.json$/.test(f))
        .sort()
    : [];

  const compiledBySet = new Map<number, QbankSetData>();
  const categoryCountMap = new Map<string, number>();
  const pitfallQuestionIds: string[] = [];

  for (const file of rawFiles) {
    const raw = JSON.parse(
      readFileSync(path.join(rawDir, file), "utf8"),
    ) as RawSetFile;
    const compiled = compileSet(raw, assetsManifest);
    compiledBySet.set(compiled.setNo, compiled);

    const outPath = path.join(setsOutDir, `set-${padSetNo(compiled.setNo)}.json`);
    writeFileSync(outPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");

    for (const mat of compiled.materials) {
      for (const q of mat.questions) {
        categoryCountMap.set(
          q.category,
          (categoryCountMap.get(q.category) ?? 0) + 1,
        );
        if (isQbankPitfallQuestion(q, QBANK_PITFALL_ACCURACY_THRESHOLD)) {
          pitfallQuestionIds.push(q.id);
        }
      }
    }
    console.log(
      `[qbank] 已生成 sets/set-${padSetNo(compiled.setNo)}.json（${compiled.materials.length} 篇 / ${compiled.materials.reduce((s, m) => s + m.questions.length, 0)} 题）`,
    );
  }

  const sets: QbankSetSummary[] = TOC_PRINTED_PAGES.map((printedStart, idx) => {
    const setNo = idx + 1;
    const nextPrintedStart = TOC_PRINTED_PAGES[idx + 1];
    const answerPdfStart = printedStart + ANSWER_PDF_OFFSET;
    const answerPdfEnd = nextPrintedStart
      ? nextPrintedStart + ANSWER_PDF_OFFSET - 1
      : ANSWER_PDF_TOTAL_PAGES;

    const compiled = compiledBySet.get(setNo);
    if (compiled) {
      const allQs = compiled.materials.flatMap((m) => m.questions);
      const cats = [...new Set(allQs.map((q) => q.category))];
      const pitfallCount = allQs.filter((q) =>
        isQbankPitfallQuestion(q, QBANK_PITFALL_ACCURACY_THRESHOLD),
      ).length;
      return {
        setNo,
        title: compiled.title,
        status: "ready",
        questionCount: allQs.length,
        materialCount: compiled.materials.length,
        recommendedMinutes: compiled.recommendedMinutes,
        benchmark: compiled.benchmark,
        sourcePages: compiled.sourcePages,
        categories: cats,
        pitfallCount,
      };
    }

    return {
      setNo,
      title: `练习题 ${padSetNo(setNo)} 套`,
      status: "pending",
      questionCount: 20,
      materialCount: 4,
      recommendedMinutes: 25,
      benchmark: null,
      sourcePages: {
        answerPdf: [answerPdfStart, answerPdfEnd],
      },
      categories: [],
      pitfallCount: 0,
    };
  });

  const readySetCount = sets.filter((s) => s.status === "ready").length;
  const readyQuestionCount = [...compiledBySet.values()].reduce(
    (sum, s) => sum + s.materials.reduce((ms, m) => ms + m.questions.length, 0),
    0,
  );

  const manifest: QbankManifest = {
    schemaVersion: 1,
    bankKey: BANK_KEY,
    courseKey: def.courseKey,
    title: def.title,
    subtitle: def.subtitle,
    subject: def.subject,
    totalPlannedSets: def.totalPlannedSets,
    totalPlannedQuestions: def.totalPlannedQuestions,
    readySetCount,
    readyQuestionCount,
    pitfallThreshold: QBANK_PITFALL_ACCURACY_THRESHOLD,
    ...(def.structure ? { structure: def.structure } : {}),
    sets,
    categoryCounts: [...categoryCountMap.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    pitfallQuestionIds,
    updatedAt: new Date().toISOString(),
  };

  writeFileSync(
    path.join(CONTENT_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  const report = validateQbankBank(BANK_KEY);
  if (!report.ok) {
    console.error("[qbank] 构建校验失败:");
    for (const issue of report.issues) {
      console.error(`  [${issue.code}] ${issue.scope}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `✓ [qbank] 构建并校验通过: ${report.readySets} 套 / ${report.readyMaterials} 篇 / ${report.readyQuestions} 题 / ${report.assetCount} 张资产图 / ${pitfallQuestionIds.length} 道坑题`,
  );
}

main();
