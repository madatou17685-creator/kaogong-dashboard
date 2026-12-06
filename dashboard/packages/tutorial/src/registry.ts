/**
 * 教程注册表（T10.1）
 *
 * 一个教程 = 内容目录 + 路由前缀 + 模块名 + 考点映射。
 * 读取层、路由、搜索、进度 key 全部从这里取，避免再写死 `ziliaofenxi`。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ZILIAOFENXI_KEYPOINTS,
  resolveZiliaofenxiKeypointPaths,
} from "./ziliaofenxi-keypoints.ts";
import { YANYU_KEYPOINTS, resolveYanyuKeypointPaths } from "./yanyu-keypoints.ts";
import {
  XINGSHI_KEYPOINTS,
  resolveXingshiKeypointPaths,
} from "./xingshi-keypoints.ts";
import {
  LUNZHENG_KEYPOINTS,
  resolveLunzhengKeypointPaths,
} from "./lunzheng-keypoints.ts";
import {
  TUXING_KEYPOINTS,
  resolveTuxingKeypointPaths,
} from "./tuxing-keypoints.ts";
import {
  SHULIANG_KEYPOINTS,
  resolveShuliangKeypointPaths,
} from "./shuliang-keypoints.ts";
import {
  DINGYI_KEYPOINTS,
  resolveDingyiKeypointPaths,
} from "./dingyi-keypoints.ts";
import {
  YITUOWU_KEYPOINTS,
  resolveYituowuKeypointPaths,
} from "./yituowu-keypoints.ts";
import {
  LEIBI_KEYPOINTS,
  resolveLeibiKeypointPaths,
} from "./leibi-keypoints.ts";
import {
  KETUI_KEYPOINTS,
  resolveKetuiKeypointPaths,
} from "./ketui-keypoints.ts";
import {
  SHUTUI_KEYPOINTS,
  resolveShutuiKeypointPaths,
} from "./shutui-keypoints.ts";

/**
 * dashboard/：本文件位于 packages/tutorial/src/registry.ts → 向上三级。
 * 站点部署（standalone）打包后 import.meta.url 会指向 .next/server，
 * 因此允许 KG_DASHBOARD_ROOT 显式覆盖；本地不设置时行为不变。
 */
const DASHBOARD_ROOT = process.env.KG_DASHBOARD_ROOT
  ? path.resolve(process.env.KG_DASHBOARD_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export interface TutorialDefinition {
  /** URL / localStorage 用的稳定 key，不随标题变化 */
  key: string;
  /** dashboard/content/ 下的目录名 */
  contentDirName: string;
  title: string;
  subtitle: string | null;
  /**
   * 预计学习时长（分钟）。只接受有可靠来源的值；
   * 没有就省略，UI 不显示，禁止按页数/题量推算。
   */
  estimatedMinutes?: number;
  /**
   * 报告口径模块名（keypoint_catalog.path / wrong_questions.module）。
   * 申论没有对应的行测报告树，必须为 null；不得伪造「申论」节点。
   */
  moduleName: string | null;
  /** 路由前缀，如 /tutorials/yanyu */
  basePath: string;
  /** 页脚来源文案 */
  sourceLabel: string;
  /** 课程详情页「内容信息与来源」里的来源口径补充；没有就省略 */
  sourceNote?: string;
  /** 页面 id → 考点路径 */
  keypoints: Record<string, string[]>;
}

export const TUTORIAL_REGISTRY: readonly TutorialDefinition[] = [
  {
    key: "ziliaofenxi",
    contentDirName: "ziliaofenxi",
    title: "资料分析（小P）",
    subtitle: null,
    moduleName: "资料分析",
    basePath: "/tutorials/ziliaofenxi",
    sourceLabel: "上岸啦公考学习平台「资料分析（小P）」，仅供个人学习使用。",
    sourceNote:
      "297 道练习中，20 道带可核对真题标签，13 道为「讲义练习·分数比较」，9 道保留讲义练习名，255 道原稿未标年份/考区，统一标为「练习题·来源待考」。来源待考不影响方法练习，但不要把它当真题年份记忆。",
    keypoints: ZILIAOFENXI_KEYPOINTS,
  },
  {
    key: "yanyu",
    contentDirName: "yanyu",
    title: "张弓言语十二箭",
    subtitle: "言语理解与表达 · 12 讲",
    moduleName: "言语理解与表达",
    basePath: "/tutorials/yanyu",
    sourceLabel:
      "张弓言语十二箭（本地 PDF，仅个人本地学习，不公开、不分发）。",
    keypoints: YANYU_KEYPOINTS,
  },
  {
    key: "xingshi",
    contentDirName: "xingshi",
    title: "形式逻辑（薛睿）",
    subtitle: "判断推理 · 第 2–8 章",
    moduleName: "判断推理",
    basePath: "/tutorials/xingshi",
    sourceLabel:
      "薛睿判断推理 － 形式逻辑合集版（本地 PDF，仅个人本地学习，不公开、不分发）。",
    keypoints: XINGSHI_KEYPOINTS,
  },
  {
    key: "lunzheng",
    contentDirName: "lunzheng",
    title: "论证逻辑（薛睿）",
    subtitle: "判断推理 · 论证推理 10 章",
    moduleName: "判断推理",
    basePath: "/tutorials/lunzheng",
    sourceLabel:
      "薛睿判断推理 － 论证逻辑合集（本地 PDF，仅个人本地学习，不公开、不分发）。",
    keypoints: LUNZHENG_KEYPOINTS,
  },
  {
    key: "tuxing",
    contentDirName: "tuxing",
    title: "图形推理 · 命题思维（刘义恒）",
    subtitle: "判断推理 · 7 讲 + 3+3 判定树",
    moduleName: "判断推理",
    basePath: "/tutorials/tuxing",
    sourceLabel:
      "前四讲：上岸啦「图推命题思维（2027）」；4.6 起与第五~七讲：2027 判断推理理论实战讲义（下）+ 刘义恒图推笔记。仅个人本地学习，不公开、不分发。",
    sourceNote:
      "前四讲讲解与图片来自上岸啦（个人账号，本地缓存）；4.6 起答案取自讲义印104–105；第161题（印25未编号例题）答案 A 来自红笔批注 + 黑白运算复算。第3.2讲例12 按上岸啦解析采用 A（本地旧答案 D 已记录覆盖）。",
    keypoints: TUXING_KEYPOINTS,
  },
  {
    key: "shuliang",
    contentDirName: "shuliang",
    title: "数量关系（小P）",
    subtitle: "数量关系 · 18 讲",
    moduleName: "数量关系",
    basePath: "/tutorials/shuliang",
    sourceLabel:
      "小P 数量关系理论课笔记 1–18 与课后作业（本地 PDF，仅个人本地学习，不公开、不分发）。",
    keypoints: SHULIANG_KEYPOINTS,
  },
  {
    key: "dingyi",
    contentDirName: "dingyi",
    title: "定义判断 · 江苏 A 突破",
    subtitle: "判断推理 · 6 讲 / 单定义 6 要素 & 多定义秒排",
    moduleName: "判断推理",
    basePath: "/tutorials/dingyi",
    sourceLabel:
      "本站教研自编微课（对齐粉笔江苏 A 报告树「定义判断」全部 9 个叶子考点，仅个人本地学习使用）。",
    keypoints: DINGYI_KEYPOINTS,
  },
  {
    key: "yituowu",
    contentDirName: "yituowu",
    title: "一拖五（薛睿）· 国考突破",
    subtitle: "判断推理 · 8 章 26 讲 / 队列·分组·混合·数独 & 17 套精选演练",
    moduleName: "判断推理",
    basePath: "/tutorials/yituowu",
    sourceLabel:
      "基于薛睿 2027 国考一拖五系统理论课讲义、课堂笔记及精选 17 套练习题整理（对齐粉笔「组合排列」全部 9 个考点路径，仅个人本地学习使用）。",
    sourceNote:
      "全课共 216 题：98 道真题（国考/江苏/浙江/上海/山东/四川/广东/天津/省联考）+ 75 道《一拖五精选练习题》套练（含 13 套五问、1 套四问、3 套二问）+ 43 道管综/经综 5 选拓展。校勘记录：① 原题本部分印刷将字母 J 误印为 T、2019 管综 6×6 D 项误印重复及选项标号误作 B 处，均已按解析与求解器核正；② 2023 经综 5×5 方阵手写笔记误标处已按拉丁方阵唯一解核正为 B。",
    keypoints: YITUOWU_KEYPOINTS,
  },
  {
    key: "leibi",
    contentDirName: "leibi",
    title: "类比推理（超格＋聂佳）",
    subtitle: "判断推理 · 6 章 11 讲 / 逻辑·常识·言语·造句 & 83 道真题",
    moduleName: "判断推理",
    basePath: "/tutorials/leibi",
    sourceLabel:
      "融合超格《判断推理·第二篇 类比推理》讲义（含课堂批注）与《聂佳·类比推理系统化复习笔记》（对齐粉笔「类比推理」全部 14 个考点路径，仅个人本地学习使用）。",
    sourceNote:
      "全课共 83 道完整四选项真题（超格讲义 72 道＋聂佳笔记 11 道，均保留原卷年份考区与逐项诊断；其余 4 则未印全四选项的笔记案例作正文精讲）。校勘记录：超格讲义第 12 题（2019 江苏事业单位文氏图）原手写紫勾误标 A，已按同册第 126 页印刷答案总表「11~15: CCCBC」与集合关系核正为 C；《笔记》个别传抄字形（屈驾/庐州/骨肉/反受其殃）已统一校勘。",
    keypoints: LEIBI_KEYPOINTS,
  },
  {
    key: "ketui",
    contentDirName: "ketui",
    title: "科学推理 · 广东省考突破",
    subtitle: "判断推理 · 6 章 14 讲 / 物理·化学·生物·地理 & 85 道广东真题",
    moduleName: "判断推理",
    basePath: "/tutorials/ketui",
    sourceLabel:
      "基于《科学推理物理笔记》《科学推理彩绘笔记》、52 份专项考点与 2019–2026 年广东省考真题整理（对齐粉笔「科学推理」全部 44 个考点路径，仅个人本地学习使用）。",
    sourceNote:
      "全课共 85 道完整四选项广东省考真题（覆盖 2024–2026 最新三年全部 14 题及 2019–2023 县级/乡镇精选 71 题，均配矢量示意图与逐项诊断）。校勘记录：《物理专题考点17：浮力》与《科学推理物理笔记》p68 原表误将漂浮条件印作「ρ液 < ρ物 / ρ液 = ρ物」，本课统一按阿基米德原理与二力平衡（同《物理笔记》p69）核正为「漂浮：F浮 = G 且 ρ液 > ρ物」。",
    keypoints: KETUI_KEYPOINTS,
  },
  {
    key: "shutui",
    contentDirName: "shutui",
    title: "数字推理 · 广东省考突破",
    subtitle: "数量关系 · 4 章 14 讲 / 考情总表·九大母题·82 道真题",
    moduleName: "数量关系",
    basePath: "/tutorials/shutui",
    sourceLabel:
      "基于《广东数字推理专题研究（2015–2026 真题）》全面教研重构（对齐粉笔「数量关系 > 数字推理」全部 12 个叶子考点，仅个人本地学习使用）。",
    sourceNote:
      "全课共 82 道完整四选项真题（覆盖 2021–2026 广东统考/省考/县级/乡镇/选调及深圳等高匹配真题，含 2024–2026 最新考法与 12 张矢量图，全部去重并补全逐项诊断与数学验算）。校勘记录：① 原稿 p14 幂次法则误印为「6⁴=8²=4³=2⁶」，已核正为 64=8²=4³=2⁶；② 原稿 p22 例 10（5,15,45,135）答案标号误作 B，已按 135×3=405 核正为 D；③ 原稿 p31 例 27 公式误印减号「(aₙ₋₁)²−1」，已核正为 +1；④ 原稿 p50 例 63 解析误将分子与分母标签互换，已核正为分子 6,9,12,15→18、分母 1,4,7,10→13；⑤ 原稿 p07 例 5 前误留原卷题号「34、」、p07 例 7 误印「1428-2」已核正为「142-2」、p36 例 36 误印「168+11=79」已核正为「68+11=79」、p37 例 38 误留「整数部分 20,29…」及 p57 例 79 漏印「4」均已统一校勘。",
    keypoints: SHUTUI_KEYPOINTS,
  },
  {
    key: "shenlun",
    contentDirName: "shenlun",
    title: "申论 · 2025 江苏 A 卷",
    subtitle: "江苏省考 A 类 · 1 套卷 / 4 题",
    // 申论没有行测报告树；null 让阅读页跳过报告 badge，不伪造考点。
    moduleName: null,
    basePath: "/tutorials/shenlun",
    sourceLabel:
      "2025 年江苏省考申论 A 卷（粉笔题库回忆版整理，仅个人本地学习，不公开、不分发）。",
    keypoints: {},
  },
  {
    key: "shenlun-fangfa",
    contentDirName: "shenlun-fangfa",
    title: "申论方法论 · 小题与大作文",
    subtitle: "方法论 · 17 节 / 小题 + 大作文 + 训练闭环",
    // 方法论教程同样没有行测报告树，也不映射考点。
    moduleName: null,
    basePath: "/shenlun/method",
    sourceLabel:
      "整理自本地申论训练方法笔记（小马哥／白鹭／袁东体系），仅个人学习使用，不替代真题答案。",
    keypoints: {},
  },
];

const BY_KEY = new Map(
  TUTORIAL_REGISTRY.map((definition) => [definition.key, definition]),
);

export function getTutorialDefinition(
  tutorialKey: string,
): TutorialDefinition | null {
  return BY_KEY.get(tutorialKey) ?? null;
}

export function listTutorialDefinitions(): readonly TutorialDefinition[] {
  return TUTORIAL_REGISTRY;
}

export function tutorialContentDir(definition: TutorialDefinition): string {
  return path.join(DASHBOARD_ROOT, "content", definition.contentDirName);
}

/** 未知教程 / 未映射页返回 [] */
export function resolveTutorialKeypointPaths(
  tutorialKey: string,
  pageId: string,
): string[] {
  if (tutorialKey === "ziliaofenxi") return resolveZiliaofenxiKeypointPaths(pageId);
  if (tutorialKey === "yanyu") return resolveYanyuKeypointPaths(pageId);
  if (tutorialKey === "xingshi") return resolveXingshiKeypointPaths(pageId);
  if (tutorialKey === "lunzheng") return resolveLunzhengKeypointPaths(pageId);
  if (tutorialKey === "tuxing") return resolveTuxingKeypointPaths(pageId);
  if (tutorialKey === "shuliang") return resolveShuliangKeypointPaths(pageId);
  if (tutorialKey === "dingyi") return resolveDingyiKeypointPaths(pageId);
  if (tutorialKey === "yituowu") return resolveYituowuKeypointPaths(pageId);
  if (tutorialKey === "leibi") return resolveLeibiKeypointPaths(pageId);
  if (tutorialKey === "ketui") return resolveKetuiKeypointPaths(pageId);
  if (tutorialKey === "shutui") return resolveShutuiKeypointPaths(pageId);
  return [];
}

export function tutorialProgressStorageKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}`;
}

export function tutorialUiStorageKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}:ui`;
}

export function tutorialPageHref(tutorialKey: string, pageId: string): string {
  const definition = getTutorialDefinition(tutorialKey);
  return `${definition?.basePath ?? "/tutorials"}/${pageId}`;
}
