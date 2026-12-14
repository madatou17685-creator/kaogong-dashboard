/**
 * 资料分析（花生十三）· 专属质量审计脚本
 *
 * 用法：
 *   npm run tutorial:audit:ziliaofenxi
 *
 * 审计项：
 *  1. 源码构建干跑校验（28 讲 / 选择题 + 估算微练 / 逐项诊断 / SVG 与图表资产）
 *  2. 磁盘 content/ziliaofenxi 与 content/.ir/ziliaofenxi 同步状态与能力位
 *  3. 10 类题型秒判（recognitionCategoryKey）全覆盖与分布
 *  4. 考区标签（examTag：国考/联考/江苏/广东）与年份元数据就绪检查
 *  5. 28 讲 triggerCard.signals / worked-example / IR sectionNav 零蒸发检查
 *  6. IR「学方法」Tab 零残留「真题示例/真题精练/真题精讲」标题检查
 *  7. 速算联动 CTA 零写死 seed=zlx 检查，且速算热身排在真题实战之前
 *  8. 选项答案分布均衡、来源年份空格规范、选项诊断最小长度检查
 *  9. 一拖五 materialGroup 原子成组（每套 5 问）检查
 * 10. Round 3 交互与富文本门槛：4 个专属 visual-lab / >=2 个 material-highlight / >=75% hintTerms 联动高亮 / 8/8 章脑图 / >=16 个 step-drill / 富文本语义高亮
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildZiliaofenxiTutorial } from "../packages/tutorial/src/ziliaofenxi/build.ts";
import type { CourseManifestIR, LessonIR } from "../packages/tutorial/src/ir/types.ts";
import type { RawPage } from "../packages/tutorial/src/raw-types.ts";
import { richTextToPlain } from "../packages/tutorial/src/interactive-blocks.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "ziliaofenxi");
const IR_DIR = path.join(DASHBOARD_ROOT, "content", ".ir", "ziliaofenxi");

const EXPECTED_RECOGNITION_KEYS = new Set([
  "zlx-concept",
  "zlx-speedcalc",
  "zlx-ab",
  "zlx-x",
  "zlx-r",
  "zlx-prop",
  "zlx-salt",
  "zlx-compare",
  "zlx-avg-cagr",
  "zlx-synthesis",
]);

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

const summary = buildZiliaofenxiTutorial({ contentDir: CONTENT_DIR, dryRun: true });
const totalPracticeExpected = summary.questionCount + summary.calcInputCount;
pass(
  `源码构建干跑通过：${summary.pagesWritten} 讲 / ${summary.questionCount} 选择题 + ${summary.calcInputCount} 速算微练（共 ${totalPracticeExpected} 题）/ ${summary.optionNoteCount} 条逐项诊断 / ${summary.assetCount} 个媒体资产`,
);

const irManifestPath = path.join(IR_DIR, "manifest.json");
if (!existsSync(irManifestPath)) {
  fail(`缺少 IR 清单：${irManifestPath}（请运行 npm run tutorial:ir）`);
  process.exit(1);
}

const irManifest = JSON.parse(readFileSync(irManifestPath, "utf8")) as CourseManifestIR;
if (irManifest.totals.lessons !== summary.pagesWritten) {
  fail(`IR 课节数(${irManifest.totals.lessons}) ≠ 源码(${summary.pagesWritten})，请重新构建`);
} else if (irManifest.totals.practiceQuestions !== totalPracticeExpected) {
  fail(
    `IR 总题量(${irManifest.totals.practiceQuestions}) ≠ 源码(${totalPracticeExpected})，请重新构建`,
  );
} else {
  pass(
    `IR 同步一致：${irManifest.totals.lessons} 讲 / ${irManifest.totals.practiceQuestions} 题`,
  );
}

if (
  irManifest.capabilities.supportsCalcEstimate &&
  irManifest.capabilities.hasVisualOptions
) {
  pass("课程能力位完整：supportsCalcEstimate=true, hasVisualOptions=true");
} else {
  fail(
    `课程能力位异常：supportsCalcEstimate=${String(irManifest.capabilities.supportsCalcEstimate)}, hasVisualOptions=${String(irManifest.capabilities.hasVisualOptions)}`,
  );
}

const recDist = new Map<string, number>();
const ansDist: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
const materialSetCounts = new Map<string, number>();
const realMaterialSetIds = new Set<string>();

let irYearCount = 0;
let irHintCount = 0;
let irMatHighlightCount = 0;
let irVisualLabCount = 0;
let irStepDrillCount = 0;
let irMindMapCount = 0;
let irRealChoiceCount = 0;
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
const zeroMmLessons: string[] = [];
const shrunkNavLessons: string[] = [];
const awkwardHeadings: string[] = [];
const fixedSeedLinks: string[] = [];
const wrongOrderWarmupLessons: string[] = [];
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
  const hasWe = lesson.teachBlocks.some((b) => b.type === "worked-example");
  if (!hasWe) zeroWeLessons.push(meta.lessonId);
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
  } else if (mmCount === 0) {
    zeroMmLessons.push(meta.lessonId);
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
    if (tb.type === "interactive-drill" && tb.drillKind === "material-highlight") {
      irMatHighlightCount += 1;
    }
    if (tb.type === "interactive-drill" && tb.drillKind === "visual-lab") {
      irVisualLabCount += 1;
    }
    if (tb.type === "interactive-drill" && tb.drillKind === "cta-panel") {
      const payload = tb.payload as { actions?: Array<{ href?: string; label: string }> };
      for (const act of payload.actions ?? []) {
        if (act.href?.includes("/suansuan/drill") && /seed=zlx(?:&|$)/u.test(act.href)) {
          fixedSeedLinks.push(`${meta.lessonId}: ${act.label}`);
        }
      }
    }
  }

  const warmupIdx = lesson.practiceGroups.findIndex((g) => g.title.includes("速算热身"));
  const choiceIdx = lesson.practiceGroups.findIndex((g) => g.title.includes("真题与精编实战"));
  if (warmupIdx !== -1 && choiceIdx !== -1 && warmupIdx > choiceIdx) {
    wrongOrderWarmupLessons.push(meta.lessonId);
  }

  for (const q of lesson.practiceQuestions) {
    if (q.kind !== "choice") continue;
    const key = q.recognitionCategoryKey ?? "MISSING";
    recDist.set(key, (recDist.get(key) ?? 0) + 1);
    if (q.answer in ansDist) ansDist[q.answer] = (ansDist[q.answer] ?? 0) + 1;
    if (q.isRealQuestion) irRealChoiceCount += 1;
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
    if (q.materialGroup) {
      materialSetCounts.set(
        q.materialGroup.id,
        (materialSetCounts.get(q.materialGroup.id) ?? 0) + 1,
      );
      if (q.isRealQuestion) realMaterialSetIds.add(q.materialGroup.id);
    }
  }
}

const missingRecog = [...EXPECTED_RECOGNITION_KEYS].filter((k) => !recDist.has(k));
if (recDist.has("MISSING") || missingRecog.length > 0) {
  fail(
    `10 类题型秒判覆盖不足：MISSING=${recDist.get("MISSING") ?? 0}，缺失分类=${missingRecog.join(", ") || "无"}`,
  );
} else {
  const distLine = [...recDist.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}:${n}`)
    .join("  ");
  pass(`10 类题型秒判全覆盖：${distLine}`);
}

const examTagEntries = Object.entries(irManifest.examTagCounts ?? {});
if (irYearCount >= 160 && examTagEntries.length >= 4) {
  const tagSummary = examTagEntries
    .map(([, v]) => `${v.label}(${v.questions}题/${v.years.length}年)`)
    .join(" · ");
  pass(`考区与年份 IR 就绪：带年份 ${irYearCount} 题；${tagSummary}`);
} else {
  fail(`考区/年份元数据不足：irYearCount=${irYearCount}, examTags=${examTagEntries.length}`);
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

if (shrunkNavLessons.length === 0) {
  pass(`IR 编译后全部 ${irManifest.lessons.length} 讲 sectionNav 零蒸发（无跳号断层）`);
} else {
  fail(`IR 编译后 sectionNav 发生裁剪：${shrunkNavLessons.join(", ")}`);
}

if (awkwardHeadings.length === 0) {
  pass("IR「学方法」Tab 零残留「真题示例/真题精练」标题");
} else {
  fail(`「学方法」残留真题类标题（${awkwardHeadings.length} 处）：${awkwardHeadings.slice(0, 5).join("；")}`);
}

if (fixedSeedLinks.length === 0) {
  pass("全部 /suansuan/drill 联动链接均使用随机种子（零固定 seed=zlx）");
} else {
  fail(`存在固定 seed=zlx 链接：${fixedSeedLinks.join("；")}`);
}

if (wrongOrderWarmupLessons.length === 0) {
  pass("全部含速算热身课节均满足「速算热身 → 真题与精编实战」顺序");
} else {
  fail(`速算热身排在真题实战之后：${wrongOrderWarmupLessons.join(", ")}`);
}

const totalChoice = Object.values(ansDist).reduce((a, b) => a + b, 0);
const maxShare = Math.max(...Object.values(ansDist)) / Math.max(1, totalChoice);
const minShare = Math.min(...Object.values(ansDist)) / Math.max(1, totalChoice);
const ansLine = Object.entries(ansDist)
  .map(([k, n]) => `${k}:${n}(${((n / Math.max(1, totalChoice)) * 100).toFixed(1)}%)`)
  .join(" ");
if (maxShare <= 0.31 && minShare >= 0.18) {
  pass(`答案选项分布均衡：${ansLine}`);
} else {
  fail(`答案选项分布失衡：${ansLine}`);
}

if (badSpacingSources.length === 0) {
  pass("全部题目来源年份空格规范统一（“YYYY 年”）");
} else {
  fail(`来源年份缺空格（${badSpacingSources.length} 题）：${badSpacingSources.slice(0, 5).join(", ")}`);
}

if (shortOptionNotes.length === 0) {
  pass("全部选项诊断均 ≥ 10 字，无敷衍短注");
} else {
  fail(`存在过短选项诊断（<10字）：${shortOptionNotes.join(", ")}`);
}

const badSets = [...materialSetCounts.entries()].filter(([, cnt]) => cnt !== 5);
if (materialSetCounts.size >= 7 && badSets.length === 0) {
  pass(
    `一拖五材料成组完整：${materialSetCounts.size} 套 × 5 问 = ${materialSetCounts.size * 5} 题（其中真题大纲套题 ${realMaterialSetIds.size} 套，全真模拟 ${materialSetCounts.size - realMaterialSetIds.size} 套）`,
  );
} else {
  fail(`一拖五材料成组异常：共 ${materialSetCounts.size} 套（期望 ≥ 7 套），非 5 问=${badSets.length}`);
}

if (irVisualLabCount === 4) {
  pass("资料专属交互教具（visual-lab）齐全：4 个（百化分闪卡 / 截位放缩红绿灯 / 假设分配沙盒 / 盐水动态杠杆）");
} else {
  fail(`visual-lab 数量异常：实际 ${irVisualLabCount} 个，期望 4 个`);
}

if (irMatHighlightCount >= 2) {
  pass(`材料互动圈画定位（material-highlight）就绪：${irMatHighlightCount} 个`);
} else {
  fail(`material-highlight 数量不足：实际 ${irMatHighlightCount} 个，期望 >= 2 个`);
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

if (styledTokenCount >= 300) {
  pass(`富文本语义高亮 token 就绪：共 ${styledTokenCount} 处语义强调`);
} else {
  fail(`富文本语义高亮 token 偏少：实际 ${styledTokenCount} 处，期望 >= 300 处`);
}

if (mindMapChapters.size === 8 && irMindMapCount >= 12) {
  pass(`思维导图覆盖全部 8/8 章：共 ${irMindMapCount} 张复盘导图`);
} else {
  fail(`思维导图覆盖不足：覆盖 ${mindMapChapters.size}/8 章，共 ${irMindMapCount} 张（期望 8/8 章且 >= 12 张）`);
}

if (irStepDrillCount >= 16) {
  pass(`互动分步微练（step-drill）充足：共 ${irStepDrillCount} 组`);
} else {
  fail(`step-drill 数量不足：实际 ${irStepDrillCount} 组，期望 >= 16 组`);
}

console.log("\n--- 课程信息摘要 ---");
warn(
  `真题占比：${irRealChoiceCount}/${totalChoice}（${((irRealChoiceCount / Math.max(1, totalChoice)) * 100).toFixed(1)}%），其余为明确标明「精编」的靶向补弱与一拖五模拟题`,
);
warn(
  `一拖五材料套题：${materialSetCounts.size} 套 × 5 问（覆盖综合分析、双轴图、堆积图、累计拆月、区域综合）`,
);

if (failed) {
  console.error("\n✗ 资料分析审计发现失败项");
  process.exit(1);
}
console.log("\n✓ 资料分析专属审计全部通过");
