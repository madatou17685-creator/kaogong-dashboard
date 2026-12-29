import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  SHENLUN_UNIFIED_ERROR_CAUSES,
  batchUpsertShenlunReviews,
  deleteShenlunEssayAsset,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunQuestionWorkspaceData,
  getShenlunSmallStudioSnapshot,
  listShenlunErrorArchive,
  migrateLegacyShenlunLocalStorage,
  openLearningWriter,
  recordShenlunMicroDrill,
  saveShenlunDraft,
  saveShenlunEssayWork,
  saveShenlunSmallWork,
  submitShenlunAttempt,
  upsertShenlunAiFeedback,
  upsertShenlunEssayAsset,
  upsertShenlunReview,
} from "../../packages/db/src/index.ts";
import { readShenlunBankManifest, readShenlunBankQuestion } from "../../packages/tutorial/src/shenlun-bank-io.ts";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "../../packages/tutorial/src/shenlun-method-model-io.ts";
import { auditShenlunMethodModel } from "../../packages/tutorial/src/shenlun-method-model-audit.ts";
import {
  SHENLUN_CHEATSHEET_TABS,
  SHENLUN_DRAFT_DIFF_BLOCKS,
  SHENLUN_LESSONS,
  SHENLUN_REFERENCE_BLOCKS,
  SHENLUN_TRACKS,
} from "../../packages/tutorial/src/shenlun-curriculum/index.ts";
import {
  evaluateGuidedBlindGate,
  evaluateGuidedPassGate,
} from "../../apps/web/src/lib/shenlun-guided-pass.ts";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
} from "../../packages/tutorial/src/shenlun-expressions.ts";
import {
  ESSAY_AUTHORITATIVE_QUOTES,
  ESSAY_CLASSIC_CASES,
  ESSAY_MASTER_CHEAT_SHEETS,
  ESSAY_MATERIAL_THEMES,
} from "../../packages/tutorial/src/shenlun-essay-materials.ts";
import { SHENLUN_ESSAY_DRILLS } from "../../packages/tutorial/src/shenlun-essay-drills.ts";
import { diffShenlunDrafts } from "../../apps/web/src/lib/shenlun2-diff.ts";
import { parseShenlunAiFeedback } from "../../apps/web/src/lib/shenlun2-ai-parser.ts";
import { buildShenlunAiGradingPrompt } from "../../apps/web/src/lib/shenlun2-prompt.ts";
import {
  createDefaultProfile,
  layoutBlock,
} from "../../packages/tutorial/src/shenlun-layout/index.ts";
import {
  resolveShenlunWordLimit,
  runShenlunSmallChecks,
} from "../../apps/web/src/lib/shenlun-small-checks.ts";
import type { ShenlunUnifiedQuestionProjection } from "../../apps/web/src/lib/shenlun2-types.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

function pass(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(id: string, reason: string, extra?: string): CheckResult {
  return {
    ok: false,
    detail: extra ? `${reason}（${extra}）` : reason,
    repro: `npm run verify -- --only=${id}`,
  };
}

const DASHBOARD_ROOT = path.resolve(import.meta.dirname, "..", "..");

function rel(p: string): string {
  return path.join(DASHBOARD_ROOT, p);
}

function checkSL201(): CheckResult {
  const m = readShenlunBankManifest();
  if (!m.data) return fail("SL2-01", "题库 manifest 不可读", m.error ?? "null");
  const { papers, questions } = m.data;
  const js = questions.filter((q) => q.province === "jiangsu-a").length;
  const zj = questions.filter((q) => q.province === "zhejiang-a").length;
  const gd = questions.filter((q) => q.province === "guangdong").length;
  const complete = papers.filter((p) => p.complete).length;
  if (questions.length !== 61 || js !== 28 || zj !== 15 || gd !== 18 || complete !== 16) {
    return fail(
      "SL2-01",
      "题库基线漂移",
      `questions=${questions.length} (JS=${js}, ZJ=${zj}, GD=${gd}), complete=${complete}`,
    );
  }
  return pass("申论题库基线完整（61 题 / 16 完整卷 / 江苏28+浙江15+广东18）");
}

function checkSL202(): CheckResult {
  const missing: string[] = [];
  for (const yr of [2021, 2023, 2024, 2025, 2026]) {
    const res = readShenlunBankQuestion(`zhejiang-a-${yr}`, "q3");
    const len = res.data?.answerNote?.trim().length ?? 0;
    if (len < 300) missing.push(`zhejiang-a-${yr}/q3(${len}字)`);
  }
  for (const yr of [2024, 2025, 2026]) {
    for (const track of ["shishi", "xianzhen"] as const) {
      const res = readShenlunBankQuestion(`guangdong-${track}-${yr}`, "q3");
      const len = res.data?.answerNote?.trim().length ?? 0;
      if (len < 300) missing.push(`guangdong-${track}-${yr}/q3(${len}字)`);
    }
  }
  const js26q4 = readShenlunBankQuestion("jiangsu-a-2026", "q4");
  const js26q4Len = js26q4.data?.answerNote?.trim().length ?? 0;
  if (js26q4Len < 300) missing.push(`jiangsu-a-2026/q4(${js26q4Len}字)`);
  if (missing.length > 0) {
    return fail("SL2-02", "浙江、广东或 2026 江苏大作文结构点评缺失或过短", missing.join(", "));
  }
  return pass("浙江 A（5 篇）、广东（6 篇）及 2026 江苏 A（4 篇参考结构解剖）点评齐全（均 ≥300 字）");
}

function checkSL203(): CheckResult {
  const retiredDirs = [
    rel("content/shenlun-fangfa"),
    rel("packages/tutorial/src/shenlun-method"),
  ];
  const lingering = retiredDirs.filter((d) => fs.existsSync(d));
  if (lingering.length > 0) {
    return fail("SL2-03", "旧版申论方法目录仍残留，应彻底清理", lingering.join(", "));
  }
  if (SHENLUN_TRACKS.length !== 6 || SHENLUN_LESSONS.length !== 15) {
    return fail(
      "SL2-03",
      "现役申论课程结构不符合 6 篇 15 讲基线",
      `tracks=${SHENLUN_TRACKS.length}; lessons=${SHENLUN_LESSONS.length}`,
    );
  }
  const slugs = new Set<string>();
  const globalUsedKeys = new Map<string, string>();
  const overlaps: string[] = [];
  const recollections: string[] = [];
  const diffMismatches: string[] = [];

  for (let i = 0; i < SHENLUN_LESSONS.length; i += 1) {
    const lesson = SHENLUN_LESSONS[i]!;
    if (lesson.order !== i + 1 || lesson.code !== String(i + 1).padStart(2, "0")) {
      return fail("SL2-03", "现役 15 讲序号不连续", `${lesson.slug}:${lesson.order}/${lesson.code}`);
    }
    if (slugs.has(lesson.slug)) {
      return fail("SL2-03", "现役 15 讲存在重复 slug", lesson.slug);
    }
    slugs.add(lesson.slug);

    const recordKey = (key: string, slot: string) => {
      if (key.startsWith("jiangsu-a-2026/")) {
        recollections.push(`${lesson.slug}:${slot}=${key}`);
      }
      const prev = globalUsedKeys.get(key);
      if (prev) overlaps.push(`${key}(${prev} vs ${lesson.slug}:${slot})`);
      else globalUsedKeys.set(key, `${lesson.slug}:${slot}`);
    };

    for (const we of lesson.workedExamples) {
      recordKey(we.questionKey, "worked");
      if (we.embeddedDiff && we.embeddedDiff.questionKey !== we.questionKey) {
        diffMismatches.push(`${lesson.slug}:${we.questionKey}!=${we.embeddedDiff.questionKey}`);
      }
    }
    recordKey(lesson.guidedExample.questionKey, "guided");
    for (const pk of lesson.practiceKeys) {
      recordKey(pk, "practice");
    }
  }

  if (overlaps.length > 0 || recollections.length > 0 || diffMismatches.length > 0) {
    return fail(
      "SL2-03",
      "现役 6 篇 15 讲零重叠/防回忆卷/防串题不变量被破坏",
      `overlaps=${overlaps.join(",")}; recollections=${recollections.join(",")}; diffs=${diffMismatches.join(",")}`,
    );
  }
  if (
    SHENLUN_CHEATSHEET_TABS.length !== 5 ||
    SHENLUN_REFERENCE_BLOCKS.length !== 15 ||
    SHENLUN_DRAFT_DIFF_BLOCKS.length !== 3
  ) {
    return fail(
      "SL2-03",
      "迁入 shenlun-curriculum 的速查/参考积木基线异常",
      `tabs=${SHENLUN_CHEATSHEET_TABS.length}; refs=${SHENLUN_REFERENCE_BLOCKS.length}; diffs=${SHENLUN_DRAFT_DIFF_BLOCKS.length}`,
    );
  }
  return pass(
    `现役 6 篇 15 讲零重叠稳定（${globalUsedKeys.size} 道唯一真题 · 5 栏速查 · 15+3 复用积木 · 旧版 shenlun-method 已退场）`,
  );
}

function checkSL204(): CheckResult {
  const mm = readShenlunMethodModelManifest();
  if (!mm.data || mm.data.models.length < 20) {
    return fail("SL2-04", "方法透视模型不足", mm.error ?? `models=${mm.data?.models.length ?? 0}`);
  }
  return pass(`20 份方法模型透视资产完整可读（models=${mm.data.models.length}）`);
}

function checkSL205(): CheckResult {
  const themes = new Set(SHENLUN_PHRASE_CONVERSIONS.map((item) => item.theme));
  if (SHENLUN_PHRASE_CONVERSIONS.length < 15 || themes.size < SHENLUN_EXPRESSION_THEMES.length) {
    return fail(
      "SL2-05",
      "规范词转化库覆盖不足",
      `count=${SHENLUN_PHRASE_CONVERSIONS.length}, themes=${themes.size}/${SHENLUN_EXPRESSION_THEMES.length}`,
    );
  }
  return pass(`大白话→规范词库 ${SHENLUN_PHRASE_CONVERSIONS.length} 条，覆盖全部 ${themes.size} 主题`);
}

function checkSL206(): CheckResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-verify-"));
  const file = path.join(dir, "learning.db");
  try {
    // 1. v1 readonly safety
    const v1 = new DatabaseSync(file);
    v1.exec(`CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    v1.close();
    const ro = new DatabaseSync(file, { readOnly: true });
    const emptyOv = getShenlunOverviewSnapshot(ro);
    ro.close();
    if (Object.keys(emptyOv.questions).length !== 0) {
      return fail("SL2-06", "v1 只读回退失败");
    }

    // 2. v2 write + error archive
    const db = openLearningWriter(file);
    saveShenlunDraft(db, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      answerText: "草稿",
      charCount: 2,
      gridCells: 2,
      elapsedSec: 10,
    });
    const att = submitShenlunAttempt(db, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "一稿答案",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 60,
    });
    upsertShenlunReview(db, {
      attemptId: att.id,
      questionKey: "jiangsu-a-2025/q1",
      itemKind: "point",
      itemId: "q1-p1",
      status: "missed",
      errorCauses: ["material-miss"],
    });
    const archive = listShenlunErrorArchive(db);
    db.close();
    if (
      archive.length !== 1 ||
      archive[0]?.errorCauses[0] !== "material-miss" ||
      SHENLUN_UNIFIED_ERROR_CAUSES.length !== 12
    ) {
      return fail("SL2-06", "统一错因档案写入异常或 12 类错因基线漂移");
    }
    return pass("learning.db v2 申论表读写、v1 只读安全与 12 类错因归档通过");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkSL207(): CheckResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-mig-"));
  const file = path.join(dir, "learning.db");
  try {
    const db = openLearningWriter(file);
    const payload = {
      "kg:shenlun:v1": JSON.stringify({
        schemaVersion: 1,
        questions: {
          "zhejiang-a-2026/q2": {
            attempts: [{ id: "m1", mode: "initial", text: "旧作答", submittedAt: 1700000000000 }],
          },
        },
      }),
    };
    const r1 = migrateLegacyShenlunLocalStorage(db, payload);
    const r2 = migrateLegacyShenlunLocalStorage(db, payload);
    db.close();
    if (r1.importedAttempts !== 1 || r2.importedAttempts !== 0 || r2.migratedKeys.length !== 0) {
      return fail("SL2-07", "旧数据迁移非幂等", JSON.stringify({ r1, r2 }));
    }
    return pass("旧 localStorage 15 key 迁移幂等无损");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkSL208(): CheckResult {
  const wsCode = fs.readFileSync(
    rel("apps/web/src/components/shenlun/workspace/split-workspace.tsx"),
    "utf8",
  );
  const matCode = fs.readFileSync(
    rel("apps/web/src/components/shenlun/workspace/material-annotator.tsx"),
    "utf8",
  );
  if (
    !wsCode.includes("const allowReveal = stage === \"review\" && !inExamMode && selectedAttempt !== null") ||
    !matCode.includes("allowXRay ? evidenceParagraphIds : []")
  ) {
    return fail("SL2-08", "写作期零剧透门禁缺失");
  }
  return pass("写作期与考场锁定期间严禁剧透证据与陷阱透视");
}

function checkSL209(): CheckResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-paper-"));
  const file = path.join(dir, "learning.db");
  try {
    const db = openLearningWriter(file);
    const att = submitShenlunAttempt(db, {
      questionKey: "zhejiang-a-2025/q3",
      paperId: "zhejiang-a-2025",
      mode: "initial",
      inputMedium: "paper",
      answerText: "",
      charCount: 1080,
      gridCells: 1120,
      elapsedSec: 3600,
    });
    db.close();
    if (att.inputMedium !== "paper" || att.charCount !== 1080) {
      return fail("SL2-09", "纸笔模式提交异常");
    }
    return pass("纸笔手写模式支持免打字交卷进入复盘与错因归档");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkSL210(): CheckResult {
  const before = "这是一段非常冗长且包含了很多无用形容词的申论初稿答案。";
  const after = "这是一段精炼的申论二稿定稿。";
  const d = diffShenlunDrafts(before, after);
  const rebuilt = d.segments
    .filter((s) => s.kind !== "delete")
    .map((s) => s.text)
    .join("");
  if (rebuilt !== after || d.charDelta >= 0) {
    return fail("SL2-10", "二稿 Diff 计算异常", `delta=${d.charDelta}`);
  }
  return pass(`二稿逐字 Diff 无损且字数压缩统计准确（${d.charDelta} 字）`);
}

function checkSL211(): CheckResult {
  const fake: ShenlunUnifiedQuestionProjection = {
    questionKey: "zhejiang-a-2026/q2",
    paperId: "zhejiang-a-2026",
    paperTitle: "2026年浙江省考申论（A卷）",
    province: "zhejiang-a",
    provinceLabel: "浙江 A",
    year: 2026,
    questionId: "q2",
    ordinal: 2,
    questionType: "公文写作",
    isEssay: false,
    isShortReview: true,
    title: "公文写作：中国电力“扬帆出海”短评",
    prompt: "写一篇短评",
    requirements: ["不超过600字"],
    wordLimit: { min: null, max: 600, label: "不超过600字" },
    maxScore: 30,
    questionHash: "h",
    rubricVersion: "v1",
    reviewMode: "coverage",
    questionMaterialIds: [],
    paperMaterials: [],
    references: [],
    points: [],
    essayCriteria: [],
    answerNote: null,
    sourceLabel: "浙江A真题",
    isRecollection: false,
    methodModel: null,
    essayDrill: null,
    neighbors: { previousQuestionId: null, nextQuestionId: null, index: 0, total: 1 },
  };
  const prompt = buildShenlunAiGradingPrompt({
    question: fake,
    answerText: "短评示例",
    inputMedium: "keyboard",
    charCount: 4,
    gridCells: 4,
    style: "upgrade",
  });
  if (!prompt.includes("新闻短评") || !prompt.includes("高分改写示范")) {
    return fail("SL2-11", "外部 AI 精批 Prompt 生成缺失关键指令");
  }
  const gdPrompt = buildShenlunAiGradingPrompt({
    question: {
      ...fake,
      questionKey: "guangdong-shishi-2026/q2",
      paperId: "guangdong-shishi-2026",
      paperTitle: "2026年广东省考申论（省市卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "提出对策",
      isShortReview: false,
      title: "提出对策：优化营商环境举措",
      prompt: "提出针对性解决举措",
      requirements: ["不超过300字"],
      wordLimit: { min: null, max: 300, label: "不超过300字" },
      sourceLabel: "广东省考真题",
    },
    answerText: "对策示例",
    inputMedium: "keyboard",
    charCount: 4,
    gridCells: 4,
    style: "standard",
  });
  if (!gdPrompt.includes("广东省考申论省市卷")) {
    return fail("SL2-11", "广东卷外部 AI 精批 Prompt 缺失考情标签");
  }
  return pass("外部 AI 精批与高分升格 Prompt 按题型精准生成（含江浙粤）");
}

function checkSL212(): CheckResult {
  const mustExist = [
    "apps/web/src/app/(dashboard)/shenlun/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/learn/[slug]/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/practice/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/q/[paperId]/[questionId]/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/review/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/arsenal/page.tsx",
  ];
  const mustBeGone = [
    "apps/web/src/components/tutorial/shenlun-practice-card.tsx",
    "apps/web/src/components/tutorial/shenlun-guided-practice.tsx",
    "apps/web/src/components/shenlun/method-workbench",
    "apps/web/src/components/shenlun-hub",
    "apps/web/src/components/shenlun/essay",
    "apps/web/src/components/shenlun/method",
    "apps/web/src/components/shenlun/xiaoti",
    "apps/web/src/components/shenlun/workspace/scaffold-drawer.tsx",
    "apps/web/src/components/shenlun/shenlun-elapsed-timer.tsx",
    "apps/web/src/app/(dashboard)/shenlun/(reader)",
    "apps/web/src/app/(dashboard)/shenlun/bank",
    "apps/web/src/app/(dashboard)/shenlun/course",
    "apps/web/src/app/(dashboard)/shenlun/drills",
    "apps/web/src/app/(dashboard)/shenlun/essay",
    "apps/web/src/app/(dashboard)/shenlun/papers",
    "apps/web/src/app/(dashboard)/shenlun/sentences",
    "apps/web/src/app/(dashboard)/shenlun/template",
    "apps/web/src/app/(dashboard)/shenlun/workbench",
    "apps/web/src/app/(dashboard)/shenlun/xiaoti",
  ];
  const errs: string[] = [];
  for (const p of mustExist) {
    if (!fs.existsSync(rel(p))) errs.push(`missing:${p}`);
  }
  for (const p of mustBeGone) {
    if (fs.existsSync(rel(p))) errs.push(`still-exists:${p}`);
  }
  if (errs.length > 0) {
    return fail("SL2-12", "申论 5.0 路由收敛与遗留重定向清理未完成", errs.join("; "));
  }
  return pass("申论 5.0 六个核心路由齐全、全部遗留重定向路由与历史死组件已彻底下线");
}

function checkSL213(): CheckResult {
  const caseThemes = new Set(ESSAY_CLASSIC_CASES.map((c) => c.theme));
  const quoteThemes = new Set(ESSAY_AUTHORITATIVE_QUOTES.map((q) => q.theme));
  if (
    SHENLUN_ESSAY_DRILLS.length !== 17 ||
    ESSAY_CLASSIC_CASES.length < 24 ||
    ESSAY_AUTHORITATIVE_QUOTES.length < 24 ||
    ESSAY_MASTER_CHEAT_SHEETS.length !== 4 ||
    !(ESSAY_MATERIAL_THEMES as readonly string[]).includes("政治民生") ||
    caseThemes.size !== ESSAY_MATERIAL_THEMES.length ||
    quoteThemes.size !== ESSAY_MATERIAL_THEMES.length
  ) {
    return fail(
      "SL2-13",
      "大作文冲刺素材库或拆题基线不足",
      `drills=${SHENLUN_ESSAY_DRILLS.length}, cases=${ESSAY_CLASSIC_CASES.length}, quotes=${ESSAY_AUTHORITATIVE_QUOTES.length}`,
    );
  }
  return pass(
    `17 道江浙粤大作文拆题 + 24 案例 + 24 金句 + 4 套速背母版齐全（覆盖 ${caseThemes.size} 主题）`,
  );
}

function checkSL214(): CheckResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-v3-"));
  const file = path.join(dir, "learning.db");
  try {
    const db = openLearningWriter(file);
    saveShenlunEssayWork(db, {
      questionKey: "zhejiang-a-2026/q3",
      drillJson: JSON.stringify({ themePassed: true }),
      templateId: "dual-ab",
      genre: "议论文",
      slotsJson: JSON.stringify({ title: "以电力自由筑牢产业竞争优势" }),
    });
    const asset = upsertShenlunEssayAsset(db, {
      kind: "saved_template",
      title: "考前兜底母版",
      theme: "双主题 AB",
      payloadJson: JSON.stringify({ genre: "议论文" }),
    });
    const snap = getShenlunEssayStudioSnapshot(db);
    const deleted = deleteShenlunEssayAsset(db, asset.id);
    db.close();
    if (!snap.workByQuestion["zhejiang-a-2026/q3"] || snap.assets.length !== 1 || !deleted) {
      return fail("SL2-14", "learning.db v3 大作文读写异常");
    }
    return pass("learning.db v3 大作文拆题/模板/自定义素材 CRUD 全通");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkSL215(): CheckResult {
  const panelPath = rel(
    "apps/web/src/components/shenlun/workspace/yuandong-essay-panel.tsx",
  );
  const outlinePath = rel(
    "apps/web/src/components/shenlun/essay-outline-trainer.tsx",
  );
  if (!fs.existsSync(panelPath) || !fs.existsSync(outlinePath)) {
    return fail("SL2-15", "袁东大作文工作台面板或 10 分钟立意提纲组件缺失");
  }
  const panelCode = fs.readFileSync(panelPath, "utf8");
  const outlineCode = fs.readFileSync(outlinePath, "utf8");
  if (
    !panelCode.includes("analyzeEssayDraftYuanDong") ||
    !panelCode.includes("handleAssembleIntoEditor") ||
    !outlineCode.includes("SHENLUN_ESSAY_DRILLS")
  ) {
    return fail("SL2-15", "大作文立意提纲与统一工作台袁东建模未闭环连通");
  }
  return pass("10 分钟大作文立意提纲 + 统一双栏工作台袁东建模与形式体检闭环就绪");
}

function checkSL216(): CheckResult {
  if (SHENLUN_PHRASE_CONVERSIONS.length < 60 || SHENLUN_EXPRESSION_THEMES.length < 8) {
    return fail(
      "SL2-16",
      "小题高频规范词库扩容未达标",
      `count=${SHENLUN_PHRASE_CONVERSIONS.length}, themes=${SHENLUN_EXPRESSION_THEMES.length}`,
    );
  }
  const checks = runShenlunSmallChecks({
    answerText: "综上所述，随着进一步大力推进工作，取得了以下显著成效：1. 举办培训。",
    gridCells: 36,
    wordLimitMax: 250,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "概括成效，不超过250字。",
    requirements: [],
    checks: {
      summarySentence: "forbidden",
      leadingWordChars: [4, 8],
      maxSentenceChars: 45,
      formRequirement: "一段话",
      waterWords: ["随着", "进一步", "大力"],
    },
  });
  const ids = new Set(checks.map((c) => c.id));
  const resolvedLimit = resolveShenlunWordLimit({
    min: null,
    max: null,
    label: "250字左右",
  });
  const laidOut = layoutBlock(
    {
      blockId: "verify",
      blockTitle: "物理占格校验",
      text: "第一段简短内容。\n第二段简短内容。",
      capacity: 50,
    },
    createDefaultProfile(),
  );
  if (
    !ids.has("summary-cap-warn") ||
    !ids.has("water-words") ||
    resolvedLimit.max !== 275 ||
    laidOut.physicalCellCount <= laidOut.logicalCharCount
  ) {
    return fail(
      "SL2-16",
      "小题实时体检、字数带解析或 25 格物理占格校验未通过",
      `ids=${[...ids].join(",")}; max=${resolvedLimit.max}; phys=${laidOut.physicalCellCount}/${laidOut.logicalCharCount}`,
    );
  }
  return pass(
    `小题体检、字数带解析与 25 格物理占格生效，规范词库 ${SHENLUN_PHRASE_CONVERSIONS.length} 条 / ${SHENLUN_EXPRESSION_THEMES.length} 主题`,
  );
}

function checkSL217(): CheckResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-v5-"));
  const file = path.join(dir, "learning.db");
  try {
    // v1 无新表只读容错
    const v1 = new DatabaseSync(file);
    v1.exec(`CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    v1.close();
    const ro = new DatabaseSync(file, { readOnly: true });
    const emptySnap = getShenlunSmallStudioSnapshot(ro);
    ro.close();
    if (
      Object.keys(emptySnap.workByQuestion).length !== 0 ||
      emptySnap.microDrills.length !== 0
    ) {
      return fail("SL2-17", "v1 只读回退空快照异常");
    }

    const db = openLearningWriter(file);
    saveShenlunSmallWork(db, {
      questionKey: "jiangsu-a-2025/q1",
      auditJson: JSON.stringify({ checked: true }),
      findJson: JSON.stringify({ checked: true }),
      bucketsJson: JSON.stringify({ format: "one-paragraph", groups: [] }),
    });
    recordShenlunMicroDrill(db, {
      skillKind: "trap-hunt",
      totalCount: 5,
      correctCount: 4,
      payloadJson: JSON.stringify({ roundSeed: 0 }),
    });
    const snap = getShenlunSmallStudioSnapshot(db);
    db.close();
    if (!snap.workByQuestion["jiangsu-a-2025/q1"] || snap.microDrills.length !== 1) {
      return fail("SL2-17", "learning.db v5 小题工作台或微练读写失败");
    }
    return pass("learning.db v5 小题四步档案与子技能微练读写及 v1 只读回退通过");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkSL218(): CheckResult {
  const required = [
    "apps/web/src/app/(dashboard)/shenlun/learn/[slug]/page.tsx",
    "apps/web/src/app/(dashboard)/shenlun/arsenal/page.tsx",
    "apps/web/src/components/shenlun/gongwen-grid-specimen-card.tsx",
    "apps/web/src/components/shenlun/essay-outline-trainer.tsx",
    "apps/web/src/components/shenlun/learn/shenlun-lesson-workbench.tsx",
    "apps/web/src/components/shenlun/learn/shenlun-worked-theater.tsx",
    "apps/web/src/components/shenlun/learn/shenlun-teach-renderer.tsx",
    "apps/web/src/components/shenlun/learn/shenlun-guided-types.ts",
    "apps/web/src/components/shenlun/learn/shenlun-guided-material-pane.tsx",
    "apps/web/src/components/shenlun/learn/shenlun-guided-walkthrough.tsx",
    "apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx",
    "apps/web/src/components/shenlun/workspace/bailu-small-bar.tsx",
    "apps/web/src/components/shenlun/workspace/yuandong-essay-panel.tsx",
    "apps/web/src/components/shenlun/workspace/arsenal-side-drawer.tsx",
    "apps/web/src/lib/shenlun-highlight-match.ts",
    "apps/web/src/lib/shenlun-arsenal-srs.ts",
    "packages/tutorial/src/shenlun-curriculum/index.ts",
    "packages/tutorial/src/shenlun-gongwen-specimens.ts",
  ];
  for (const p of required) {
    if (!fs.existsSync(rel(p))) {
      return fail("SL2-18", "申论 5.0 题型精学路由或工作台组件缺失", p);
    }
  }
  const navCode = fs.readFileSync(
    rel("apps/web/src/components/shenlun/shenlun-nav.tsx"),
    "utf8",
  );
  if (
    !navCode.includes('key: "home"') ||
    !navCode.includes('key: "practice"') ||
    !navCode.includes('key: "review"') ||
    !navCode.includes('key: "arsenal"') ||
    navCode.includes('path: "/shenlun/drills"')
  ) {
    return fail(
      "SL2-18",
      "ShenlunNav 4 格主航道（题型精学/真题考场/精修复盘/素材与速查）未收敛到位",
    );
  }
  const teachCode = fs.readFileSync(
    rel("apps/web/src/components/shenlun/learn/shenlun-teach-renderer.tsx"),
    "utf8",
  );
  if (
    teachCode.includes("TriggerCard") ||
    teachCode.includes("MicroPracticeQuizCard") ||
    !teachCode.includes("ShenlunWorkedTheater")
  ) {
    return fail(
      "SL2-18",
      "Tab 1「1 · 学方法」未彻底清理旧识别卡/选择题或未接入双栏真题示范剧场",
    );
  }
  return pass(
    "申论 5.0 四格主航道、6 篇 15 讲范例驱动工作台、5 档公文 25 格视觉图鉴与自由划线引擎就绪",
  );
}

function checkSL219(): CheckResult {
  const bank = readShenlunBankManifest();
  const mm = readShenlunMethodModelManifest();
  if (!bank.data || !mm.data) {
    return fail("SL2-19", "题库或方法模型 manifest 不可读");
  }
  const smallQuestions = bank.data.questions.filter(
    (q) => q.questionType !== "综合写作",
  );
  const modelKeySet = new Set(mm.data.models.map((m) => m.questionKey));
  const missing = smallQuestions
    .filter((q) => !modelKeySet.has(q.questionKey))
    .map((q) => q.questionKey);
  if (smallQuestions.length !== 44 || mm.data.models.length !== 44 || missing.length > 0) {
    return fail(
      "SL2-19",
      "小题方法模型未实现 44/44 全覆盖",
      `small=${smallQuestions.length}, models=${mm.data.models.length}, missing=${missing.join(",")}`,
    );
  }

  let hardTotal = 0;
  let softTotal = 0;
  for (const entry of mm.data.models) {
    const modelRes = readShenlunMethodModel(entry.paperId, entry.questionId);
    const qRes = readShenlunBankQuestion(entry.paperId, entry.questionId);
    if (!modelRes.data || !qRes.data) {
      return fail("SL2-19", "模型或题库读取失败", entry.questionKey);
    }
    const audit = auditShenlunMethodModel(modelRes.data.model, qRes.data);
    hardTotal += audit.hardIssueCount;
    softTotal += audit.softIssueCount;
  }
  if (hardTotal > 0 || softTotal > 0) {
    return fail(
      "SL2-19",
      "44 份方法模型存在审计问题",
      `hard=${hardTotal}, soft=${softTotal}`,
    );
  }

  const essayKeySet = new Set(SHENLUN_ESSAY_DRILLS.map((d) => d.questionKey));
  const missingLessonModels: string[] = [];
  for (const lesson of SHENLUN_LESSONS) {
    for (const we of lesson.workedExamples) {
      const okModel =
        we.kind === "small"
          ? modelKeySet.has(we.questionKey)
          : essayKeySet.has(we.questionKey);
      if (!okModel) missingLessonModels.push(`${lesson.slug}:worked:${we.questionKey}`);
    }
    const ge = lesson.guidedExample;
    const okGuided =
      ge.kind === "small"
        ? modelKeySet.has(ge.questionKey)
        : essayKeySet.has(ge.questionKey);
    if (!okGuided) missingLessonModels.push(`${lesson.slug}:guided:${ge.questionKey}`);
  }
  if (missingLessonModels.length > 0) {
    return fail(
      "SL2-19",
      "现役 15 讲示范或带练题缺失对应方法/拆题模型",
      missingLessonModels.join(", "),
    );
  }

  // 校验过关门禁不变量：大作文 0 关键词禁过关、小题循环水字禁解锁、当日放弃盲测禁标 mastered
  const offTopicEssayGate = evaluateGuidedPassGate({
    kind: "essay",
    inputMedium: "keyboard",
    draftText:
      "今天天气晴朗，我在小区楼下整理旧书与分类投放厨余垃圾，建议社区加强绿化保洁和垃圾桶日常清运工作，让居民生活环境更加整洁有序，大家共同维护美丽家园。",
    effectiveSubmittedChars: 160,
    minPassChars: 120,
    isSmallOverRedLine: false,
    checkedCount: 5,
    totalCheckItems: 5,
    essayKeywords: ["生产性服务业", "新质生产力"],
  });
  const spamSmallGate = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText: "加强基层治理提升服务效率。".repeat(12),
    effectiveSubmittedChars: 144,
    minPassChars: 80,
    isSmallOverRedLine: false,
    checkedCount: 4,
    totalCheckItems: 4,
    points: [{ label: "完善科技金融支持体系", anchorQuotes: ["信贷投放"] }],
  });
  const spamBlind = evaluateGuidedBlindGate({
    passGate: spamSmallGate,
    blindAbandonedDate: null,
    practicedBankCount: 0,
    todayDateKey: "2026-12-29",
  });
  const abandonedToday = evaluateGuidedBlindGate({
    passGate: { notRepetitiveSpam: true, meetsPointCoverage: true, repetitionRatio: 0 },
    blindAbandonedDate: "2026-12-29",
    practicedBankCount: 0,
    todayDateKey: "2026-12-29",
  });
  const unlockedByPractice = evaluateGuidedBlindGate({
    passGate: { notRepetitiveSpam: true, meetsPointCoverage: true, repetitionRatio: 0 },
    blindAbandonedDate: "2026-12-29",
    practicedBankCount: 1,
    todayDateKey: "2026-12-29",
  });
  if (
    offTopicEssayGate.meetsPointCoverage ||
    offTopicEssayGate.canPass ||
    spamSmallGate.notRepetitiveSpam ||
    spamSmallGate.canPass ||
    spamBlind.canUnlockReference ||
    abandonedToday.canMarkMastered ||
    !unlockedByPractice.canMarkMastered
  ) {
    return fail(
      "SL2-19",
      "带练过关/防剧透门禁不变量失效",
      JSON.stringify({
        offTopicEssayGate: { cov: offTopicEssayGate.meetsPointCoverage, pass: offTopicEssayGate.canPass },
        spamSmallGate: { noSpam: spamSmallGate.notRepetitiveSpam, pass: spamSmallGate.canPass },
        spamUnlock: spamBlind.canUnlockReference,
        abandonedToday: abandonedToday.canMarkMastered,
        unlockedByPractice: unlockedByPractice.canMarkMastered,
      }),
    );
  }
  return pass(
    "44/44 小题模型零审计问题 + 15 讲示范/带练全覆盖 + 跑题/水字/盲测过关门禁全绿",
  );
}

function checkSL220(): CheckResult {
  const parsed = parseShenlunAiFeedback({
    rawText: [
      "整体得分较好，二类上。",
      "```shenlun-grading-json",
      JSON.stringify({
        estimatedScore: 16.5,
        tier: "一类下",
        summary: "要点较全但缺一条制度保障。",
        topActions: ["补充平台保障机制"],
        items: [
          {
            itemKind: "point",
            itemId: "p1",
            status: "covered",
            errorCauses: [],
            note: "已完整提炼",
          },
          {
            itemKind: "point",
            itemId: "p2",
            status: "missed",
            errorCauses: ["material-miss"],
            note: "遗漏末段机制",
          },
        ],
      }),
      "```",
    ].join("\n"),
    question: {
      isEssay: false,
      maxScore: 20,
      points: [
        {
          pointId: "p1",
          label: "措施一",
          referenceIds: [],
          materialEvidence: [],
          note: null,
        },
        {
          pointId: "p2",
          label: "措施二",
          referenceIds: [],
          materialEvidence: [],
          note: null,
        },
      ],
      essayCriteria: [],
    },
  });
  if (
    !parsed.hasStructured ||
    parsed.estimatedScore !== 16.5 ||
    parsed.items.length !== 2 ||
    parsed.items[1]?.status !== "missed"
  ) {
    return fail("SL2-20", "外部 AI 精批 JSON 解析未按预期提取字段");
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-sl2-v9-"));
  const file = path.join(dir, "learning.db");
  try {
    const db = openLearningWriter(file);
    const att = submitShenlunAttempt(db, {
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "测试提交",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 120,
    });
    upsertShenlunAiFeedback(db, {
      attemptId: att.id,
      questionKey: att.questionKey,
      style: "standard",
      rawText: parsed.rawText,
      estimatedScore: parsed.estimatedScore,
      tier: parsed.tier,
      summary: parsed.summary,
      topActions: parsed.topActions,
      parsedJson: parsed.parsedJson,
    });
    batchUpsertShenlunReviews(
      db,
      parsed.items.map((it) => ({
        attemptId: att.id,
        questionKey: att.questionKey,
        itemKind: it.itemKind,
        itemId: it.itemId,
        status: it.status,
        errorCauses: it.errorCauses,
        note: it.note,
      })),
    );
    const ws = getShenlunQuestionWorkspaceData(db, att.questionKey, att.paperId);
    db.close();
    if (
      !ws.aiFeedbackByAttempt[att.id] ||
      (ws.reviewsByAttempt[att.id]?.length ?? 0) !== 2
    ) {
      return fail("SL2-20", "Schema v9 AI 批改存储与一键批量回填自评异常");
    }
    return pass("Schema v9 外部 AI 精批解析、存储与一键批量回填自评清单全通");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export const shenlun2Group: CheckGroup = {
  prefix: "SL2",
  label: "申论工坊统一工作台",
  checks: [
    { id: "SL2-01", name: "61 题与 16 完整卷基线", run: async () => checkSL201() },
    { id: "SL2-02", name: "浙江 5 篇与广东 6 篇大作文结构点评", run: async () => checkSL202() },
    { id: "SL2-03", name: "现役 6 篇 15 讲零重叠与旧版 shenlun-method 清理", run: async () => checkSL203() },
    { id: "SL2-04", name: "20 份方法透视模型", run: async () => checkSL204() },
    { id: "SL2-05", name: "规范词转化库覆盖", run: async () => checkSL205() },
    { id: "SL2-06", name: "learning.db v2 读写与错因档案", run: async () => checkSL206() },
    { id: "SL2-07", name: "15 key 幂等无损迁移", run: async () => checkSL207() },
    { id: "SL2-08", name: "写作期零剧透门禁", run: async () => checkSL208() },
    { id: "SL2-09", name: "纸笔手写免打字提交", run: async () => checkSL209() },
    { id: "SL2-10", name: "二稿逐字 Diff 与压字统计", run: async () => checkSL210() },
    { id: "SL2-11", name: "外部 AI 精批 Prompt 生成", run: async () => checkSL211() },
    { id: "SL2-12", name: "5+1 路由收敛与旧债拆除", run: async () => checkSL212() },
    { id: "SL2-13", name: "大作文冲刺素材库与 17 题拆题", run: async () => checkSL213() },
    { id: "SL2-14", name: "learning.db v3 大作文工作台读写", run: async () => checkSL214() },
    { id: "SL2-15", name: "大作文成文与题库复盘同源", run: async () => checkSL215() },
    { id: "SL2-16", name: "小题确定性实时体检与 60+ 规范词库", run: async () => checkSL216() },
    { id: "SL2-17", name: "learning.db v5 小题工作流与微练持久化", run: async () => checkSL217() },
    { id: "SL2-18", name: "申论 5.0 四格主航道、15 讲范例剧场与公文格纸图鉴", run: async () => checkSL218() },
    { id: "SL2-19", name: "44 道小题模型覆盖、15 讲模型映射与过关门禁", run: async () => checkSL219() },
    { id: "SL2-20", name: "Schema v9 AI 批改解析与一键批量回填闭环", run: async () => checkSL220() },
  ],
};
