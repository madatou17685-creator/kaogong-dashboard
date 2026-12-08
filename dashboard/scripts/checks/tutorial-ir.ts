import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  DASHBOARD_ROOT,
  KETUI_KEYPOINTS,
  LEIBI_KEYPOINTS,
  SHUTUI_KEYPOINTS,
  YITUOWU_KEYPOINTS,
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
      name: "全部 11 门行测课 IR 产物落盘完整可读",
      run: async () => {
        const keys = listXingceCourseKeys();
        if (keys.length !== 11) {
          return {
            ok: false,
            detail: `行测课程数=${keys.length}，期望 11（${keys.join(", ")}）`,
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
              ? `11 门行测课落盘 ${totalLessons} 节 / ${totalQuestions} 题`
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
      name: "清理全部 250 处单源 source-compare 与全部 198 处 step-drill",
      run: async () => {
        const courses = loadAllLessons();
        let removedSc = 0;
        let removedSd = 0;
        for (const { manifest } of courses) {
          if (!manifest) continue;
          removedSc += manifest.totals.removedSourceCompare;
          removedSd += manifest.totals.removedStepDrill;
        }
        const ok = removedSc === 250 && removedSd === 198;
        return {
          ok,
          detail: `removedSourceCompare=${removedSc}（期望 250），removedStepDrill=${removedSd}（期望 198）`,
        };
      },
    },
    {
      id: "IR-05",
      name: "精准移除言语 24 处剧透式 argument-structure，保留论证 12 处独立拆解",
      run: async () => {
        const yanyu = loadCourseManifestIR("yanyu", DASHBOARD_ROOT);
        const lunzheng = loadCourseManifestIR("lunzheng", DASHBOARD_ROOT);
        if (!yanyu || !lunzheng) {
          return { ok: false, detail: "缺少 yanyu 或 lunzheng IR" };
        }
        const yRemoved = yanyu.totals.removedDuplicateArgStructure;
        const lLessons = yanyu.lessons.length;
        const lzLessons = lunzheng.lessons
          .map((l) => loadLessonIR("lunzheng", l.lessonId, DASHBOARD_ROOT))
          .filter((l): l is NonNullable<typeof l> => l !== null);
        const lzKept = lzLessons
          .flatMap((l) => l.teachBlocks)
          .filter(
            (b) => b.type === "interactive-drill" && b.drillKind === "argument-structure",
          ).length;

        const ok = yRemoved === 24 && lunzheng.totals.removedDuplicateArgStructure === 0 && lzKept === 12;
        return {
          ok,
          detail: `yanyu 删重合=${yRemoved}（${lLessons} 节），lunzheng 保留独立拆解=${lzKept}`,
        };
      },
    },
    {
      id: "IR-06",
      name: "资料分析 calc-input 去重 62 题，保留 19 道独立估算题并入统一题池",
      run: async () => {
        const zlx = loadCourseManifestIR("ziliaofenxi", DASHBOARD_ROOT);
        if (!zlx) return { ok: false, detail: "缺少 ziliaofenxi IR" };
        const ok =
          zlx.totals.removedDuplicateCalcInput === 62 &&
          zlx.totals.convertedCalcInput === 19;
        return {
          ok,
          detail: `去重=${zlx.totals.removedDuplicateCalcInput}，新数转入题池=${zlx.totals.convertedCalcInput}`,
        };
      },
    },
    {
      id: "IR-07",
      name: "原稿 pdf-page 全量抽离至 lesson.sourcePages[]",
      run: async () => {
        const counts = {
          yanyu: loadCourseManifestIR("yanyu", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
          xingshi: loadCourseManifestIR("xingshi", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
          lunzheng: loadCourseManifestIR("lunzheng", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
          shuliang: loadCourseManifestIR("shuliang", DASHBOARD_ROOT)?.totals.sourcePages ?? -1,
        };
        const ok =
          counts.yanyu === 70 &&
          counts.xingshi === 80 &&
          counts.lunzheng === 200 &&
          counts.shuliang === 219;
        return {
          ok,
          detail: `sourcePages: yanyu=${counts.yanyu}, xingshi=${counts.xingshi}, lunzheng=${counts.lunzheng}, shuliang=${counts.shuliang}`,
        };
      },
    },
    {
      id: "IR-08",
      name: "图形推理恢复 644/644 选项逐项诊断，且 noteTone 与答案极性 100% 一致",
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
          notedOpts === 644 &&
          totalOpts === 644 &&
          mismatch.length === 0;
        return {
          ok,
          detail:
            mismatch.length === 0
              ? `恢复选项诊断 ${notedOpts}/${totalOpts}，极性 100% 一致（含 q10/q12 纠偏）`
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
      name: "形式与论证全部 5 选项 / 管综 GMAT 题标记 sourceTier='gmat-ext'",
      run: async () => {
        const xingshi = loadCourseManifestIR("xingshi", DASHBOARD_ROOT);
        const lunzheng = loadCourseManifestIR("lunzheng", DASHBOARD_ROOT);
        if (!xingshi || !lunzheng) {
          return { ok: false, detail: "缺少 xingshi 或 lunzheng IR" };
        }
        const ok =
          xingshi.totals.gmatExtQuestions === 24 &&
          xingshi.totals.fiveOptionQuestions === 24 &&
          lunzheng.totals.gmatExtQuestions === 55 &&
          lunzheng.totals.fiveOptionQuestions === 52;
        return {
          ok,
          detail: `xingshi gmatExt=${xingshi.totals.gmatExtQuestions}(5选${xingshi.totals.fiveOptionQuestions}), lunzheng gmatExt=${lunzheng.totals.gmatExtQuestions}(5选${lunzheng.totals.fiveOptionQuestions})`,
        };
      },
    },
    {
      id: "IR-11",
      name: "全部行测课有题课节 100% 覆盖 worked-example 母题精讲（327/327 讲）",
      run: async () => {
        const courses = loadAllLessons();
        const bad: string[] = [];
        let totalWorked = 0;
        let dingyiCovered = 0;
        let ytwCh4Covered = 0;
        let leibiCovered = 0;
        let ketuiCovered = 0;
        let shutuiCovered = 0;
        const synthCounts: Record<string, { covered: number; expected: number }> = {
          shuliang: { covered: 0, expected: 0 },
          xingshi: { covered: 0, expected: 0 },
          ziliaofenxi: { covered: 0, expected: 0 },
          lunzheng: { covered: 0, expected: 0 },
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
            if (key === "dingyi" && worked.length > 0) dingyiCovered += 1;
            if (key === "leibi" && worked.length > 0) leibiCovered += 1;
            if (key === "ketui" && worked.length > 0) ketuiCovered += 1;
            if (key === "shutui" && worked.length > 0) shutuiCovered += 1;
            if (
              key === "yituowu" &&
              lesson.lessonId.startsWith("yituowu-c4-") &&
              worked.length > 0
            ) {
              ytwCh4Covered += 1;
            }
            const bucket = synthCounts[key];
            if (bucket && lesson.practiceQuestions.length > 0 && !lesson.examTag) {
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
          dingyiCovered +
          ytwCh4Covered +
          leibiCovered +
          ketuiCovered +
          shutuiCovered +
          Object.values(synthCounts).reduce((acc, s) => acc + s.covered, 0);
        const ok =
          bad.length === 0 &&
          dingyiCovered === 6 &&
          ytwCh4Covered === 4 &&
          leibiCovered === 10 &&
          ketuiCovered === 14 &&
          shutuiCovered === 14 &&
          allSynthCovered &&
          totalCovered === 327;
        return {
          ok,
          detail:
            bad.length === 0
              ? `327/327 有题课节已覆盖 worked-example（共 ${totalWorked} 个母题精讲块）`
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
        const c19p3 = loadLessonIR("ziliaofenxi", "ziliaofenxi-c19-p3", DASHBOARD_ROOT);
        if (!c19p3?.triggerCard) {
          return { ok: false, detail: "缺少 ziliaofenxi-c19-p3 triggerCard" };
        }
        const joined = [
          c19p3.triggerCard.summary,
          ...c19p3.triggerCard.signals,
        ].join(" ");
        const hasValidFraction =
          joined.includes("1/2") && joined.includes("1/10");
        const hasBroken = /如1、12、110|12、110、13、14/.test(joined);
        return {
          ok: hasValidFraction && !hasBroken,
          detail:
            hasValidFraction && !hasBroken
              ? "c19-p3 识别卡分数格式正确（含 1/2、1/10）"
              : `异常文本：${joined.slice(0, 120)}`,
        };
      },
    },
    {
      id: "IR-13",
      name: "全部 11 门行测课（含 shuliang）通过 verifyTutorial 资产/SHA256/占位符全检",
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
  ],
};

export const dingyiGroup: CheckGroup = {
  prefix: "DY",
  label: "判断推理 · 定义判断突破微课（dingyi）",
  checks: [
    {
      id: "DY-01",
      name: "content/dingyi 6 讲结构完整并通过通用校验",
      run: async () => {
        const def = getTutorialDefinition("dingyi");
        if (!def) return { ok: false, detail: "registry 未注册 dingyi" };
        const dir = tutorialContentDir(def);
        const result = verifyTutorial({ contentDir: dir });
        return {
          ok: result.ok && result.counts.pages === 6 && result.counts.questions === 26,
          detail: result.ok
            ? `${result.counts.pages} 讲 / ${result.counts.questions} 题，通用校验全过`
            : result.checks.filter((c) => !c.ok).map((c) => c.detail).join("；"),
          ...(!result.ok ? { repro: "npm run tutorial:build:dingyi" } : {}),
        };
      },
    },
    {
      id: "DY-02",
      name: "覆盖粉笔江苏 A「定义判断」全部 9 个叶子考点与 3 父节点（真实入库校验）",
      run: async () => {
        const def = getTutorialDefinition("dingyi");
        if (!def) return { ok: false, detail: "registry 未注册 dingyi" };
        const paths = [...new Set(Object.values(def.keypoints).flat())];
        if (paths.length !== 12) {
          return { ok: false, detail: `dingyi 映射路径 ${paths.length} 条，期望 12` };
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
              `SELECT path FROM keypoint_catalog WHERE path LIKE '判断推理 > 定义判断%'`,
            )
            .all() as Array<{ path: string }>;
          const catalogSet = new Set(allCatalog.map((r) => r.path));
          const missing = [...catalogSet].filter((p) => !paths.includes(p));
          const phantom = paths.filter((p) => !catalogSet.has(p));
          return {
            ok: missing.length === 0 && phantom.length === 0,
            detail:
              missing.length === 0 && phantom.length === 0
                ? `12/12 节点精确覆盖真实 keypoint_catalog（含 9 个叶子）`
                : `缺失=${missing.join(",")}; 虚构=${phantom.join(",")}`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "DY-03",
      name: "26 题全部诚实标为讲义精编、4 选项、104/104 逐项诊断与极性一致",
      run: async () => {
        const manifest = loadCourseManifestIR("dingyi", DASHBOARD_ROOT);
        if (!manifest) return { ok: false, detail: "缺少 dingyi IR" };
        let opts = 0;
        let noted = 0;
        const bad: string[] = [];
        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("dingyi", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) continue;
          for (const q of lesson.practiceQuestions) {
            if (q.isRealQuestion) bad.push(`${q.id}: isRealQuestion 应为 false`);
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }
        }
        return {
          ok: bad.length === 0 && opts === 104 && noted === 104,
          detail:
            bad.length === 0
              ? `26 题 · ${noted}/${opts} 选项诊断一致`
              : bad.slice(0, 5).join("；"),
        };
      },
    },
    {
      id: "DY-04",
      name: "keypoint-links 将「判断推理 > 定义判断」全部 9 叶子直连 dingyi",
      run: async () => {
        const leafChecks: Array<[string, string]> = [
          ["判断推理 > 定义判断 > 单定义 > 主客体", "dingyi-c1-p1"],
          ["判断推理 > 定义判断 > 单定义 > 大前提", "dingyi-c1-p1"],
          ["判断推理 > 定义判断 > 单定义 > 方式目的", "dingyi-c2-p1"],
          ["判断推理 > 定义判断 > 单定义 > 原因结果", "dingyi-c2-p1"],
          ["判断推理 > 定义判断 > 单定义 > 单定义-其他句式", "dingyi-c3-p1"],
          ["判断推理 > 定义判断 > 单定义 > 拆词", "dingyi-c4-p1"],
          ["判断推理 > 定义判断 > 单定义 > 故事类", "dingyi-c4-p1"],
          ["判断推理 > 定义判断 > 多定义 > 常规问法", "dingyi-c5-p1"],
          ["判断推理 > 定义判断 > 多定义 > 特殊问法", "dingyi-c6-p1"],
        ];
        const bad: string[] = [];
        for (const [kp, pageId] of leafChecks) {
          const hit = resolveKeypointTutorialLink(kp);
          if (!hit || hit.courseKey !== "dingyi" || hit.pageId !== pageId) {
            bad.push(`${kp} -> ${hit?.pageId ?? "null"}`);
          }
        }
        return {
          ok: bad.length === 0,
          detail: bad.length === 0 ? "9/9 定义判断叶子精确链接" : bad.join("；"),
        };
      },
    },
    {
      id: "DY-05",
      name: "定义判断速查表（3 节）齐全有效",
      run: async () => {
        const sections = getTutorialCheatsheet("dingyi");
        const nonEmpty = sections.every(
          (s) => s.rows.length > 0 && s.rows.every((r) => r.left.trim() && r.right.trim()),
        );
        return {
          ok: sections.length === 3 && nonEmpty,
          detail: `sections=${sections.length}, nonEmpty=${nonEmpty}`,
        };
      },
    },
  ],
};

function scanJsonText(
  node: unknown,
  pathLabel: string,
  hits: string[],
  regex: RegExp,
): void {
  if (typeof node === "string") {
    const m = node.match(regex);
    if (m) hits.push(`${pathLabel}: "${m[0]}"`);
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      scanJsonText(node[i], `${pathLabel}[${i}]`, hits, regex);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_TEXT_KEYS.has(k)) continue;
      scanJsonText(v, `${pathLabel}.${k}`, hits, regex);
    }
  }
}

export const yituowuGroup: CheckGroup = {
  prefix: "YTW",
  label: "判断推理 · 一拖五（薛睿）（yituowu）",
  checks: [
    {
      id: "YTW-01",
      name: "content/yituowu 26 讲结构完整并通过通用校验",
      run: async () => {
        const def = getTutorialDefinition("yituowu");
        if (!def) return { ok: false, detail: "yituowu 未注册到 TUTORIAL_REGISTRY" };
        const dir = tutorialContentDir(def);
        const verified = verifyTutorial({ contentDir: dir });
        const failed = verified.checks.filter((c) => !c.ok);
        return {
          ok: verified.ok && verified.counts.pages === 26 && verified.counts.unknownBlocks === 0,
          detail: verified.ok
            ? `26 页 / ${verified.counts.questions} 题 / ${verified.counts.stemTables} stemTables / unknown=0`
            : failed.map((c) => `${c.id}:${c.detail}`).join("；"),
        };
      },
    },
    {
      id: "YTW-02",
      name: "yituowu IR 共 26 节、>=210 题，100% 选项诊断与解析 >=80 字且 >=12 道数独表格题",
      run: async () => {
        const manifest = loadCourseManifestIR("yituowu", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 26) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 26`,
          };
        }
        let totalQuestions = 0;
        let stemTables = 0;
        const bad: string[] = [];
        for (const meta of manifest.lessons) {
          const ir = loadLessonIR("yituowu", meta.lessonId, DASHBOARD_ROOT);
          if (!ir) {
            bad.push(`missing:${meta.lessonId}`);
            continue;
          }
          for (const q of ir.practiceQuestions) {
            totalQuestions += 1;
            if (q.stemTable) stemTables += 1;
            if (q.options.length !== 4 && q.options.length !== 5) {
              bad.push(`${meta.lessonId}/${q.id}:opts=${q.options.length}`);
            }
            const analysisText = q.analysis.map((p) => richTextToPlain(p)).join("\n").trim();
            if (analysisText.length < 80) {
              bad.push(`${meta.lessonId}/${q.id}:analysis=${analysisText.length}`);
            }
            for (const opt of q.options) {
              const noteText = opt.note !== undefined ? richTextToPlain(opt.note) : "";
              if (noteText.trim().length === 0) {
                bad.push(`${meta.lessonId}/${q.id}:${opt.key}无诊断`);
              }
            }
          }
        }
        return {
          ok: bad.length === 0 && totalQuestions >= 210 && stemTables >= 12,
          detail:
            bad.length === 0
              ? `26 节 / ${totalQuestions} 题 / ${stemTables} 道数独 stemTable / 诊断与解析全合规`
              : bad.slice(0, 5).join("；"),
        };
      },
    },
    {
      id: "YTW-03",
      name: "YITUOWU_KEYPOINTS 映射路径 100% 存在于 data/fenbi.db 考点树",
      run: async () => {
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const allPaths = new Set<string>();
          for (const paths of Object.values(YITUOWU_KEYPOINTS)) {
            for (const p of paths) allPaths.add(p);
          }
          const rows = opened.db
            .prepare("SELECT path FROM keypoint_catalog WHERE path LIKE '判断推理 > 逻辑判断 > 组合排列%'")
            .all() as Array<{ path: string }>;
          const dbPaths = new Set(rows.map((r) => r.path));
          const missing = [...allPaths].filter((p) => !dbPaths.has(p));
          const linkHit = resolveKeypointTutorialLink("判断推理 > 逻辑判断 > 组合排列-材料");
          const ok = missing.length === 0 && allPaths.size === 9 && linkHit?.courseKey === "yituowu";
          return {
            ok,
            detail: ok
              ? `全部 ${allPaths.size} 条真实「组合排列*」路径 100% 命中且链接归属 yituowu`
              : `missing=${missing.join(",")}; mapped=${allPaths.size}; link=${linkHit?.courseKey ?? "null"}`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "YTW-04",
      name: "yituowu 识别训练分类（8 类）与速查手册（4 节）齐全有效",
      run: async () => {
        const cats = COURSE_RECOGNITION_CATEGORIES.yituowu ?? [];
        const sections = getTutorialCheatsheet("yituowu");
        const nonEmpty = sections.every(
          (s) => s.rows.length > 0 && s.rows.every((r) => r.left.trim() && r.right.trim()),
        );
        return {
          ok: cats.length === 8 && sections.length === 4 && nonEmpty,
          detail: `recognitionCats=${cats.length}, cheatsheetSections=${sections.length}, nonEmpty=${nonEmpty}`,
        };
      },
    },
    {
      id: "YTW-05",
      name: "content/yituowu/pages/*.json 零占位符、零泄漏题号、零草稿口吻",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "yituowu", "pages");
        const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        const combinedRe = new RegExp(
          `${PLACEHOLDER_RE.source}|${LEAK_ID_RE.source}|Wait|等等|等一下|？不行|？不对|重排：|试试 `,
          "iu",
        );
        const hits: string[] = [];
        for (const file of files) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as unknown;
          scanJsonText(parsed, file, hits, combinedRe);
        }
        return {
          ok: files.length === 26 && hits.length === 0,
          detail:
            hits.length === 0
              ? `${files.length} 个页面 JSON 0 处违规文案`
              : hits.slice(0, 5).join("；"),
        };
      },
    },
    {
      id: "YTW-06",
      name: "yituowu 共享材料题组完整、IR 不拆组且 12 道数独全部结构化 sudokuSpec",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "yituowu", "pages");
        const pageFiles = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        let loneStemCount = 0;
        let sudokuSpecCount = 0;
        const rawSets = new Map<string, { count: number; total: number }>();

        for (const file of pageFiles) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as {
            blocks?: Array<{
              type?: string;
              stem?: unknown;
              materialGroup?: { id: string; totalInGroup: number };
              sudokuSpec?: { size: number; cells: string[][] };
            }>;
          };
          for (const block of parsed.blocks ?? []) {
            if (block.type !== "example-reveal") continue;
            const stemText = typeof block.stem === "string" ? block.stem : "";
            if (stemText.includes("共同题干同上")) loneStemCount += 1;
            if (block.sudokuSpec && block.sudokuSpec.cells.length === block.sudokuSpec.size) {
              sudokuSpecCount += 1;
            }
            if (block.materialGroup) {
              const key = block.materialGroup.id;
              const prev = rawSets.get(key);
              if (!prev) {
                rawSets.set(key, {
                  count: 1,
                  total: block.materialGroup.totalInGroup,
                });
              } else {
                prev.count += 1;
              }
            }
          }
        }

        const setCountMismatch = [...rawSets.entries()].filter(
          ([, info]) => info.count !== info.total,
        );

        const manifest = loadCourseManifestIR("yituowu", DASHBOARD_ROOT);
        const lessons = (manifest?.lessons ?? [])
          .map((item) => loadLessonIR("yituowu", item.lessonId, DASHBOARD_ROOT))
          .filter((l): l is NonNullable<typeof l> => l !== null);
        const splitMaterialSets: string[] = [];
        for (const lesson of lessons) {
          const qToSet = new Map<string, string>();
          for (const q of lesson.practiceQuestions) {
            if (q.materialGroup) qToSet.set(q.id, q.materialGroup.id);
          }
          const setToGroups = new Map<string, Set<string>>();
          for (const g of lesson.practiceGroups) {
            for (const qid of g.questionIds) {
              const sid = qToSet.get(qid);
              if (!sid) continue;
              const s = setToGroups.get(sid) ?? new Set<string>();
              s.add(g.id);
              setToGroups.set(sid, s);
            }
          }
          for (const [sid, gids] of setToGroups.entries()) {
            if (gids.size > 1) splitMaterialSets.push(`${lesson.lessonId}:${sid}`);
          }
        }

        const ok =
          loneStemCount === 0 &&
          rawSets.size >= 40 &&
          setCountMismatch.length === 0 &&
          splitMaterialSets.length === 0 &&
          sudokuSpecCount === 12;

        return {
          ok,
          detail: `loneStem=${loneStemCount}, sets=${rawSets.size}, mismatch=${setCountMismatch.length}, irSplits=${splitMaterialSets.length}, sudokuSpecs=${sudokuSpecCount}`,
        };
      },
    },
    {
      id: "YTW-07",
      name: "content/yituowu/pages/*.json 零来源方法剧透且零自问草稿残留",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "yituowu", "pages");
        const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        const sourceSpoilerRe =
          /(?:·\s*(?:代入排除|队列|分组|混合|优先|套路|全管|跨度|绑定|对称|双层|分类|组空间|伴随|票数|直接|秒杀|二选一|至多至少|矛盾))|队列练习|分组练习|队列\+分组练习/u;
        const draftLeakRe =
          /\?\s*(?:不|换|等下|对)|？\s*(?:不|换|等下|对|需核|或每次)|（纠错核验）|温馨提示：个别手写|原题本打印|题本第\s*\d+\s*问原印刷|已丙/u;

        const hits: string[] = [];
        for (const file of files) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as {
            blocks?: Array<{ id?: string; type?: string; source?: string }>;
          };
          for (const b of parsed.blocks ?? []) {
            if (b.type === "example-reveal" && b.source && sourceSpoilerRe.test(b.source)) {
              hits.push(`${file}#${b.id} source剧透: ${b.source}`);
            }
          }
          scanJsonText(parsed, file, hits, draftLeakRe);
        }

        return {
          ok: files.length === 26 && hits.length === 0,
          detail:
            hits.length === 0
              ? `${files.length} 页 0 处来源剧透 / 0 处草稿自问残留`
              : hits.slice(0, 5).join("；"),
        };
      },
    },
    {
      id: "YTW-08",
      name: "yituowu 26 讲教研升维齐全（全覆盖 triggerCard / 脑图 / 清单 / 下一步闭环）",
      run: async () => {
        const manifest = loadCourseManifestIR("yituowu", DASHBOARD_ROOT);
        const lessons = (manifest?.lessons ?? [])
          .map((item) => loadLessonIR("yituowu", item.lessonId, DASHBOARD_ROOT))
          .filter((l): l is NonNullable<typeof l> => l !== null);

        let mindMaps = 0;
        let checklists = 0;
        let ctas = 0;
        const weak: string[] = [];

        for (const lesson of lessons) {
          if (lesson.teachBlocks.length < 4) {
            weak.push(`${lesson.lessonId}:teach=${lesson.teachBlocks.length}`);
          }
          const sigs = lesson.triggerCard?.signals?.length ?? 0;
          const reds = lesson.triggerCard?.redLines?.length ?? 0;
          if (sigs < 2 || reds < 1) {
            weak.push(`${lesson.lessonId}:trigger(${sigs}/${reds})`);
          }
          for (const b of lesson.teachBlocks) {
            if (b.type === "diagram" && b.diagramKind === "mind-map") mindMaps += 1;
            if (b.type === "callout" && b.tone === "checklist") checklists += 1;
            if (b.type === "interactive-drill" && b.drillKind === "cta-panel") ctas += 1;
          }
        }

        const ok =
          lessons.length === 26 &&
          weak.length === 0 &&
          mindMaps >= 16 &&
          checklists === 26 &&
          ctas >= 26;

        return {
          ok,
          detail: ok
            ? `26/26 节触发卡与教学密度达标（mindMaps=${mindMaps}, checklists=${checklists}, ctas=${ctas}）`
            : `weak=[${weak.join(",")}], mindMaps=${mindMaps}, checklists=${checklists}, ctas=${ctas}`,
        };
      },
    },
  ],
};

export const leibiGroup: CheckGroup = {
  prefix: "LB",
  label: "判断推理 · 类比推理（超格＋聂佳）（leibi）",
  checks: [
    {
      id: "LB-01",
      name: "content/leibi 11 讲 / 83 题结构完整并通过通用校验（0 unknown / 0 missingAssets）",
      run: async () => {
        const def = getTutorialDefinition("leibi");
        if (!def) return { ok: false, detail: "registry 未注册 leibi" };
        const dir = tutorialContentDir(def);
        const verified = verifyTutorial({ contentDir: dir });
        const failed = verified.checks.filter((c) => !c.ok);
        const ok =
          verified.ok &&
          verified.counts.pages === 11 &&
          verified.counts.questions === 83 &&
          verified.counts.unknownBlocks === 0 &&
          verified.missingAssets === 0;
        return {
          ok,
          detail: ok
            ? `11 讲 / 83 题 / unknown=0 / missingAssets=0`
            : failed.map((c) => `${c.id}:${c.detail}`).join("；") ||
              `pages=${verified.counts.pages}, questions=${verified.counts.questions}, missing=${verified.missingAssets}`,
          ...(!ok ? { repro: "npm run tutorial:build:leibi" } : {}),
        };
      },
    },
    {
      id: "LB-02",
      name: "LEIBI_KEYPOINTS 覆盖 data/fenbi.db 全部 14 条「判断推理 > 类比推理」考点路径",
      run: async () => {
        const paths = [...new Set(Object.values(LEIBI_KEYPOINTS).flat())];
        if (paths.length !== 14) {
          return { ok: false, detail: `leibi 映射路径 ${paths.length} 条，期望 14` };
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
              `SELECT path FROM keypoint_catalog WHERE path LIKE '判断推理 > 类比推理%'`,
            )
            .all() as Array<{ path: string }>;
          const catalogSet = new Set(allCatalog.map((r) => r.path));
          const missing = [...catalogSet].filter((p) => !paths.includes(p));
          const phantom = paths.filter((p) => !catalogSet.has(p));
          return {
            ok: missing.length === 0 && phantom.length === 0,
            detail:
              missing.length === 0 && phantom.length === 0
                ? `14/14 节点精确覆盖真实 keypoint_catalog`
                : `缺失=${missing.join(",")}; 虚构=${phantom.join(",")}`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "LB-03",
      name: "83 道题 100% 标为真题、4 选项、332/332 选项诊断极性一致且含 3 张可读 SVG 文氏图",
      run: async () => {
        const manifest = loadCourseManifestIR("leibi", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 11) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 11`,
          };
        }
        let opts = 0;
        let noted = 0;
        let svgQuestions = 0;
        const bad: string[] = [];
        const assetsDir = path.join(DASHBOARD_ROOT, "content", "leibi", "assets");

        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("leibi", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`missing:${item.lessonId}`);
            continue;
          }
          for (const q of lesson.practiceQuestions) {
            if (!q.isRealQuestion) bad.push(`${q.id}: isRealQuestion 应为 true`);
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            if (q.stemMedia) {
              svgQuestions += 1;
              const name = path.basename(q.stemMedia.src);
              if (!/^[a-f0-9]{64}\.svg$/u.test(name)) {
                bad.push(`${q.id}: 非法 SVG 文件名 ${name}`);
              } else if (!existsSync(path.join(assetsDir, name))) {
                bad.push(`${q.id}: 缺少 SVG 文件 ${name}`);
              }
            }
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }
        }

        const ok =
          bad.length === 0 &&
          opts === 332 &&
          noted === 332 &&
          svgQuestions === 3;
        return {
          ok,
          detail: ok
            ? `83 题 · ${noted}/${opts} 选项诊断一致 · ${svgQuestions} 张文氏图 SVG 就绪`
            : bad.slice(0, 5).join("；") || `opts=${opts}, noted=${noted}, svg=${svgQuestions}`,
        };
      },
    },
    {
      id: "LB-04",
      name: "keypoint-links 将「判断推理 > 类比推理」核心分支与叶子直连 leibi",
      run: async () => {
        const checks: Array<[string, string]> = [
          ["判断推理 > 类比推理", "leibi-c1-p1"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-全同关系", "leibi-c2-p1"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-并列关系", "leibi-c2-p1"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-包容关系", "leibi-c2-p2"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-交叉关系", "leibi-c2-p2"],
          ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系", "leibi-c3-p1"],
          ["判断推理 > 类比推理 > 拆分思维", "leibi-c4-p2"],
          ["判断推理 > 类比推理 > 语义关系 > 语义关系-近义关系", "leibi-c5-p1"],
          ["判断推理 > 类比推理 > 语义关系 > 语义关系-反义关系", "leibi-c5-p1"],
          ["判断推理 > 类比推理 > 语法关系", "leibi-c5-p2"],
          ["判断推理 > 类比推理 > 语义关系 > 语义关系-比喻象征义", "leibi-c5-p3"],
          ["判断推理 > 类比推理 > 语义关系 > 语义-其他", "leibi-c5-p3"],
        ];
        const bad: string[] = [];
        for (const [kp, pageId] of checks) {
          const hit = resolveKeypointTutorialLink(kp);
          if (!hit || hit.courseKey !== "leibi" || hit.pageId !== pageId) {
            bad.push(`${kp} -> ${hit?.courseKey ?? "null"}/${hit?.pageId ?? "null"}`);
          }
        }
        return {
          ok: bad.length === 0,
          detail: bad.length === 0 ? `${checks.length}/${checks.length} 考点精确链接 leibi` : bad.join("；"),
        };
      },
    },
    {
      id: "LB-05",
      name: "leibi 识别训练分类（10 类）与速查手册（4 节）齐全有效",
      run: async () => {
        const cats = COURSE_RECOGNITION_CATEGORIES.leibi ?? [];
        const sections = getTutorialCheatsheet("leibi");
        const nonEmpty = sections.every(
          (s) => s.rows.length > 0 && s.rows.every((r) => r.left.trim() && r.right.trim()),
        );
        return {
          ok: cats.length === 10 && sections.length === 4 && nonEmpty,
          detail: `recognitionCats=${cats.length}, cheatsheetSections=${sections.length}, nonEmpty=${nonEmpty}`,
        };
      },
    },
    {
      id: "LB-06",
      name: "content/leibi/pages/*.json 零占位符、零内部编号泄漏、零草稿口吻",
      run: async () => {
        const pagesDir = path.join(DASHBOARD_ROOT, "content", "leibi", "pages");
        const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort();
        const combinedRe = new RegExp(
          `${PLACEHOLDER_RE.source}|${LEAK_ID_RE.source}|我（AI）|非两册笔记原文`,
          "iu",
        );
        const hits: string[] = [];
        for (const file of files) {
          const parsed = JSON.parse(readFileSync(path.join(pagesDir, file), "utf8")) as unknown;
          scanJsonText(parsed, file, hits, combinedRe);
        }
        return {
          ok: files.length === 11 && hits.length === 0,
          detail:
            hits.length === 0
              ? `${files.length} 个页面 JSON 0 处违规文案`
              : hits.slice(0, 5).join("；"),
        };
      },
    },
  ],
};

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
      name: "85 道题 100% 标为真题、4 选项、340/340 选项诊断极性一致且含 50 张可读 SVG 示意图",
      run: async () => {
        const manifest = loadCourseManifestIR("ketui", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 14) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 14`,
          };
        }
        let opts = 0;
        let noted = 0;
        let svgQuestions = 0;
        const bad: string[] = [];
        const assetsDir = path.join(DASHBOARD_ROOT, "content", "ketui", "assets");

        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("ketui", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`missing:${item.lessonId}`);
            continue;
          }
          for (const q of lesson.practiceQuestions) {
            if (!q.isRealQuestion) bad.push(`${q.id}: isRealQuestion 应为 true`);
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            if (q.stemMedia) {
              svgQuestions += 1;
              const name = path.basename(q.stemMedia.src);
              if (!/^[a-f0-9]{64}\.svg$/u.test(name)) {
                bad.push(`${q.id}: 非法 SVG 文件名 ${name}`);
              } else if (!existsSync(path.join(assetsDir, name))) {
                bad.push(`${q.id}: 缺少 SVG 文件 ${name}`);
              }
            }
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }
        }

        const ok =
          bad.length === 0 &&
          opts === 340 &&
          noted === 340 &&
          svgQuestions === 50;
        return {
          ok,
          detail: ok
            ? `85 题 · ${noted}/${opts} 选项诊断一致 · ${svgQuestions} 张示意图 SVG 就绪`
            : bad.slice(0, 5).join("；") || `opts=${opts}, noted=${noted}, svg=${svgQuestions}`,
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
      name: "82 道题 100% 标为真题、4 选项、328/328 选项诊断极性一致且含 12 张可读 SVG 示意图",
      run: async () => {
        const manifest = loadCourseManifestIR("shutui", DASHBOARD_ROOT);
        if (!manifest || manifest.lessons.length !== 14) {
          return {
            ok: false,
            detail: `lessons=${manifest?.lessons.length ?? 0}，期望 14`,
          };
        }
        let opts = 0;
        let noted = 0;
        let svgQuestions = 0;
        const bad: string[] = [];
        const assetsDir = path.join(DASHBOARD_ROOT, "content", "shutui", "assets");
        const assetFiles = existsSync(assetsDir)
          ? readdirSync(assetsDir).filter((f) => /^[a-f0-9]{64}\.svg$/u.test(f))
          : [];

        for (const item of manifest.lessons) {
          const lesson = loadLessonIR("shutui", item.lessonId, DASHBOARD_ROOT);
          if (!lesson) {
            bad.push(`missing:${item.lessonId}`);
            continue;
          }
          for (const q of lesson.practiceQuestions) {
            if (!q.isRealQuestion) bad.push(`${q.id}: isRealQuestion 应为 true`);
            if (q.options.length !== 4) bad.push(`${q.id}: 选项数 ${q.options.length}`);
            if (q.stemMedia) {
              svgQuestions += 1;
              const name = path.basename(q.stemMedia.src);
              if (!/^[a-f0-9]{64}\.svg$/u.test(name)) {
                bad.push(`${q.id}: 非法 SVG 文件名 ${name}`);
              } else if (!existsSync(path.join(assetsDir, name))) {
                bad.push(`${q.id}: 缺少 SVG 文件 ${name}`);
              }
            }
            for (const o of q.options) {
              opts += 1;
              const txt = o.note !== undefined ? richTextToPlain(o.note) : "";
              if (txt.length > 0) noted += 1;
              const exp = o.key === q.answer ? "positive" : "negative";
              if (o.noteTone !== exp) bad.push(`${q.id}.${o.key}: tone mismatch`);
            }
          }
        }

        const ok =
          bad.length === 0 &&
          opts === 328 &&
          noted === 328 &&
          svgQuestions === 10 &&
          assetFiles.length === 12;
        return {
          ok,
          detail: ok
            ? `82 题 · ${noted}/${opts} 选项诊断一致 · ${svgQuestions} 题配图 + ${assetFiles.length} 张 SVG 就绪`
            : bad.slice(0, 5).join("；") ||
              `opts=${opts}, noted=${noted}, svgQ=${svgQuestions}, assets=${assetFiles.length}`,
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
