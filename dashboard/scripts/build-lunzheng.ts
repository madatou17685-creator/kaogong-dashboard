/**
 * 论证逻辑（薛睿）· 作者稿构建（M12.1）
 *
 * 用法：
 *   npm run tutorial:build -- --tutorial lunzheng --all
 *   npm run tutorial:build -- --tutorial lunzheng --page lunzheng-c0-p1
 *   npm run tutorial:build -- --tutorial lunzheng --all --dry-run
 *
 * 输入：content/lunzheng/src/*.json（作者稿，允许 answerVerified / answerSource）
 * 输出：content/lunzheng/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 目录一次写全 78 页（导学 + 第 1–10 章）；只有作者稿存在的页 accessible=true，
 * 因此教程卡如实显示「已导入 X / 78」，目录只列已导入页。
 *
 * 本卡（M12.1）不写作者稿、不写 outline/manifest；M12.2a 起作者稿存在时
 * 正常生成 pages/outline/manifest；LUN-19 在 M12.3 起真实校验两种互动块。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BuildFailedError,
  pdfPageSet,
  readSourcePages,
  runTutorialBuild,
} from "./lib/tutorial-build.ts";
import type {
  BuildPlanChapter,
  TutorialBuildConfig,
} from "./lib/tutorial-build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "lunzheng");
const MANIFEST_KEY = "lunzheng/xuerui-argumentation";

interface Args {
  all: boolean;
  page: string | null;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { all: false, page: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--all") args.all = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--page") {
      const value = argv[i + 1];
      if (!value) throw new Error("--page 需要页面 id");
      args.page = value;
      i += 1;
    } else if (arg === "--tutorial") {
      const value = argv[i + 1];
      if (value !== "lunzheng") throw new Error(`未知教程：${value}`);
      i += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!args.all && !args.page) {
    throw new Error("需要 --page <id> 或 --all");
  }
  return args;
}

/** 任务书 §4.7 · 78 页计划；id / 章归属 / 页数不得改动 */
const PLAN: BuildPlanChapter[] = [
  {
    title: "导学 · 逻辑判断考什么",
    pages: [
      { id: "lunzheng-c0-p1", title: "逻辑判断考什么：考点与底层结构" },
      { id: "lunzheng-c0-p2", title: "考点分类与备考方法：三大境界" },
    ],
  },
  {
    title: "第 1 章 · 论证推理解题方法概论",
    pages: [
      { id: "lunzheng-c1-p1", title: "论证推理的解题步骤与底层结构" },
      { id: "lunzheng-c1-p2", title: "三要三不要、备考误区与读题顺序" },
    ],
  },
  {
    title: "第 2 章 · 二句式推理结构",
    pages: [
      { id: "lunzheng-c2-p1", title: "二句式结构总论：补全、联系、异同" },
      { id: "lunzheng-c2-p2", title: "补全逻辑（一）：缺什么补什么" },
      { id: "lunzheng-c2-p3", title: "补全逻辑（二）：选项择优与陷阱" },
      { id: "lunzheng-c2-p4", title: "建立联系（一）：搭桥的方向" },
      { id: "lunzheng-c2-p5", title: "建立联系（二）：必要条件与重复项" },
      { id: "lunzheng-c2-p6", title: "指出不同 / 指出相同：实验与对比" },
      { id: "lunzheng-c2-p7", title: "二句式综合与总结" },
    ],
  },
  {
    title: "第 3 章 · 因果推理",
    pages: [
      { id: "lunzheng-c3-p1", title: "因果推理总论（一）：由因推果" },
      { id: "lunzheng-c3-p2", title: "因果推理总论（二）：由果推因" },
      { id: "lunzheng-c3-p3", title: "题干结构、提问方式与选项模式" },
      { id: "lunzheng-c3-p4", title: "加更高频问题解答" },
      { id: "lunzheng-c3-p5", title: "建立联系（一）：补桥" },
      { id: "lunzheng-c3-p6", title: "建立联系（二）：直接引入他因" },
      { id: "lunzheng-c3-p7", title: "建立联系（三）：多步推理" },
      { id: "lunzheng-c3-p8", title: "建立联系（四）：难题" },
      { id: "lunzheng-c3-p9", title: "建立联系（五）：综合" },
      { id: "lunzheng-c3-p10", title: "建立联系（六）：综合" },
      { id: "lunzheng-c3-p11", title: "建立联系（七）：综合" },
      { id: "lunzheng-c3-p12", title: "直接引入他因总论" },
      { id: "lunzheng-c3-p13", title: "直接说利弊（一）" },
      { id: "lunzheng-c3-p14", title: "两者相比" },
      { id: "lunzheng-c3-p15", title: "利弊相权（一）" },
      { id: "lunzheng-c3-p16", title: "利弊相权（二）" },
      { id: "lunzheng-c3-p17", title: "做了也白做（一）" },
      { id: "lunzheng-c3-p18", title: "做了也白做（二）" },
      { id: "lunzheng-c3-p19", title: "量变不等于质变" },
      { id: "lunzheng-c3-p20", title: "吃的不够多" },
      { id: "lunzheng-c3-p21", title: "直接引入他因（一）" },
      { id: "lunzheng-c3-p22", title: "直接引入他因（二）" },
      { id: "lunzheng-c3-p23", title: "引入其他角度他因（一）" },
      { id: "lunzheng-c3-p24", title: "引入其他角度他因（二）" },
      { id: "lunzheng-c3-p25", title: "前真后假（一）" },
      { id: "lunzheng-c3-p26", title: "前真后假（二）" },
      { id: "lunzheng-c3-p27", title: "前假后真 / 前假后假（一）" },
      { id: "lunzheng-c3-p28", title: "前假后真 / 前假后假（二）" },
      { id: "lunzheng-c3-p29", title: "直接举例子（一）" },
      { id: "lunzheng-c3-p30", title: "直接举例子（二）" },
      { id: "lunzheng-c3-p31", title: "直接举例子（三）" },
      { id: "lunzheng-c3-p32", title: "直接反驳结论" },
      { id: "lunzheng-c3-p33", title: "直接反驳论据（一）" },
      { id: "lunzheng-c3-p34", title: "直接反驳论据（二）" },
    ],
  },
  {
    title: "第 4 章 · 由果推因",
    pages: [
      { id: "lunzheng-c4-p1", title: "由果推因总论" },
      { id: "lunzheng-c4-p2", title: "提问方式与选项模式" },
      { id: "lunzheng-c4-p3", title: "典型题精讲（一）" },
      { id: "lunzheng-c4-p4", title: "典型题精讲（二）" },
      { id: "lunzheng-c4-p5", title: "综合练习" },
    ],
  },
  {
    title: "第 5 章 · 秒杀思路",
    pages: [
      { id: "lunzheng-c5-p1", title: "秒杀思路总论" },
      { id: "lunzheng-c5-p2", title: "通过第三者建立联系" },
      { id: "lunzheng-c5-p3", title: "比较之前起点必须相同（一）" },
      { id: "lunzheng-c5-p4", title: "比较之前起点必须相同（二）" },
      { id: "lunzheng-c5-p5", title: "如果没有会更好 / 更差" },
      { id: "lunzheng-c5-p6", title: "因果倒置（一）" },
      { id: "lunzheng-c5-p7", title: "因果倒置（二）" },
      { id: "lunzheng-c5-p8", title: "幸存者偏差" },
      { id: "lunzheng-c5-p9", title: "秒杀思路综合（一）" },
      { id: "lunzheng-c5-p10", title: "秒杀思路综合（二）" },
    ],
  },
  {
    title: "第 6 章 · 解释题型",
    pages: [
      { id: "lunzheng-c6-p1", title: "解释题型总论" },
      { id: "lunzheng-c6-p2", title: "典型题精讲" },
      { id: "lunzheng-c6-p3", title: "综合练习" },
    ],
  },
  {
    title: "第 7 章 · 选非题型",
    pages: [
      { id: "lunzheng-c7-p1", title: "选非题型总论" },
      { id: "lunzheng-c7-p2", title: "最不能支持（一）" },
      { id: "lunzheng-c7-p3", title: "最不能支持（二）" },
      { id: "lunzheng-c7-p4", title: "最不能削弱" },
      { id: "lunzheng-c7-p5", title: "选非综合" },
    ],
  },
  {
    title: "第 8 章 · 引入前提",
    pages: [
      { id: "lunzheng-c8-p1", title: "引入前提总论" },
      { id: "lunzheng-c8-p2", title: "必要条件与搭桥" },
      { id: "lunzheng-c8-p3", title: "综合练习" },
    ],
  },
  {
    title: "第 9 章 · 结论推出",
    pages: [
      { id: "lunzheng-c9-p1", title: "结论推出总论" },
      { id: "lunzheng-c9-p2", title: "典型题精讲" },
      { id: "lunzheng-c9-p3", title: "综合练习" },
    ],
  },
  {
    title: "第 10 章 · 评价题型",
    pages: [
      { id: "lunzheng-c10-p1", title: "评价题型总论" },
      { id: "lunzheng-c10-p2", title: "评价结构" },
      { id: "lunzheng-c10-p3", title: "两人对话" },
      { id: "lunzheng-c10-p4", title: "评价论证 + 综合" },
    ],
  },
];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^lunzheng-c(?:0|[1-9]|10)-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 2,
      tutorialKey: "lunzheng",
      title: "论证逻辑（薛睿）",
      subtitle: "判断推理 · 论证推理 10 章",
      description:
        "薛睿判断推理 · 论证逻辑：结构化讲义 + 原稿批注 + 互动例题 + 论证结构拆解。",
      categoryCode: "lunzheng",
    },
    sourceLabel: "本地 PDF：薛睿判断推理 － 论证逻辑合集（内部资料，仅个人学习）",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "lunzheng-c0-p1",
    pageNumbers: pdfPageSet(sourcePages),
    idHint: "lunzheng-c{章}-p{页}（章 0–10）",
    tutorialKey: "lunzheng",
    enhancementsDir: path.join(ROOT, "content-enhancements", "lunzheng"),
  };

  try {
    runTutorialBuild(config, args);
  } catch (error) {
    if (error instanceof BuildFailedError) {
      console.error("构建失败，作者稿未通过质量门禁：");
      for (const problem of error.problems) console.error(`  ✗ ${problem}`);
      process.exitCode = 1;
      return;
    }
    console.error(
      `构建失败：${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}

main();
