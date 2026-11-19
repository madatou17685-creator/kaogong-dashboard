/**
 * SET 组：申论大作文方法训练（M29）
 *
 * 只读：
 *  - packages/tutorial/src/shenlun-essay-drills.ts
 *  - packages/tutorial/src/shenlun-templates.ts
 *  - packages/tutorial/src/shenlun-sentences.ts
 *  - apps/web/src/lib/shenlun-essay-compare.ts
 *  - apps/web/src/lib/shenlun-essay-train.ts
 *  - apps/web 新路由 / 组件源码
 * 不写文件、不读 localStorage、不发网络。
 *
 * SET-01 6 道题 chunks/角色/骨架/本题句完整
 * SET-02 三步答案与模板映射可判定
 * SET-03 本地文字比对：精确/复述/空作答/阈值
 * SET-04 训练存储：坏数据、只升不降、错题最近一次、10 次上限
 * SET-05 路由与组件文件齐全，未触碰正式作答存储
 * SET-06 入口互链：Hub / 大作文 / 模板工坊
 * SET-07 训练页不请求网络、不泄露完整范文
 * SET-08 统计只覆盖 6 道江苏 A，不混入跨省例题
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
  SHENLUN_ESSAY_ROLE_KEYS,
  shenlunEssayDrillsByProvince,
  SHENLUN_ESSAY_SKELETON_OPTIONS,
  SHENLUN_ESSAY_THEME_TYPES,
  checkShenlunEssayStep1,
  checkShenlunEssayStep2,
  checkShenlunEssayStep3,
  shenlunEssayModelRows,
  shenlunEssaySkeletonIndex,
  shenlunEssayThemeIndex,
} from "@kg/tutorial/shenlun-essay-drills";
import { SHENLUN_SENTENCES } from "@kg/tutorial/shenlun-sentences";
import { shenlunTemplateIdForThemeType } from "@kg/tutorial/shenlun-templates";
import { readShenlunBankQuestion } from "@kg/tutorial/shenlun-bank-io";
import {
  compareShenlunEssayAnswer,
  suggestionForShenlunEssayCoverage,
} from "../../apps/web/src/lib/shenlun-essay-compare.ts";
import {
  SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS,
  buildShenlunEssayTrainStats,
  createEmptyShenlunEssayTrainStore,
  evaluateShenlunEssayTrainAttempt,
  parseShenlunEssayTrainStore,
  readShenlunEssayTrainEntry,
  recordShenlunEssayTrainStep,
  submitShenlunEssayTrainAttempt,
} from "../../apps/web/src/lib/shenlun-essay-train.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

function pass(detail: string): CheckResult {
  return { ok: true, detail };
}

const TRAIN_FILES = [
  "apps/web/src/app/(dashboard)/shenlun/essay/train/page.tsx",
  "apps/web/src/components/shenlun/essay-train-page.tsx",
  "apps/web/src/components/shenlun/essay-train-drill-panel.tsx",
  "apps/web/src/components/shenlun/essay-train-phrase-panel.tsx",
  "apps/web/src/components/shenlun/essay-train-template-panel.tsx",
  "apps/web/src/components/shenlun/essay-train-write-panel.tsx",
  "apps/web/src/components/shenlun/essay-train-question-picker.tsx",
  "apps/web/src/components/shenlun/essay-train-stats.tsx",
  "apps/web/src/components/shenlun/use-shenlun-essay-train.ts",
  "apps/web/src/lib/shenlun-essay-compare.ts",
  "apps/web/src/lib/shenlun-essay-train.ts",
  "apps/web/src/lib/shenlun-essay-view-server.ts",
] as const;

export const shenlunEssayTrainGroup: CheckGroup = {
  prefix: "SET",
  label: "申论大作文方法训练",
  checks: [
    {
      id: "SET-01",
      name: "6 道题 chunks/角色/骨架/本题句完整",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const sentenceIds = new Set(SHENLUN_SENTENCES.map((item) => item.id));
        const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
        if (jiangsuDrills.length !== 6) {
          problems.push(`江苏训练题 ${jiangsuDrills.length} 道，期望 6`);
        }
        for (const drill of jiangsuDrills) {
          const [paperId, questionId] = drill.questionKey.split("/");
          if (!paperId || !questionId) {
            problems.push(`${drill.questionKey} 不是合法 questionKey`);
            continue;
          }
          const result = readShenlunBankQuestion(paperId, questionId);
          if (!result.data) {
            problems.push(`${drill.questionKey} 题库读取失败`);
            continue;
          }
          const prompt = result.data.question.prompt;
          if (drill.chunks.map((chunk) => chunk.text).join("") !== prompt) {
            problems.push(`${drill.year} chunks 拼不回题干`);
          }
          if (!drill.chunks.some((chunk) => chunk.role === "material")) {
            problems.push(`${drill.year} 缺材料范围`);
          }
          if (!drill.chunks.some((chunk) => chunk.role === "topic")) {
            problems.push(`${drill.year} 缺主题词`);
          }
          if (!drill.chunks.some((chunk) => chunk.role === "task")) {
            problems.push(`${drill.year} 缺写作任务`);
          }
          for (const chunk of drill.chunks) {
            if (
              chunk.role !== null &&
              !(SHENLUN_ESSAY_ROLE_KEYS as readonly string[]).includes(chunk.role)
            ) {
              problems.push(`${drill.year} 非法角色 ${String(chunk.role)}`);
            }
          }
          const reference = result.data.question.references.find(
            (item) => item.referenceId === drill.referenceId,
          );
          if (!reference) {
            problems.push(`${drill.questionKey} 缺参考 ${drill.referenceId}`);
          } else {
            if (!reference.answerText.includes(drill.opening.quote)) {
              problems.push(`${drill.year} 开头锚点未命中`);
            }
            if (!reference.answerText.includes(drill.ending.quote)) {
              problems.push(`${drill.year} 结尾锚点未命中`);
            }
          }
          if (drill.phraseIds.length < 4) {
            problems.push(`${drill.year} 本题句不足 4 条`);
          }
          for (const id of drill.phraseIds) {
            if (!sentenceIds.has(id)) {
              problems.push(`${drill.year} 引用不存在的句 ${id}`);
            }
          }
          const rows = shenlunEssayModelRows(drill);
          if (rows.length !== 6 || rows.some((row) => !row.text.trim())) {
            problems.push(`${drill.year} 6 段骨架不完整`);
          }
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-01")
          : pass("6 道题 · chunks/角色/锚点/本题句/6 段骨架齐全");
      },
    },
    {
      id: "SET-02",
      name: "三步答案与模板映射可判定",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        for (const drill of SHENLUN_ESSAY_DRILLS) {
          const themeIndex = shenlunEssayThemeIndex(drill.themeType);
          if (themeIndex < 0) {
            problems.push(`${drill.year} 主题类型不在选项里`);
          } else if (!checkShenlunEssayStep1(drill, themeIndex)) {
            problems.push(`${drill.year} 正确主题类型判错`);
          }
          const skeletonIndex = shenlunEssaySkeletonIndex(drill.themeType);
          if (
            skeletonIndex < 0 ||
            skeletonIndex >= SHENLUN_ESSAY_SKELETON_OPTIONS.length
          ) {
            problems.push(`${drill.year} 骨架下标越界`);
          } else if (!checkShenlunEssayStep3(drill, skeletonIndex)) {
            problems.push(`${drill.year} 正确骨架判错`);
          }
          if (!shenlunTemplateIdForThemeType(drill.themeType)) {
            problems.push(`${drill.year} 没有对应模板`);
          }
          const referenceRoles: Record<string, number[]> = {};
          for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
            referenceRoles[key] = drill.chunks.reduce<number[]>(
              (indices, chunk, index) => {
                if (chunk.role === key) indices.push(index);
                return indices;
              },
              [],
            );
          }
          if (!checkShenlunEssayStep2(drill, referenceRoles).correct) {
            problems.push(`${drill.year} 参考答案圈选判错`);
          }
        }
        const genre2022 = SHENLUN_ESSAY_DRILLS.find(
          (drill) => drill.province === "jiangsu-a" && drill.year === 2022,
        )?.genre;
        if (genre2022 !== "策论文") {
          problems.push(`2022 应推荐策论文，实际 ${String(genre2022)}`);
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-02")
          : pass("主题类型 / 圈选 / 骨架 / 模板映射 / 2022 策论文通过");
      },
    },
    {
      id: "SET-03",
      name: "本地文字比对：精确/复述/空作答/阈值",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const model = [
          { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
        ];
        const exact = compareShenlunEssayAnswer({
          answer: "以资源活化固本，让文化创新“有根可依”。",
          model,
        });
        if (exact.coverage !== 1 || exact.suggestion !== "correct") {
          problems.push("精确照抄未判 100% / 已掌握");
        }
        const paraphrase = compareShenlunEssayAnswer({
          answer: "以资源活化固本，让文化创新有根可依",
          model,
        });
        if (paraphrase.coverage !== 1) {
          problems.push("去标点复述未判 100%");
        }
        const empty = compareShenlunEssayAnswer({ answer: "   ", model });
        if (empty.coverage !== 0 || empty.suggestion !== "wrong") {
          problems.push("空作答未判 0 / 需复习");
        }
        if (suggestionForShenlunEssayCoverage(0.34) !== "wrong") {
          problems.push("0.34 应判需复习");
        }
        if (suggestionForShenlunEssayCoverage(0.35) !== "partial") {
          problems.push("0.35 应判部分掌握");
        }
        if (suggestionForShenlunEssayCoverage(0.8) !== "correct") {
          problems.push("0.8 应判已掌握");
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-03")
          : pass("精确/复述/空作答/0.35/0.8 边界通过");
      },
    },
    {
      id: "SET-04",
      name: "训练存储：坏数据、只升不降、错题最近一次、10 次上限",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const drill = SHENLUN_ESSAY_DRILLS.find(
          (item) => item.province === "jiangsu-a" && item.year === 2025,
        );
        if (!drill) {
          return fail("缺少 2025 训练题", "npm run verify -- --only=SET-04");
        }
        const key = drill.questionKey;
        const empty = createEmptyShenlunEssayTrainStore();
        for (const raw of [null, "", "not json", "[]", '{"schemaVersion":9}']) {
          if (
            JSON.stringify(parseShenlunEssayTrainStore(raw)) !==
            JSON.stringify(empty)
          ) {
            problems.push(`坏数据未回退：${String(raw)}`);
          }
        }
        const correctTheme = shenlunEssayThemeIndex(drill.themeType);
        let store = recordShenlunEssayTrainStep(
          empty,
          key,
          "step1",
          { choice: (correctTheme + 1) % 5 },
          false,
          1,
        );
        store = recordShenlunEssayTrainStep(
          store,
          key,
          "step1",
          { choice: correctTheme },
          true,
          2,
        );
        let entry = readShenlunEssayTrainEntry(store, key);
        if (entry?.step1?.passed !== true) {
          problems.push("先错后对未保留 passed");
        }
        store = recordShenlunEssayTrainStep(
          store,
          key,
          "step1",
          { choice: (correctTheme + 1) % 5 },
          false,
          3,
        );
        entry = readShenlunEssayTrainEntry(store, key);
        if (entry?.step1?.passed !== true) {
          problems.push("再错一次把 passed 降级");
        }
        const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
        const stats = buildShenlunEssayTrainStats(store, jiangsuDrills);
        if (stats.wrongCount !== 1) {
          problems.push("最近一次答错未进错题");
        }
        for (let index = 0; index < SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS + 2; index += 1) {
          store = submitShenlunEssayTrainAttempt(store, key, `第 ${index} 次`, {
            id: `a-${index}`,
            now: 10 + index,
          }).store;
        }
        entry = readShenlunEssayTrainEntry(store, key);
        if (entry?.attempts.length !== SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS) {
          problems.push(`提交上限 ${SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS} 未生效`);
        }
        store = evaluateShenlunEssayTrainAttempt(store, key, "wrong", {
          attemptId: "a-11",
        });
        if (
          buildShenlunEssayTrainStats(store, jiangsuDrills).redoCount !== 1
        ) {
          problems.push("自评需复习未进待重写");
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-04")
          : pass("坏数据 / 只升不降 / 错题最近一次 / 10 次上限 / 待重写通过");
      },
    },
    {
      id: "SET-05",
      name: "路由与组件文件齐全，未触碰正式作答存储",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        for (const file of TRAIN_FILES) {
          if (readText(file) === null) problems.push(`缺文件 ${file}`);
        }
        const route = readText(TRAIN_FILES[0]);
        if (!route?.includes("EssayTrainPage")) {
          problems.push("训练路由未渲染 EssayTrainPage");
        }
        const shell = readText(TRAIN_FILES[1]);
        for (const tab of ["drill", "template", "write"]) {
          if (!shell?.includes(`id: "${tab}"`)) {
            problems.push(`tab ${tab} 未注册`);
          }
        }
        if (!shell?.includes("data-shenlun-essay-train-phrases")) {
          problems.push("句库抽屉未注册");
        }
        const drillPanel = readText(TRAIN_FILES[2]);
        if (!drillPanel?.includes("checkShenlunEssayStep2")) {
          problems.push("拆题面板未接圈选判分");
        }
        const templatePanel = readText(TRAIN_FILES[4]);
        for (const token of [
          "analyzeShenlunTemplateDraft",
          "shenlunTemplateDraftToOutline",
          "useShenlunEssayOutline",
        ]) {
          if (!templatePanel?.includes(token)) {
            problems.push(`填模板未接 ${token}`);
          }
        }
        const writePanel = readText(TRAIN_FILES[5]);
        for (const token of [
          "compareShenlunEssayAnswer",
          "data-shenlun-essay-train-text",
          "isShenlunEssayOutlineFilled",
        ]) {
          if (!writePanel?.includes(token)) {
            problems.push(`上手写未接 ${token}`);
          }
        }
        for (const file of TRAIN_FILES) {
          const text = readText(file) ?? "";
          if (text.includes('setItem("kg:shenlun:v1"')) {
            problems.push(`${file} 直接写 kg:shenlun:v1`);
          }
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-05")
          : pass(`${TRAIN_FILES.length} 个文件齐全 · 3 步 + 句库抽屉 · 不写正式作答存储`);
      },
    },
    {
      id: "SET-06",
      name: "入口互链：Hub / 大作文 / 模板工坊",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const hub = readText("apps/web/src/components/shenlun/hub-page.tsx");
        if (!hub?.includes('buildProvinceHref("/shenlun/essay/train", province)')) {
          problems.push("Hub 缺按省方法训练入口");
        }
        const essayPage = readText(
          "apps/web/src/components/shenlun/essay-page.tsx",
        );
        if (
          !essayPage?.includes("ShenlunEssayTabs") ||
          !essayPage?.includes('active="outline"')
        ) {
          problems.push("大作文专项缺共享工具标签（method train 入口）");
        }
        const essayTabs = readText(
          "apps/web/src/components/shenlun/essay-tabs.tsx",
        );
        if (
          !essayTabs?.includes('path: "/shenlun/essay/train"') ||
          !essayTabs?.includes("buildProvinceHref(tab.path, province")
        ) {
          problems.push("共享工具标签缺按省方法训练入口");
        }
        const essayCard = readText(
          "apps/web/src/components/shenlun/essay-drill-card.tsx",
        );
        if (
          !essayCard?.includes('buildProvinceHref("/shenlun/essay/train", drill.province') ||
          !essayCard?.includes("question: question.questionKey")
        ) {
          problems.push("真题卡缺按省带题号的方法训练入口");
        }
        const template = readText(
          "apps/web/src/components/shenlun/template-workspace.tsx",
        );
        if (
          !template?.includes("ShenlunEssayTabs") ||
          !template?.includes('active="template"')
        ) {
          problems.push("模板工坊缺共享工具标签（method train 入口）");
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-06")
          : pass("Hub / 大作文 / 真题卡 / 模板工坊 4 个入口齐全");
      },
    },
    {
      id: "SET-07",
      name: "训练页不请求网络、不泄露完整范文",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        for (const file of TRAIN_FILES) {
          const text = readText(file) ?? "";
          if (text.includes("fetch(")) {
            problems.push(`${file} 含 fetch(`);
          }
        }
        const viewServer = readText(
          "apps/web/src/lib/shenlun-essay-view-server.ts",
        );
        if (viewServer?.includes("answerText")) {
          problems.push("训练视图带上了 answerText");
        }
        const route = readText(TRAIN_FILES[0]);
        if (!route?.includes("loadShenlunEssayTrainQuestionViews")) {
          problems.push("训练路由未走只读视图");
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-07")
          : pass("0 fetch · 视图不含 answerText · 只读投影");
      },
    },
    {
      id: "SET-08",
      name: "统计只覆盖 6 道江苏 A，不混入跨省例题",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
        if (jiangsuDrills.length !== 6) {
          problems.push(`江苏训练题 ${jiangsuDrills.length} 道`);
        }
        if (SHENLUN_ESSAY_CROSS_EXAMPLES.length !== 3) {
          problems.push(`跨省例题 ${SHENLUN_ESSAY_CROSS_EXAMPLES.length} 道`);
        }
        const shell = readText(TRAIN_FILES[1]);
        if (!shell?.includes("buildShenlunEssayTrainStats(train.store, drills)")) {
          problems.push("统计未只传 drills");
        }
        if (shell?.includes("CROSS_EXAMPLES")) {
          problems.push("训练页混入跨省例题");
        }
        const stats = buildShenlunEssayTrainStats(
          createEmptyShenlunEssayTrainStore(),
          jiangsuDrills,
        );
        if (stats.total !== 6) {
          problems.push(`统计 total=${stats.total}，期望 6`);
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-08")
          : pass("6 道江苏 A · 跨省例题只读 · 统计口径分离");
      },
    },
    {
      id: "SET-09",
      name: "江苏 6 / 浙江 5 统计与存储隔离",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
        const zhejiangDrills = shenlunEssayDrillsByProvince("zhejiang-a");
        if (jiangsuDrills.length !== 6) {
          problems.push(`江苏训练题 ${jiangsuDrills.length} 道，期望 6`);
        }
        if (zhejiangDrills.length !== 5) {
          problems.push(`浙江训练题 ${zhejiangDrills.length} 道，期望 5`);
        }
        if (
          zhejiangDrills.some((drill) =>
            SHENLUN_ESSAY_CROSS_EXAMPLES.some(
              (example) => example.id === drill.drillId,
            ),
          )
        ) {
          problems.push("跨省例题进入浙江训练");
        }
        if (new Set([...jiangsuDrills, ...zhejiangDrills].map((d) => d.questionKey)).size !== 11) {
          problems.push("两省训练 questionKey 不唯一");
        }

        const zhejiangDrill = zhejiangDrills.find(
          (drill) => drill.questionKey === "zhejiang-a-2026/q3",
        );
        if (!zhejiangDrill) {
          problems.push("缺少 zhejiang-a-2026/q3 训练");
        } else {
          let store = createEmptyShenlunEssayTrainStore();
          const correctTheme = shenlunEssayThemeIndex(zhejiangDrill.themeType);
          store = recordShenlunEssayTrainStep(
            store,
            zhejiangDrill.questionKey,
            "step1",
            { choice: correctTheme },
            true,
            10,
          );
          const zjStats = buildShenlunEssayTrainStats(store, zhejiangDrills);
          const jsStats = buildShenlunEssayTrainStats(store, jiangsuDrills);
          if (zjStats.total !== 5 || zjStats.done !== 0) {
            problems.push(`浙江 step1 后 total/done=${zjStats.total}/${zjStats.done}`);
          }
          if (jsStats.total !== 6 || jsStats.done !== 0) {
            problems.push(`江苏被浙江记录污染：total/done=${jsStats.total}/${jsStats.done}`);
          }
          if (
            readShenlunEssayTrainEntry(store, "jiangsu-a-2025/q4") !== null ||
            readShenlunEssayTrainEntry(store, "zhejiang-a-2025/q3") !== null
          ) {
            problems.push("浙江 2026 记录串到同年其他题");
          }
        }
        if (SHENLUN_ESSAY_CROSS_EXAMPLES.length !== 3) {
          problems.push("跨省例题应为 3 道只读");
        }
        return problems.length > 0
          ? fail(problems.join("；"), "npm run verify -- --only=SET-09")
          : pass("江苏 6 / 浙江 5 · 训练记录按 questionKey 隔离 · 跨省例题不进入统计");
      },
    },
  ],
};
