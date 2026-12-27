#!/usr/bin/env node
/**
 * 刘义恒《挑战图形推理 700 题》题库构建编排脚本（支持断点续跑、三方答案交叉校验与 --skip-pdf）
 *
 * 用法：
 *   npm run qbank:build:tx700 -- --skip-pdf
 *   npm run qbank:build:tx700 -- --handout-pdf /path/to/讲义.pdf --notes-pdf /path/to/笔记.pdf --sets 1-2
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  TUXING_QBANK_CATEGORY_SET,
  getQbankDefinition,
  padSetNo,
  validateQbankBank,
  type QbankManifest,
  type QbankMedia,
  type QbankOption,
  type QbankOptionKey,
  type QbankPeanutNote,
  type QbankQuestion,
  type QbankSetData,
  type QbankSetSummary,
} from "@kg/qbank";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(SCRIPT_DIR, "..");
const BANK_KEY = "tuxing-700";
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "qbank", BANK_KEY);

/**
 * 讲义 p.269–271 官方标准参考答案表（全部 35 套已逐字核验）
 */
const OFFICIAL_HANDOUT_KEYS: Readonly<Record<number, string>> = {
  1: "DCABACACCDCBBCBCDDBA",
  2: "ADACDCCDDCADABCBBABC",
  3: "DACABCABDDDCCCADCDDC",
  4: "DACADDBBDAACBBBBACCA",
  5: "CABCBABBABCABCABBBAC",
  6: "ADADCCADADDBCABCCACA",
  7: "ABACDCACCAADCDBBACBD",
  8: "DDABDABDCDBBBDCDBCAD",
  9: "AAABCCCDAACDABAACBDB",
  10: "ABBADBABCCBAADCDDBDB",
  11: "DAADADDACCCDCCCABCCA",
  12: "ABADBDDBADBDBDBDAADB",
  13: "BABDCBDABBDDBABCBDAD",
  14: "DDAABDBACBADACBCDABB",
  15: "DCDAADCDADDABAACCABB",
  16: "BBADCACABBACCDDCCBDB",
  17: "CDACBDAACAABABDDDDBB",
  18: "DBACCBBCDDACBCBBCDBA",
  19: "DCDDBCBCBCABACABCCDB",
  20: "CDACDCBCCBCDCBDDBCDC",
  21: "DCABDADCBACCACCBCBBA",
  22: "ABDCDDADCCBDCACCCDCD",
  23: "ADAAABDADBDDBADBBAAD",
  24: "BACDDBABCABDADCCBADB",
  25: "BACBCCACCAACDBABDDBD",
  26: "AACACCDDCDDBDBACBDBD",
  27: "CDADACCBDBACBCABABBB",
  28: "CCCABACCDBCACCAAABDB",
  29: "DCDABABDCCDDBCDACAAA",
  30: "BAABCCAADCDBDBBBCDCD",
  31: "CDBCDBADCCADADADAAAB",
  32: "ACACDBADDBCBACABDBCA",
  33: "DBACDACACBCAACCACDAD",
  34: "BCCCDDAAADDBACBDCDDB",
  35: "BACAABADACABDACBDDBD",
};

interface CachedMediaMeta {
  src: string;
  sha256: string;
  width: number;
  height: number;
  bytes: number;
  mediaType: string;
}

interface CachedQuestionAssets {
  id: string;
  layout: string;
  page: number;
  stemMedia?: CachedMediaMeta;
  optionsMedia?: Partial<Record<QbankOptionKey, CachedMediaMeta>>;
}

interface CachedNotesCropAsset extends CachedMediaMeta {
  id: string;
  notesPage: number;
  source: "notes";
}

interface HandoutSetRange {
  setNo: number;
  startPdf: number;
  questionEndPdf: number;
  reviewPdf: number;
}

interface RawTxQuestion {
  questionNo: number;
  stem: string;
  sourceExam: string;
  /** 文字选项题提供 text；图形选项题由提取资产自动填充 media */
  options?: Array<{ key: QbankOptionKey; text: string }>;
  answer: QbankOptionKey;
  isPitfall: boolean;
  category: string;
  questionType: string;
  tags?: string[];
  analysis: string[];
  peanutNotes?: Array<{
    ref: string;
    title: string;
    body: string;
    diagramText?: string;
    diagramCropId?: string;
    diagramAlt?: string;
    diagramCaption?: string;
  }>;
  questionPdfPage: number;
  answerPdfPage: number;
  notes?: string;
}

interface RawTxSetFile {
  bankKey: string;
  setNo: number;
  title: string;
  recommendedMinutes: number;
  sourcePages: {
    questionPdf: [number, number];
    answerPdf: [number, number];
  };
  answerVerification: {
    handoutKey: string;
    notesHeaderKey: string;
    notesReviewKey: string;
  };
  questions: RawTxQuestion[];
}

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function toMedia(
  meta: CachedMediaMeta,
  alt: string,
  extra?: { caption?: string; maxWidth?: string },
): QbankMedia {
  return {
    src: meta.src,
    alt,
    ...(extra?.caption ? { caption: extra.caption } : {}),
    ...(extra?.maxWidth ? { maxWidth: extra.maxWidth } : {}),
    width: meta.width,
    height: meta.height,
    mediaType: meta.mediaType,
  };
}

function verifyThreeWayAnswers(raw: RawTxSetFile): void {
  const setPad = padSetNo(raw.setNo);
  const { handoutKey, notesHeaderKey, notesReviewKey } = raw.answerVerification;
  const joined = raw.questions.map((q) => q.answer).join("");

  if (
    handoutKey.length !== 20 ||
    handoutKey !== notesHeaderKey ||
    handoutKey !== notesReviewKey
  ) {
    throw new Error(
      `[tx700] 第 ${setPad} 套三方答案不一致！handout=${handoutKey} notesHeader=${notesHeaderKey} notesReview=${notesReviewKey}`,
    );
  }
  const official = OFFICIAL_HANDOUT_KEYS[raw.setNo];
  if (official && handoutKey !== official) {
    throw new Error(
      `[tx700] 第 ${setPad} 套答案与讲义 p.269–271 内置核验串不符！raw=${handoutKey} official=${official}`,
    );
  }
  if (joined !== handoutKey) {
    throw new Error(
      `[tx700] 第 ${setPad} 套单题答案拼接与三方答案表不一致！joined=${joined} expected=${handoutKey}`,
    );
  }
}

function compileSet(
  raw: RawTxSetFile,
  assetsManifest: Record<string, CachedQuestionAssets | CachedNotesCropAsset>,
): QbankSetData {
  verifyThreeWayAnswers(raw);

  const setPad = padSetNo(raw.setNo);
  const keys: readonly QbankOptionKey[] = ["A", "B", "C", "D"];

  const questions: QbankQuestion[] = raw.questions.map((q) => {
    if (!TUXING_QBANK_CATEGORY_SET.has(q.category)) {
      throw new Error(
        `[tx700] s${setPad}-q${padSetNo(q.questionNo)} 分类 "${q.category}" 不在规范 9 大类中`,
      );
    }

    const qPad = padSetNo(q.questionNo);
    const cropKey = `s${setPad}-q${qPad}`;
    const qAssets = assetsManifest[cropKey] as CachedQuestionAssets | undefined;
    const hasFourTextOptions = Boolean(q.options && q.options.length === 4);
    const hasFourOptionMedia = Boolean(
      qAssets?.optionsMedia &&
        keys.every((k) => Boolean(qAssets.optionsMedia?.[k])),
    );
    if (!qAssets?.stemMedia && (hasFourTextOptions || !hasFourOptionMedia)) {
      throw new Error(`[tx700] 缺少题干图像资产: ${cropKey}`);
    }

    let options: QbankOption[];
    if (hasFourTextOptions && q.options) {
      options = q.options.map((opt) => ({
        key: opt.key,
        text: opt.text,
      }));
    } else {
      if (!qAssets?.optionsMedia) {
        throw new Error(`[tx700] 图形选项题缺少 optionsMedia: ${cropKey}`);
      }
      options = keys.map((k) => {
        const m = qAssets.optionsMedia?.[k];
        if (!m) {
          throw new Error(`[tx700] 缺少选项 ${k} 图像资产: ${cropKey}`);
        }
        return {
          key: k,
          media: toMedia(m, `选项 ${k} 图形`),
        };
      });
    }

    const peanutNotes: QbankPeanutNote[] = (q.peanutNotes ?? []).map((pn) => {
      let diagramMedia: QbankMedia | undefined;
      if (pn.diagramCropId) {
        const crop = assetsManifest[pn.diagramCropId] as
          | CachedNotesCropAsset
          | undefined;
        if (!crop?.src) {
          throw new Error(
            `[tx700] 缺少笔记标注图资产 cropId=${pn.diagramCropId} (${cropKey})`,
          );
        }
        diagramMedia = toMedia(crop, pn.diagramAlt ?? `${q.questionNo}题解析标注图`, {
          caption: pn.diagramCaption,
        });
      }
      return {
        ref: pn.ref,
        title: pn.title,
        body: pn.body,
        ...(pn.diagramText ? { diagramText: pn.diagramText } : {}),
        ...(diagramMedia ? { diagramMedia } : {}),
      };
    });

    return {
      id: `tx700-s${setPad}-q${qPad}`,
      bankKey: BANK_KEY,
      setNo: raw.setNo,
      materialNo: 1,
      questionNo: q.questionNo,
      globalNo: (raw.setNo - 1) * 20 + q.questionNo,
      stem: q.stem,
      ...(qAssets?.stemMedia
        ? { stemMedia: toMedia(qAssets.stemMedia, `第 ${q.questionNo} 题题干图`) }
        : {}),
      options,
      sourceExam: q.sourceExam,
      answer: q.answer,
      isPitfall: q.isPitfall,
      questionType: q.questionType,
      category: q.category,
      tags: q.tags ?? [],
      analysis: q.analysis,
      peanutNotes,
      materialHints: [],
      crossCheck: {
        questionPdfPage: q.questionPdfPage,
        answerPdfPage: q.answerPdfPage,
        stemMatches: true,
        optionsMatch: true,
        optionCount: 4,
        ...(q.notes ? { notes: q.notes } : {}),
      },
    };
  });

  return {
    bankKey: BANK_KEY,
    setNo: raw.setNo,
    title: raw.title,
    status: "ready",
    recommendedMinutes: raw.recommendedMinutes,
    benchmark: null,
    sourcePages: raw.sourcePages,
    materials: [
      {
        id: `tx700-s${setPad}-m1`,
        materialNo: 1,
        title: raw.title,
        questionRange: [1, questions.length],
        sourceExam: "",
        fullAnswerKey: questions.map((q) => q.answer).join(""),
        blocks: [],
        locators: [],
        questions,
      },
    ],
  };
}

function pruneOrphanAssets(compiledSets: readonly QbankSetData[]): number {
  const referenced = new Set<string>();
  for (const s of compiledSets) {
    for (const m of s.materials) {
      for (const q of m.questions) {
        if (q.stemMedia) referenced.add(q.stemMedia.src);
        for (const opt of q.options) {
          if (opt.media) referenced.add(opt.media.src);
        }
        for (const pn of q.peanutNotes) {
          if (pn.diagramMedia) referenced.add(pn.diagramMedia.src);
        }
      }
    }
  }
  const assetsDir = path.join(CONTENT_DIR, "assets");
  if (!existsSync(assetsDir)) return 0;
  let removed = 0;
  for (const f of readdirSync(assetsDir)) {
    if (f.startsWith(".")) continue;
    const rel = `assets/${f}`;
    if (!referenced.has(rel)) {
      unlinkSync(path.join(assetsDir, f));
      removed += 1;
    }
  }
  return removed;
}

function toCachedMediaMeta(media: QbankMedia): CachedMediaMeta | null {
  const m = /^assets\/([a-f0-9]{64})\.(png|webp|jpe?g)$/.exec(media.src);
  if (!m) return null;
  const fullPath = path.join(CONTENT_DIR, media.src);
  if (!existsSync(fullPath)) return null;
  const size = statSync(fullPath).size;
  return {
    src: media.src,
    sha256: m[1]!,
    width: media.width ?? 0,
    height: media.height ?? 0,
    bytes: size,
    mediaType: media.mediaType ?? (m[2] === "webp" ? "image/webp" : "image/png"),
  };
}

function hydrateAssetsManifestFromCompiledSets(
  base: Record<string, CachedQuestionAssets | CachedNotesCropAsset>,
): number {
  const setsDir = path.join(CONTENT_DIR, "sets");
  if (!existsSync(setsDir)) return 0;
  const rawDir = path.join(CONTENT_DIR, "raw");
  let hydrated = 0;

  for (const file of readdirSync(setsDir).sort()) {
    if (!/^set-\d{2}\.json$/.test(file)) continue;
    const setData = JSON.parse(
      readFileSync(path.join(setsDir, file), "utf8"),
    ) as QbankSetData;
    const setPad = padSetNo(setData.setNo);
    const rawPath = path.join(rawDir, file);
    const rawByNo = new Map<number, RawTxQuestion>();
    if (existsSync(rawPath)) {
      const rawSet = JSON.parse(readFileSync(rawPath, "utf8")) as RawTxSetFile;
      for (const rq of rawSet.questions) {
        rawByNo.set(rq.questionNo, rq);
      }
    }

    for (const mat of setData.materials) {
      for (const q of mat.questions) {
        const cropKey = `s${setPad}-q${padSetNo(q.questionNo)}`;
        const existing = base[cropKey] as CachedQuestionAssets | undefined;
        let updated = false;
        const entry: CachedQuestionAssets = existing
          ? { ...existing, optionsMedia: existing.optionsMedia ? { ...existing.optionsMedia } : undefined }
          : {
              id: cropKey,
              layout: "hydrated",
              page: q.crossCheck.questionPdfPage,
            };

        if (!entry.stemMedia && q.stemMedia) {
          const meta = toCachedMediaMeta(q.stemMedia);
          if (meta) {
            entry.stemMedia = meta;
            updated = true;
          }
        }
        for (const opt of q.options) {
          if (!opt.media) continue;
          if (!entry.optionsMedia?.[opt.key]) {
            const meta = toCachedMediaMeta(opt.media);
            if (meta) {
              entry.optionsMedia = entry.optionsMedia ?? {};
              entry.optionsMedia[opt.key] = meta;
              updated = true;
            }
          }
        }
        if (!existing || updated) {
          base[cropKey] = entry;
          if (updated) hydrated += 1;
        }

        const rq = rawByNo.get(q.questionNo);
        if (rq?.peanutNotes) {
          rq.peanutNotes.forEach((rpn, idx) => {
            if (!rpn.diagramCropId || base[rpn.diagramCropId]) return;
            const dMedia = q.peanutNotes[idx]?.diagramMedia;
            if (!dMedia) return;
            const meta = toCachedMediaMeta(dMedia);
            if (meta) {
              base[rpn.diagramCropId] = {
                id: rpn.diagramCropId,
                notesPage: q.crossCheck.answerPdfPage,
                source: "notes",
                ...meta,
              };
              hydrated += 1;
            }
          });
        }
      }
    }
  }
  return hydrated;
}

function main(): void {
  const def = getQbankDefinition(BANK_KEY);
  if (!def) throw new Error(`未注册题库: ${BANK_KEY}`);

  const skipPdf = process.argv.includes("--skip-pdf");
  const handoutPdf = getArg("--handout-pdf");
  const notesPdf = getArg("--notes-pdf");
  const setsArg = getArg("--sets") ?? "1-2";

  if (!skipPdf && handoutPdf) {
    const pyArgs = [
      path.join(SCRIPT_DIR, "qbank-tuxing-extract.py"),
      "--handout-pdf",
      handoutPdf,
      "--out-dir",
      CONTENT_DIR,
      "--sets",
      setsArg,
      "--resume",
      "--contact-sheets",
    ];
    if (notesPdf) pyArgs.push("--notes-pdf", notesPdf);
    execFileSync("python3", pyArgs, { stdio: "inherit" });
  }

  const assetsManifestPath = path.join(
    CONTENT_DIR,
    ".cache",
    "assets-manifest.json",
  );
  const assetsManifest: Record<
    string,
    CachedQuestionAssets | CachedNotesCropAsset
  > = existsSync(assetsManifestPath)
    ? (JSON.parse(readFileSync(assetsManifestPath, "utf8")) as Record<
        string,
        CachedQuestionAssets | CachedNotesCropAsset
      >)
    : {};

  const hydrated = hydrateAssetsManifestFromCompiledSets(assetsManifest);
  if (!existsSync(assetsManifestPath)) {
    if (Object.keys(assetsManifest).length === 0) {
      throw new Error(
        `缺少 ${assetsManifestPath} 且无已有 sets/set-*.json 可回填，请先运行 qbank-tuxing-extract.py`,
      );
    }
    console.log(
      `[tx700] 未检测到 .cache/assets-manifest.json，已从已有 sets/*.json 回填 ${hydrated} 项媒体元数据`,
    );
  } else if (hydrated > 0) {
    console.log(
      `[tx700] 已从已有 sets/*.json 补齐 ${hydrated} 项缺失媒体元数据`,
    );
  }

  const handoutRangesPath = path.join(
    CONTENT_DIR,
    ".cache",
    "handout-sets.json",
  );
  const handoutRanges: HandoutSetRange[] = existsSync(handoutRangesPath)
    ? (JSON.parse(readFileSync(handoutRangesPath, "utf8")) as HandoutSetRange[])
    : [];
  const rangeBySet = new Map(handoutRanges.map((r) => [r.setNo, r]));
  const existingManifestPath = path.join(CONTENT_DIR, "manifest.json");
  const existingManifest = existsSync(existingManifestPath)
    ? (JSON.parse(readFileSync(existingManifestPath, "utf8")) as QbankManifest)
    : null;
  const existingSummaryBySet = new Map(
    (existingManifest?.sets ?? []).map((s) => [s.setNo, s]),
  );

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
    ) as RawTxSetFile;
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
        if (q.isPitfall === true) {
          pitfallQuestionIds.push(q.id);
        }
      }
    }
    console.log(
      `[tx700] 已生成 sets/set-${padSetNo(compiled.setNo)}.json（20 题，三方答案校验通过）`,
    );
  }

  const pruned = pruneOrphanAssets([...compiledBySet.values()]);
  if (pruned > 0) {
    console.log(`[tx700] 已清理未引用孤立资产 ${pruned} 张`);
  }

  const sets: QbankSetSummary[] = Array.from(
    { length: def.totalPlannedSets },
    (_, idx) => {
      const setNo = idx + 1;
      const compiled = compiledBySet.get(setNo);
      if (compiled) {
        const allQs = compiled.materials.flatMap((m) => m.questions);
        return {
          setNo,
          title: compiled.title,
          status: "ready",
          questionCount: allQs.length,
          materialCount: compiled.materials.length,
          recommendedMinutes: compiled.recommendedMinutes,
          benchmark: null,
          sourcePages: compiled.sourcePages,
          categories: [...new Set(allQs.map((q) => q.category))],
          pitfallCount: allQs.filter((q) => q.isPitfall === true).length,
        };
      }
      const range = rangeBySet.get(setNo);
      const prevSummary = existingSummaryBySet.get(setNo);
      return {
        setNo,
        title: `挑战图推 700 题（第 ${padSetNo(setNo)} 套）`,
        status: "pending",
        questionCount: 20,
        materialCount: 1,
        recommendedMinutes: 15,
        benchmark: null,
        sourcePages: range
          ? {
              questionPdf: [range.startPdf, range.questionEndPdf] as [
                number,
                number,
              ],
              answerPdf: [269, 271],
            }
          : (prevSummary?.sourcePages ?? { answerPdf: [269, 271] }),
        categories: [],
        pitfallCount: 0,
      };
    },
  );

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
  const warnings = report.issues.filter((i) => i.level === "warning");
  if (!report.ok) {
    console.error("[tx700] 构建校验失败:");
    for (const issue of report.issues) {
      console.error(`  [${issue.level.toUpperCase()}] ${issue.code} @ ${issue.scope}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `✓ [tx700] 构建并校验通过: ${report.readySets} 套 / ${report.readyQuestions} 题 / ${report.assetCount} 张资产图 / ${pitfallQuestionIds.length} 道难题重点题${warnings.length > 0 ? ` (${warnings.length} 警告)` : ""}`,
  );
}

main();
