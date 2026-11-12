/**
 * SLE 组：申论大作文专项（M26）
 *
 * 只读：
 *  - 题库构建产物 content/shenlun/bank/**
 *  - packages/tutorial/src/shenlun-essay-drills.ts
 *  - packages/tutorial/src/shenlun-sentences.ts
 *  - apps/web 路由/组件源码与提纲存储纯函数
 * 不写文件、不读 localStorage、不发网络。
 *
 * SLE-01 6 道江苏 A Q4 全部有提纲训练
 * SLE-02 参考标题 / 分论点逐条锚定袁东版范文
 * SLE-03 3 道跨省例题单独标注「非江苏 A」
 * SLE-04 路由与组件文件齐全
 * SLE-05 句库数量 / 类别 / 主题 / id 唯一
 * SLE-06 提纲存储坏数据回退、五字段 filled 判定
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
  shenlunEssayDrillsByProvince,
  shenlunEssayReferenceSourceLabel,
} from "@kg/tutorial/shenlun-essay-drills";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
  SHENLUN_SENTENCE_THEMES,
} from "@kg/tutorial/shenlun-sentences";
import {
  readShenlunBankManifest,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";
import {
  createEmptyShenlunEssayOutlineStore,
  isShenlunEssayOutlineFilled,
  parseShenlunEssayOutlineStore,
  readShenlunEssayOutline,
  updateShenlunEssayOutline,
} from "../../apps/web/src/lib/shenlun-essay-outline.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function essayQuestionKeys(province: "jiangsu-a" | "zhejiang-a"): string[] {
  const manifest = readShenlunBankManifest();
  if (manifest.data === null) return [];
  return manifest.data.questions
    .filter(
      (question) =>
        question.province === province &&
        question.questionType === "综合写作",
    )
    .map((question) => question.questionKey)
    .sort();
}

export const shenlunEssayGroup: CheckGroup = {
  prefix: "SLE",
  label: "申论大作文专项",
  checks: [
    {
      id: "SLE-01",
      name: "6 道江苏 A Q4 全部有提纲训练",
      run: async (): Promise<CheckResult> => {
        const keys = essayQuestionKeys("jiangsu-a");
        if (keys.length === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 题库未构建（运行 npm run shenlun:bank:build）",
          };
        }
        const problems: string[] = [];
        if (keys.length !== 6) problems.push(`题库 Q4 ${keys.length} 道，期望 6`);
        const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
        const drillKeys = jiangsuDrills.map((drill) => drill.questionKey).sort();
        if (JSON.stringify(drillKeys) !== JSON.stringify(keys)) {
          problems.push(`训练题目与题库不一致：${drillKeys.join(", ")}`);
        }
        if (new Set(jiangsuDrills.map((drill) => drill.year)).size !== 6) {
          problems.push("训练年份不唯一");
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-01" }
          : {
              ok: true,
              detail: `6 道 Q4 · ${jiangsuDrills.length} 条提纲训练`,
            };
      },
    },
    {
      id: "SLE-02",
      name: "参考标题 / 分论点逐条锚定袁东版范文",
      run: async (): Promise<CheckResult> => {
        const manifest = readShenlunBankManifest();
        if (manifest.data === null) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 题库未构建（运行 npm run shenlun:bank:build）",
          };
        }
        const problems: string[] = [];
        for (const drill of shenlunEssayDrillsByProvince("jiangsu-a")) {
          const [paperId, questionId] = drill.questionKey.split("/");
          if (!paperId || !questionId) {
            problems.push(`${drill.drillId} questionKey 非法`);
            continue;
          }
          const result = readShenlunBankQuestion(paperId, questionId);
          if (result.data === null) {
            problems.push(`${drill.questionKey} 读取失败：${result.error}`);
            continue;
          }
          const reference = result.data.question.references.find(
            (item) => item.referenceId === drill.referenceId,
          );
          if (!reference) {
            problems.push(`${drill.year} 缺参考 ${drill.referenceId}`);
            continue;
          }
          const firstLine = reference.answerText
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)[0];
          if (firstLine !== drill.referenceTitle) {
            problems.push(`${drill.year} 参考标题不一致`);
          }
          for (const point of drill.referencePoints) {
            if (!reference.answerText.includes(point.quote)) {
              problems.push(`${drill.year} 锚点未命中：${point.quote}`);
            }
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-02" }
          : { ok: true, detail: "6 篇袁东版范文标题 + 18 条分论点锚点全部命中" };
      },
    },
    {
      id: "SLE-03",
      name: "3 道跨省例题单独标注「非江苏 A」",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        if (SHENLUN_ESSAY_CROSS_EXAMPLES.length !== 3) {
          problems.push(`跨省例题 ${SHENLUN_ESSAY_CROSS_EXAMPLES.length} 道，期望 3`);
        }
        if (new Set(SHENLUN_ESSAY_CROSS_EXAMPLES.map((item) => item.id)).size !== 3) {
          problems.push("跨省例题 id 不唯一");
        }
        for (const example of SHENLUN_ESSAY_CROSS_EXAMPLES) {
          if (!example.sourceNote.includes("非江苏 A")) {
            problems.push(`${example.id} 未标注非江苏 A`);
          }
          if (example.points.length !== 3) {
            problems.push(`${example.id} 分论点 ${example.points.length} 条，期望 3`);
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-03" }
          : { ok: true, detail: "3 道跨省例题 · 均标注非江苏 A" };
      },
    },
    {
      id: "SLE-04",
      name: "大作文 / 句库路由与提纲组件文件齐全",
      run: async (): Promise<CheckResult> => {
        const files = [
          "apps/web/src/app/(dashboard)/shenlun/essay/page.tsx",
          "apps/web/src/components/shenlun/essay-page.tsx",
          "apps/web/src/components/shenlun/essay-drill-card.tsx",
          "apps/web/src/components/shenlun/essay-outline-panel.tsx",
          "apps/web/src/app/(dashboard)/shenlun/sentences/page.tsx",
          "apps/web/src/components/shenlun/sentence-bank-page.tsx",
        ];
        const problems = files
          .filter((file) => readText(file) === null)
          .map((file) => `缺文件 ${file}`);
        const card = readText("apps/web/src/components/tutorial/shenlun-practice-card.tsx");
        if (!card?.includes("EssayOutlinePanel")) {
          problems.push("ShenlunPracticeCard 未接入 EssayOutlinePanel");
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-04" }
          : { ok: true, detail: "2 条路由 + 3 个组件 + 作答页接入齐全" };
      },
    },
    {
      id: "SLE-05",
      name: "句库 ≥50 条 / 类别主题齐全 / id 唯一",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        if (SHENLUN_SENTENCES.length < 50) {
          problems.push(`句库 ${SHENLUN_SENTENCES.length} 条，期望 ≥50`);
        }
        if (new Set(SHENLUN_SENTENCES.map((item) => item.id)).size !== SHENLUN_SENTENCES.length) {
          problems.push("句库 id 重复");
        }
        for (const category of SHENLUN_SENTENCE_CATEGORIES) {
          if (!SHENLUN_SENTENCES.some((item) => item.category === category)) {
            problems.push(`类别 ${category} 没有句子`);
          }
        }
        for (const theme of SHENLUN_SENTENCE_THEMES) {
          if (!SHENLUN_SENTENCES.some((item) => item.themes.includes(theme))) {
            problems.push(`主题 ${theme} 没有句子`);
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-05" }
          : {
              ok: true,
              detail: `${SHENLUN_SENTENCES.length} 条 · ${SHENLUN_SENTENCE_CATEGORIES.length} 类 · ${SHENLUN_SENTENCE_THEMES.length} 主题`,
            };
      },
    },
    {
      id: "SLE-06",
      name: "提纲存储坏数据回退、五字段 filled 判定",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const empty = createEmptyShenlunEssayOutlineStore();
        for (const raw of [null, "", "not json", "[]"]) {
          const parsed = parseShenlunEssayOutlineStore(raw);
          if (JSON.stringify(parsed) !== JSON.stringify(empty)) {
            problems.push(`坏数据未回退：${String(raw)}`);
          }
        }
        let store = updateShenlunEssayOutline(empty, "jiangsu-a-2025/q4", {
          themeType: "单主题多维度",
          title: "标题",
          thesis: "总论点",
          points: ["一", "二", ""],
        });
        if (isShenlunEssayOutlineFilled(readShenlunEssayOutline(store, "jiangsu-a-2025/q4"))) {
          problems.push("三条分论点缺一条仍判 filled");
        }
        store = updateShenlunEssayOutline(store, "jiangsu-a-2025/q4", {
          points: ["一", "二", "三"],
        });
        if (!isShenlunEssayOutlineFilled(readShenlunEssayOutline(store, "jiangsu-a-2025/q4"))) {
          problems.push("五字段齐全未判 filled");
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLE-06" }
          : { ok: true, detail: "坏数据回退 + 五字段 filled 判定通过" };
      },
    },
    {
      id: "SLE-07",
      name: "浙江 5 道 Q3 训练与题库 / 参考答案全命中",
      run: async (): Promise<CheckResult> => sle07(),
    },
  ],
};

const sle07 = (): CheckResult => {
  const problems: string[] = [];
  const manifest = readShenlunBankManifest();
  if (manifest.data === null) {
    return {
      ok: true,
      skipped: true,
      detail: "skip: 题库未构建（运行 npm run shenlun:bank:build）",
    };
  }
  const zhejiangDrills = shenlunEssayDrillsByProvince("zhejiang-a");
  const zhejiangKeys = essayQuestionKeys("zhejiang-a");
  const jiangsuKeys = essayQuestionKeys("jiangsu-a");
  if (zhejiangDrills.length !== 5) {
    problems.push(`浙江训练题 ${zhejiangDrills.length} 道，期望 5`);
  }
  if (
    JSON.stringify(zhejiangDrills.map((drill) => drill.questionKey).sort()) !==
    JSON.stringify(zhejiangKeys)
  ) {
    problems.push("浙江训练题与题库综合写作题不一致");
  }
  if (new Set(zhejiangDrills.map((drill) => drill.drillId)).size !== 5) {
    problems.push("浙江 drillId 不唯一");
  }
  if (new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.drillId)).size !== 11) {
    problems.push("全库 drillId 不唯一");
  }
  if (jiangsuKeys.some((key) => zhejiangKeys.includes(key))) {
    problems.push("两省 questionKey 交叉");
  }

  const sentenceIds = new Set(SHENLUN_SENTENCES.map((item) => item.id));
  for (const drill of zhejiangDrills) {
    if (drill.province !== "zhejiang-a") {
      problems.push(`${drill.drillId} province 不是 zhejiang-a`);
    }
    if (!drill.drillId.startsWith("zj-")) {
      problems.push(`${drill.drillId} 未使用 zj- 前缀`);
    }
    if (!drill.questionKey.startsWith("zhejiang-a-")) {
      problems.push(`${drill.questionKey} 不是浙江题`);
    }
    if (!drill.questionKey.endsWith("/q3")) {
      problems.push(`${drill.questionKey} 不是 Q3`);
    }
    if (shenlunEssayReferenceSourceLabel(drill.province) !== "粉笔参考答案") {
      problems.push(`${drill.drillId} 参考来源标签不是粉笔参考答案`);
    }
    const [paperId, questionId] = drill.questionKey.split("/");
    if (!paperId || !questionId) {
      problems.push(`${drill.drillId} questionKey 非法`);
      continue;
    }
    const result = readShenlunBankQuestion(paperId, questionId);
    if (result.data === null) {
      problems.push(`${drill.questionKey} 读取失败：${result.error}`);
      continue;
    }
    const question = result.data;
    if (drill.chunks.map((chunk) => chunk.text).join("") !== question.question.prompt) {
      problems.push(`${drill.drillId} chunks 拼不回题干`);
    }
    for (const role of ["material", "topic", "task"] as const) {
      if (!drill.chunks.some((chunk) => chunk.role === role)) {
        problems.push(`${drill.drillId} 缺 ${role} 角色`);
      }
    }
    const reference = question.question.references.find(
      (item) => item.referenceId === drill.referenceId,
    );
    if (!reference) {
      problems.push(`${drill.drillId} 缺参考 ${drill.referenceId}`);
      continue;
    }
    const firstLine = reference.answerText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)[0];
    if (firstLine !== drill.referenceTitle) {
      problems.push(`${drill.drillId} 参考标题与参考答案首行不一致`);
    }
    for (const point of drill.referencePoints) {
      if (!reference.answerText.includes(point.quote)) {
        problems.push(`${drill.drillId} 分论点锚点未命中：${point.quote}`);
      }
    }
    for (const anchor of [drill.opening.quote, drill.ending.quote]) {
      if (!reference.answerText.includes(anchor)) {
        problems.push(`${drill.drillId} 开头/结尾锚点未命中：${anchor}`);
      }
    }
    for (const id of drill.phraseIds) {
      if (!sentenceIds.has(id)) {
        problems.push(`${drill.drillId} 引用不存在的句 ${id}`);
      }
    }
    if (question.question.references.length > 1) {
      if (
        question.question.references.every(
          (item) => item.referenceId !== "q3-r1",
        )
      ) {
        problems.push(`${drill.drillId} 删除了第二份参考答案 q3-r1`);
      }
    }
  }

  const zj2025 = zhejiangDrills.find((drill) => drill.year === 2025);
  const zj2026 = zhejiangDrills.find((drill) => drill.year === 2026);
  if (zj2025?.referenceId !== "q3-r2") {
    problems.push("2025 浙江训练未选 q3-r2");
  }
  if (!zj2025?.note.includes("四个维度")) {
    problems.push("2025 浙江训练未说明参考范文四维取舍");
  }
  if (zj2026?.referenceId !== "q3-r1") {
    problems.push("2026 浙江训练未选 q3-r1");
  }

  return problems.length > 0
    ? {
        ok: false,
        detail: problems.slice(0, 10).join("；"),
        repro: "npm run verify -- --only=SLE-07",
      }
    : {
        ok: true,
        detail:
          "5 道浙江 Q3 · chunks/角色/参考标题/分论点/开头结尾/本题句全命中；两省 questionKey 不交叉；2025 四维取舍已注明",
      };
};
