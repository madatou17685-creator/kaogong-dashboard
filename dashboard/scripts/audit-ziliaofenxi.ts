/**
 * 资料分析（花生十三）· 专属质量审计脚本
 *
 * 用法：
 *   npm run tutorial:audit:ziliaofenxi
 *
 * 审计项：
 *  1. 源码构建干跑校验（30 讲 / 选择题 + 估算微练 / 逐项诊断 / SVG 与图表资产）
 *  2. 磁盘 content/ziliaofenxi 与 content/.ir/ziliaofenxi 同步状态与能力位
 *  3. 10 类题型秒判（recognitionCategoryKey）全覆盖与分布
 *  4. 考区标签（examTag：国考/联考/江苏/广东）与年份元数据就绪检查
 *  5. 30 讲 triggerCard.signals / worked-example / IR sectionNav 零蒸发检查
 *  6. IR「学方法」Tab 零残留「真题示例/真题精练/真题精讲」标题检查
 *  7. 速算联动 CTA 零写死 seed=zlx 检查，且速算热身排在真题实战之前
 *  8. 选项答案分布均衡、来源年份空格规范、选项诊断最小长度检查
 *  9. 一拖五 materialGroup 原子成组（每套 5 问）检查
 * 10. Round 3 交互与富文本门槛：8 个专属 visual-lab / >=2 个 material-highlight / >=75% hintTerms 联动高亮 / 8/8 章脑图 / >=16 个 step-drill / 富文本语义高亮
 * 11. 反剧透与微练防模式化门禁：step-drill ↔ 盲测池核心数值查重、旧沙盒预设防撞盲测池、注入微练答案单一选项占比 ≤ 45%
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
const totalPracticeExpected =
  summary.questionCount + summary.calcInputCount - summary.workedExampleDedupCount;
pass(
  `源码构建干跑通过：${summary.pagesWritten} 讲 / ${summary.questionCount} 选择题（其中 ${summary.workedExampleDedupCount} 题专供母题精讲去重）+ ${summary.calcInputCount} 速算微练（盲测共 ${totalPracticeExpected} 题）/ ${summary.optionNoteCount} 条逐项诊断 / ${summary.assetCount} 个媒体资产`,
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

const CORE_NUM_STOPWORDS = new Set([
  "100",
  "1000",
  "10000",
  "415",
  "0.1",
  "1.1",
  "1.10",
  "1.15",
  "1.2",
  "1.46",
  "1.464",
  "1.75",
  "1.749",
  "16.67",
  "16.7",
  "14.3",
  "12.5",
  "11.1",
  "9.1",
]);

function extractCoreNumericTokens(text: string): Set<string> {
  // 先剥离带「年」或年份区间的公历年份（如 2024 年、2016～2023），保留纯指标数值（如 2000 家）
  const cleaned = text
    .replace(/(?:19|20)\d{2}\s*[—–\-~～至]\s*(?:19|20)\d{2}/gu, " ")
    .replace(/(?:19|20)\d{2}\s*年/gu, " ");
  const out = new Set<string>();
  for (const m of cleaned.matchAll(/(?<!\d)(?:\d{3,}(?:\.\d+)?|\d+\.\d+)(?!\d)/gu)) {
    const tok = m[0];
    if (CORE_NUM_STOPWORDS.has(tok)) continue;
    out.add(tok);
  }
  return out;
}

const injectedSdAnsDist: Record<string, number> = {};
const allPracticeNumIndex: Array<{
  lessonId: string;
  id: string;
  kind: string;
  nums: Set<string>;
}> = [];
const allStepDrillsForOverlap: Array<{
  lessonId: string;
  blockId: string;
  isInjected: boolean;
  stepId: string;
  nums: Set<string>;
}> = [];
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
const weTypoSuspects: string[] = [];
const svgTextOverlaps: string[] = [];
const spoilerOverlaps: string[] = [];
const underMinPracticeLessons: string[] = [];
const orphanHandoutRefs: string[] = [];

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
  const practiceIdSet = new Set(lesson.practiceQuestions.map((q) => q.id));
  for (const tb of lesson.teachBlocks) {
    if (tb.type === "worked-example" && practiceIdSet.has(tb.sourceQuestionId)) {
      spoilerOverlaps.push(`${meta.lessonId}#${tb.sourceQuestionId}`);
    }
  }
  if (lesson.practiceQuestions.length < 5) {
    underMinPracticeLessons.push(`${meta.lessonId}(${lesson.practiceQuestions.length})`);
  }
  const visibleTextsToScan: Array<{ loc: string; text: string }> = [];
  for (const tb of lesson.teachBlocks) {
    if (tb.type === "worked-example") {
      const q = tb.question;
      const rawPoolText = JSON.stringify({
        stem: q.stem,
        stemTable: q.stemTable,
        options: q.options,
      });
      const exactPcts = new Set<string>();
      for (const m of rawPoolText.matchAll(/[+-]?\d+(?:\.\d+)?%/g)) {
        exactPcts.add(m[0].replace(/^\+/, ""));
      }
      // 表格单元格若表头带「%」，数字本身不带 % 号，归一化补入集合
      const tableNums: number[] = [];
      if (q.stemTable) {
        const tableStr = JSON.stringify(q.stemTable);
        if (tableStr.includes("%")) {
          for (const row of q.stemTable.rows ?? []) {
            for (const cell of row) {
              const plain = richTextToPlain(cell).trim().replace(/^\+/, "");
              if (/^-?\d+(?:\.\d+)?$/.test(plain)) {
                exactPcts.add(`${plain}%`);
                tableNums.push(Number(plain));
              }
            }
          }
        }
      }
      if (tableNums.length > 0) {
        const stepStr = JSON.stringify(tb.steps);
        for (const m of stepStr.matchAll(/[+-]?\d+\.\d+%/g)) {
          const tok = m[0].replace(/^\+/, "");
          if (exactPcts.has(tok)) continue;
          const val = Number(tok.slice(0, -1));
          // 检测类似 16.3% 错抄成 16.0%、6.9% 错抄成 7.1%（与原表数字仅差 0.1–0.3pp 且未在解析出现）
          const nearTable = tableNums.find(
            (tn) => Math.abs(Math.abs(tn) - Math.abs(val)) >= 0.09 && Math.abs(Math.abs(tn) - Math.abs(val)) <= 0.31,
          );
          if (nearTable !== undefined) {
            weTypoSuspects.push(`${meta.lessonId}#${tb.id}: ${tok} (疑似原表 ${nearTable}%)`);
          }
        }
      }
      continue;
    }
    visibleTextsToScan.push({
      loc: `${meta.lessonId}#${tb.id}`,
      text: JSON.stringify(tb),
    });
  }
  for (const q of lesson.practiceQuestions) {
    visibleTextsToScan.push({
      loc: `${meta.lessonId}#${q.id}.stem`,
      text: richTextToPlain(q.stem),
    });
  }
  for (const item of visibleTextsToScan) {
    const m = /(?:同例题|回看例题|后文例题|仿例题|见下方例题|见例题|如例题|本讲例题)\s*\d+/u.exec(
      item.text,
    );
    if (m) orphanHandoutRefs.push(`${item.loc}: ${m[0]}`);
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
    if (tb.type === "interactive-drill" && tb.drillKind === "step-drill") {
      const payload = tb.payload as {
        steps?: Array<{
          id: string;
          prompt: unknown;
          options?: Array<{ key: string; text: unknown }>;
          answer?: string;
          explanation?: unknown;
        }>;
      };
      const isInjected = tb.id.endsWith("-m3-stepdrill");
      for (const step of payload.steps ?? []) {
        if (isInjected && typeof step.answer === "string" && step.answer.length > 0) {
          injectedSdAnsDist[step.answer] = (injectedSdAnsDist[step.answer] ?? 0) + 1;
        }
        const rightOpt = (step.options ?? []).find((o) => o.key === step.answer);
        const stepText = [
          richTextToPlain(step.prompt),
          rightOpt ? richTextToPlain(rightOpt.text) : "",
          richTextToPlain(step.explanation),
        ].join(" ");
        const nums = extractCoreNumericTokens(stepText);
        if (nums.size >= 2) {
          allStepDrillsForOverlap.push({
            lessonId: meta.lessonId,
            blockId: tb.id,
            isInjected,
            stepId: step.id,
            nums,
          });
        }
      }
    }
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
    const pqText = [
      richTextToPlain(q.stem),
      q.stemTable ? JSON.stringify(q.stemTable) : "",
      q.kind === "choice"
        ? JSON.stringify(q.options)
        : q.estimateSpec
          ? String(q.estimateSpec.answerValue)
          : "",
    ].join(" ");
    const pqNums = extractCoreNumericTokens(pqText);
    if (pqNums.size >= 1) {
      allPracticeNumIndex.push({
        lessonId: meta.lessonId,
        id: q.id,
        kind: q.kind,
        nums: pqNums,
      });
    }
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

if (irYearCount >= 140) {
  pass(`年份 IR 就绪：带年份 ${irYearCount} 题`);
} else {
  fail(`年份元数据不足：irYearCount=${irYearCount}`);
}

if (spoilerOverlaps.length === 0) {
  pass("母题精讲 ↔ 盲测练严格零剧透（交集为 0）");
} else {
  fail(`存在母题剧透盲测题（${spoilerOverlaps.length} 处）：${spoilerOverlaps.slice(0, 6).join(", ")}`);
}

if (underMinPracticeLessons.length === 0) {
  pass(`全部 ${irManifest.lessons.length} 讲去重后盲测题量均 ≥ 5 题`);
} else {
  fail(`去重后盲测不足 5 题：${underMinPracticeLessons.join(", ")}`);
}

if (orphanHandoutRefs.length === 0) {
  pass("全课零孤立纸质讲义“例题 N”裸编号引用");
} else {
  fail(`残留纸质讲义“例题 N”裸引用（${orphanHandoutRefs.length} 处）：${orphanHandoutRefs.slice(0, 5).join("；")}`);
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

if (irVisualLabCount >= 10 && irVisualLabCount <= 16) {
  pass(`资料专属交互教具（visual-lab）齐全：${irVisualLabCount} 个（百化分闪卡 / 截位放缩红绿灯 / 化除为乘补丁 / 假设分配沙盒 / 复合增长率×2 / 比重·平均数·格尺×3 / 盐水动态杠杆×3 / 比值射线与双线淘汰 / 增量等高面与顺差追及）`);
} else {
  fail(`visual-lab 数量异常：实际 ${irVisualLabCount} 个，期望 10–16 个`);
}

if (weTypoSuspects.length === 0) {
  pass("母题精讲表文百分数一致性复核通过（零疑似抄错原表数字）");
} else {
  fail(`母题精讲疑似抄错原表数字（${weTypoSuspects.length} 处）：${weTypoSuspects.slice(0, 5).join("；")}`);
}

const assetsDir = path.join(CONTENT_DIR, "assets");
for (const assetFile of readdirSync(assetsDir).filter((f) => f.endsWith(".svg"))) {
  const svgSrc = readFileSync(path.join(assetsDir, assetFile), "utf8");
  const texts: Array<{ x: number; y: number; fs: number; text: string }> = [];
  for (const m of svgSrc.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const attrs = m[1] ?? "";
    const txt = (m[2] ?? "").replace(/<[^>]+>/g, "").trim();
    const xM = attrs.match(/\bx="([0-9.]+)"/);
    const yM = attrs.match(/\by="([0-9.]+)"/);
    const fsM = attrs.match(/font-size="([0-9.]+)"/);
    if (xM && yM && txt) {
      texts.push({ x: Number(xM[1]), y: Number(yM[1]), fs: fsM ? Number(fsM[1]) : 11, text: txt });
    }
  }
  for (let i = 0; i < texts.length; i += 1) {
    for (let j = i + 1; j < texts.length; j += 1) {
      const a = texts[i]!;
      const b = texts[j]!;
      const wA = Math.max(8, a.text.length * a.fs * 0.32);
      const wB = Math.max(8, b.text.length * b.fs * 0.32);
      if (Math.abs(a.x - b.x) < (wA + wB) * 0.8 && Math.abs(a.y - b.y) < Math.max(a.fs, b.fs) * 0.85) {
        svgTextOverlaps.push(`${assetFile}: "${a.text}" vs "${b.text}"`);
      }
    }
  }
}
if (svgTextOverlaps.length === 0) {
  pass("全课矢量 SVG 零文字重叠碰撞");
} else {
  fail(`SVG 存在文字重叠（${svgTextOverlaps.length} 处）：${svgTextOverlaps.slice(0, 4).join("；")}`);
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

// 11a. 注入微练（-m3-stepdrill）答案单一选项占比门禁（杜绝 100% 选 A）
const totalInjectedSdSteps = Object.values(injectedSdAnsDist).reduce((a, b) => a + b, 0);
if (totalInjectedSdSteps > 0) {
  const maxSdShare = Math.max(...Object.values(injectedSdAnsDist)) / totalInjectedSdSteps;
  const sdDistLine = Object.entries(injectedSdAnsDist)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, n]) => `${k}:${n}(${((n / totalInjectedSdSteps) * 100).toFixed(1)}%)`)
    .join(" ");
  if (maxSdShare <= 0.45) {
    pass(`注入微练答案分布均衡（单选项 ≤ 45%）：${sdDistLine}`);
  } else {
    fail(`注入微练答案严重偏向单一选项（> 45%）：${sdDistLine}`);
  }
}

// 11b. step-drill ↔ 盲测池核心数值查重
const injectedSdOverlaps: string[] = [];
const authoredSdOverlaps: string[] = [];
for (const sd of allStepDrillsForOverlap) {
  for (const pq of allPracticeNumIndex) {
    const shared = [...sd.nums].filter((n) => pq.nums.has(n));
    const isHit =
      (pq.lessonId === sd.lessonId && shared.length >= 2) ||
      (pq.lessonId !== sd.lessonId && shared.length >= 3);
    if (!isHit) continue;
    const desc = `${sd.lessonId}#${sd.blockId}.${sd.stepId} ↔ ${pq.lessonId}#${pq.id} [${shared.join(",")}]`;
    if (sd.isInjected) injectedSdOverlaps.push(desc);
    else authoredSdOverlaps.push(desc);
  }
}
if (injectedSdOverlaps.length === 0) {
  pass("注入微练 ↔ 盲测池核心数值查重通过（0 重叠）");
} else {
  fail(`注入微练疑似剧透盲测池（${injectedSdOverlaps.length} 处）：${injectedSdOverlaps.slice(0, 4).join("；")}`);
}
if (authoredSdOverlaps.length === 0) {
  pass("源码微练 ↔ 盲测池核心数值查重通过（0 重叠）");
} else {
  fail(
    `源码微练疑似剧透盲测池（${authoredSdOverlaps.length} 处）：${authoredSdOverlaps.slice(0, 6).join("；")}`,
  );
}

// 11c. 旧沙盒预设（div-to-mul / rounding）防撞盲测池核心数值门禁
const labPresetOverlaps: string[] = [];
const labPresetSpecs: Array<{ file: string; pairRe: RegExp }> = [
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-div-to-mul-lab.tsx"),
    pairRe: /b:\s*([0-9.]+)\s*,\s*rPct:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-split-baozi-lab.tsx"),
    pairRe: /a:\s*([0-9.]+)\s*,\s*b:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-ratio-scale-lab.tsx"),
    pairRe: /a:\s*([0-9.]+)\s*,\s*b:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-rounding-lab.tsx"),
    pairRe: /a:\s*([0-9.]+)\s*,\s*b:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-compound-r-lab.tsx"),
    pairRe: /r1:\s*(-?[0-9.]+)\s*,\s*r2:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-compound-r-lab.tsx"),
    pairRe: /rGap:\s*(-?[0-9.]+)\s*,\s*r1:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-compound-r-lab.tsx"),
    pairRe: /p0:\s*([0-9.]+)\s*,\s*deltaP:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-fraction-compare-lab.tsx"),
    pairRe: /a1:\s*([0-9.]+)\s*,\s*b1:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-fraction-compare-lab.tsx"),
    pairRe: /a2:\s*([0-9.]+)\s*,\s*b2:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-fraction-compare-lab.tsx"),
    pairRe: /x:\s*([0-9.]+)\s*,\s*a:\s*([0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-increment-compare-lab.tsx"),
    pairRe: /b1:\s*([0-9.]+)\s*,\s*r1:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-increment-compare-lab.tsx"),
    pairRe: /b2:\s*([0-9.]+)\s*,\s*r2:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-increment-compare-lab.tsx"),
    pairRe: /exB:\s*([0-9.]+)\s*,\s*exR:\s*(-?[0-9.]+)/gu,
  },
  {
    file: path.join(DASHBOARD_ROOT, "apps/web/src/components/tutorial/blocks/ziliaofenxi-increment-compare-lab.tsx"),
    pairRe: /imB:\s*([0-9.]+)\s*,\s*imR:\s*(-?[0-9.]+)/gu,
  },
];
for (const spec of labPresetSpecs) {
  if (!existsSync(spec.file)) continue;
  const src = readFileSync(spec.file, "utf8");
  const baseName = path.basename(spec.file);
  for (const m of src.matchAll(spec.pairRe)) {
    const n1 = m[1]!;
    const n2 = m[2]!.replace(/^-/, "");
    if (CORE_NUM_STOPWORDS.has(n1) && CORE_NUM_STOPWORDS.has(n2)) continue;
    for (const pq of allPracticeNumIndex) {
      if (pq.nums.has(n1) && pq.nums.has(n2)) {
        labPresetOverlaps.push(`${baseName}(${m[1]}, ${m[2]}) ↔ ${pq.lessonId}#${pq.id}`);
      }
    }
  }
}
if (labPresetOverlaps.length === 0) {
  pass("沙盒预设（div-to-mul / rounding / compound-r / fraction-compare / increment-compare）↔ 盲测池核心数值零撞题");
} else {
  fail(`沙盒预设撞题盲测池（${labPresetOverlaps.length} 处）：${labPresetOverlaps.join("；")}`);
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
