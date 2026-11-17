/**
 * 形式逻辑（薛睿）· 作者稿构建（M11.1）
 *
 * 用法：
 *   npm run tutorial:build -- --tutorial xingshi --all
 *   npm run tutorial:build -- --tutorial xingshi --page xingshi-c2-p1
 *   npm run tutorial:build -- --tutorial xingshi --all --dry-run
 *
 * 输入：content/xingshi/src/*.json（作者稿，允许 answerVerified / answerSource）
 * 输出：content/xingshi/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 目录一次写全 34 页（第 2–8 章）；只有作者稿存在的页 accessible=true，
 * 因此教程卡如实显示「已导入 X / 34」，目录只列已导入页。
 *
 * 与言语的差异：pdf-page.pageNumber = **PDF 顺序页 1–80**（页脚页码按分册重排，不能当唯一键）。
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
const CONTENT_DIR = path.join(ROOT, "content", "xingshi");
const MANIFEST_KEY = "xingshi/xuerui-formallogic";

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
      if (value !== "xingshi") throw new Error(`未知教程：${value}`);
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

/** 第 2–8 章 / 34 页计划；第 1 章原稿未含，不臆造 */
const PLAN: BuildPlanChapter[] = [
  {
    title: "第 2 章 · 代入事实真进行推理",
    pages: [
      { id: "xingshi-c2-p1", title: "条件翻译与推链" },
      { id: "xingshi-c2-p2", title: "顺推与逆否" },
      { id: "xingshi-c2-p3", title: "两个事实真依次代入" },
      { id: "xingshi-c2-p4", title: "问还需要补上什么条件" },
      { id: "xingshi-c2-p5", title: "逻辑不能逆推" },
      { id: "xingshi-c2-p6", title: "逻辑不能逆推 · 综合练习" },
    ],
  },
  {
    title: "第 3 章 · 判断逻辑真假",
    pages: [
      { id: "xingshi-c3-p1", title: "判断逻辑真假：题干与问法" },
      { id: "xingshi-c3-p2", title: "代入验证法" },
      { id: "xingshi-c3-p3", title: "前真后假与选非题" },
      { id: "xingshi-c3-p4", title: "综合练习（一）" },
      { id: "xingshi-c3-p5", title: "综合练习（二）" },
    ],
  },
  {
    title: "第 4 章 · 通过推矛盾找到隐藏的事实真",
    pages: [
      { id: "xingshi-c4-p1", title: "推矛盾的原理" },
      { id: "xingshi-c4-p2", title: "两难推理（殊途同归）" },
      { id: "xingshi-c4-p3", title: "两难推理（入选名额）" },
      { id: "xingshi-c4-p4", title: "综合练习" },
    ],
  },
  {
    title: "第 5 章 · 代入验证找矛盾",
    pages: [
      { id: "xingshi-c5-p1", title: "题干与否定" },
      { id: "xingshi-c5-p2", title: "问可能真（不矛盾）" },
      { id: "xingshi-c5-p3", title: "综合练习" },
    ],
  },
  {
    title: "第 6 章 · 真话假话",
    pages: [
      { id: "xingshi-c6-p1", title: "题干与解题技巧" },
      { id: "xingshi-c6-p2", title: "矛盾关系" },
      { id: "xingshi-c6-p3", title: "同真关系" },
      { id: "xingshi-c6-p4", title: "不能同假" },
      { id: "xingshi-c6-p5", title: "代入验证" },
      { id: "xingshi-c6-p6", title: "名次与职业猜测" },
      { id: "xingshi-c6-p7", title: "AEIO：直言命题六种" },
      { id: "xingshi-c6-p8", title: "AEIO 与真话假话综合" },
    ],
  },
  {
    title: "第 7 章 · 一一对应",
    pages: [
      { id: "xingshi-c7-p1", title: "题干与条件特征" },
      { id: "xingshi-c7-p2", title: "推理型条件" },
      { id: "xingshi-c7-p3", title: "推理型条件 · 综合" },
      { id: "xingshi-c7-p4", title: "直言命题型条件" },
      { id: "xingshi-c7-p5", title: "直言命题型条件 · 综合" },
    ],
  },
  {
    title: "第 8 章 · 文氏图",
    pages: [
      { id: "xingshi-c8-p1", title: "文氏图：题干与解题步骤" },
      { id: "xingshi-c8-p2", title: "集合推理练习（一）" },
      { id: "xingshi-c8-p3", title: "集合推理练习（二）" },
    ],
  },
];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^xingshi-c[2-8]-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 1,
      tutorialKey: "xingshi",
      title: "形式逻辑（薛睿）",
      subtitle: "判断推理 · 第 2–8 章",
      description:
        "薛睿判断推理 · 形式逻辑：结构化讲义 + 手写批注 + 互动例题与原稿对照。",
      categoryCode: "xingshi",
    },
    sourceLabel: "本地 PDF：薛睿判断推理 － 形式逻辑合集版（内部资料，仅个人学习）",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "xingshi-c2-p1",
    pageNumbers: pdfPageSet(sourcePages),
    idHint: "xingshi-c{章}-p{页}（章 2–8）",
    tutorialKey: "xingshi",
    enhancementsDir: path.join(ROOT, "content-enhancements", "xingshi"),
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
    throw error;
  }
}

main();
