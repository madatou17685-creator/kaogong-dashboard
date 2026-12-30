import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  DASHBOARD_ROOT,
  KETUI_KEYPOINTS,
  PANDUAN_KEYPOINTS,
  SHUTUI_KEYPOINTS,
  getTutorialDefinition,
  resolveKeypointTutorialLink,
  tutorialContentDir,
  verifyTutorial,
} from "@kg/tutorial";
import {
  listXingceCourseKeys,
  loadCourseManifestIR,
  loadLessonIR,
} from "@kg/tutorial/ir";
import { richTextToPlain } from "@kg/tutorial/interactive-blocks";
import type { TeachBlockTypeIR } from "@kg/tutorial/ir-types";
import { COURSE_RECOGNITION_CATEGORIES } from "../../apps/web/src/lib/practice-engine.ts";
import { getTutorialCheatsheet } from "../../apps/web/src/lib/tutorial-cheatsheet.ts";
import { openReadOnlyDb, type CheckGroup } from "./types.ts";

const ALLOWED_TEACH_TYPES = new Set<TeachBlockTypeIR>([
  "heading",
  "prose",
  "callout",
  "formula",
  "table",
  "compare",
  "diagram",
  "media",
  "interactive-drill",
  "worked-example",
]);

const PLACEHOLDER_RE = /来源待考|待复核|待对原稿复核|TODO|TBD|暂缺|example-reveal|block\s*id/iu;
const LEAK_ID_RE = /\b(?:qq\d+|q\d{2,3})\b/iu;

const SKIP_TEXT_KEYS = new Set([
  "id",
  "type",
  "src",
  "style",
  "tone",
  "variant",
  "key",
  "href",
  "targetBlockId",
  "targetPageId",
  "markerId",
  "markerTone",
  "diagramKind",
  "drillKind",
  "ratio",
  "mediaType",
  "maxWidth",
  "sourceQuestionId",
  "kind",
  "status",
  "checks",
  "optionKey",
  "answer",
  "isAnswer",
]);

function extractVisibleText(value: unknown, out: string[] = [], key?: string): string {
  if (key && SKIP_TEXT_KEYS.has(key)) return out.join(" ");
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) extractVisibleText(item, out, key);
  } else if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) extractVisibleText(v, out, k);
  }
  return out.join(" ");
}

function loadAllLessons() {
  const keys = listXingceCourseKeys();
  return keys.map((key) => {
    const manifest = loadCourseManifestIR(key, DASHBOARD_ROOT);
    const lessons = (manifest?.lessons ?? [])
      .map((item) => loadLessonIR(key, item.lessonId, DASHBOARD_ROOT))
      .filter((l): l is NonNullable<typeof l> => l !== null);
    return { key, manifest, lessons };
  });
}

export const irGroup: CheckGroup = {
  prefix: "IR",
  label: "Tutorial 2.0 Lesson IR 清洗与结构收敛",
  checks: [
    {
      id: "IR-01",
      name: "全部 7 门行测课 IR 产物落盘完整可读",
      run: async () => {
        const keys = listXingceCourseKeys();
        if (keys.length !== 7) {
          return {
            ok: false,
            detail: `行测课程数=${keys.length}，期望 7（${keys.join(", ")}）`,
          };
        }
        const problems: string[] = [];
        let totalLessons = 0;
        let totalQuestions = 0;
        for (const key of keys) {
          const manifestFile = path.join(
            DASHBOARD_ROOT,
            "content",
            ".ir",
            key,
            "manifest.json",
          );
          if (!existsSync(manifestFile)) {
            problems.push(`${key}: 缺少 .ir/${key}/manifest.json`);
            continue;
          }
          const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as {
            lessons: Array<{ lessonId: string }>;
            totals: { practiceQuestions: number };
          };
          for (const entry of manifest.lessons) {
            const lessonFile = path.join(
              DASHBOARD_ROOT,
              "content",
              ".ir",
              key,
              "lessons",
              `${entry.lessonId}.json`,
            );
            if (!existsSync(lessonFile)) {
              problems.push(`${key}: 缺少 lesson ${entry.lessonId}.json`);
            }
          }
          totalLessons += manifest.lessons.length;
          totalQuestions += manifest.totals.practiceQuestions;
        }
        return {
          ok: problems.length === 0,
          detail:
            problems.length === 0
              ? `7 门行测课落盘 ${totalLessons} 节 / ${totalQuestions} 题`
              : problems.slice(0, 5).join("；"),
          ...(problems.length > 0 ? { repro: "npm run tutorial:ir" } : {}),
        };
      },
    },
    {
      id: "IR-02",
      name: "teachBlocks 严格收敛为 10 种正交行测原语（0 申论/0 原稿/0 冗余块）",
      run: async () => {
        const courses = loadAllLessons();
        const invalid: string[] = [];
        let totalTeach = 0;
        for (const { key, lessons } of courses) {
          for (const lesson of lessons) {
            for (const block of lesson.teachBlocks) {
              totalTeach += 1;
              if (!ALLOWED_TEACH_TYPES.has(block.type)) {
                invalid.push(`${key}/${lesson.lessonId}#${block.id}:${block.type}`);
              }
            }
          }
        }
        return {
          ok: invalid.length === 0,
          detail:
            invalid.length === 0
              ? `${totalTeach} 个教学块全部属于 10 种行测 IR 原语`
              : invalid.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-03",
      name: "IR 文本 0 qq01/q120 编号泄漏、0 来源待考、0 待复核占位",
      run: async () => {
        const courses = loadAllLessons();
        const problems: string[] = [];
        for (const { key, lessons } of courses) {
          for (const lesson of lessons) {
            for (const block of lesson.teachBlocks) {
              const text = extractVisibleText(block);
              if (LEAK_ID_RE.test(text)) {
                problems.push(`${key}/${lesson.lessonId}#${block.id}: 含内部编号泄漏`);
              }
              if (PLACEHOLDER_RE.test(text)) {
                problems.push(`${key}/${lesson.lessonId}#${block.id}: 含占位词`);
              }
            }
            for (const q of lesson.practiceQuestions) {
              if (PLACEHOLDER_RE.test(q.sourceLabel)) {
                problems.push(`${key}/${lesson.lessonId}#${q.id}: sourceLabel=${q.sourceLabel}`);
              }
              for (const opt of q.options) {
                const note = opt.note !== undefined ? richTextToPlain(opt.note) : "";
                if (PLACEHOLDER_RE.test(note)) {
                  problems.push(`${key}/${lesson.lessonId}#${q.id}.${opt.key}: 选项诊断含占位词`);
                }
              }
            }
          }
        }
        return {
          ok: problems.length === 0,
          detail:
            problems.length === 0
              ? "全部 7 门课 0 编号泄漏、0 待考、0 待复核占位"
              : problems.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-04",
      name: "清理全部历史单源 source-compare 与冗余 step-drill（0 残留）",
      run: async () => {
        const courses = loadAllLessons();
        let removedSc = 0;
        let removedSd = 0;
        const residual: string[] = [];
        for (const { key, manifest, lessons } of courses) {
          if (manifest) {
            removedSc += manifest.totals.removedSourceCompare;
            removedSd += manifest.totals.removedStepDrill;
          }
          for (const lesson of lessons) {
            for (const block of lesson.teachBlocks) {
              const bType = (block as { type: string }).type;
              if (bType === "source-compare" || bType === "step-drill") {
                residual.push(`${key}/${lesson.lessonId}#${block.id}:${bType}`);
              }
            }
          }
        }
        const ok = removedSc >= 29 && removedSd >= 29 && residual.length === 0;
        return {
          ok,
          detail:
            residual.length === 0
              ? `removedSourceCompare=${removedSc}（≥29），removedStepDrill=${removedSd}（≥29），最终产物 0 残留`
              : `残留历史块：${residual.slice(0, 6).join("；")}`,
        };
      },
    },
    {
      id: "IR-05",
      name: "精准移除言语 24 处剧透式 argument-structure，保留判断推理独立论证拆解",
      run: async () => {
        const yanyu = loadCourseManifestIR("yanyu", DASHBOARD_ROOT);
        const panduan = loadCourseManifestIR("panduan", DASHBOARD_ROOT);
        if (!yanyu || !panduan) {
          return { ok: false, detail: "缺少 yanyu 或 panduan IR" };
        }
        const yRemoved = yanyu.totals.removedDuplicateArgStructure;
        const lLessons = yanyu.lessons.length;
        const pdLessons = panduan.lessons
          .map((l) => loadLessonIR("panduan", l.lessonId, DASHBOARD_ROOT))
          .filter((l): l is NonNullable<typeof l> => l !== null);
        const pdKept = pdLessons
          .flatMap((l) => l.teachBlocks)
          .filter(
            (b) =>
              b.type === "interactive-drill" &&
              (b.drillKind === "argument-structure" || b.drillKind === "argument-sort"),
          ).length;

        const ok = yRemoved === 24 && panduan.totals.removedDuplicateArgStructure === 0 && pdKept >= 3;
        return {
          ok,
          detail: `yanyu 删重合=${yRemoved}（${lLessons} 节），panduan 保留独立论证互动=${pdKept}`,
        };
      },
    },
    {
      id: "IR-06",
      name: "资料分析 calc-input 去重并入统一题池（≥35 道独立估算题）",
      run: async () => {
        const zlx = loadCourseManifestIR("ziliaofenxi", DASHBOARD_ROOT);
        if (!zlx) return { ok: false, detail: "缺少 ziliaofenxi IR" };
        const ok = zlx.totals.convertedCalcInput >= 35;
        return {
          ok,
          detail: `去重=${zlx.totals.removedDuplicateCalcInput}，新数转入题池=${zlx.totals.convertedCalcInput}`,
        };
      },
    },
    {
      id: "IR-07",
      name: "原稿 pdf-page 全量抽离至 lesson.sourcePages[]（正文中 0 残留）",
      run: async () => {
        const courses = loadAllLessons();
        const counts = {
          yanyu: loadCourseManifestIR("yanyu", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
          shuliang: loadCourseManifestIR("shuliang", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
          panduan: loadCourseManifestIR("panduan", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
        };
        const residualPdf: string[] = [];
        for (const { key, lessons } of courses) {
          for (const lesson of lessons) {
            for (const block of lesson.teachBlocks) {
              if ((block as { type: string }).type === "pdf-page") {
                residualPdf.push(`${key}/${lesson.lessonId}#${block.id}`);
              }
            }
          }
        }
        const ok =
          counts.yanyu === 70 &&
          counts.shuliang === 0 &&
          counts.panduan === 0 &&
          residualPdf.length === 0;
        return {
          ok,
          detail:
            residualPdf.length === 0
              ? `sourcePages: yanyu=${counts.yanyu}, shuliang=${counts.shuliang}, panduan=${counts.panduan}；teachBlocks 残留 pdf-page=0`
              : `teachBlocks 残留 pdf-page：${residualPdf.slice(0, 6).join("；")}`,
        };
      },
    },
    {
      id: "IR-08",
      name: "图形推理恢复 644 条原题诊断且盲测池（119 题 / 476 选项）100% 诊断与极性一致",
      run: async () => {
        const manifest = loadCourseManifestIR("tuxing", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 tuxing IR" };
        const lessons = manifest.lessons
          .map((item) => loadLessonIR("tuxing", item.lessonId, DASHBOARD_ROOT))
          .filter((l): l is NonNullable<typeof l> => l !== null);

        let totalOpts = 0;
        let notedOpts = 0;
        const mismatch: string[] = [];

        for (const lesson of lessons) {
          for (const q of lesson.practiceQuestions) {
            for (const opt of q.options) {
              totalOpts += 1;
              const note = opt.note !== undefined ? richTextToPlain(opt.note) : "";
              if (note.length > 0) notedOpts += 1;
              const expectedTone = opt.key === q.answer ? "positive" : "negative";
              if (opt.noteTone !== expectedTone) {
                mismatch.push(`${q.id}.${opt.key}:${String(opt.noteTone)}!=${expectedTone}`);
              }
            }
          }
        }

        const ok =
          manifest.totals.restoredOptionNotes === 644 &&
          totalOpts >= 476 &&
          notedOpts === totalOpts &&
          mismatch.length === 0;
        return {
          ok,
          detail:
            mismatch.length === 0
              ? `盲测池选项诊断 ${notedOpts}/${totalOpts}（原题恢复 ${manifest.totals.restoredOptionNotes}），极性 100% 一致`
              : mismatch.join("；"),
        };
      },
    },
    {
      id: "IR-09",
      name: "全部 >8 题长页均已拆分为 <=8 题/组（含全部 17 个 >=10 题作业页）",
      run: async () => {
        const courses = loadAllLessons();
        let splitPages = 0;
        const oversize: string[] = [];
        for (const { key, lessons } of courses) {
          for (const lesson of lessons) {
            if (lesson.practiceGroups.length > 1) splitPages += 1;
            for (const group of lesson.practiceGroups) {
              if (group.questionIds.length > 8) {
                oversize.push(`${key}/${lesson.lessonId}#${group.id}=${group.questionIds.length}`);
              }
            }
          }
        }
        return {
          ok: splitPages >= 17 && oversize.length === 0,
          detail:
            oversize.length === 0
              ? `共拆分 ${splitPages} 个长页，所有分组均 <=8 题`
              : oversize.join("；"),
        };
      },
    },
    {
      id: "IR-10",
      name: "判断推理（panduan）全量 4 选真题与独立校勘（0 扫图 / 0 缺项）",
      run: async () => {
        const panduan = loadCourseManifestIR("panduan", DASHBOARD_ROOT);
        if (!panduan) {
          return { ok: false, detail: "缺少 panduan IR" };
        }
        const ok =
          panduan.totals.lessons === 38 &&
          panduan.totals.practiceQuestions >= 420 &&
          panduan.totals.sourcePages === 0;
        return {
          ok,
          detail: `panduan: ${panduan.totals.lessons} 节 / ${panduan.totals.practiceQuestions} 题 / sourcePages=${panduan.totals.sourcePages}`,
        };
      },
    },
    {
      id: "IR-11",
      name: "全部行测课有题课节覆盖 worked-example 母题精讲",
      run: async () => {
        const courses = loadAllLessons();
        const bad: string[] = [];
        let totalWorked = 0;
        let panduanCovered = 0;
        let ketuiCovered = 0;
        let shutuiCovered = 0;
        const synthCounts: Record<string, { covered: number; expected: number }> = {
          shuliang: { covered: 0, expected: 0 },
          ziliaofenxi: { covered: 0, expected: 0 },
          yanyu: { covered: 0, expected: 0 },
          tuxing: { covered: 0, expected: 0 },
        };

        for (const { key, lessons } of courses) {
          for (const lesson of lessons) {
            const worked = lesson.teachBlocks.filter(
              (b) => b.type === "worked-example",
            );
            totalWorked += worked.length;
            for (const w of worked) {
              if (w.type !== "worked-example") continue;
              if (!w.question || w.question.id !== w.sourceQuestionId) {
                bad.push(`${lesson.lessonId}#${w.id}: question snapshot mismatch`);
              }
              if (w.steps.length < 2) {
                bad.push(`${lesson.lessonId}#${w.id}: steps=${w.steps.length}`);
              }
              if (!w.takeaway || w.takeaway.trim().length === 0) {
                bad.push(`${lesson.lessonId}#${w.id}: empty takeaway`);
              }
            }
            if (key === "panduan" && worked.length > 0) panduanCovered += 1;
            if (key === "ketui" && worked.length > 0) ketuiCovered += 1;
            if (key === "shutui" && worked.length > 0) shutuiCovered += 1;
            const bucket = synthCounts[key];
            if (bucket && lesson.practiceQuestions.length > 0) {
              bucket.expected += 1;
              if (worked.length > 0) {
                bucket.covered += 1;
              } else {
                bad.push(`${lesson.lessonId}: 有题但缺少 worked-example`);
              }
            }
          }
        }

        const allSynthCovered = Object.values(synthCounts).every(
          (s) => s.expected > 0 && s.covered === s.expected,
        );
        const totalCovered =
          panduanCovered +
          ketuiCovered +
          shutuiCovered +
          Object.values(synthCounts).reduce((acc, s) => acc + s.covered, 0);
        const ok =
          bad.length === 0 &&
          panduanCovered >= 20 &&
          ketuiCovered === 14 &&
          shutuiCovered === 14 &&
          allSynthCovered;
        return {
          ok,
          detail:
            bad.length === 0
              ? `${totalCovered} 讲已覆盖 worked-example（含 panduan ${panduanCovered} 讲，共 ${totalWorked} 个母题精讲块）`
              : bad.slice(0, 5).join("；"),
        };
      },
    },
    {
      id: "IR-12",
      name: "资料分析 triggerCard 分数序列化正确（如 1/2、1/10 不拼成 12、110）",
      run: async () => {
        const manifest = loadCourseManifestIR("ziliaofenxi", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 ziliaofenxi IR" };
        const c6p1 = loadLessonIR("ziliaofenxi", "zlx-c6-p1", DASHBOARD_ROOT);
        if (!c6p1?.triggerCard) {
          return { ok: false, detail: "缺少 zlx-c6-p1 triggerCard" };
        }
        const joined = [
          c6p1.triggerCard.summary,
          ...c6p1.triggerCard.signals,
        ].join(" ");
        const hasBroken = /如1、12、110|12、110、13、14/.test(joined);
        return {
          ok: !hasBroken && joined.trim().length > 0,
          detail:
            !hasBroken && joined.trim().length > 0
              ? "zlx-c6-p1 识别卡分数格式正常（无拼连损坏）"
              : `异常文本：${joined.slice(0, 120)}`,
        };
      },
    },
    {
      id: "IR-12B",
      name: "资料分析「学方法」母题精讲与「盲测练」零原题剧透且每讲 ≥ 5 题",
      run: async () => {
        const manifest = loadCourseManifestIR("ziliaofenxi", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 ziliaofenxi IR" };
        const bad: string[] = [];
        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("ziliaofenxi", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          const practiceIds = new Set(lesson.practiceQuestions.map((q) => q.id));
          const workedIds = new Set(
            lesson.teachBlocks
              .filter((b) => b.type === "worked-example")
              .map((b) => (b.type === "worked-example" ? b.sourceQuestionId : "")),
          );
          for (const wid of workedIds) {
            if (practiceIds.has(wid)) {
              bad.push(`${meta.lessonId}: worked-example ${wid} 剧透盲测题`);
            }
          }
          if (lesson.practiceQuestions.length < 5) {
            bad.push(`${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<5)`);
          }
        }
        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${manifest.lessons.length} 讲母题与盲测零交集且每讲 ≥ 5 题`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-12C",
      name: "言语理解「学方法」与「盲测练」零原题剧透、零缺空残题且每讲 ≥ 5 题",
      run: async () => {
        const manifest = loadCourseManifestIR("yanyu", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 yanyu IR" };
        const bad: string[] = [];
        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("yanyu", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          const practiceIds = new Set(lesson.practiceQuestions.map((q) => q.id));
          for (const b of lesson.teachBlocks) {
            if (b.type === "worked-example" && practiceIds.has(b.sourceQuestionId)) {
              bad.push(`${meta.lessonId}: worked-example ${b.sourceQuestionId} 剧透盲测题`);
            }
          }
          if (lesson.practiceQuestions.length < 5) {
            bad.push(`${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<5)`);
          }
          for (const q of lesson.practiceQuestions) {
            const stemPlain = richTextToPlain(q.stem);
            if (/填入画横线|填入横线|横线处/u.test(stemPlain)) {
              const blanks = stemPlain.match(/_{2,}|（\s*）|\(\s*\)/gu) ?? [];
              const opt0 = richTextToPlain(q.options[0]?.text ?? "").trim();
              const parts = opt0.split(/\s+/u).filter(Boolean).length;
              const expected = opt0.length > 8 && parts === 1 ? 1 : parts;
              if (blanks.length === 0 || blanks.length < expected) {
                bad.push(`${meta.lessonId}#${q.id}: 横线数 ${blanks.length} < 期望 ${expected}`);
              }
            }
          }
        }
        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${manifest.lessons.length} 讲母题与盲测零交集、0 缺空残题且每讲 ≥ 5 题`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-12D",
      name: "判断推理「学方法」与「盲测练」零剧透、零跨讲重题、12 套一拖五满 5 问且 SVG 含显式宽高",
      run: async () => {
        const manifest = loadCourseManifestIR("panduan", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 panduan IR" };
        const bad: string[] = [];
        const allQIds = new Map<string, string>();
        const stemMap = new Map<string, string>();
        const matSetCounts = new Map<string, number>();

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("panduan", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          if (lesson.practiceQuestions.length < 5) {
            bad.push(`${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<5)`);
          }
          for (const g of lesson.practiceGroups) {
            if (g.materialGroupId) {
              matSetCounts.set(`${meta.lessonId}:${g.materialGroupId}`, g.questionIds.length);
            }
          }
          for (const q of lesson.practiceQuestions) {
            allQIds.set(q.id, meta.lessonId);
            const normStem = richTextToPlain(q.stem)
              .replace(/[\s\p{P}\p{S}]+/gu, "")
              .toLowerCase();
            if (normStem.length >= 16) {
              const prev = stemMap.get(normStem);
              if (prev) bad.push(`跨讲重题: ${prev} <-> ${meta.lessonId}:${q.id}`);
              else stemMap.set(normStem, `${meta.lessonId}:${q.id}`);
            }
          }
        }

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("panduan", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) continue;
          const localIds = new Set(lesson.practiceQuestions.map((q) => q.id));
          for (const b of lesson.teachBlocks) {
            if (b.type === "worked-example") {
              if (localIds.has(b.sourceQuestionId)) {
                bad.push(`${meta.lessonId}: worked-example ${b.sourceQuestionId} 剧透同讲盲测题`);
              } else if (allQIds.has(b.sourceQuestionId)) {
                bad.push(`${meta.lessonId}: worked-example ${b.sourceQuestionId} 跨讲剧透 ${allQIds.get(b.sourceQuestionId)}`);
              }
            }
          }
        }

        if (matSetCounts.size !== 12) {
          bad.push(`一拖五材料套题数为 ${matSetCounts.size}，期望 12`);
        }
        for (const [key, count] of matSetCounts.entries()) {
          if (count !== 5) bad.push(`一拖五套题 ${key} 仅 ${count} 问（期望 5）`);
        }

        const assetsDir = path.join(DASHBOARD_ROOT, "content", "panduan", "assets");
        const svgFiles = readdirSync(assetsDir).filter((f) => f.endsWith(".svg"));
        if (svgFiles.length < 21) {
          bad.push(`SVG 数量不足：${svgFiles.length} (<21)`);
        }
        for (const f of svgFiles) {
          const raw = readFileSync(path.join(assetsDir, f), "utf8");
          if (!/<svg[^>]*\bwidth="\d+"/u.test(raw) || !/<svg[^>]*\bheight="\d+"/u.test(raw)) {
            bad.push(`SVG 缺少显式 width/height: ${f}`);
          }
        }

        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${manifest.lessons.length} 讲零母题剧透、零跨讲重题、12 套一拖五均满 5 问且 ${svgFiles.length} 张 SVG 含显式宽高`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-12E",
      name: "数量关系「学方法」与「盲测练」零剧透、零跨讲重题、每讲 ≥ 5 题且 sourceLabel 零方法词泄密",
      run: async () => {
        const manifest = loadCourseManifestIR("shuliang", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 shuliang IR" };
        const bad: string[] = [];
        const allQIds = new Map<string, string>();
        const stemMap = new Map<string, string>();
        const leakSourceRe =
          /(?:整除|倍数|特值|十字交叉|不定方程|赋零|容斥|牛吃草|检票口|进出水|草枯萎|干物质|蒸发|稀释|加溶质|等量互换|三液混合|多杯守恒|利润|工程|概率|必拿通道|小P专题|模型)/u;

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("shuliang", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          if (lesson.practiceQuestions.length < 5) {
            bad.push(
              `${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<5)`,
            );
          }
          for (const q of lesson.practiceQuestions) {
            allQIds.set(q.id, meta.lessonId);
            if (leakSourceRe.test(q.sourceLabel)) {
              bad.push(`${meta.lessonId}#${q.id}: sourceLabel 泄密 "${q.sourceLabel}"`);
            }
            const normStem = richTextToPlain(q.stem)
              .replace(/[\s\p{P}\p{S}]+/gu, "")
              .toLowerCase();
            if (normStem.length >= 16) {
              const prev = stemMap.get(normStem);
              if (prev) bad.push(`跨讲重题: ${prev} <-> ${meta.lessonId}:${q.id}`);
              else stemMap.set(normStem, `${meta.lessonId}:${q.id}`);
            }
          }
        }

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("shuliang", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) continue;
          const localIds = new Set(lesson.practiceQuestions.map((q) => q.id));
          for (const b of lesson.teachBlocks) {
            if (b.type === "worked-example") {
              if (localIds.has(b.sourceQuestionId)) {
                bad.push(`${meta.lessonId}: worked-example ${b.sourceQuestionId} 剧透同讲盲测题`);
              } else if (allQIds.has(b.sourceQuestionId)) {
                bad.push(
                  `${meta.lessonId}: worked-example ${b.sourceQuestionId} 跨讲剧透 ${allQIds.get(b.sourceQuestionId)}`,
                );
              }
            }
          }
        }

        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${manifest.lessons.length} 讲零母题剧透、零跨讲重题、每讲 ≥ 5 题且 0 sourceLabel 方法泄密`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-12F",
      name: "科学推理「学方法」与「盲测练」零剧透、零选项括号泄底、零 alt/caption 泄密且每讲 ≥ 4 题",
      run: async () => {
        const manifest = loadCourseManifestIR("ketui", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 ketui IR" };
        const bad: string[] = [];
        const allQIds = new Map<string, string>();
        const stemMap = new Map<string, string>();
        const allSvgToQ = new Map<string, string>();
        const parenSpoilerRe = /^图\s*[A-D]\s*[（(]/u;
        const altLeakRe =
          /(?:鞍部|山脊|山谷|陡崖|热敏电阻|串联|并联|家庭电路|平面镜|显性遗传|隐性遗传|食物网|锋面|自转|公转|浮力|压强|杠杆|滑轮|凸透镜)/u;
        const captionLeakRe =
          /(?:提示|注意|可知|说明|因此|故|不变|示数|短路|FN\s*=|F浮|口诀)/u;

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("ketui", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          if (lesson.practiceQuestions.length < 4) {
            bad.push(
              `${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<4)`,
            );
          }
          for (const q of lesson.practiceQuestions) {
            allQIds.set(q.id, meta.lessonId);
            const normStem = richTextToPlain(q.stem)
              .replace(/[\s\p{P}\p{S}]+/gu, "")
              .toLowerCase();
            if (normStem.length >= 16) {
              const prev = stemMap.get(normStem);
              if (prev) bad.push(`跨讲重题: ${prev} <-> ${meta.lessonId}:${q.id}`);
              else stemMap.set(normStem, `${meta.lessonId}:${q.id}`);
            }
            if (q.stemMedia?.src) {
              allSvgToQ.set(q.stemMedia.src, `${meta.lessonId}:${q.id}`);
            }
            for (const opt of q.options) {
              const optText = richTextToPlain(opt.text).trim();
              if (parenSpoilerRe.test(optText)) {
                bad.push(`${meta.lessonId}#${q.id}.${opt.key}: 选项括号泄底 "${optText}"`);
              }
            }
            const alt = q.stemMedia?.alt ?? "";
            if (altLeakRe.test(alt)) {
              const m = alt.match(altLeakRe)?.[0];
              bad.push(`${meta.lessonId}#${q.id}: alt 泄密 "${m}"`);
            }
            const cap =
              q.stemMedia?.caption !== undefined
                ? richTextToPlain(q.stemMedia.caption)
                : "";
            if (captionLeakRe.test(cap)) {
              const m = cap.match(captionLeakRe)?.[0];
              bad.push(`${meta.lessonId}#${q.id}: caption 含提示词 "${m}"`);
            }
          }
        }

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("ketui", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) continue;
          const localIds = new Set(lesson.practiceQuestions.map((q) => q.id));
          const localStems = new Set(
            lesson.practiceQuestions.map((q) =>
              richTextToPlain(q.stem)
                .replace(/[\s\p{P}\p{S}]+/gu, "")
                .toLowerCase(),
            ),
          );
          for (const b of lesson.teachBlocks) {
            if (b.type === "worked-example") {
              if (localIds.has(b.sourceQuestionId)) {
                bad.push(
                  `${meta.lessonId}: worked-example ${b.sourceQuestionId} 剧透同讲盲测题`,
                );
              } else if (allQIds.has(b.sourceQuestionId)) {
                bad.push(
                  `${meta.lessonId}: worked-example ${b.sourceQuestionId} 跨讲剧透 ${allQIds.get(b.sourceQuestionId)}`,
                );
              }
              const weStem = richTextToPlain(b.question.stem)
                .replace(/[\s\p{P}\p{S}]+/gu, "")
                .toLowerCase();
              if (weStem.length >= 16 && localStems.has(weStem)) {
                bad.push(
                  `${meta.lessonId}: worked-example 题干与同讲盲测题重合 (${b.sourceQuestionId})`,
                );
              }
              const weSrc = b.question.stemMedia?.src;
              if (weSrc && allSvgToQ.has(weSrc)) {
                bad.push(
                  `${meta.lessonId}: worked-example SVG 与盲测题重合 (${allSvgToQ.get(weSrc)})`,
                );
              }
            }
          }
        }

        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${manifest.lessons.length} 讲 0 母题/SVG 剧透、0 选项括号泄底、0 alt/caption 泄密且每讲 ≥ 4 题`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-12G",
      name: "数字推理「学方法」与「盲测练」零母题重叠、正课/总表/微练/教具预设零原题泄底且每讲 ≥ 5 题",
      run: async () => {
        const manifest = loadCourseManifestIR("shutui", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 shutui IR" };
        const bad: string[] = [];

        const plainNode = (node: unknown): string => {
          if (node === null || node === undefined) return "";
          if (typeof node === "string") return node;
          if (Array.isArray(node)) return node.map(plainNode).join("");
          if (typeof node === "object") {
            const obj = node as Record<string, unknown>;
            if (typeof obj.text === "string") return obj.text;
            const skip = new Set([
              "id",
              "type",
              "src",
              "key",
              "tone",
              "noteTone",
              "diagramKind",
              "drillKind",
            ]);
            return Object.entries(obj)
              .filter(([k]) => !skip.has(k))
              .map(([, v]) => plainNode(v))
              .join(" ");
          }
          return "";
        };

        const extractNumTokens = (text: string): string[] =>
          [...text.matchAll(/-?\d+(?:\/\d+|\.\d+)?/gu)].map((m) => m[0]);

        // 提取连续数字列表片段（不跨中文长句拼接），用于精准比对图形数阵行/圆圈
        const extractNumListSpans = (text: string): string[][] =>
          [
            ...text.matchAll(
              /-?\d+(?:\/\d+|\.\d+)?(?:[\s,，、/|()（）[\]·?]+-?\d+(?:\/\d+|\.\d+)?){2,}/gu,
            ),
          ].map((m) => extractNumTokens(m[0]));

        const hasContiguousSubseq = (
          haystack: readonly string[],
          needle: readonly string[],
        ): boolean => {
          if (needle.length === 0 || haystack.length < needle.length) return false;
          for (let i = 0; i <= haystack.length - needle.length; i += 1) {
            let match = true;
            for (let j = 0; j < needle.length; j += 1) {
              if (haystack[i + j] !== needle[j]) {
                match = false;
                break;
              }
            }
            if (match) return true;
          }
          return false;
        };

        const leakSourceRe =
          /(?:多级|作差|作商|作和|作积|递推|幂次|奇偶|分组|反约分|通分|分子减分母|机械|数位|数阵|因数分解|整除|质数|合数|等差|等比|勾股)/u;

        const lessons: Array<NonNullable<ReturnType<typeof loadLessonIR>>> = [];
        const allQIds = new Map<string, string>();
        const allPracticeSigs = new Map<string, string>();
        const allSvgToQ = new Map<string, string>();
        const pqChecks: Array<{
          lessonId: string;
          qid: string;
          isGraphic: boolean;
          windows: string[][];
        }> = [];

        const trivialGridRows = new Set([
          "1,2,3",
          "2,3,4",
          "1,2,3,4",
          "2,3,4,5",
        ]);

        for (const meta of manifest.lessons) {
          const lesson = loadLessonIR("shutui", meta.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`${meta.lessonId}: 缺少 IR`);
            continue;
          }
          lessons.push(lesson);
          if (lesson.practiceQuestions.length < 5) {
            bad.push(
              `${meta.lessonId}: 去重后盲测仅 ${lesson.practiceQuestions.length} 题 (<5)`,
            );
          }
          for (const q of lesson.practiceQuestions) {
            allQIds.set(q.id, meta.lessonId);
            if (leakSourceRe.test(q.sourceLabel)) {
              bad.push(`${meta.lessonId}#${q.id}: sourceLabel 泄密 "${q.sourceLabel}"`);
            }
            const stemPlain = richTextToPlain(q.stem);
            const normStem = stemPlain
              .replace(/[\s\p{P}\p{S}]+/gu, "")
              .toLowerCase();
            const sig = `${normStem}|${q.stemMedia?.src ?? ""}`;
            if (normStem.length >= 8) {
              const prev = allPracticeSigs.get(sig);
              if (prev) bad.push(`重题: ${prev} <-> ${meta.lessonId}:${q.id}`);
              else allPracticeSigs.set(sig, `${meta.lessonId}:${q.id}`);
            }
            if (q.stemMedia?.src) {
              allSvgToQ.set(q.stemMedia.src, `${meta.lessonId}:${q.id}`);
            }

            const qToks = extractNumTokens(stemPlain);
            const windows: string[][] = [];
            let isGraphic = false;
            if (qToks.length >= 3) {
              const win = qToks.length >= 4 ? 4 : 3;
              for (let i = 0; i <= qToks.length - win; i += 1) {
                windows.push(qToks.slice(i, i + win));
              }
            } else if (q.stemMedia?.alt) {
              isGraphic = true;
              const body = q.stemMedia.alt.includes("：")
                ? q.stemMedia.alt.split("：", 2)[1] ?? ""
                : q.stemMedia.alt;
              const segs = body
                .split(/[；/、]+/u)
                .map((seg) => extractNumTokens(seg))
                .filter((toks) => toks.length >= 3);
              for (const segToks of segs) {
                const hasDistinctiveNum = segToks.some(
                  (t) => Math.abs(Number(t)) >= 15,
                );
                if (
                  hasDistinctiveNum &&
                  !trivialGridRows.has(segToks.join(","))
                ) {
                  windows.push(segToks);
                }
              }
              // 连续两行/两圆圈拼接指纹（≥5 数字），防止低数值表格被整表抄入讲义
              for (let i = 0; i < segs.length - 1; i += 1) {
                const pair = [...(segs[i] ?? []), ...(segs[i + 1] ?? [])];
                if (pair.length >= 5) windows.push(pair);
              }
            }
            if (windows.length > 0) {
              pqChecks.push({ lessonId: meta.lessonId, qid: q.id, isGraphic, windows });
            }
          }
        }

        // 1. 校验 worked-example 零重叠（同讲与跨讲）
        for (const lesson of lessons) {
          for (const b of lesson.teachBlocks) {
            if (b.type !== "worked-example") continue;
            if (allQIds.has(b.sourceQuestionId)) {
              bad.push(
                `${lesson.lessonId}: worked-example ${b.sourceQuestionId} 与盲测题重叠 (${allQIds.get(b.sourceQuestionId)})`,
              );
            }
            const weNorm = richTextToPlain(b.question.stem)
              .replace(/[\s\p{P}\p{S}]+/gu, "")
              .toLowerCase();
            const weSig = `${weNorm}|${b.question.stemMedia?.src ?? ""}`;
            if (weNorm.length >= 8 && allPracticeSigs.has(weSig)) {
              bad.push(
                `${lesson.lessonId}: worked-example 题干与盲测题重合 (${allPracticeSigs.get(weSig)})`,
              );
            }
            const weSrc = b.question.stemMedia?.src;
            if (weSrc && allSvgToQ.has(weSrc)) {
              bad.push(
                `${lesson.lessonId}: worked-example SVG 与盲测题重合 (${allSvgToQ.get(weSrc)})`,
              );
            }
          }
        }

        // 2. 收集全部非 worked-example 教学块（含 40 题总表、步进微练、triggerCard、intro）与教具 SEQ_CASES 预设
        const teachTokenStreams: Array<{
          label: string;
          tokens: string[];
          listSpans: string[][];
        }> = [];
        const pushTeachText = (label: string, text: string) => {
          teachTokenStreams.push({
            label,
            tokens: extractNumTokens(text),
            listSpans: extractNumListSpans(text),
          });
        };
        for (const lesson of lessons) {
          if (lesson.intro) {
            pushTeachText(`${lesson.lessonId}:intro`, plainNode(lesson.intro));
          }
          if (lesson.triggerCard) {
            pushTeachText(
              `${lesson.lessonId}:triggerCard`,
              plainNode(lesson.triggerCard),
            );
          }
          for (const b of lesson.teachBlocks) {
            if (b.type === "worked-example") continue;
            pushTeachText(`${lesson.lessonId}:${b.id}`, plainNode(b));
          }
        }

        const visualLabPath = path.join(
          DASHBOARD_ROOT,
          "apps",
          "web",
          "src",
          "components",
          "tutorial",
          "blocks",
          "shutui-visual-lab.tsx",
        );
        if (!existsSync(visualLabPath)) {
          bad.push("缺少 shutui-visual-lab.tsx");
        } else {
          const labRaw = readFileSync(visualLabPath, "utf8");
          const seqCaseRe = /id:\s*"([^"]+)"[\s\S]*?nums:\s*\[([^\]]+)\]/gu;
          let caseCount = 0;
          for (const m of labRaw.matchAll(seqCaseRe)) {
            caseCount += 1;
            pushTeachText(
              `shutui-visual-lab:SEQ_CASES:${m[1]}`,
              m[2] ?? "",
            );
          }
          if (caseCount === 0) {
            bad.push("shutui-visual-lab.tsx 未解析到 SEQ_CASES 预设");
          }
        }

        // 3. 交叉比对：0 正课/总表/微练/教具预设泄底
        for (const item of pqChecks) {
          for (const src of teachTokenStreams) {
            const hit = item.isGraphic
              ? item.windows.find((w) =>
                  src.listSpans.some((span) => hasContiguousSubseq(span, w)),
                )
              : item.windows.find((w) => hasContiguousSubseq(src.tokens, w));
            if (hit) {
              bad.push(
                `${item.qid} 在 ${src.label} 泄底 (${hit.join(",")})`,
              );
              break;
            }
          }
        }

        return {
          ok: bad.length === 0,
          detail:
            bad.length === 0
              ? `全部 ${lessons.length} 讲（${allQIds.size} 盲测题）0 例题重叠、0 正课/总表/微练/教具预设泄底且每讲 ≥ 5 题`
              : bad.slice(0, 6).join("；"),
        };
      },
    },
    {
      id: "IR-13",
      name: "全部 7 门行测课（含 panduan 与 shuliang）通过 verifyTutorial 资产/SHA256/占位符全检",
      run: async () => {
        const keys = listXingceCourseKeys();
        const failed: string[] = [];
        for (const key of keys) {
          const def = getTutorialDefinition(key);
          if (!def) {
            failed.push(`${key}: 未注册`);
            continue;
          }
          const dir = tutorialContentDir(def);
          const res = verifyTutorial({ contentDir: dir });
          if (!res.ok) {
            const badChecks = res.checks
              .filter((c) => !c.ok)
              .map((c) => `${c.id}:${c.detail}`)
              .join(" / ");
            failed.push(`${key}: ${badChecks}`);
          }
        }
        return {
          ok: failed.length === 0,
          detail:
            failed.length === 0
              ? `${keys.length}/${keys.length} 门行测课程内容与 SHA256 资产全检通过`
              : failed.slice(0, 3).join("；"),
        };
      },
    },
    {
      id: "IR-14",
      name: "7 门行测课标杆覆盖率基线防回退（脑图 / 步进 / 教具 / 秒判键 / hintTerms / 零题节）",
      run: async () => {
        const manifests = listXingceCourseKeys()
          .map((key) => loadCourseManifestIR(key, DASHBOARD_ROOT))
          .filter((m): m is NonNullable<typeof m> => m !== null);
        // 刻意不注入顶部重复脑图的页面（由顶部 TriggerCard 定调、文末对比表收口）
        const MIND_MAP_EXEMPT_LESSONS = new Set(["zlx-c2-p4"]);
        let lessons = 0;
        let questions = 0;
        let mindMapLessons = 0;
        let missingMindMapLessons = 0;
        let stepDrillLessons = 0;
        let visualLabs = 0;
        let explicitRecKeys = 0;
        let hintTermQuestions = 0;
        let zeroQuestionLessons = 0;

        for (const m of manifests) {
          for (const item of m.lessons) {
            const lesson = loadLessonIR(m.courseKey, item.lessonId, DASHBOARD_ROOT);
            if (!lesson) continue;
            lessons += 1;
            if (lesson.practiceQuestions.length === 0) zeroQuestionLessons += 1;
            if (
              lesson.teachBlocks.some(
                (b) => b.type === "diagram" && b.diagramKind === "mind-map",
              )
            ) {
              mindMapLessons += 1;
            } else if (!MIND_MAP_EXEMPT_LESSONS.has(item.lessonId)) {
              missingMindMapLessons += 1;
            }
            if (
              lesson.teachBlocks.some(
                (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
              )
            ) {
              stepDrillLessons += 1;
            }
            visualLabs += lesson.teachBlocks.filter(
              (b) => b.type === "interactive-drill" && b.drillKind === "visual-lab",
            ).length;
            for (const q of lesson.practiceQuestions) {
              questions += 1;
              if (q.recognitionCategoryKey) explicitRecKeys += 1;
              if (q.hintTerms && Object.keys(q.hintTerms).length > 0) {
                hintTermQuestions += 1;
              }
            }
          }
        }

        // M4 终验门槛：全 7 课 193 讲标杆对齐（防退化硬门禁；资料分析/言语/判断/数量均已开启母题防剧透去重）
        const ok =
          manifests.length === 7 &&
          lessons >= 193 &&
          questions >= 1536 &&
          missingMindMapLessons === 0 &&
          stepDrillLessons === lessons &&
          visualLabs >= 26 &&
          explicitRecKeys === questions &&
          hintTermQuestions >= 1480 &&
          zeroQuestionLessons === 0;

        return {
          ok,
          detail: `7 课 ${lessons} 节 / ${questions} 题 · 脑图 ${mindMapLessons}/${lessons}（豁免 ${MIND_MAP_EXEMPT_LESSONS.size}，漏缺 ${missingMindMapLessons}） · 步进 ${stepDrillLessons}/${lessons} · 教具 ${visualLabs} · 秒判键 ${explicitRecKeys}/${questions} · hintTerms ${hintTermQuestions}/${questions} · 零题节 ${zeroQuestionLessons}`,
        };
      },
    },
  ],
};

export const panduanGroup: CheckGroup = {
  prefix: "PD",
  label: "判断推理（程意＋薛睿＋聂佳）（panduan）",
  checks: [
    {
      id: "PD-01",
      name: "content/panduan 38 讲 / >=450 题结构完整并通过通用校验（0 unknown / 0 missingAssets）",
      run: async () => {
        const def = getTutorialDefinition("panduan");
        if (!def) return { ok: false, detail: "registry 未注册 panduan" };
        const dir = tutorialContentDir(def);
        const verified = verifyTutorial({ contentDir: dir });
        const failed = verified.checks.filter((c) => !c.ok);
        const ok =
          verified.ok &&
          verified.counts.pages === 38 &&
          verified.counts.questions >= 450 &&
          verified.counts.unknownBlocks === 0 &&
          verified.missingAssets === 0;
        return {
          ok,
          detail: ok
            ? `${verified.counts.pages} 讲 / ${verified.counts.questions} 题 / ${verified.counts.images} 张 SVG / unknown=0 / missingAssets=0`
            : failed.map((c) => `${c.id}:${c.detail}`).join("；") ||
              `pages=${verified.counts.pages}, questions=${verified.counts.questions}, missing=${verified.missingAssets}`,
          ...(!ok ? { repro: "npm run tutorial:build:panduan" } : {}),
        };
      },
    },
    {
      id: "PD-02",
      name: "panduan 考点映射覆盖逻辑判断 / 定义判断 / 类比推理 / 组合排列全部路径",
      run: async () => {
        const paths = [...new Set(Object.values(PANDUAN_KEYPOINTS).flat())];
        const ok = paths.length >= 60;
        return {
          ok,
          detail: `panduan 映射路径共 ${paths.length} 条（覆盖逻辑/定义/类比/一拖五）`,
        };
      },
    },
    {
      id: "PD-03",
      name: "panduan IR 产物完整可读，去重后盲测池 >=420 题且全量选项诊断 100%",
      run: async () => {
        const manifest = loadCourseManifestIR("panduan", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 panduan IR" };
        let totalQ = 0;
        let notedOpts = 0;
        let totalOpts = 0;
        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("panduan", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) return { ok: false, detail: `缺少 lesson ${item.lessonId}` };
          for (const q of lesson.practiceQuestions) {
            totalQ += 1;
            for (const opt of q.options) {
              totalOpts += 1;
              if (opt.note !== undefined && richTextToPlain(opt.note).trim().length > 0) {
                notedOpts += 1;
              }
            }
          }
        }
        const ok = manifest.lessons.length === 38 && totalQ >= 420 && notedOpts === totalOpts;
        return {
          ok,
          detail: `38 讲 / ${totalQ} 题 / 选项诊断 ${notedOpts}/${totalOpts}`,
        };
      },
    },
    {
      id: "PD-04",
      name: "keypoint-links 将逻辑判断/定义判断/类比推理/组合排列全部直连 panduan",
      run: async () => {
        const probes: Array<[string, string]> = [
          ["判断推理 > 逻辑判断 > 翻译推理", "panduan-c1-p1"],
          ["判断推理 > 逻辑判断 > 加强题型 > 搭桥", "panduan-c2-p1"],
          ["判断推理 > 逻辑判断 > 翻译推理 > 集合推理", "panduan-c3-p1"],
          ["判断推理 > 定义判断 > 单定义 > 主客体", "panduan-c4-p1"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-全同关系", "panduan-c5-p1"],
          ["判断推理 > 逻辑判断 > 组合排列-材料", "panduan-c6-p1"],
        ];
        const bad: string[] = [];
        for (const [kp, pageId] of probes) {
          const hit = resolveKeypointTutorialLink(kp);
          if (!hit || hit.courseKey !== "panduan" || hit.pageId !== pageId) {
            bad.push(`${kp} -> ${hit ? `${hit.courseKey}/${hit.pageId}` : "null"} (expected panduan/${pageId})`);
          }
        }
        return {
          ok: bad.length === 0,
          detail: bad.length === 0 ? "6/6 核心分支精准直连 panduan 对应篇章" : bad.join("；"),
        };
      },
    },
    {
      id: "PD-05",
      name: "panduan 知识速查与题型识别分类完备",
      run: async () => {
        const sheet = getTutorialCheatsheet("panduan");
        const cats = COURSE_RECOGNITION_CATEGORIES.panduan ?? [];
        const ok = sheet.length === 6 && cats.length === 10;
        return {
          ok,
          detail: `cheatsheet=${sheet.length} 节，recognitionCategories=${cats.length} 类`,
        };
      },
    },
  ],
};

function scanJsonText(
  node: unknown,
  loc: string,
  hits: string[],
  re: RegExp,
): void {
  if (typeof node === "string") {
    const m = node.match(re);
    if (m) hits.push(`${loc}: "${m[0]}"`);
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      scanJsonText(node[i], `${loc}[${i}]`, hits, re);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_TEXT_KEYS.has(k)) continue;
      scanJsonText(v, `${loc}.${k}`, hits, re);
    }
  }
}

export const ketuiGroup: CheckGroup = {
  prefix: "KT",
  label: "判断推理 · 科学推理（广东省考突破）（ketui）",
  checks: [
    {
      id: "KT-01",
      name: "content/ketui 14 讲 / 85 题结构完整并通过通用校验（0 unknown / 0 missingAssets）",
      run: async () => {
        const def = getTutorialDefinition("ketui");
        if (!def) return { ok: false, detail: "registry 未注册 ketui" };
        const dir = tutorialContentDir(def);
        const verified = verifyTutorial({ contentDir: dir });
        const failed = verified.checks.filter((c) => !c.ok);
        const ok =
          verified.ok &&
          verified.counts.pages === 14 &&
          verified.counts.questions === 85 &&
          verified.counts.unknownBlocks === 0 &&
          verified.missingAssets === 0;
        return {
          ok,
          detail: ok
            ? `14 讲 / 85 题 / unknown=0 / missingAssets=0`
            : failed.map((c) => `${c.id}:${c.detail}`).join("；") ||
              `pages=${verified.counts.pages}, questions=${verified.counts.questions}, missing=${verified.missingAssets}`,
          ...(!ok ? { repro: "npm run tutorial:build:ketui" } : {}),
        };
      },
    },
    {
      id: "KT-02",
      name: "KETUI_KEYPOINTS 覆盖 data/fenbi.db 全部 44 条「判断推理 > 科学推理」考点路径",
      run: async () => {
        const paths = [...new Set(Object.values(KETUI_KEYPOINTS).flat())];
        if (paths.length !== 44) {
          return { ok: false, detail: `ketui 映射路径 ${paths.length} 条，期望 44` };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const allCatalog = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path LIKE '判断推理 > 科学推理%'`,
            )
            .all() as Array<{ path: string }>;
          const catalogSet = new Set(allCatalog.map((r) => r.path));
          const missing = [...catalogSet].filter((p) => !paths.includes(p));
          const phantom = paths.filter((p) => !catalogSet.has(p));
          return {
            ok: missing.length === 0 && phantom.length === 0,
            detail:
              missing.length === 0 && phantom.length === 0
                ? `44/44 节点精确覆盖真实 keypoint_catalog`
                : `缺失=${missing.join(",")}; 虚构=${phantom.join(",")}`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "KT-03",
      name: "75 道盲测题（71 真题 + 4 讲义微测）与 14 道母题均 4 选项、诊断极性一致且 50 张 SVG 示意图就绪",
      run: async () => {
        const manifest = loadCourseManifestIR("ketui", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 14) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 14`,
          };
        }
        let practiceTotal = 0;
        let realExamCount = 0;
        let handoutDrillCount = 0;
        let workedExampleCount = 0;
        let opts = 0;
        let noted = 0;
        let weOpts = 0;
        let weNoted = 0;
        let svgQuestions = 0;
        const bad: string[] = [];
        const assetsDir = path.join(DASHBOARD_ROOT, "content", "ketui", "assets");

        const verifySvg = (label: string, src: string) => {
          svgQuestions += 1;
          const name = path.basename(src);
          if (!/^[a-f0-9]{64}\.svg$/u.test(name)) {
            bad.push(`${label}: 非法 SVG 文件名 ${name}`);
          } else if (!existsSync(path.join(assetsDir, name))) {
            bad.push(`${label}: 缺少 SVG 文件 ${name}`);
          }
        };

        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("ketui", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`missing:${item.lessonId}`);
            continue;
          }
          for (const q of lesson.practiceQuestions) {
            practiceTotal += 1;
            if (q.sourceTier === "real-exam") {
              realExamCount += 1;
              if (!q.isRealQuestion) {
                bad.push(`${q.id}: real-exam 的 isRealQuestion 应为 true`);
              }
            } else if (q.sourceTier === "handout-drill") {
              handoutDrillCount += 1;
              if (q.isRealQuestion) {
                bad.push(`${q.id}: handout-drill 的 isRealQuestion 应为 false`);
              }
            } else {
              bad.push(`${q.id}: 意外 sourceTier=${String(q.sourceTier)}`);
            }
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            if (q.stemMedia) {
              verifySvg(q.id, q.stemMedia.src);
            }
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }

          for (const block of lesson.teachBlocks) {
            if (block.type !== "worked-example") continue;
            workedExampleCount += 1;
            const wq = block.question;
            if (wq.options.length !== 4) {
              bad.push(`${block.sourceQuestionId}: 母题选项数 ${wq.options.length}`);
            }
            if (wq.stemMedia) {
              verifySvg(block.sourceQuestionId, wq.stemMedia.src);
            }
            for (const o of wq.options) {
              weOpts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) weNoted += 1;
              const exp = o.key === wq.answer ? "positive" : "negative";
              if (o.noteTone !== exp) {
                bad.push(`${block.sourceQuestionId}.${o.key}: 母题 tone mismatch`);
              }
            }
          }
        }

        const ok =
          bad.length === 0 &&
          practiceTotal === 75 &&
          realExamCount === 71 &&
          handoutDrillCount === 4 &&
          workedExampleCount === 14 &&
          opts === 300 &&
          noted === 300 &&
          weOpts === 56 &&
          weNoted === 56 &&
          svgQuestions === 50;
        return {
          ok,
          detail: ok
            ? `75 盲测题（${realExamCount} 真题 + ${handoutDrillCount} 讲义微测）· ${workedExampleCount} 母题 · ${noted + weNoted}/${opts + weOpts} 选项诊断一致 · ${svgQuestions} 张 SVG 就绪`
            : bad.slice(0, 5).join("；") ||
              `practice=${practiceTotal}(real=${realExamCount},drill=${handoutDrillCount}), we=${workedExampleCount}, opts=${noted}/${opts}, weOpts=${weNoted}/${weOpts}, svg=${svgQuestions}`,
        };
      },
    },
    {
      id: "KT-04",
      name: "keypoint-links 将「判断推理 > 科学推理」核心分支与叶子直连 ketui",
      run: async () => {
        const checks: Array<[string, string]> = [
          ["判断推理 > 科学推理", "ketui-c1-p1"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 运动图像", "ketui-c2-p1"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 受力分析", "ketui-c2-p2"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 浮力", "ketui-c2-p3"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 简单机械", "ketui-c2-p4"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 光现象", "ketui-c3-p1"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 热现象", "ketui-c3-p2"],
          ["判断推理 > 科学推理 > 科学推理-物理 > 家庭电路", "ketui-c3-p3"],
          ["判断推理 > 科学推理 > 科学推理-化学 > 物质的性质", "ketui-c4-p1"],
          ["判断推理 > 科学推理 > 科学推理-化学 > 水和溶液", "ketui-c4-p2"],
          ["判断推理 > 科学推理 > 科学推理-生物 > 光合与呼吸", "ketui-c5-p1"],
          ["判断推理 > 科学推理 > 科学推理-生物 > 生态系统", "ketui-c5-p2"],
          ["判断推理 > 科学推理 > 科学推理-地理 > 地形地貌", "ketui-c6-p1"],
          ["判断推理 > 科学推理 > 科学推理-地理 > 气候与气象", "ketui-c6-p2"],
        ];
        const bad: string[] = [];
        for (const [kp, pageId] of checks) {
          const hit = resolveKeypointTutorialLink(kp);
          if (!hit || hit.courseKey !== "ketui" || hit.pageId !== pageId) {
            bad.push(`${kp} -> ${hit?.courseKey ?? "null"}/${hit?.pageId ?? "null"}`);
          }
        }
        return {
          ok: bad.length === 0,
          detail: bad.length === 0 ? `${checks.length}/${checks.length} 考点精确链接 ketui` : bad.join("；"),
        };
      },
    },
    {
      id: "KT-05",
      name: "ketui 识别训练分类（9 类）与速查手册（4 节）齐全有效",
      run: async () => {
        const cats = COURSE_RECOGNITION_CATEGORIES.ketui ?? [];
        const sections = getTutorialCheatsheet("ketui");
        const nonEmpty = sections.every(
          (s) => s.rows.length > 0 && s.rows.every((r) => r.left.trim() && r.right.trim()),
        );
        return {
          ok: cats.length === 9 && sections.length === 4 && nonEmpty,
          detail: `recognitionCats=${cats.length}, cheatsheetSections=${sections.length}, nonEmpty=${nonEmpty}`,
        };
      },
    },
    {
      id: "KT-06",
      name: "content/ketui/pages/*.json 零占位符、零内部编号泄漏、零草稿口吻",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "ketui", "pages");
        const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        const combinedRe = new RegExp(
          `${PLACEHOLDER_RE.source}|${LEAK_ID_RE.source}|我（AI）`,
          "iu",
        );
        const hits: string[] = [];
        for (const file of files) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as unknown;
          scanJsonText(parsed, file, hits, combinedRe);
        }
        return {
          ok: files.length === 14 && hits.length === 0,
          detail:
            hits.length === 0
              ? `${files.length} 个页面 JSON 0 处违规文案`
              : hits.slice(0, 5).join("；"),
        };
      },
    },
  ],
};

export const shutuiGroup: CheckGroup = {
  prefix: "ST",
  label: "数量关系 · 数字推理（广东省考突破）（shutui）",
  checks: [
    {
      id: "ST-01",
      name: "content/shutui 14 讲 / 82 题结构完整并通过通用校验（0 unknown / 0 missingAssets）",
      run: async () => {
        const def = getTutorialDefinition("shutui");
        if (!def) return { ok: false, detail: "registry 未注册 shutui" };
        const dir = tutorialContentDir(def);
        const verified = verifyTutorial({ contentDir: dir });
        const failed = verified.checks.filter((c) => !c.ok);
        const ok =
          verified.ok &&
          verified.counts.pages === 14 &&
          verified.counts.questions === 82 &&
          verified.counts.unknownBlocks === 0 &&
          verified.missingAssets === 0;
        return {
          ok,
          detail: ok
            ? `14 讲 / 82 题 / unknown=0 / missingAssets=0`
            : failed.map((c) => `${c.id}:${c.detail}`).join("；") ||
              `pages=${verified.counts.pages}, questions=${verified.counts.questions}, missing=${verified.missingAssets}`,
          ...(!ok ? { repro: "npm run tutorial:build:shutui" } : {}),
        };
      },
    },
    {
      id: "ST-02",
      name: "SHUTUI_KEYPOINTS 覆盖 data/fenbi.db 全部 13 条「数量关系 > 数字推理」考点路径",
      run: async () => {
        const paths = [...new Set(Object.values(SHUTUI_KEYPOINTS).flat())];
        if (paths.length !== 13) {
          return { ok: false, detail: `shutui 映射路径 ${paths.length} 条，期望 13` };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const allCatalog = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path LIKE '数量关系 > 数字推理%'`,
            )
            .all() as Array<{ path: string }>;
          const catalogSet = new Set(allCatalog.map((r) => r.path));
          const missing = [...catalogSet].filter((p) => !paths.includes(p));
          const phantom = paths.filter((p) => !catalogSet.has(p));
          return {
            ok: missing.length === 0 && phantom.length === 0,
            detail:
              missing.length === 0 && phantom.length === 0
                ? `13/13 节点精确覆盖真实 keypoint_catalog`
                : `缺失=${missing.join(",")}; 虚构=${phantom.join(",")}`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "ST-03",
      name: "89 盲测题（68 真题 + 21 讲义微测）+ 14 母题保真、全 4 选项诊断极性 100% 一致且含 12 张可读 SVG",
      run: async () => {
        const manifest = loadCourseManifestIR("shutui", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 14) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 14`,
          };
        }
        let practiceTotal = 0;
        let realQuestions = 0;
        let drillQuestions = 0;
        let workedExampleCount = 0;
        let opts = 0;
        let noted = 0;
        let weOpts = 0;
        let weNoted = 0;
        let svgQuestions = 0;
        const bad: string[] = [];
        const assetsDir = path.join(DASHBOARD_ROOT, "content", "shutui", "assets");
        const assetFiles = existsSync(assetsDir)
          ? readdirSync(assetsDir).filter((f) => /^[a-f0-9]{64}\.svg$/u.test(f))
          : [];

        const verifySvg = (label: string, src: string) => {
          svgQuestions += 1;
          const name = path.basename(src);
          if (!/^[a-f0-9]{64}\.svg$/u.test(name)) {
            bad.push(`${label}: 非法 SVG 文件名 ${name}`);
          } else if (!existsSync(path.join(assetsDir, name))) {
            bad.push(`${label}: 缺少 SVG 文件 ${name}`);
          }
        };

        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("shutui", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`missing:${item.lessonId}`);
            continue;
          }
          for (const q of lesson.practiceQuestions) {
            practiceTotal += 1;
            if (q.sourceTier === "handout-drill") {
              drillQuestions += 1;
              if (q.isRealQuestion) bad.push(`${q.id}: handout-drill 的 isRealQuestion 应为 false`);
            } else if (q.sourceTier === "real-exam") {
              realQuestions += 1;
              if (!q.isRealQuestion) bad.push(`${q.id}: 原题 isRealQuestion 应为 true`);
            } else {
              bad.push(`${q.id}: 意外 sourceTier=${String(q.sourceTier)}`);
            }
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            if (q.stemMedia) {
              verifySvg(q.id, q.stemMedia.src);
            }
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }

          for (const block of lesson.teachBlocks) {
            if (block.type !== "worked-example") continue;
            workedExampleCount += 1;
            const wq = block.question;
            if (wq.options.length !== 4) {
              bad.push(`${block.sourceQuestionId}: 母题选项数 ${wq.options.length}`);
            }
            if (wq.stemMedia) {
              verifySvg(block.sourceQuestionId, wq.stemMedia.src);
            }
            for (const o of wq.options) {
              weOpts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) weNoted += 1;
              const exp = o.key === wq.answer ? "positive" : "negative";
              if (o.noteTone !== exp) {
                bad.push(`${block.sourceQuestionId}.${o.key}: 母题 tone mismatch`);
              }
            }
          }
        }

        const ok =
          bad.length === 0 &&
          practiceTotal === 89 &&
          realQuestions === 68 &&
          drillQuestions === 21 &&
          workedExampleCount === 14 &&
          opts === 356 &&
          noted === 356 &&
          weOpts === 56 &&
          weNoted === 56 &&
          svgQuestions === 10 &&
          assetFiles.length === 12;
        return {
          ok,
          detail: ok
            ? `${practiceTotal} 盲测题（${realQuestions} 真题 + ${drillQuestions} 讲义微测）· ${workedExampleCount} 母题 · ${noted + weNoted}/${opts + weOpts} 选项诊断一致 · ${svgQuestions} 题配图 + ${assetFiles.length} 张 SVG 就绪`
            : bad.slice(0, 5).join("；") ||
              `practice=${practiceTotal}(real=${realQuestions},drill=${drillQuestions}), we=${workedExampleCount}, opts=${noted}/${opts}, weOpts=${weNoted}/${weOpts}, svgQ=${svgQuestions}, assets=${assetFiles.length}`,
        };
      },
    },
    {
      id: "ST-04",
      name: "keypoint-links 将「数量关系 > 数字推理」及全部 12 个叶子考点优先直连 shutui",
      run: async () => {
        const checks: Array<[string, string]> = [
          ["数量关系 > 数字推理", "shutui-c1-p1"],
          ["数量关系 > 数字推理 > 基础数列", "shutui-c1-p2"],
          ["数量关系 > 数字推理 > 多级数列", "shutui-c2-p1"],
          ["数量关系 > 数字推理 > 作商数列", "shutui-c2-p2"],
          ["数量关系 > 数字推理 > 作和作积数列", "shutui-c2-p2"],
          ["数量关系 > 数字推理 > 递推数列", "shutui-c2-p3"],
          ["数量关系 > 数字推理 > 幂次数列", "shutui-c2-p4"],
          ["数量关系 > 数字推理 > 多重数列", "shutui-c3-p1"],
          ["数量关系 > 数字推理 > 分数数列", "shutui-c3-p3"],
          ["数量关系 > 数字推理 > 机械划分", "shutui-c3-p5"],
          ["数量关系 > 数字推理 > 图形数阵", "shutui-c4-p1"],
          ["数量关系 > 数字推理 > 因数分解数列", "shutui-c4-p2"],
          ["数量关系 > 数字推理 > 数字推理-其他", "shutui-c4-p2"],
        ];
        const bad: string[] = [];
        for (const [kp, pageId] of checks) {
          const hit = resolveKeypointTutorialLink(kp);
          if (!hit || hit.courseKey !== "shutui" || hit.pageId !== pageId) {
            bad.push(`${kp} -> ${hit?.courseKey ?? "null"}/${hit?.pageId ?? "null"}`);
          }
        }
        return {
          ok: bad.length === 0,
          detail: bad.length === 0 ? `${checks.length}/${checks.length} 考点精确链接 shutui` : bad.join("；"),
        };
      },
    },
    {
      id: "ST-05",
      name: "shutui 识别训练分类（9 类）与速查手册（4 节）齐全有效",
      run: async () => {
        const cats = COURSE_RECOGNITION_CATEGORIES.shutui ?? [];
        const sections = getTutorialCheatsheet("shutui");
        const nonEmpty = sections.every(
          (s) => s.rows.length > 0 && s.rows.every((r) => r.left.trim() && r.right.trim()),
        );
        return {
          ok: cats.length === 9 && sections.length === 4 && nonEmpty,
          detail: `recognitionCats=${cats.length}, cheatsheetSections=${sections.length}, nonEmpty=${nonEmpty}`,
        };
      },
    },
    {
      id: "ST-06",
      name: "content/shutui/pages/*.json 零占位符、零内部编号泄漏、零营销与草稿口吻",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "shutui", "pages");
        const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        const combinedRe = new RegExp(
          `${PLACEHOLDER_RE.source}|${LEAK_ID_RE.source}|我（AI）|南陈北侯|红薯|公众号|微信|线下冲刺班|陈默`,
          "iu",
        );
        const hits: string[] = [];
        for (const file of files) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as unknown;
          scanJsonText(parsed, file, hits, combinedRe);
        }
        return {
          ok: files.length === 14 && hits.length === 0,
          detail:
            hits.length === 0
              ? `${files.length} 个页面 JSON 0 处违规文案`
              : hits.slice(0, 5).join("；"),
        };
      },
    },
  ],
};
