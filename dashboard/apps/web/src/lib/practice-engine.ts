/**
 * Tutorial 2.0 统一刷题引擎纯函数层（客户端安全，零 Node/DB 依赖）
 *
 * 职责：
 *  1. 将 7 门行测课全部归一化为 6–10 个互斥「考场识别模型」（解决上下讲/课后作业同名陷阱及定义判断只有 3 章的问题）；
 *  2. 为 5 种练习模式（到期复习 / 题型秒判 / 薄弱组卷 / 限时小测 / 错因清零）提供确定性或均衡抽样算法；
 *  3. 不导入 @kg/db 运行时值，可供服务端 API、前端组件与 verify 检查共用。
 */

import type { PracticeQuestionIR } from "@kg/tutorial/ir-types";

export type PracticeMode = "due" | "recognize" | "weak" | "timed" | "error-tag";

export interface RecognitionCategory {
  key: string;
  label: string;
  hint: string;
  /** 可选同域分组：秒判生成干扰项时优先从同域抽取，避免平面/空间互充送分干扰项 */
  group?: string;
}

export interface PracticeQueueFilter {
  mode: PracticeMode;
  courseKey: string | "all" | "exam";
  /** 当 courseKey 为 "exam"（或 "all" 显式传入）时排除的非本考区课程 key */
  excludeCourseKeys?: readonly string[];
  chapterTitle: string | null;
  errorTag: string | null;
  onlyFourOption: boolean;
  includeScheduled: boolean;
  favoritesOnly: boolean;
  keypointPath?: string | null;
  size: number;
  seed?: number;
}

export interface QuestionProgressMeta {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  dueAt: number | null;
  isDue: boolean;
  streak: number;
  lapses?: number;
  leech?: boolean;
  fsrsStabilityDays?: number | null;
  favorite: boolean;
  errorTags: string[];
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
}

export interface PracticeCandidate {
  question: PracticeQuestionIR;
  lessonTitle: string;
  chapterTitle: string | null;
  maxGapPt: number;
  triggerSignals: string[];
  progress: QuestionProgressMeta | null;
}

export interface RecognitionOption {
  key: string;
  categoryKey: string;
  label: string;
  hint: string;
}

export interface PracticeQueueItem {
  question: PracticeQuestionIR;
  lessonTitle: string;
  chapterTitle: string | null;
  maxGapPt: number;
  triggerSignals: string[];
  progress: QuestionProgressMeta | null;
  recognition: {
    correctCategoryKey: string;
    correctCategoryLabel: string;
    options: RecognitionOption[];
  } | null;
}

const RECOGNITION_LETTERS = ["A", "B", "C", "D"] as const;

export const COURSE_RECOGNITION_CATEGORIES: Record<
  string,
  readonly RecognitionCategory[]
> = {
  ziliaofenxi: [
    { key: "zlx-concept", label: "概念术语与统计口径", hint: "百分点/降幅收窄/翻番/顺差/贡献率/拉动增长与时间口径排雷" },
    { key: "zlx-speedcalc", label: "速算策略与误差控制", hint: "尾数/高位叠加、小分互换、拆分放缩、化除为乘、假设分配与 415 份数法" },
    { key: "zlx-ab", label: "AB 类：基期与现期/后期", hint: "一般基期、间隔基期、基期和差、假设增量/增速/实际增速求后期" },
    { key: "zlx-x", label: "X 类：增长量与增量比较", hint: "一般增长量、两期增量比、总增量求和、大大则大与追及问题" },
    { key: "zlx-r", label: "R 类：一般·间隔·比值·乘积增长率", hint: "一般 R、间隔 R 正逆运用、比值增长率与乘积增长率" },
    { key: "zlx-prop", label: "比重类：单期·基期·隔级·两期比重", hint: "现期比重、饼状图、基期/隔级比重、比重趋势与比重差/比值差" },
    { key: "zlx-salt", label: "盐水类：混合增长率与混合思维", hint: "三排序、已知三 R 求量之比、已知二 R 与量之比求第三 R" },
    { key: "zlx-compare", label: "比较类：比值与替代比较", hint: "趋势法/双线法/王者荣耀/差分/基准线，以及五大高频替代比较" },
    { key: "zlx-avg-cagr", label: "平均·倍数与年均类", hint: "现期/基期平均数与倍数、基期环比、年均增量前推与年均增速格尺法" },
    { key: "zlx-synthesis", label: "综合分析与材料定位", hint: "一拖五第 5 题逆序排查 C/D、先定性后精算与复用前题结果" },
  ],
  yanyu: [
    { key: "yy-center", label: "中心理解（找重点与脉络）", hint: "总分/分总结构、主体词与主旨句同义替换" },
    { key: "yy-policy", label: "对策类文段", hint: "问题+对策、呼吁/必要条件句识别与优选" },
    { key: "yy-turn-cause", label: "转折与因果关联", hint: "然而/但是后重转折、因此/所以重因果结论" },
    { key: "yy-detail", label: "细节判断与晦涩文段", hint: "偷换时态/范围/绝对化，逐句一一对应查证" },
    { key: "yy-sentence-fill", label: "语句填空与接语", hint: "横线瞻前顾后话题衔接，或尾句落脚点延展" },
    { key: "yy-order", label: "语句排序", hint: "首句特征排查、指代/逻辑捆绑定序" },
    { key: "yy-cloze-base", label: "逻辑填空 · 语境对应", hint: "前后文提示词、感情色彩与搭配对象锁定" },
    { key: "yy-cloze-parallel", label: "逻辑填空 · 并列关系", hint: "顿号/分号/句式一致找近义或反义呼应" },
    { key: "yy-cloze-multi", label: "逻辑填空 · 语义轻重与多空", hint: "多空相互制约、先易后难及程度轻重匹配" },
    { key: "yy-trap", label: "选项陷阱排查与辨析", hint: "无中生有、以偏概全、绝对化表述排他" },
  ],
  panduan: [
    { key: "pd-if-then", label: "假言翻译与复合推演", hint: "前推后/后推前/逆否、且或摩根、给结论推前提与两难" },
    { key: "pd-naive", label: "朴素逻辑与六大套路", hint: "确定/关联突破口、列表连线、数独/3+2/4(3+2+1)/最多最少" },
    { key: "pd-liar", label: "真假话与万金油排除", hint: "一找二绕三回、反对口诀、AEIO、冠军/半对半错与代入排除" },
    { key: "pd-strengthen", label: "论证加强（因果与搭桥）", hint: "有搭桥优选搭桥，因果加强：解释因果 > 有因有果/排他因" },
    { key: "pd-weaken", label: "论证削弱与三大模型", hint: "因果倒置/另有他因/拆桥/否定论点；双观点、实践与数据比例" },
    { key: "pd-arg-ext", label: "前提、解释、结论与评价", hint: "前提搭桥/反向验证、转折矛盾解释、结论从弱、结构与逻辑谬误" },
    { key: "pd-syllogism", label: "三段论与集合文氏图", hint: "画图法(圈点可空放大)、所有逆否/有的换位、前提排除与搭桥秒杀" },
    { key: "pd-definition", label: "定义判断（单定义与多定义）", hint: "主客体/方式目的/因果/条件六要素，拆词预设、总分与多定义对比" },
    { key: "pd-analogy", label: "类比推理（五大关系与纵向对比）", hint: "先横后纵、外延/事理/常识/言语/造句法与 27 纵向对比" },
    { key: "pd-yituowu", label: "一拖五（队列/分组/混合/数独）", hint: "有序画线、无序列表、先定空间规模、同构选项 100% 排除" },
  ],
  tuxing: [
    {
      key: "tx-pos",
      label: "位置规律（平移/旋转/翻转/相邻）",
      hint: "元素组成相同，看宫格/线条平移、旋转翻转或相邻比较",
      group: "plane",
    },
    {
      key: "tx-style",
      label: "样式规律（加减同异/黑白运算）",
      hint: "元素组成相似，看相加相减求同求异或外轮廓相同黑白运算",
      group: "plane",
    },
    {
      key: "tx-rel-mark",
      label: "功能标记与图形间关系",
      hint: "都有黑点/箭头小元素做标记，或两图相离/包含/相交与共同图案",
      group: "plane",
    },
    {
      key: "tx-attr",
      label: "属性规律（对称/曲直/开闭）",
      hint: "无相同图案但规整美观，优先轴/中心对称细化，再看曲直与开闭",
      group: "plane",
    },
    {
      key: "tx-count-face-stroke",
      label: "数量规律 · 面与笔画",
      hint: "白色封闭窟窿明显看面及大小面细化；日/田/星/多端点先数笔画",
      group: "plane",
    },
    {
      key: "tx-count-dot-line-elem",
      label: "数量规律 · 点/线/素/角",
      hint: "有圆看切点框点、折线看直线/平行线、散乱小图看元素/部分/直角",
      group: "plane",
    },
    {
      key: "tx-space-fold",
      label: "空间重构（六面体/四面体/多面体）",
      hint: "外表面展开图折叠还原，用相对面、箭头法与公共边/公共点排除",
      group: "space",
    },
    {
      key: "tx-space-view-cut",
      label: "三视图与截面图",
      hint: "主/俯/左视角核对遮挡线条，或一刀切判断合法/非法截面",
      group: "space",
    },
    {
      key: "tx-space-puzzle",
      label: "立体拼合与平面拼合",
      hint: "最大/最抽象块定层数拼立体，或用特殊边/等长线平移拼平面",
      group: "space",
    },
  ],
  shuliang: [
    { key: "sl-div-ratio", label: "整除、比例、特值与十字交叉", hint: "见倍/分数/百分数先判整除与份数，无具体量赋特值，混合比值用十字交叉" },
    { key: "sl-eq", label: "方程、不定方程与年龄分段", hint: "设中间量/小未知数建等量关系；不定方程用奇偶/尾数/整除或赋零法" },
    { key: "sl-seq-extreme", label: "等差数列与最值构造", hint: "等差用中项求和，和定最值反向构造配平，「至少保证」=最不利+1" },
    { key: "sl-inclusion", label: "两集合与三集合容斥", hint: "分清标准型(两两交)与非标准型(仅两项)，复杂条件画韦恩图从里向外填" },
    { key: "sl-work", label: "工程问题与牛吃草", hint: "给完工时间赋公倍数总量，给效率比赋效率，动态净消耗套 Y=(N−x)T" },
    { key: "sl-profit", label: "经济利润与极值统筹", hint: "售价=成本×(1+利润率)，单利×销量最值取两零点均值，分段计费逐段累加" },
    { key: "sl-mix", label: "溶液浓度与反复稀释", hint: "蒸发加水溶质不变，混合用十字交叉，反复倒出加满水套 C₀(1−a/V)ⁿ" },
    { key: "sl-travel", label: "行程问题（直线/环线/钟表）", hint: "画线段图标同反向，相遇速度和、追及速度差，环形按圈数、钟表差 5.5°/分" },
    { key: "sl-perm", label: "排列组合与常考模型", hint: "分清有序无序；相邻捆绑、不邻插空、同素分堆用隔板、错位背 0,1,2,9,44" },
    { key: "sl-prob", label: "概率问题（古典/独立/伯努利）", hint: "古典算满足÷总数（优先定位法），独立事件相乘，多次重复套 C(n,k)pᵏ(1−p)ⁿ⁻ᵏ" },
    { key: "sl-geo", label: "平面与立体几何", hint: "长度看勾股与30°/45°/60°、面积用相似k²/拉窗帘/蝴蝶，立体展开构直角与体积k³" },
    { key: "sl-cycle-special", label: "周期日期与高频小题型", hint: "周期求余/最小公倍，星期注意闰年2.29；植树方阵空瓶称重博弈直接套结论" },
  ],
  ketui: [
    { key: "kt-motion-graph", label: "运动学与运动图像", hint: "区分路程/位移与瞬时/平均速率；s-t斜率=速度，v-t斜率=加速度、面积=位移；弯道防滑 μg≥v²/r" },
    { key: "kt-force-newton", label: "受力分析与牛顿定律", hint: "静止/匀速写 F合=0；多物体先整体后隔离；平衡力同体，相互作用力异体" },
    { key: "kt-pressure-buoyancy", label: "压强与浮力判据", hint: "固体 P=F/S，液体 P=ρgh；浮力 F浮=ρ液gV排，漂浮 F浮=G 且 ρ液>ρ物" },
    { key: "kt-work-machine", label: "功、机械能与简单机械", hint: "W=Fs 垂直零功；无阻耗机械能守恒（斜抛最高点动能非零）；比力臂判省费力杠杆" },
    { key: "kt-optics-waves", label: "光学、声学与热现象", hint: "对称法线+空气角最大；绿玻璃挡红光呈黑；晶体熔化有0℃水平平台；比热容大温变慢" },
    { key: "kt-electricity", label: "电路分析、欧姆定律与电功率", hint: "开关逐状态代入校验（善用局部短路）；动态看总阻与分压；开关接火线、三孔左零右火上接地" },
    { key: "kt-chemistry", label: "化学变化、溶液与酸碱盐", hint: "同素异形体转化属化学变化；析晶必饱和；量筒仰视偏稀；pH<7酸性、>7碱性" },
    { key: "kt-biology", label: "细胞代谢、生态食物网与遗传", hint: "反射需神经系统；大棚夜降温减呼吸；食物链起于生产者无分解者；伴X显性男患母女必患" },
    { key: "kt-geography", label: "等高线、地球运动与大气锋面", hint: "凸低为脊、凸高为谷；太阳直射半球昼长夜短；锋面暖上冷下；风从高压吹低压（北右偏）" },
  ],
  shutui: [
    { key: "st-basic", label: "基础数列与特殊兜底", hint: "一眼等比/质合/对称周期；常规全失效查因式乘积、3 的倍数整除与奇偶交替" },
    { key: "st-multi-diff", label: "多级作差与正负交替", hint: "单向平缓递增/减先作 1–2 次差；平缓交替查负公比等比差或三项循环周期差" },
    { key: "st-multi-quot-sum", label: "作商、作和与作积数列", hint: "阶梯整倍看作商；正负震荡起伏先作和；含 0/1 简单分数无果试相邻作积" },
    { key: "st-recurrence", label: "递推数列（一/二/三阶）", hint: "圈出最大项反推前 1–3 项关系（倍增修正 / 两项和修正 / 三项加权）" },
    { key: "st-power", label: "幂次与负幂次修正", hint: "陡增贴近平方/立方（避开 1 先拆唯一项），整数突现分数立刻想负指数 a⁻¹" },
    { key: "st-group", label: "分组数列（奇偶/相邻/小数）", hint: "≥7 项或双括号先分奇偶；有小数/根式/幂次符拆两边；8/9/12 项试二二三三四四" },
    { key: "st-fraction", label: "分数数列（反约分/通分/作差）", hint: "先试通分/约分，起伏卡区间反约分；分母暴涨走联动递推；含大质数直接「分子−分母」" },
    { key: "st-mechanical", label: "机械拆分（数位内部/外部/移位）", hint: "多位数忽大忽小：各位求和/对半劈/截首位，以及首位移位、前缀递推配末位周期" },
    { key: "st-graphic", label: "图形数阵（表格与圆圈三角）", hint: "表格先盯特殊小数/幂次或自然数正交线；圆圈三角有中心凑中心、无中心找对角" },
  ],
};

function findCategory(
  courseKey: string,
  categoryKey: string,
): RecognitionCategory {
  const list = COURSE_RECOGNITION_CATEGORIES[courseKey] ?? [];
  return (
    list.find((item) => item.key === categoryKey) ??
    list[0] ?? {
      key: `${courseKey}-default`,
      label: "方法识别",
      hint: "按题干特征判定适用模型",
    }
  );
}

/**
 * 将任意行测课节映射到所属课程唯一互斥的「识别模型」。
 */
export function resolveRecognitionCategory(input: {
  courseKey: string;
  lessonId: string;
  chapterTitle: string | null;
}): RecognitionCategory {
  const { courseKey, lessonId, chapterTitle } = input;
  const ch = chapterTitle ?? "";

  switch (courseKey) {
    case "ziliaofenxi": {
      if (lessonId === "zlx-c1-p2") return findCategory(courseKey, "zlx-concept");
      if (lessonId.startsWith("zlx-c8-") || ch.includes("综合分析"))
        return findCategory(courseKey, "zlx-synthesis");
      if (lessonId.startsWith("zlx-c2-") || ch.includes("速算"))
        return findCategory(courseKey, "zlx-speedcalc");
      if (lessonId === "zlx-c3-p3" || lessonId === "zlx-c6-p2")
        return findCategory(courseKey, "zlx-x");
      if (lessonId === "zlx-c3-p4" || lessonId === "zlx-c3-p5")
        return findCategory(courseKey, "zlx-r");
      if (lessonId.startsWith("zlx-c3-") || ch.includes("ABRX"))
        return findCategory(courseKey, "zlx-ab");
      if (lessonId.startsWith("zlx-c4-") || ch.includes("比重"))
        return findCategory(courseKey, "zlx-prop");
      if (lessonId.startsWith("zlx-c5-") || ch.includes("盐水"))
        return findCategory(courseKey, "zlx-salt");
      if (lessonId.startsWith("zlx-c6-") || ch.includes("比较"))
        return findCategory(courseKey, "zlx-compare");
      if (lessonId.startsWith("zlx-c7-") || ch.includes("平均倍数"))
        return findCategory(courseKey, "zlx-avg-cagr");
      return findCategory(courseKey, "zlx-ab");
    }

    case "yanyu": {
      if (ch.includes("第 1 箭") || ch.includes("第 2 箭") || ch.includes("中心理解（"))
        return findCategory(courseKey, "yy-center");
      if (ch.includes("第 3 箭") || ch.includes("对策"))
        return findCategory(courseKey, "yy-policy");
      if (ch.includes("第 4 箭") || ch.includes("转折与因果"))
        return findCategory(courseKey, "yy-turn-cause");
      if (ch.includes("第 5 箭") || ch.includes("晦涩与细节"))
        return findCategory(courseKey, "yy-detail");
      if (ch.includes("第 6 箭") || ch.includes("语句填空"))
        return findCategory(courseKey, "yy-sentence-fill");
      if (ch.includes("第 7 箭") || ch.includes("语句排序"))
        return findCategory(courseKey, "yy-order");
      if (ch.includes("第 8 箭") || ch.includes("逻辑填空基础"))
        return findCategory(courseKey, "yy-cloze-base");
      if (ch.includes("第 9 箭") || ch.includes("并列关系"))
        return findCategory(courseKey, "yy-cloze-parallel");
      if (ch.includes("第 10 箭") || ch.includes("第 11 箭"))
        return findCategory(courseKey, "yy-cloze-multi");
      if (ch.includes("第 12 箭") || ch.includes("总复习"))
        return findCategory(courseKey, "yy-trap");
      return findCategory(courseKey, "yy-center");
    }

    case "panduan": {
      if (lessonId === "panduan-c1-p1" || lessonId === "panduan-c1-p2" || lessonId === "panduan-c1-p4" || lessonId === "panduan-c1-p5") {
        return findCategory(courseKey, "pd-if-then");
      }
      if (lessonId === "panduan-c1-p3") return findCategory(courseKey, "pd-naive");
      if (lessonId === "panduan-c1-p6" || lessonId === "panduan-c1-p7") {
        return findCategory(courseKey, "pd-liar");
      }
      if (lessonId === "panduan-c2-p1" || lessonId === "panduan-c2-p2" || lessonId === "panduan-c2-p3") {
        return findCategory(courseKey, "pd-strengthen");
      }
      if (lessonId === "panduan-c2-p4" || lessonId === "panduan-c2-p5" || lessonId === "panduan-c2-p6" || lessonId === "panduan-c2-p7") {
        return findCategory(courseKey, "pd-weaken");
      }
      if (lessonId === "panduan-c2-p8" || lessonId === "panduan-c2-p9" || lessonId === "panduan-c2-p10") {
        return findCategory(courseKey, "pd-arg-ext");
      }
      if (lessonId.startsWith("panduan-c3-")) return findCategory(courseKey, "pd-syllogism");
      if (lessonId.startsWith("panduan-c4-")) return findCategory(courseKey, "pd-definition");
      if (lessonId.startsWith("panduan-c5-")) return findCategory(courseKey, "pd-analogy");
      if (lessonId.startsWith("panduan-c6-")) return findCategory(courseKey, "pd-yituowu");
      return findCategory(courseKey, "pd-if-then");
    }

    case "tuxing": {
      if (lessonId.startsWith("tuxing-c1-")) return findCategory(courseKey, "tx-pos");
      if (lessonId === "tuxing-c2-p5" || lessonId.startsWith("tuxing-c5-")) {
        return findCategory(courseKey, "tx-rel-mark");
      }
      if (lessonId.startsWith("tuxing-c2-")) return findCategory(courseKey, "tx-style");
      if (lessonId.startsWith("tuxing-c3-")) return findCategory(courseKey, "tx-attr");
      if (
        lessonId === "tuxing-c4-p2" ||
        lessonId === "tuxing-c4-p3" ||
        lessonId === "tuxing-c4-p4"
      ) {
        return findCategory(courseKey, "tx-count-face-stroke");
      }
      if (lessonId.startsWith("tuxing-c4-")) {
        return findCategory(courseKey, "tx-count-dot-line-elem");
      }
      if (
        lessonId === "tuxing-c6-p1" ||
        lessonId === "tuxing-c6-p2" ||
        lessonId === "tuxing-c6-p3"
      ) {
        return findCategory(courseKey, "tx-space-fold");
      }
      if (lessonId === "tuxing-c6-p4" || lessonId === "tuxing-c6-p5") {
        return findCategory(courseKey, "tx-space-view-cut");
      }
      if (lessonId === "tuxing-c6-p6" || lessonId === "tuxing-c6-p7") {
        return findCategory(courseKey, "tx-space-puzzle");
      }
      if (ch.includes("第一讲")) return findCategory(courseKey, "tx-pos");
      if (ch.includes("第二讲")) return findCategory(courseKey, "tx-style");
      if (ch.includes("第三讲")) return findCategory(courseKey, "tx-attr");
      if (ch.includes("第四讲")) return findCategory(courseKey, "tx-count-face-stroke");
      if (ch.includes("第五讲")) return findCategory(courseKey, "tx-rel-mark");
      if (ch.includes("第六讲") || ch.includes("第七讲")) {
        return findCategory(courseKey, "tx-space-fold");
      }
      return findCategory(courseKey, "tx-count-face-stroke");
    }

    case "shuliang": {
      if (
        lessonId === "shuliang-c1-p2" ||
        lessonId === "shuliang-c1-p3" ||
        lessonId === "shuliang-c1-p4" ||
        lessonId === "shuliang-c1-p5"
      ) {
        return findCategory(courseKey, "sl-div-ratio");
      }
      if (lessonId.startsWith("shuliang-c1-"))
        return findCategory(courseKey, "sl-eq");
      if (
        lessonId === "shuliang-c2-p4" ||
        lessonId === "shuliang-c2-p5"
      ) {
        return findCategory(courseKey, "sl-inclusion");
      }
      if (lessonId.startsWith("shuliang-c2-"))
        return findCategory(courseKey, "sl-seq-extreme");
      if (lessonId === "shuliang-c3-p1" || lessonId === "shuliang-c3-p2")
        return findCategory(courseKey, "sl-work");
      if (lessonId === "shuliang-c3-p3" || lessonId === "shuliang-c3-p4")
        return findCategory(courseKey, "sl-profit");
      if (lessonId === "shuliang-c3-p5")
        return findCategory(courseKey, "sl-mix");
      if (lessonId === "shuliang-c4-p5")
        return findCategory(courseKey, "sl-cycle-special");
      if (lessonId.startsWith("shuliang-c4-"))
        return findCategory(courseKey, "sl-travel");
      if (lessonId === "shuliang-c5-p4" || lessonId === "shuliang-c5-p5")
        return findCategory(courseKey, "sl-prob");
      if (lessonId.startsWith("shuliang-c5-"))
        return findCategory(courseKey, "sl-perm");
      if (lessonId.startsWith("shuliang-c6-"))
        return findCategory(courseKey, "sl-geo");
      if (lessonId.startsWith("shuliang-c7-"))
        return findCategory(courseKey, "sl-cycle-special");
      if (ch.includes("容斥")) return findCategory(courseKey, "sl-inclusion");
      if (ch.includes("数列") || ch.includes("最值"))
        return findCategory(courseKey, "sl-seq-extreme");
      if (ch.includes("工程")) return findCategory(courseKey, "sl-work");
      if (ch.includes("利润")) return findCategory(courseKey, "sl-profit");
      if (ch.includes("溶液")) return findCategory(courseKey, "sl-mix");
      if (ch.includes("行程")) return findCategory(courseKey, "sl-travel");
      if (ch.includes("概率")) return findCategory(courseKey, "sl-prob");
      if (ch.includes("排列")) return findCategory(courseKey, "sl-perm");
      if (ch.includes("几何")) return findCategory(courseKey, "sl-geo");
      if (ch.includes("特殊") || ch.includes("周期"))
        return findCategory(courseKey, "sl-cycle-special");
      return findCategory(courseKey, "sl-div-ratio");
    }

    case "ketui": {
      if (lessonId === "ketui-c2-p1") return findCategory(courseKey, "kt-motion-graph");
      if (lessonId === "ketui-c2-p2") return findCategory(courseKey, "kt-force-newton");
      if (lessonId === "ketui-c2-p3") return findCategory(courseKey, "kt-pressure-buoyancy");
      if (lessonId === "ketui-c2-p4") return findCategory(courseKey, "kt-work-machine");
      if (lessonId === "ketui-c3-p1" || lessonId === "ketui-c3-p2") {
        return findCategory(courseKey, "kt-optics-waves");
      }
      if (lessonId === "ketui-c3-p3") return findCategory(courseKey, "kt-electricity");
      if (lessonId.startsWith("ketui-c4")) return findCategory(courseKey, "kt-chemistry");
      if (lessonId.startsWith("ketui-c5")) return findCategory(courseKey, "kt-biology");
      if (lessonId.startsWith("ketui-c6")) return findCategory(courseKey, "kt-geography");
      return findCategory(courseKey, "kt-force-newton");
    }

    case "shutui": {
      if (lessonId === "shutui-c1-p2" || lessonId === "shutui-c4-p2") {
        return findCategory(courseKey, "st-basic");
      }
      if (lessonId === "shutui-c2-p1") return findCategory(courseKey, "st-multi-diff");
      if (lessonId === "shutui-c2-p2") return findCategory(courseKey, "st-multi-quot-sum");
      if (lessonId === "shutui-c2-p3") return findCategory(courseKey, "st-recurrence");
      if (lessonId === "shutui-c2-p4") return findCategory(courseKey, "st-power");
      if (lessonId === "shutui-c3-p1" || lessonId === "shutui-c3-p2") {
        return findCategory(courseKey, "st-group");
      }
      if (lessonId === "shutui-c3-p3" || lessonId === "shutui-c3-p4") {
        return findCategory(courseKey, "st-fraction");
      }
      if (lessonId === "shutui-c3-p5" || lessonId === "shutui-c3-p6") {
        return findCategory(courseKey, "st-mechanical");
      }
      if (lessonId === "shutui-c4-p1") return findCategory(courseKey, "st-graphic");
      return findCategory(courseKey, "st-mechanical");
    }

    default:
      return findCategory(courseKey, "default");
  }
}

/** 轻量可复现伪随机数生成器，保证单元测试与服务端可选种子完全确定性 */
function createRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function buildRecognitionOptionsForCandidate(
  candidate: PracticeCandidate,
  rng: () => number,
): NonNullable<PracticeQueueItem["recognition"]> {
  const { courseKey, lessonId, recognitionCategoryKey } = candidate.question;
  const list = COURSE_RECOGNITION_CATEGORIES[courseKey] ?? [];
  const questionOverride = recognitionCategoryKey
    ? list.find((c) => c.key === recognitionCategoryKey)
    : undefined;
  const correctCat =
    questionOverride ??
    resolveRecognitionCategory({
      courseKey,
      lessonId,
      chapterTitle: candidate.chapterTitle,
    });
  const pool = list.filter((c) => c.key !== correctCat.key);
  const sameGroupPool = correctCat.group
    ? pool.filter((c) => c.group === correctCat.group)
    : [];
  const otherPool = correctCat.group
    ? pool.filter((c) => c.group !== correctCat.group)
    : pool;
  const distractors = [
    ...shuffleWithRng(sameGroupPool, rng),
    ...shuffleWithRng(otherPool, rng),
  ].slice(0, 3);
  const combined = shuffleWithRng([correctCat, ...distractors], rng);
  return {
    correctCategoryKey: correctCat.key,
    correctCategoryLabel: correctCat.label,
    options: combined.map((cat, idx) => ({
      key: RECOGNITION_LETTERS[idx] ?? String(idx + 1),
      categoryKey: cat.key,
      label: cat.label,
      hint: cat.hint,
    })),
  };
}

function toQueueItem(
  candidate: PracticeCandidate,
  recognition: PracticeQueueItem["recognition"] = null,
): PracticeQueueItem {
  return {
    question: candidate.question,
    lessonTitle: candidate.lessonTitle,
    chapterTitle: candidate.chapterTitle,
    maxGapPt: candidate.maxGapPt,
    triggerSignals: candidate.triggerSignals,
    progress: candidate.progress,
    recognition,
  };
}

function sampleBalancedByCategory(
  candidates: readonly PracticeCandidate[],
  size: number,
  rng: () => number,
): PracticeCandidate[] {
  const buckets = new Map<string, PracticeCandidate[]>();
  for (const item of candidates) {
    const catList = COURSE_RECOGNITION_CATEGORIES[item.question.courseKey] ?? [];
    const override = item.question.recognitionCategoryKey
      ? catList.find((c) => c.key === item.question.recognitionCategoryKey)
      : undefined;
    const cat =
      override ??
      resolveRecognitionCategory({
        courseKey: item.question.courseKey,
        lessonId: item.question.lessonId,
        chapterTitle: item.chapterTitle,
      });
    const bucketKey = `${item.question.courseKey}::${cat.key}`;
    const list = buckets.get(bucketKey) ?? [];
    list.push(item);
    buckets.set(bucketKey, list);
  }
  const shuffledBuckets = shuffleWithRng([...buckets.values()], rng).map((list) =>
    shuffleWithRng(list, rng),
  );
  const picked: PracticeCandidate[] = [];
  let round = 0;
  while (picked.length < size) {
    let addedInRound = false;
    for (const bucket of shuffledBuckets) {
      const next = bucket[round];
      if (!next) continue;
      picked.push(next);
      addedInRound = true;
      if (picked.length >= size) break;
    }
    if (!addedInRound) break;
    round += 1;
  }
  return picked;
}

function scoreWeakStatus(c: PracticeCandidate): number {
  const p = c.progress;
  if (!p) return 1;
  if (p.latestAttemptCorrect === false || p.isDue) return 2;
  if (p.attemptCount === 0) return 1;
  return 0;
}

function weakGapBucket(c: PracticeCandidate): number {
  return Math.round(c.maxGapPt * 20);
}

function resolveCandidateCategoryKey(item: PracticeCandidate): string {
  const catList = COURSE_RECOGNITION_CATEGORIES[item.question.courseKey] ?? [];
  const override = item.question.recognitionCategoryKey
    ? catList.find((c) => c.key === item.question.recognitionCategoryKey)
    : undefined;
  const cat =
    override ??
    resolveRecognitionCategory({
      courseKey: item.question.courseKey,
      lessonId: item.question.lessonId,
      chapterTitle: item.chapterTitle,
    });
  return `${item.question.courseKey}::${cat.key}`;
}

/**
 * 确定性间隔打散算法（参考 Anki 实践）：
 * 在保持输入优先级顺序的基础上，尽量避免连续两题撞到同一课节、同一材料套题或同一识别模型。
 */
export function interleavePracticeCandidates(
  sortedCandidates: readonly PracticeCandidate[],
): PracticeCandidate[] {
  if (sortedCandidates.length <= 2) return [...sortedCandidates];

  const remaining = sortedCandidates.map((item) => ({
    item,
    lessonKey: `${item.question.courseKey}::${item.question.lessonId}`,
    materialKey: item.question.materialGroup?.id
      ? `${item.question.courseKey}::mat::${item.question.materialGroup.id}`
      : null,
    categoryKey: resolveCandidateCategoryKey(item),
  }));

  const out: PracticeCandidate[] = [];
  let prevLesson: string | null = null;
  let prevMaterial: string | null = null;
  let prevCategory: string | null = null;

  while (remaining.length > 0) {
    let pickIdx = -1;
    if (prevLesson !== null) {
      // 1. 优先选课节、材料组、识别模型三者全不同
      pickIdx = remaining.findIndex(
        (c) =>
          c.lessonKey !== prevLesson &&
          (prevMaterial === null || c.materialKey !== prevMaterial) &&
          c.categoryKey !== prevCategory,
      );
      // 2. 退而选课节与材料组不同
      if (pickIdx === -1) {
        pickIdx = remaining.findIndex(
          (c) =>
            c.lessonKey !== prevLesson &&
            (prevMaterial === null || c.materialKey !== prevMaterial),
        );
      }
    }
    if (pickIdx === -1) pickIdx = 0;

    const [picked] = remaining.splice(pickIdx, 1);
    if (!picked) break;
    out.push(picked.item);
    prevLesson = picked.lessonKey;
    prevMaterial = picked.materialKey;
    prevCategory = picked.categoryKey;
  }

  return out;
}

/**
 * 纯函数组卷入口（带精确模式候选池总数）：
 * 返回本次抽出的题包 items 与该模式/筛选条件下的真实匹配池大小 poolTotal。
 */
export function selectPracticeQueueWithMeta(
  candidates: readonly PracticeCandidate[],
  filter: PracticeQueueFilter,
): { items: PracticeQueueItem[]; poolTotal: number } {
  const size = Math.min(40, Math.max(1, Math.round(filter.size || 10)));
  const rng = createRng(filter.seed ?? Date.now());

  const excludedCourses =
    filter.excludeCourseKeys && filter.excludeCourseKeys.length > 0
      ? new Set(filter.excludeCourseKeys)
      : null;

  const baseFiltered = candidates.filter((item) => {
    const isMultiCourse =
      filter.courseKey === "all" || filter.courseKey === "exam";
    if (!isMultiCourse && item.question.courseKey !== filter.courseKey) {
      return false;
    }
    if (
      isMultiCourse &&
      excludedCourses &&
      excludedCourses.has(item.question.courseKey)
    ) {
      return false;
    }
    if (filter.chapterTitle && item.chapterTitle !== filter.chapterTitle) {
      return false;
    }
    if (
      filter.onlyFourOption &&
      (item.question.isFiveOption ||
        (item.question.kind === "choice" && item.question.options.length !== 4))
    ) {
      return false;
    }
    if (filter.favoritesOnly && !item.progress?.favorite) {
      return false;
    }
    if (filter.errorTag) {
      const tags = item.progress?.errorTags ?? [];
      if (!tags.includes(filter.errorTag)) return false;
    }
    return true;
  });

  if (filter.mode === "due") {
    const dueList = baseFiltered.filter((item) => {
      if (!item.progress || item.progress.dueAt === null) return false;
      return filter.includeScheduled ? true : item.progress.isDue;
    });
    const compareDuePriority = (a: PracticeCandidate, b: PracticeCandidate) => {
      // 顽固错题（Leech）优先于普通复习题
      const aLeech = a.progress?.leech ? 0 : 1;
      const bLeech = b.progress?.leech ? 0 : 1;
      if (aLeech !== bLeech) return aLeech - bLeech;
      // 未清零错题（streak = 0）优先于已答对巩固题（streak >= 1）
      const aWrong = (a.progress?.streak ?? 0) === 0 ? 0 : 1;
      const bWrong = (b.progress?.streak ?? 0) === 0 ? 0 : 1;
      if (aWrong !== bWrong) return aWrong - bWrong;
      return (a.progress?.dueAt ?? 0) - (b.progress?.dueAt ?? 0);
    };
    const overdueBucket = dueList
      .filter((item) => item.progress?.isDue)
      .sort(compareDuePriority);
    const scheduledBucket = dueList
      .filter((item) => !item.progress?.isDue)
      .sort(compareDuePriority);
    const ordered = [
      ...interleavePracticeCandidates(overdueBucket),
      ...interleavePracticeCandidates(scheduledBucket),
    ];
    return {
      items: ordered.slice(0, size).map((item) => toQueueItem(item)),
      poolTotal: dueList.length,
    };
  }

  if (filter.mode === "error-tag") {
    const errList = baseFiltered.filter((item) => {
      const p = item.progress;
      if (!p) return false;
      if (filter.errorTag) return p.errorTags.includes(filter.errorTag);
      return (
        p.errorTags.length > 0 ||
        p.latestAttemptCorrect === false ||
        p.firstAttemptCorrect === false
      );
    });
    errList.sort((a, b) => {
      const aWrong = a.progress?.latestAttemptCorrect === false ? 0 : 1;
      const bWrong = b.progress?.latestAttemptCorrect === false ? 0 : 1;
      if (aWrong !== bWrong) return aWrong - bWrong;
      const aLeech = a.progress?.leech ? 0 : 1;
      const bLeech = b.progress?.leech ? 0 : 1;
      if (aLeech !== bLeech) return aLeech - bLeech;
      return (
        (b.progress?.latestAttemptAt ?? 0) - (a.progress?.latestAttemptAt ?? 0)
      );
    });
    const interleaved = interleavePracticeCandidates(errList);
    return {
      items: interleaved.slice(0, size).map((item) => toQueueItem(item)),
      poolTotal: errList.length,
    };
  }

  if (filter.mode === "recognize") {
    // 识别快判聚焦真实考题（剔除纯文字方法微测剧透题；图形推理必须带题干图）
    const choicePool = baseFiltered.filter(
      (item) =>
        item.question.kind === "choice" &&
        item.question.isRealQuestion &&
        (item.question.courseKey !== "tuxing" || Boolean(item.question.stemMedia)),
    );
    const picked = sampleBalancedByCategory(choicePool, size, rng);
    return {
      items: picked.map((item) =>
        toQueueItem(item, buildRecognitionOptionsForCandidate(item, rng)),
      ),
      poolTotal: choicePool.length,
    };
  }

  if (filter.mode === "weak") {
    // 优先使用真实公考真题进行薄弱诊断，避免教研微测/自编题混入污染失分评估
    const realOnly = baseFiltered.filter((item) => item.question.isRealQuestion);
    const weakPool = realOnly.length > 0 ? realOnly : baseFiltered;
    const ranked = [...weakPool].sort((a, b) => {
      // 按 0.05pt 分桶以保证比较器满足严格弱序（传递性），再按作答薄弱状态与精确缺口排序
      const bucketDiff = weakGapBucket(b) - weakGapBucket(a);
      if (bucketDiff !== 0) return bucketDiff;
      const statusDiff = scoreWeakStatus(b) - scoreWeakStatus(a);
      if (statusDiff !== 0) return statusDiff;
      return b.maxGapPt - a.maxGapPt;
    });
    // 从高优先梯队做适度打散抽样（取前 max(size * 2, 24) 题再均衡抽样，避免每轮完全一模一样）
    const topTier = ranked.slice(0, Math.max(size * 2, 24));
    const picked = sampleBalancedByCategory(topTier, size, rng);
    return {
      items: picked.map((item) => toQueueItem(item)),
      poolTotal: weakPool.length,
    };
  }

  // timed（专项/限时小测）：跨章节均衡抽样
  const picked = sampleBalancedByCategory(baseFiltered, size, rng);
  return {
    items: picked.map((item) => toQueueItem(item)),
    poolTotal: baseFiltered.length,
  };
}

/**
 * 纯函数组卷入口：根据 5 种模式与过滤条件从候选全池组装本次练习题包。
 */
export function selectPracticeQueue(
  candidates: readonly PracticeCandidate[],
  filter: PracticeQueueFilter,
): PracticeQueueItem[] {
  return selectPracticeQueueWithMeta(candidates, filter).items;
}

export function clampPracticeSize(raw: string | null | undefined, fallback = 10): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(40, Math.max(3, Math.round(n)));
}
