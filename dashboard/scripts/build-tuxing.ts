/**
 * 图形推理（刘义恒）· 作者稿构建（M14.1）
 *
 * 用法：
 *   npm run tutorial:build:tuxing -- --page tuxing-c1-p3
 *   npm run tutorial:build:tuxing -- --all
 *   npm run tutorial:build:tuxing -- --all --dry-run
 *
 * 输入：content/tuxing/src/*.json（作者稿，允许 answerVerified / answerSource / answerNote）
 * 输出：content/tuxing/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 目录一次写全 36 页（任务书 §4）；只有作者稿存在的页 accessible=true，
 * 教程卡如实显示「已导入 X / 36」。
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
const CONTENT_DIR = path.join(ROOT, "content", "tuxing");
const MANIFEST_KEY = "tuxing/liuyiheng-tuxing";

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
      if (value !== "tuxing") throw new Error(`未知教程：${value}`);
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

/** 任务书 §3 · 36 页计划；id / 章归属 / 页数不得改动 */
const PLAN: BuildPlanChapter[] = [
  {
    title: "第一讲 · 位置规律与相邻比较",
    pages: [
      { id: "tuxing-c1-p0", title: "导学：河南卷复盘与学习规划" },
      { id: "tuxing-c1-p1", title: "1.1 题型入口：五类出题形式" },
      { id: "tuxing-c1-p2", title: "1.2 · 3+3 与位置定位：相同图案、个数与重合" },
      { id: "tuxing-c1-p3", title: "1.3 平移基础：方向、步数、标记与九宫格" },
      { id: "tuxing-c1-p4", title: "1.4 · 16 宫格内外分开：点运动与内部规律" },
      { id: "tuxing-c1-p5", title: "1.5 · 25 宫格、蜂窝与隐藏外框：大区域和特殊线条" },
      { id: "tuxing-c1-p6", title: "1.6 旋转翻转：基础概念、箭头法与时针法" },
      { id: "tuxing-c1-p7", title: "1.7 相邻比较：不动定位、移动与颜色互换" },
    ],
  },
  {
    title: "第二讲 · 样式规律与标记",
    pages: [
      { id: "tuxing-c2-p1", title: "2.1 位置规律补充与样式起点" },
      { id: "tuxing-c2-p2", title: "2.2 加减同异基础：位置对应" },
      { id: "tuxing-c2-p3", title: "2.3 加减拔高：横纵、旋转与相同区域" },
      { id: "tuxing-c2-p4", title: "2.4 黑白运算：轮廓、区域与创新题型" },
      { id: "tuxing-c2-p5", title: "2.5 标记：点线角面与多个标记" },
    ],
  },
  {
    title: "第三讲 · 属性规律",
    pages: [
      { id: "tuxing-c3-p1", title: "3.1 无相同图案：属性优先与上一讲答疑" },
      { id: "tuxing-c3-p2", title: "3.2 对称性：识别、细化与多个规则图形" },
      { id: "tuxing-c3-p3", title: "3.3 曲直性与开闭性：1/2、2/3 与生活化图形" },
    ],
  },
  {
    title: "第四讲 · 数量规律",
    pages: [
      { id: "tuxing-c4-p1", title: "4.1 数量规律入口与优先级" },
      { id: "tuxing-c4-p2", title: "4.2 面：数量、运算与空间考平面" },
      { id: "tuxing-c4-p3", title: "4.3 面的细化：所有面与最大面" },
      { id: "tuxing-c4-p4", title: "4.4 笔画：特征、奇点与去外框" },
      { id: "tuxing-c4-p5", title: "4.5 点：交点、切点与框点" },
      { id: "tuxing-c4-p6", title: "4.6 补充：线：曲线/直线、横竖线与平行线" },
      { id: "tuxing-c4-p7", title: "4.7 补充：元素：数量、种类与部分数" },
      { id: "tuxing-c4-p8", title: "4.8 补充：元素：运算、换算与找相同" },
      { id: "tuxing-c4-p9", title: "4.9 补充：直角与数量综合" },
    ],
  },
  {
    title: "第五讲 · 图形关系",
    pages: [
      { id: "tuxing-c5-p1", title: "5.1 图形关系：相离、包含、相交" },
      { id: "tuxing-c5-p2", title: "5.2 图形关系：共同图案与外框" },
    ],
  },
  {
    title: "第六讲 · 空间类",
    pages: [
      { id: "tuxing-c6-p1", title: "6.1 六面体：相对面与箭头法" },
      { id: "tuxing-c6-p2", title: "6.2 六面体：公共边、公共点与高频模型" },
      { id: "tuxing-c6-p3", title: "6.3 四面体与多面体" },
      { id: "tuxing-c6-p4", title: "6.4 三视图" },
      { id: "tuxing-c6-p5", title: "6.5 截面图" },
      { id: "tuxing-c6-p6", title: "6.6 立体拼合" },
      { id: "tuxing-c6-p7", title: "6.7 平面拼合" },
    ],
  },
  {
    title: "第七讲 · 总复盘",
    pages: [
      { id: "tuxing-c7-p1", title: "7.1 · 3+3 判定树全图与规律优先级" },
      { id: "tuxing-c7-p2", title: "7.2 高频易错清单与考场策略" },
    ],
  },
];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^tuxing-c[1-7]-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 3,
      tutorialKey: "tuxing",
      title: "图形推理 · 命题思维（刘义恒）",
      subtitle: "判断推理 · 7 讲 + 3+3 判定树",
      description:
        "前四讲逐页对齐上岸啦「图推命题思维（2027）」；4.6 起与第五~七讲按同一教学结构、用本地 2027 讲义/笔记整理。共 36 页 / 161 题。",
      categoryCode: "tuxing",
    },
    sourceLabel:
      "前四讲：上岸啦「图推命题思维（2027）」；4.6 起与第五~七讲：本地 2027 判断推理理论实战讲义（下）+ 刘义恒图推笔记。仅个人本地学习，不公开、不分发。",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "tuxing-c1-p3",
    pageNumbers: pdfPageSet(sourcePages),
    idHint: "tuxing-c{讲}-p{页}（讲 1–7）",
    tutorialKey: "tuxing",
    enhancementsDir: path.join(ROOT, "content-enhancements", "tuxing"),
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
