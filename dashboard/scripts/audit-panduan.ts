/**
 * 判断推理（程意＋薛睿＋聂佳）· 专属质量审计脚本
 *
 * 用法：
 *   npm run tutorial:audit:panduan
 *
 * 审计项：
 *  1. 源码构建干跑校验（467 题全量识题标签、导图无重号、数独宫四连通、无未标记重复题、无误写考区）
 *  2. 磁盘 content/panduan 与 content/.ir/panduan 同步状态与关键指标
 *  3. 10 类题型秒判（recognitionCategoryKey）分布均衡度
 *  4. 广东真题专题（examTag）与年份覆盖情况
 *  5. 38 讲 triggerCard.signals 全覆盖检查
 *  6. 12 套一拖五 materialGroup 原子成组检查
 *  7. 教学打磨进度面板（worked-example / step-drill / hintTerms / analysisSupplements）
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPanduanContent } from "../packages/tutorial/src/panduan/build.ts";
import type { CourseManifestIR, LessonIR } from "../packages/tutorial/src/ir/types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(DASHBOARD_ROOT, "content", "panduan");
const IR_DIR = path.join(DASHBOARD_ROOT, "content", ".ir", "panduan");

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

const summary = buildPanduanContent({ contentDir: CONTENT_DIR, dryRun: true });
pass(
  `源码构建干跑通过：${summary.pagesWritten} 讲 / ${summary.questionCount} 题 / ${summary.optionNoteCount} 条逐项诊断 / ${summary.assetCount} 张 SVG`,
);

if (summary.recognitionTaggedCount === summary.questionCount) {
  pass(`识题标签覆盖率：${summary.recognitionTaggedCount}/${summary.questionCount}（100%）`);
} else {
  fail(`识题标签未全覆盖：${summary.recognitionTaggedCount}/${summary.questionCount}`);
}

const irManifestPath = path.join(IR_DIR, "manifest.json");
if (!existsSync(irManifestPath)) {
  fail(`缺少 IR 清单：${irManifestPath}（请运行 npm run tutorial:ir）`);
  process.exit(1);
}

const irManifest = JSON.parse(readFileSync(irManifestPath, "utf8")) as CourseManifestIR;
if (irManifest.totals.lessons !== summary.pagesWritten) {
  fail(`IR 课节数(${irManifest.totals.lessons}) ≠ 源码(${summary.pagesWritten})，请重新构建`);
} else if (irManifest.totals.practiceQuestions !== summary.questionCount) {
  fail(`IR 题量(${irManifest.totals.practiceQuestions}) ≠ 源码(${summary.questionCount})，请重新构建`);
} else {
  pass(`IR 同步一致：${irManifest.totals.lessons} 讲 / ${irManifest.totals.practiceQuestions} 题`);
}

const recDist = new Map<string, number>();
let irYearCount = 0;
let irGdCount = 0;
let irHintCount = 0;
let irSuppCount = 0;
let irSudokuCount = 0;
let irMaterialQCount = 0;
const materialSetCounts = new Map<string, number>();
const zeroSignalLessons: string[] = [];
const zeroWeLessons: string[] = [];
const zeroSdLessons: string[] = [];

for (const meta of irManifest.lessons) {
  const lessonPath = path.join(IR_DIR, "lessons", `${meta.lessonId}.json`);
  const lesson = JSON.parse(readFileSync(lessonPath, "utf8")) as LessonIR;

  if (!lesson.triggerCard || lesson.triggerCard.signals.length === 0) {
    zeroSignalLessons.push(meta.lessonId);
  }
  const hasWe = lesson.teachBlocks.some((b) => b.type === "worked-example");
  if (!hasWe) zeroWeLessons.push(meta.lessonId);
  const hasSd = lesson.teachBlocks.some(
    (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
  );
  if (!hasSd) zeroSdLessons.push(meta.lessonId);

  for (const q of lesson.practiceQuestions) {
    const key = q.recognitionCategoryKey ?? "MISSING";
    recDist.set(key, (recDist.get(key) ?? 0) + 1);
    if (typeof q.examYear === "number") irYearCount += 1;
    if (q.examTag === "guangdong") irGdCount += 1;
    if (q.hintTerms?.stem && q.hintTerms.stem.length > 0) irHintCount += 1;
    if (q.analysisSupplements && q.analysisSupplements.length > 0) irSuppCount += 1;
    if (q.sudokuSpec) irSudokuCount += 1;
    if (q.materialGroup) {
      irMaterialQCount += 1;
      materialSetCounts.set(
        q.materialGroup.id,
        (materialSetCounts.get(q.materialGroup.id) ?? 0) + 1,
      );
    }
  }
}

if (recDist.has("MISSING")) {
  fail(`IR 中存在 ${recDist.get("MISSING")} 道题缺少 recognitionCategoryKey`);
} else if (recDist.size !== 10) {
  fail(`题型秒判模型覆盖不足：实际 ${recDist.size}/10 类`);
} else {
  const distLine = [...recDist.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}:${n}`)
    .join("  ");
  pass(`10 类题型秒判全覆盖：${distLine}`);
}

const gdMeta = irManifest.examTagCounts?.guangdong;
if (irYearCount >= 400 && gdMeta && gdMeta.questions >= 35) {
  pass(
    `考区与年份 IR 就绪：带年份 ${irYearCount} 题；广东真题 ${gdMeta.questions} 题（年份：${gdMeta.years.join(", ")}）`,
  );
} else {
  fail(`考区/年份元数据异常：irYearCount=${irYearCount}, irGdCount=${irGdCount}`);
}

if (zeroSignalLessons.length === 0) {
  pass(`全部 ${irManifest.lessons.length} 讲均具备非空 triggerCard.signals`);
} else {
  fail(`以下课节缺少 triggerCard.signals：${zeroSignalLessons.join(", ")}`);
}

const badSets = [...materialSetCounts.entries()].filter(([, cnt]) => cnt !== 5);
if (materialSetCounts.size >= 12 && badSets.length === 0) {
  pass(`一拖五材料成组完整：${materialSetCounts.size} 套 × 5 问 = ${irMaterialQCount} 题`);
} else {
  fail(`一拖五材料成组异常：共 ${materialSetCounts.size} 套，非 5 问套数=${badSets.length}`);
}

pass(`交互式数独矩阵就绪：${irSudokuCount} 题（全部通过四连通校验）`);

console.log("\n--- 后续教研打磨进度面板（非阻塞提示） ---");
warn(
  `hintTerms 题干线索高亮覆盖：${irHintCount}/${summary.questionCount} 题（${((irHintCount / summary.questionCount) * 100).toFixed(1)}%）`,
);
warn(`analysisSupplements 复盘补丁覆盖：${irSuppCount} 题`);
warn(
  `暂缺 worked-example 的课节（${zeroWeLessons.length} 讲）：${zeroWeLessons.join(", ") || "无"}`,
);
warn(
  `暂缺 step-drill 的课节（${zeroSdLessons.length} 讲）：${zeroSdLessons.join(", ") || "无"}`,
);

if (failed) {
  console.error("\n✗ 判断推理审计发现失败项");
  process.exit(1);
}
console.log("\n✓ 判断推理专属审计全部通过");
