/**
 * 张弓言语十二箭 · 作者稿构建（T10.2 / T10.3；M11.1 迁移到通用构建核心）
 *
 * 用法：
 *   npm run tutorial:build -- --tutorial yanyu --page yanyu-c1-p1
 *   npm run tutorial:build -- --tutorial yanyu --all
 *   npm run tutorial:build -- --tutorial yanyu --all --dry-run
 *
 * 输入：content/yanyu/src/*.json（作者稿，允许 answerVerified / answerSource 字段）
 * 输出：content/yanyu/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 质量门禁在 scripts/lib/tutorial-build.ts；本文件只放 yanyu 的 29 页计划与元信息。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BuildFailedError,
  printedPageSet,
  readSourcePages,
  runTutorialBuild,
} from "./lib/tutorial-build.ts";
import type {
  BuildPlanChapter,
  TutorialBuildConfig,
} from "./lib/tutorial-build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "yanyu");
const MANIFEST_KEY = "yanyu/zhanggong12";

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
      if (value !== "yanyu") throw new Error(`未知教程：${value}`);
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

/** 12 箭 / 29 页计划（任务书 §15.2） */
const PLAN: BuildPlanChapter[] = [
  {
    title: "第 1 箭 · 中心理解（一）",
    pages: [
      { id: "yanyu-c1-p1", title: "言语题型全景与中心理解“3 步走”" },
      { id: "yanyu-c1-p2", title: "找重点：关联词、行文脉络、主题词" },
      { id: "yanyu-c1-p3", title: "同义替换与选项排除" },
    ],
  },
  {
    title: "第 2 箭 · 中心理解（二）",
    pages: [
      { id: "yanyu-c2-p1", title: "首句提示与标题填入" },
      { id: "yanyu-c2-p2", title: "标题填入与例子（解释说明）" },
      { id: "yanyu-c2-p3", title: "中心理解综合练习" },
    ],
  },
  {
    title: "第 3 箭 · 对策类文段",
    pages: [
      { id: "yanyu-c3-p1", title: "三种对策模式" },
      { id: "yanyu-c3-p2", title: "选项择优与反套路" },
    ],
  },
  {
    title: "第 4 箭 · 转折与因果",
    pages: [
      { id: "yanyu-c4-p1", title: "转折之后是重点" },
      { id: "yanyu-c4-p2", title: "因果文段：结论之后是重点" },
    ],
  },
  {
    title: "第 5 箭 · 晦涩与细节",
    pages: [
      { id: "yanyu-c5-p1", title: "晦涩文段的主题词" },
      { id: "yanyu-c5-p2", title: "细节判断题" },
      { id: "yanyu-c5-p3", title: "选项特征与对比择优" },
    ],
  },
  {
    title: "第 6 箭 · 语句填空 / 接语",
    pages: [
      { id: "yanyu-c6-p1", title: "横线位置与话题一致" },
      { id: "yanyu-c6-p2", title: "衔接与接语选择" },
      { id: "yanyu-c6-p3", title: "接语选择练习" },
    ],
  },
  {
    title: "第 7 箭 · 语句排序",
    pages: [
      { id: "yanyu-c7-p1", title: "两大原则与排除法" },
      { id: "yanyu-c7-p2", title: "三步法与首尾句" },
      { id: "yanyu-c7-p3", title: "语句排序综合练习" },
    ],
  },
  {
    title: "第 8 箭 · 逻辑填空基础",
    pages: [
      { id: "yanyu-c8-p1", title: "语境分析与句内呼应" },
      { id: "yanyu-c8-p2", title: "词的辨析" },
    ],
  },
  {
    title: "第 9 箭 · 并列关系",
    pages: [
      { id: "yanyu-c9-p1", title: "近义 / 反义 / 相同句式并列" },
      { id: "yanyu-c9-p2", title: "局部与整体" },
    ],
  },
  {
    title: "第 10 箭 · 中心理解化 / 空与空",
    pages: [
      { id: "yanyu-c10-p1", title: "文段整体理解" },
      { id: "yanyu-c10-p2", title: "主题词与空与空关联" },
    ],
  },
  {
    title: "第 11 箭 · 词语相对性 / 多空",
    pages: [
      { id: "yanyu-c11-p1", title: "词语区别的相对性" },
      { id: "yanyu-c11-p2", title: "多空题入手与相似词" },
    ],
  },
  {
    title: "第 12 箭 · 选项设置 / 总复习",
    pages: [
      { id: "yanyu-c12-p1", title: "干扰项设置与选项共性" },
      { id: "yanyu-c12-p2", title: "选项设置练习与十二箭总结" },
    ],
  },
];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^yanyu-c\d+-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 1,
      tutorialKey: "yanyu",
      title: "张弓言语十二箭",
      subtitle: "言语理解与表达 · 12 讲",
      description: "张弓言语十二箭笔记：结构化讲义 + 原稿批注 + 互动例题。",
      categoryCode: "yanyu",
    },
    sourceLabel: "本地 PDF：张弓言语十二箭（内部资料，仅个人学习）",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "yanyu-c1-p1",
    pageNumbers: printedPageSet(sourcePages),
    idHint: "yanyu-c{章}-p{页}",
    tutorialKey: "yanyu",
    enhancementsDir: path.join(ROOT, "content-enhancements", "yanyu"),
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
