/**
 * 教程知识速查（M41）
 *
 * 纯静态数据，不读文件、不查数据库。只放两类内容：
 *  - 形式逻辑：翻译、有效推理、矛盾关系、文氏图
 *  - 论证逻辑：结构、二句式、削弱/加强、因果方向、问法
 *  - 言语：3 步走、找重点、行文脉络、主题词、选项排除、语句表达、逻辑填空
 *  - 资料分析：三量关系、比重/平均/倍数、增速累积拆分、百化分、速算方法、陷阱
 *
 * 表格只做方法速查，不替代正文；具体来源与原稿页码仍在教程页。
 */

export interface CheatsheetRow {
  /** 规则 / 关键词 */
  left: string;
  /** 箭头 / 结论 */
  right: string;
}

export interface CheatsheetSection {
  id: string;
  title: string;
  rows: CheatsheetRow[];
}

const XINGSHI: CheatsheetSection[] = [
  {
    id: "translate",
    title: "翻译规则",
    rows: [
      { left: "如果 A 那么 B / 只要 A 就 B / 所有 A 都是 B", right: "A → B" },
      { left: "只有 A 才 B / 不 A 不 B", right: "B → A" },
      { left: "除非 A，否则 B", right: "非A → B" },
      { left: "除非 A，否则不 B", right: "B → A" },
      { left: "A 或 B（至少一个）", right: "非A → B；非B → A" },
      { left: "A 且 B", right: "A、B 都真" },
      { left: "A、B 至多一个", right: "非A 或 非B" },
      { left: "如果 A 那么 B，否则就不 A", right: "A → B" },
    ],
  },
  {
    id: "valid",
    title: "有效推理只有两条",
    rows: [
      { left: "肯定前件", right: "A→B，A 真 ⇒ B 真（顺推）" },
      { left: "否定后件", right: "A→B，B 假 ⇒ A 假（逆否）" },
      { left: "否定前件", right: "A→B，A 假 ⇒ 停，B 不确定" },
      { left: "肯定后件", right: "A→B，B 真 ⇒ 停，A 不确定" },
      { left: "逆否得到「或」", right: "还要用事实真否一推一" },
    ],
  },
  {
    id: "contradiction",
    title: "矛盾关系",
    rows: [
      { left: "A / 非A", right: "必一真一假" },
      { left: "所有 S 都是 P / 有的 S 不是 P", right: "必一真一假" },
      { left: "所有 S 都不是 P / 有的 S 是 P", right: "必一真一假" },
      { left: "A 且 B / 非A 或 非B", right: "必一真一假" },
      { left: "A 或 B / 非A 且 非B", right: "必一真一假" },
      { left: "如果 A 那么 B / A 且 非B", right: "必一真一假" },
    ],
  },
  {
    id: "venn",
    title: "文氏图",
    rows: [
      { left: "所有 A 都是 B", right: "A 包含在 B 内" },
      { left: "有的 A 是 B", right: "A 与 B 有交集" },
      { left: "所有 A 都不是 B", right: "A 与 B 不相交" },
      { left: "有的 A 不是 B", right: "A 有一部分在 B 外" },
    ],
  },
];

const LUNZHENG: CheatsheetSection[] = [
  {
    id: "structure",
    title: "论证结构",
    rows: [
      { left: "论据", right: "支持结论的理由 / 数据 / 实验" },
      { left: "结论", right: "作者最终要你相信的判断" },
      { left: "背景", right: "交代话题，不承担推理" },
      { left: "提问句", right: "问支持 / 削弱 / 前提 / 解释" },
    ],
  },
  {
    id: "two-sentence",
    title: "二句式两条母结构",
    rows: [
      { left: "论据 A→B，结论 A→C", right: "补 B→C" },
      { left: "论据 A→C，结论 B→C", right: "补 B→A" },
      { left: "只要 B 就 C / 只有 C 才 B", right: "都是 B→C" },
      { left: "只要 B 就 A / 只有 A 才 B", right: "都是 B→A" },
      { left: "一句式（无重复项）", right: "可直接支持结论" },
    ],
  },
  {
    id: "weaken",
    title: "削弱优先级",
    rows: [
      { left: "指出不同", right: "群体 / 指标 / 概念 / 时间范围" },
      { left: "另有他因", right: "引入能单独导致结果的原因" },
      { left: "因果倒置", right: "结果反过来导致原因" },
      { left: "前真后假", right: "原因成立但结果没发生" },
      { left: "举反例", right: "个例通常弱于机制/群体" },
      { left: "拆桥", right: "指出论据关键词推不出结论关键词" },
    ],
  },
  {
    id: "strengthen",
    title: "加强优先级",
    rows: [
      { left: "搭桥", right: "补上论据→结论的缺口" },
      { left: "排除他因", right: "说明没有别的因素干扰" },
      { left: "补充论据", right: "给论据再加一个支持事实" },
      { left: "解释机制", right: "说明 A 通过什么过程导致 B" },
      { left: "指出相同", right: "实验/调查/类比两组可比" },
    ],
  },
  {
    id: "causal",
    title: "因果方向",
    rows: [
      { left: "由因推果", right: "论据是因，结论是果（预言家）" },
      { left: "由果推因", right: "论据是果，结论是因（刑侦）" },
      { left: "由因推果削弱", right: "让结果不成立的他因" },
      { left: "由果推因削弱", right: "让结果成立的另一原因" },
    ],
  },
  {
    id: "question-types",
    title: "问法对照",
    rows: [
      { left: "支持 / 加强", right: "找能让结论更成立的一项" },
      { left: "削弱 / 质疑", right: "找能让结论更不成立的一项" },
      { left: "前提 / 假设", right: "找论证必须依赖的桥" },
      { left: "解释", right: "找能说明矛盾现象的一项" },
      { left: "选非", right: "先看清问「不能支持」还是「不能削弱」" },
      { left: "结论推出", right: "只推能必然成立的，不推可能" },
      { left: "评价", right: "找影响论证成立与否的关键问题" },
    ],
  },
];

const YANYU: CheatsheetSection[] = [
  {
    id: "three-steps",
    title: "中心理解 3 步走",
    rows: [
      { left: "步骤 1", right: "找重点、找中心句（句子与句子的关系）" },
      { left: "步骤 2", right: "同义替换（大意一致即可，不强求原词）" },
      { left: "步骤 3", right: "选项排除（先排一定不能选，再排基本不能选）" },
      { left: "总原则", right: "先看完整文段，再用关联词辅助验证" },
    ],
  },
  {
    id: "signals",
    title: "找重点的信号",
    rows: [
      { left: "转折", right: "但是 / 然而 / 不过 / 其实 / 事实上 → 转折后是重点" },
      { left: "因果", right: "因此 / 所以 / 可见 / 总之 → 结论后是重点" },
      { left: "对策", right: "应该 / 需要 / 必须 / 唯有 / 除非 / 只要…才 → 对策是重点" },
      { left: "并列", right: "一方面…另一方面 / 同时 / 此外 / 以及 → 各点并列，选项要覆盖全" },
      { left: "例子", right: "比如 / 例如 / 就像 / 典型 → 例子服务于观点，通常不作答案" },
      { left: "解释", right: "也就是说 / 具体来说 / 因为 → 解释说明，通常非重点" },
    ],
  },
  {
    id: "structure",
    title: "行文脉络",
    rows: [
      { left: "总分", right: "首句观点 + 后文分述；观点在首句" },
      { left: "分总", right: "前文分述 + 尾句总结；结论在尾句" },
      { left: "总分总", right: "首尾呼应；首尾都可能概括主旨" },
      { left: "并列", right: "几点并列、无明显侧重；选项不能只覆盖一点" },
      { left: "问题→对策", right: "问题是引子，对策是落脚点" },
      { left: "背景→观点", right: "背景是引子，观点句是重点" },
    ],
  },
  {
    id: "theme",
    title: "主题词判断",
    rows: [
      { left: "方法 1", right: "中心句围绕的核心话题（一般前有引入、后有解释）" },
      { left: "方法 2", right: "每句话都围绕的相同话题" },
      { left: "方法 3", right: "首句引出的话题，常是主题之一" },
      { left: "选项要求", right: "正确答案必须包含主题词；缺主题词基本不能选" },
      { left: "允许变化", right: "原词优先，但可适当扩大 / 缩小 / 替换，最终对比择优" },
    ],
  },
  {
    id: "options",
    title: "选项排除三层",
    rows: [
      { left: "一定不能选", right: "与文意相悖 / 文段未提及 / 无关对策" },
      { left: "基本不能选", right: "缺主题词 / 分述句 / 例子 / 片面 / 转折或结论之前" },
      { left: "可次选", right: "主题词范围适当扩大缩小 / 表述不明确 / 较笼统" },
      { left: "择优顺序", right: "先排一定不能选，再排基本不能选，最后在可次选里对比" },
      { left: "绝对化", right: "“最 / 都 / 必须”先警惕，但不能只凭绝对词判错" },
    ],
  },
  {
    id: "sentences",
    title: "语句表达",
    rows: [
      { left: "填空·开头", right: "总起下文，抓后文核心话题" },
      { left: "填空·中间", right: "承上启下，前后话题都要接住" },
      { left: "填空·结尾", right: "总结前文，或提出对策 / 结论" },
      { left: "接语选择", right: "看尾句的新话题；后文不能偏离核心话题" },
      { left: "排序·首句", right: "引出话题、背景、定义；指代词 / 关联词开头通常不作首句" },
      { left: "排序·捆绑", right: "指代词、关联词、时间顺序、重复词可捆绑" },
      { left: "排序·尾句", right: "总结句、对策句、结论句常作尾句" },
    ],
  },
  {
    id: "fill",
    title: "逻辑填空",
    rows: [
      { left: "语境·解释", right: "前后文在解释空格含义，找对应词" },
      { left: "语境·并列", right: "近义 / 反义 / 相同句式；语义方向一致或相反" },
      { left: "语境·转折", right: "前后语义相反，注意转折词" },
      { left: "语境·递进", right: "语义逐层加深，注意递进词" },
      { left: "词辨·轻重", right: "语义轻重是否匹配语境" },
      { left: "词辨·色彩", right: "褒义 / 贬义 / 中性是否匹配" },
      { left: "词辨·搭配", right: "固定搭配、适用对象、范围是否匹配" },
      { left: "词辨·语体", right: "书面 / 口语、正式 / 非正式是否匹配" },
    ],
  },
];

const TUXING: CheatsheetSection[] = [
  {
    id: "three-plus-three",
    title: "3+3 判定树",
    rows: [
      { left: "有一样的图案 · 完全一样", right: "位置：平移 / 旋转翻转 → 相邻比较" },
      { left: "有一样的图案 · 部分一样", right: "样式：加减同异 / 黑白运算" },
      { left: "有一样的图案 · 都有小元素", right: "标记：点 / 线 / 角 / 面 / 多个" },
      { left: "没有一样的图案 · 规则美观", right: "属性：对称 → 曲直 → 开闭" },
      { left: "没有一样的图案 · 数量明显", right: "数量：面 / 笔画 / 点 / 线 / 元素 / 直角" },
      { left: "没有一样的图案 · 特别简单/复杂", right: "图形关系：相离 / 包含 / 相交 / 共同图案 / 外框" },
    ],
  },
  {
    id: "position",
    title: "位置规律",
    rows: [
      { left: "平移方向", right: "直线（上下/左右/斜线）或绕圈（顺/逆时针）" },
      { left: "平移步数", right: "恒定（高频）/ 递增（较少）；拆分 + 就近" },
      { left: "16 宫格", right: "先看内部：有规律绕圈，无规律走直线" },
      { left: "25 宫格 / 蜂窝", right: "底层同 16；多 1 圈、斜线空间更大、整体运动" },
      { left: "隐藏外框", right: "就近 + 找特殊（唯一、长）" },
      { left: "旋转", right: "顺/逆时针；30° / 45° / 60° / 90° / 180°" },
      { left: "翻转", right: "左右=竖轴对称；上下=横轴对称；180°=上下左右都变" },
      { left: "相邻比较", right: "有不动 → 以不动为锚 → 移动 / 颜色" },
    ],
  },
  {
    id: "style",
    title: "样式规律",
    rows: [
      { left: "相加", right: "两幅图全部加在一起" },
      { left: "相减", right: "图 1 − 图 2 = 图 1 剩下的" },
      { left: "求同", right: "保留相同部分" },
      { left: "求异", right: "删除相同部分，再重组（高频）" },
      { left: "相减 vs 求异", right: "区别是“是否重新组合”" },
      { left: "黑白运算", right: "外轮廓一样、内部个数不一样；规则从题干推" },
      { left: "黑白提醒", right: "黑+白不一定等于白+黑" },
      { left: "黑白提速", right: "相同颜色区域一起看 / 对比选项找差异" },
      { left: "标记", right: "先数几个，再看标记什么（点/线/角/面/多个）" },
    ],
  },
  {
    id: "attribute",
    title: "属性规律",
    rows: [
      { left: "轴对称", right: "“等腰”元素出现；能画对称轴" },
      { left: "中心对称", right: "平行四边形、N/Z/S、相同图形反着放" },
      { left: "两者兼有", right: "存在相互垂直的对称轴" },
      { left: "对称细化（1 条）", right: "方向 → 与原图的线 / 面 / 点关系" },
      { left: "对称细化（多条）", right: "数量" },
      { left: "多个规则图形", right: "1+1 → 平行/垂直/相交；N+N → 识别/运算" },
      { left: "曲直", right: "全直 / 全曲 / 曲+直；6 图 3 曲=1/2，9 图 6 曲=2/3" },
      { left: "开闭", right: "全开 / 全闭 / 半开半闭；生活化、明显缺口" },
    ],
  },
  {
    id: "quantity",
    title: "数量规律",
    rows: [
      { left: "数量顺序", right: "面 → 笔画 → 点 → 线 → 元素 → 直角；线特征 > 面特征" },
      { left: "面", right: "白色封闭区域；黑色不算；所有面 / 大小面 / 相同面" },
      { left: "笔画", right: "奇点 0/2=1 笔，4=2 笔；日/田/五角星/圆相交；多端点；去外框" },
      { left: "点", right: "交点 / 切点 / 框点 / 曲直交点；端点不是点" },
      { left: "线", right: "看拐点；平行线；曲直交点优先于曲线数" },
      { left: "元素", right: "独立→个数/种类；颜色分种、大小多算一种；连在一起→部分数" },
      { left: "元素运算", right: "2 种→运算→换算（图1+图3=2×图2）；>2 种→找相同" },
      { left: "直角", right: "十字架/直角三角形/矩形；少→数直角，多→数笔画" },
    ],
  },
  {
    id: "relation-space",
    title: "图形关系与空间",
    rows: [
      { left: "图形关系", right: "相离 / 包含 / 相交；相交再分点 / 边 / 面" },
      { left: "共同图案", right: "共同图案 + 复杂图案 → 看两者位置关系" },
      { left: "外框", right: "看得见的外框 / 看不见的外框" },
      { left: "六面体顺序", right: "相对面排除 → 唯一用箭头 → 2 近公共边 / 3 近公共点" },
      { left: "相对面", right: "同行/同列隔一个；Z 字两端" },
      { left: "公共边", right: "直角两边；一行列 4 面两端；L 型随便滚" },
      { left: "四面体", right: "箭头法（主）+ 公共边（辅）" },
      { left: "三视图", right: "外部轮廓定方向，内部线条定选项；遮挡不画线，曲面变直线" },
      { left: "截面", right: "一刀切、刀无限大、不能拐弯；空心看空腔；三点截面" },
      { left: "立体拼合", right: "最大/最抽象优先；按层数排除" },
      { left: "平面拼合", right: "特殊线条 → 等长线 → 拆选项；只能平移" },
    ],
  },
  {
    id: "traps",
    title: "高频易错",
    rows: [
      { left: "重合会减少图案数量", right: "3,3,2 优先；3,3,4 排除" },
      { left: "相减 vs 求异", right: "是否重新组合" },
      { left: "黑白运算", right: "黑+白不一定等于白+黑" },
      { left: "对称", right: "外框对称 ≠ 整体对称；内部填充可能破坏对称" },
      { left: "笔画", right: "加外框不影响笔画数；可去外框看" },
      { left: "点", right: "端点不是点" },
      { left: "元素", right: "相同面大小不同不算；元素种类大小不同算一种" },
      { left: "直角 vs 笔画", right: "十字架/田：少→数直角，多→数笔画" },
      { left: "空间", right: "公共边一样图案左右易混，用箭头法校验" },
      { left: "平面拼合", right: "多数考试不能旋转、不能翻转" },
    ],
  },
];

const ZILIAOFENXI: CheatsheetSection[] = [
  {
    id: "three-quantities",
    title: "三量关系",
    rows: [
      { left: "基期量", right: "现期量 ÷ (1 + r)" },
      { left: "现期量", right: "基期量 × (1 + r)" },
      { left: "增长量", right: "现期量 − 基期量" },
      { left: "增长量（另一写法）", right: "基期量 × r = 现期量 × r ÷ (1 + r)" },
      { left: "增长率", right: "增长量 ÷ 基期量 = 现期量 ÷ 基期量 − 1" },
      { left: "下降", right: "r 取负；减少量 = 基期量 − 现期量" },
    ],
  },
  {
    id: "ratio-average",
    title: "比重 / 平均数 / 倍数",
    rows: [
      { left: "比重", right: "部分量 ÷ 整体量" },
      { left: "比重变化", right: "部分增速 − 整体增速（单位：百分点）" },
      { left: "基期比重", right: "现期比重 × (1 + 整体增速) ÷ (1 + 部分增速)" },
      { left: "平均数", right: "总量 ÷ 份数" },
      { left: "平均数增长率", right: "≈ 总量增速 − 份数增速" },
      { left: "倍数", right: "A ÷ B；A 比 B 多 (A − B) ÷ B" },
    ],
  },
  {
    id: "growth-accumulate",
    title: "增速累积与拆分",
    rows: [
      { left: "间隔增长率", right: "r1 + r2 + r1 × r2" },
      { left: "混合增长率", right: "在两部分增速之间，偏向基期量大的一侧" },
      { left: "乘积增长率", right: "r1 + r2 + r1 × r2" },
      { left: "比值增长率", right: "(rA − rB) ÷ (1 + rB)" },
      { left: "两期比重差", right: "现期比重 × (r部分 − r整体) ÷ (1 + r部分)" },
      { left: "增长量比较", right: "现期大、r 大者通常更大（同向比较）" },
    ],
  },
  {
    id: "fraction-table",
    title: "百化分速查",
    rows: [
      { left: "50% = 1/2", right: "增量 ≈ 现期 ÷ 3" },
      { left: "33.3% = 1/3", right: "增量 ≈ 现期 ÷ 4" },
      { left: "25% = 1/4", right: "增量 ≈ 现期 ÷ 5" },
      { left: "20% = 1/5", right: "增量 ≈ 现期 ÷ 6" },
      { left: "16.7% = 1/6", right: "增量 ≈ 现期 ÷ 7" },
      { left: "14.3% = 1/7", right: "增量 ≈ 现期 ÷ 8" },
      { left: "12.5% = 1/8", right: "增量 ≈ 现期 ÷ 9" },
      { left: "11.1% = 1/9", right: "增量 ≈ 现期 ÷ 10" },
      { left: "10% = 1/10", right: "增量 ≈ 现期 ÷ 11" },
      { left: "9.1% = 1/11", right: "增量 ≈ 现期 ÷ 12" },
      { left: "8.3% = 1/12", right: "增量 ≈ 现期 ÷ 13" },
      { left: "7.7% = 1/13", right: "增量 ≈ 现期 ÷ 14" },
      { left: "7.1% = 1/14", right: "增量 ≈ 现期 ÷ 15" },
      { left: "6.7% = 1/15", right: "增量 ≈ 现期 ÷ 16" },
      { left: "6.25% = 1/16", right: "增量 ≈ 现期 ÷ 17" },
      { left: "5.9% = 1/17", right: "增量 ≈ 现期 ÷ 18" },
      { left: "5.6% = 1/18", right: "增量 ≈ 现期 ÷ 19" },
      { left: "5.3% = 1/19", right: "增量 ≈ 现期 ÷ 20" },
      { left: "5% = 1/20", right: "增量 ≈ 现期 ÷ 21" },
    ],
  },
  {
    id: "method-choice",
    title: "速算方法怎么选",
    rows: [
      { left: "|r| ≤ 5%", right: "化除为乘：现期 × r − 现期 × r²" },
      { left: "5% < |r| ≤ 10%", right: "化除为乘 + 轻修正" },
      { left: "r 接近 1/n", right: "份数：增量 ≈ 现期 ÷ (n + 1)" },
      { left: "r 不接近常用分数", right: "直除 / 截位" },
      { left: "多位数乘法", right: "凑整 + r² 修正" },
      { left: "分式比较", right: "直除 / 差分 / 基准线" },
      { left: "增长量比较", right: "现期大且 r 大者通常更大" },
    ],
  },
  {
    id: "traps",
    title: "常见陷阱",
    rows: [
      { left: "正增长直接乘", right: "偏大，要下修；负增长偏小，要上修" },
      { left: "百分点 vs 百分比", right: "比重变化说百分点；增速变化才说百分比" },
      { left: "求基期", right: "先估增量，再用现期 − 增量，不要硬除" },
      { left: "量级", right: "万亿 / 亿 / 万先统一，选项常设 10 倍坑" },
      { left: "时间范围", right: "累计（1—8 月）≠ 单月（8 月）" },
      { left: "同比 vs 环比", right: "先确认基期是去年同期还是上期" },
      { left: "选项差距 < 1%", right: "放弃口算捷径，回到直除 / 截位" },
    ],
  },
];

const CHEATSHEETS: Record<string, CheatsheetSection[]> = {
  xingshi: XINGSHI,
  lunzheng: LUNZHENG,
  yanyu: YANYU,
  tuxing: TUXING,
  ziliaofenxi: ZILIAOFENXI,
};

export function getTutorialCheatsheet(
  tutorialKey: string,
): CheatsheetSection[] {
  return CHEATSHEETS[tutorialKey] ?? [];
}
