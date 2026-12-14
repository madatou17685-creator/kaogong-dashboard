/**
 * 数量关系（王炎＋小P）· 专属质量审计脚本
 *
 * 用法：
 *   npm run tutorial:audit:shuliang
 *
 * 审计项：
 *  1. 源码构建干跑校验（32 讲 / 400+ 真题 / 100% 逐项诊断 / SVG 资产）
 *  2. 磁盘 content/shuliang 与 content/.ir/shuliang 同步状态与能力位（hasPdfSources=false）
 *  3. 12 类数量题型秒判（recognitionCategoryKey）全覆盖与分布
 *  4. 考区标签（国考/联考/广东/江苏/浙江）与年份元数据就绪检查（广东真题 ≥ 60 题）
 *  5. 全部 32 讲 triggerCard.signals / worked-example / step-drill / IR sectionNav 零蒸发检查
 *  6. IR「学方法」Tab 零残留「真题示例/真题精练/真题精讲」标题检查
 *  7. 选项答案分布均衡、来源年份空格规范、选项诊断最小长度检查
 *  8. 交互与富文本门槛：4 个专属 visual-lab / 7/7 篇思维导图（≥ 14 张）/ ≥ 75% hintTerms 联动高亮 / 富文本语义高亮
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildShuliangTutorial,
  VALID_SHULIANG_RECOGNITION_KEYS,
} from "../packages/tutorial/src/shuliang/build.ts";
import type { CourseManifestIR, LessonIR } from "../packages/tutorial/src/ir/types.ts";
import type { RawPage } from "../packages/tutorial/src/raw-types.ts";
import { richTextToPlain } from "../packages/tutorial/src/interactive-blocks.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "shuliang");
const IR_DIR = path.join(DASHBOARD_ROOT, "content", ".ir", "shuliang");

const AWKWARD_TEACH_HEADING_RE = /真题示例|真题精讲|典型真题|真题精练/u;

let failed = false;
function pass(msg: string) {
  console.log(`✓ ${msg}`);
}
function warn(msg: string) {
  console.log(`! ${msg}`);
}
function fail(msg: string) {
  failed = true;
  console.error(`✗ ${msg}`);
}

const summary = buildShuliangTutorial({ contentDir: CONTENT_DIR, dryRun: true });
pass(
  `源码构建干跑通过：${summary.pagesWritten} 讲 / ${summary.questionCount} 道四选项真题 / ${summary.optionNoteCount} 条逐项诊断 / ${summary.stepDrillCount} 组微练 / ${summary.visualLabCount} 个交互教具 / ${summary.assetCount} 张 SVG`,
);

const irManifestPath = path.join(IR_DIR, "manifest.json");
if (!existsSync(irManifestPath)) {
  fail(`缺少 IR 清单：${irManifestPath}（请运行 npm run tutorial:ir）`);
  process.exit(1);
}

const irManifest = JSON.parse(readFileSync(irManifestPath, "utf8")) as CourseManifestIR;
if (irManifest.totals.lessons !== summary.pagesWritten) {
  fail(`IR 课节数(${irManifest.totals.lessons}) ≠ 源码(${summary.pagesWritten})，请重新构建`);
} else if (irManifest.totals.practiceQuestions !== summary.questionCount) {
  fail(
    `IR 总题量(${irManifest.totals.practiceQuestions}) ≠ 源码(${summary.questionCount})，请重新构建`,
  );
} else {
  pass(`IR 同步一致：${irManifest.totals.lessons} 讲 / ${irManifest.totals.practiceQuestions} 题`);
}

if (irManifest.capabilities.hasPdfSources === false) {
  pass("课程能力位正确：hasPdfSources=false（已彻底去除扫描原稿附页）");
} else {
  fail(`hasPdfSources 应为 false，实际 ${String(irManifest.capabilities.hasPdfSources)}`);
}

const recDist = new Map<string, number>();
const ansDist: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };

let irYearCount = 0;
let irHintCount = 0;
let irVisualLabCount = 0;
let irStepDrillCount = 0;
let irMindMapCount = 0;
let styledTokenCount = 0;
const mindMapChapters = new Set<string>();

function countStyledTokens(node: unknown): number {
  if (Array.isArray(node)) {
    let total = 0;
    for (const item of node) total += countStyledTokens(item);
    return total;
  }
  if (node && typeof node === "object") {
    const rec = node as Record<string, unknown>;
    let total =
      typeof rec.text === "string" && typeof rec.style === "string" && rec.style.length > 0
        ? 1
        : 0;
    for (const v of Object.values(rec)) {
      if (v && typeof v === "object") total += countStyledTokens(v);
    }
    return total;
  }
  return 0;
}

const zeroSignalLessons: string[] = [];
const zeroWeLessons: string[] = [];
const zeroSdLessons: string[] = [];
const shrunkNavLessons: string[] = [];
const awkwardHeadings: string[] = [];
const badSpacingSources: string[] = [];
const shortOptionNotes: string[] = [];

for (const meta of irManifest.lessons) {
  const rawPath = path.join(CONTENT_DIR, "pages", `${meta.lessonId}.json`);
  const irPath = path.join(IR_DIR, "lessons", `${meta.lessonId}.json`);
  const rawPage = JSON.parse(readFileSync(rawPath, "utf8")) as RawPage;
  const lesson = JSON.parse(readFileSync(irPath, "utf8")) as LessonIR;

  if (!lesson.triggerCard || lesson.triggerCard.signals.length === 0) {
    zeroSignalLessons.push(meta.lessonId);
  }
  if (!lesson.teachBlocks.some((b) => b.type === "worked-example")) {
    zeroWeLessons.push(meta.lessonId);
  }
  const sdCount = lesson.teachBlocks.filter(
    (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
  ).length;
  irStepDrillCount += sdCount;
  if (sdCount === 0) zeroSdLessons.push(meta.lessonId);

  const mmCount = lesson.teachBlocks.filter(
    (b) => b.type === "diagram" && b.diagramKind === "mind-map",
  ).length;
  irMindMapCount += mmCount;
  if (mmCount > 0 && meta.chapterTitle) {
    mindMapChapters.add(meta.chapterTitle);
  }

  styledTokenCount += countStyledTokens(lesson.teachBlocks);
  styledTokenCount += countStyledTokens(lesson.practiceQuestions);

  const rawNavCount = rawPage.sectionNav?.items?.length ?? 0;
  const irNavCount = lesson.sectionNav?.length ?? 0;
  if (rawNavCount !== irNavCount) {
    shrunkNavLessons.push(`${meta.lessonId}(${rawNavCount}→${irNavCount})`);
  }

  for (const tb of lesson.teachBlocks) {
    if (tb.type === "heading" && AWKWARD_TEACH_HEADING_RE.test(tb.title)) {
      awkwardHeadings.push(`${meta.lessonId}#${tb.id}: ${tb.title}`);
    }
    if (tb.type === "interactive-drill" && tb.drillKind === "visual-lab") {
      irVisualLabCount += 1;
    }
  }

  for (const q of lesson.practiceQuestions) {
    if (q.kind !== "choice") continue;
    const key = q.recognitionCategoryKey ?? "MISSING";
    recDist.set(key, (recDist.get(key) ?? 0) + 1);
    if (q.answer in ansDist) ansDist[q.answer] = (ansDist[q.answer] ?? 0) + 1;
    if (typeof q.examYear === "number") irYearCount += 1;
    if (q.hintTerms?.stem && q.hintTerms.stem.length > 0) irHintCount += 1;
    if (/\d{4}年/u.test(q.sourceLabel)) {
      badSpacingSources.push(`${meta.lessonId}#${q.id}: ${q.sourceLabel}`);
    }
    for (const opt of q.options) {
      const plain = opt.note ? richTextToPlain(opt.note) : "";
      if (plain.length < 10) {
        shortOptionNotes.push(`${meta.lessonId}#${q.id}.${opt.key}(${plain.length}字)`);
      }
    }
  }
}

const missingRecog = [...VALID_SHULIANG_RECOGNITION_KEYS].filter((k) => !recDist.has(k));
if (recDist.has("MISSING") || missingRecog.length > 0) {
  fail(
    `12 类题型秒判覆盖不足：MISSING=${recDist.get("MISSING") ?? 0}，缺失=${missingRecog.join(", ") || "无"}`,
  );
} else {
  const distLine = [...recDist.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}:${n}`)
    .join("  ");
  pass(`12 类题型秒判全覆盖：${distLine}`);
}

const examTagEntries = Object.entries(irManifest.examTagCounts ?? {});
const gdCount = irManifest.examTagCounts?.guangdong?.questions ?? 0;
if (irYearCount >= 320 && gdCount >= 60 && examTagEntries.length >= 3) {
  const tagSummary = examTagEntries
    .map(([, v]) => `${v.label}(${v.questions}题/${v.years.length}年)`)
    .join(" · ");
  pass(`考区与年份 IR 就绪：带年份 ${irYearCount} 题；${tagSummary}`);
} else {
  fail(`考区/年份元数据不足：irYearCount=${irYearCount}, gdCount=${gdCount}, examTags=${examTagEntries.length}`);
}

if (zeroSignalLessons.length === 0) {
  pass(`全部 ${irManifest.lessons.length} 讲均具备非空 triggerCard.signals`);
} else {
  fail(`缺少 triggerCard.signals：${zeroSignalLessons.join(", ")}`);
}

if (zeroWeLessons.length === 0) {
  pass(`全部 ${irManifest.lessons.length} 讲均具备母题分步精讲（worked-example）`);
} else {
  fail(`缺少 worked-example：${zeroWeLessons.join(", ")}`);
}

if (zeroSdLessons.length === 0) {
  pass(`全部 ${irManifest.lessons.length} 讲均具备互动分步微练（共 ${irStepDrillCount} 组）`);
} else {
  fail(`缺少 step-drill：${zeroSdLessons.join(", ")}`);
}

if (shrunkNavLessons.length === 0) {
  pass(`IR 编译后全部 ${irManifest.lessons.length} 讲 sectionNav 零蒸发`);
} else {
  fail(`IR 编译后 sectionNav 发生裁剪：${shrunkNavLessons.join(", ")}`);
}

if (awkwardHeadings.length === 0) {
  pass("IR「学方法」Tab 零残留「真题示例/真题精练」标题");
} else {
  fail(`「学方法」残留真题类标题（${awkwardHeadings.length} 处）：${awkwardHeadings.slice(0, 5).join("；")}`);
}

const totalChoice = Object.values(ansDist).reduce((a, b) => a + b, 0);
const ansLine = Object.entries(ansDist)
  .map(([k, n]) => `${k}:${n}(${((n / Math.max(1, totalChoice)) * 100).toFixed(1)}%)`)
  .join(" ");
const maxShare = Math.max(...Object.values(ansDist)) / Math.max(1, totalChoice);
const minShare = Math.min(...Object.values(ansDist)) / Math.max(1, totalChoice);
if (maxShare <= 0.35 && minShare >= 0.15) {
  pass(`答案选项分布健康：${ansLine}`);
} else {
  warn(`答案选项分布略偏：${ansLine}`);
}

if (badSpacingSources.length === 0) {
  pass("全部题目来源年份空格规范统一（“YYYY 年”）");
} else {
  fail(`来源年份缺空格（${badSpacingSources.length} 题）：${badSpacingSources.slice(0, 5).join(", ")}`);
}

if (shortOptionNotes.length === 0) {
  pass("全部选项诊断均 ≥ 10 字，无敷衍短注");
} else {
  fail(`存在过短选项诊断（<10字）：${shortOptionNotes.slice(0, 8).join(", ")}`);
}

if (irVisualLabCount === 7) {
  pass(
    "数量专属交互教具（visual-lab）齐全：7 个（十字交叉杠杆 / 不定方程透视器 / 三圆韦恩填数器 / 行程动态沙盒 / 排列组合模型器 / 概率定位伯努利沙盒 / 平面几何画板）",
  );
} else {
  fail(`visual-lab 数量异常：实际 ${irVisualLabCount} 个，期望 7 个`);
}

const hintCoverage = irHintCount / Math.max(1, totalChoice);
if (hintCoverage >= 0.75) {
  pass(
    `hintTerms 解析↔题干联动高亮覆盖达标：${irHintCount}/${totalChoice} 题（${(hintCoverage * 100).toFixed(1)}%）`,
  );
} else {
  fail(
    `hintTerms 覆盖不足：${irHintCount}/${totalChoice} 题（${(hintCoverage * 100).toFixed(1)}% < 75%）`,
  );
}

if (styledTokenCount >= 400) {
  pass(`富文本语义高亮 token 就绪：共 ${styledTokenCount} 处语义强调`);
} else {
  fail(`富文本语义高亮 token 偏少：实际 ${styledTokenCount} 处，期望 >= 400 处`);
}

if (mindMapChapters.size === 7 && irMindMapCount >= 32) {
  pass(`思维导图满配覆盖 32/32 讲（7/7 篇）：共 ${irMindMapCount} 张复盘导图`);
} else {
  fail(`思维导图覆盖不足：覆盖 ${mindMapChapters.size}/7 篇，共 ${irMindMapCount} 张（期望 7/7 篇且 >= 32 张）`);
}

if (failed) {
  console.error("\n✗ 数量关系审计发现失败项");
  process.exit(1);
}
console.log("\n✓ 数量关系（王炎＋小P）专属审计全部通过");
