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
  PANDUAN_KEYPOINTS,
  resolvePanduanKeypointPaths,
} from "./panduan-keypoints.ts";
import {
  TUXING_KEYPOINTS,
  resolveTuxingKeypointPaths,
} from "./tuxing-keypoints.ts";
import {
  SHULIANG_KEYPOINTS,
  resolveShuliangKeypointPaths,
} from "./shuliang-keypoints.ts";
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
    title: "资料分析（花生十三）",
    subtitle: "资料分析 · 8 章 30 讲 / ABRX·比重·盐水·比较·年均 & 7 套一拖五实战体系",
    moduleName: "资料分析",
    basePath: "/tutorials/ziliaofenxi",
    sourceLabel:
      "基于四海公考《26下-系统班-资料理论讲义》与《27新版花生十三资料分析复盘笔记》重构，融合误差控制、拉平增长率与差分/基准线场景化外挂（对齐粉笔「资料分析」全部 33 个细分考点，仅个人本地学习使用）。",
    sourceNote:
      "全课真题均保留年份考区与逐项诊断，所有答案与手写过程均经 Python 精算核正，修正复盘笔记中个别手写笔误（含第 1 章负增速缩小符号、第 2 章 117÷856 及凑整补零、第 3 章例 7/23/36/39 过程笔误、第 4 章例 1/7/18/26/27 数值笔误、第 5 章练习 3 比例写反及例 10/17 笔误、第 6 章例 5/8/20/22/26 过程笔误、第 7 章与第 8 章导图笔误），并在对应解析中注明防坑点。",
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
    key: "panduan",
    contentDirName: "panduan",
    title: "判断推理（程意＋薛睿＋聂佳）",
    subtitle: "判断推理 · 6 篇 38 讲 / 必然性·论证·三段论·定义·类比·一拖五",
    moduleName: "判断推理",
    basePath: "/tutorials/panduan",
    sourceLabel:
      "基于超格 2027 程意《判断推理【夸夸刷】》（题本、完整复盘笔记与 16 页知识点思维导图）为主骨架，深度融合薛睿形式/论证/一拖五与聂佳类比推理精华重构（对齐粉笔「逻辑判断·定义判断·类比推理·组合排列」全部细分考点，仅个人本地学习使用）。",
    sourceNote:
      "全课共 38 讲（原始题库 473 题、1,892 条逐项诊断；IR 编译已剥离 47 个母题示范与重复题，盲测池净剩 428 题：真题 388 / 讲义精编 38 / 管综拓展 2，全部 12 套国考与精编一拖五均完整保留 5 问），全量配齐 4/4 逐项诊断、显式题型秒判标签、真题年份与广东考区标签、38/38 讲全覆盖母题示范、21 张带固有宽高矢量 SVG 示意图（14 张方法图＋7 张真题图）及靶向互动微练。校勘记录：① 真假话第 14 题（2025 浙江）修正原复盘笔记末尾口误，严格推证甲冠军；② 论证专项六第 12 题补全 OCR 遗漏的 A 项，专项七第 11 题核正原文数据 173%；③ 类比专项九 2024 国考红酒发酵核正为 D、2023 事业单位三圆交叉核正为 D；④ 专项十二压轴 HR 审核 7 求职者（第 16–20 题）逐问独立推演并修正原笔记第 19/20 题局部瑕疵。",
    keypoints: PANDUAN_KEYPOINTS,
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
    title: "数量关系（王炎＋小P）",
    subtitle: "数学运算 · 7 篇 32 讲 / 底层思维·应用题·行程·排组概率·几何",
    moduleName: "数量关系",
    basePath: "/tutorials/shuliang",
    sourceLabel:
      "基于王炎《27数量关系大满贯》（15 节讲义与实战精刷）为主骨架，深度融合小P数量关系精华模块与 2022–2026 年广东省考真题重构（专注数学运算，对齐粉笔「数量关系 > 数学运算」全部 68 个考点路径，仅个人本地学习使用）。",
    sourceNote:
      "全课共 7 篇 32 讲 482 道四选项真题与综合演练（完整收录王炎 15 节讲义 349 题、去重融入 78 道广东省考真题含 2022–2026 全部数学运算真题，并补齐溶液/牛吃草/流水火车钟表/立体几何/植树方阵空瓶称重博弈等小P高频模块），全量配齐 1,928 条逐项诊断、12 类题型秒判标签、双路径（优先秒杀＋常规兜底）解析、4 个互动实验台（十字交叉杠杆/行程沙盘/排组模型/几何模型）与 28 张矢量 SVG 配图；原数字推理章节已分流至独立专题《数字推理 · 广东省考突破》。校勘记录：① 王炎第 3 节不定方程母题 3（2020 四川）笔记文字误写 C，经 Python 复算核正为 B（4 盒）；② 第 12 节实战第 9 题（2021 江苏圆桌 8 座）原讲义 C/D 重复印作 1/12，穷举核正 D 为 1/6；③ 第 12 节实战第 12 题（2026 联考体操）原讲义 C/D 重复印作 7/12，核正 D 为 2/3；④ 第 14 节思维第 1 题（2025 国考甲乙船）原讲义 C/D 漏印根号误作 103/153，核正为 10√3/15√3；⑤ 第 1/2/4 节 OCR 缺失分数均已核对原笔记并经 Python 验算复原。",
    keypoints: SHULIANG_KEYPOINTS,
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
  if (tutorialKey === "panduan") return resolvePanduanKeypointPaths(pageId);
  if (tutorialKey === "tuxing") return resolveTuxingKeypointPaths(pageId);
  if (tutorialKey === "shuliang") return resolveShuliangKeypointPaths(pageId);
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
