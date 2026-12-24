import type {
  RawArgumentSortBlock,
  RawStepDrillBlock,
} from "../raw-types.ts";
import type {
  TeachBlockIR,
  TeachInteractiveDrillBlockIR,
  VisualLabPayloadIR,
} from "./types.ts";

function makeStepDrill(block: RawStepDrillBlock): TeachInteractiveDrillBlockIR {
  return {
    id: block.id,
    type: "interactive-drill",
    drillKind: "step-drill",
    ...(block.title ? { title: block.title } : {}),
    payload: block,
  };
}

function makeSortDrill(block: RawArgumentSortBlock): TeachInteractiveDrillBlockIR {
  return {
    id: block.id,
    type: "interactive-drill",
    drillKind: "argument-sort",
    ...(block.title ? { title: block.title } : {}),
    payload: block,
  };
}

function makeVisualLab(payload: VisualLabPayloadIR): TeachInteractiveDrillBlockIR {
  return {
    id: payload.id,
    type: "interactive-drill",
    drillKind: "visual-lab",
    ...(payload.title ? { title: payload.title } : {}),
    payload,
  };
}

/**
 * 图形推理（刘义恒）· 全 7 讲靶向互动微练 + 3 大交互教具
 *
 * 全部聚焦「考场破题动作、阈值分流与避坑红线」，绝不剧透本页盲测真题。
 */
export const TUXING_LESSON_INTERACTIVE_BLOCKS: Record<
  string,
  TeachInteractiveDrillBlockIR[]
> = {
  // 第一讲 · 位置规律
  "tuxing-c1-p2": [
    makeSortDrill({
      id: "tuxing-c1-p2-drill-3x3",
      type: "argument-sort",
      title: "互动速分：3+3 大类入口 6 景秒判",
      prompt: "看到以下 6 种典型题干视觉特征，第一眼应该切入哪一大类？",
      buckets: [
        { id: "pos", label: "位置规律" },
        { id: "style", label: "样式规律" },
        { id: "mark", label: "功能标记" },
        { id: "attr", label: "属性规律" },
        { id: "count", label: "数量规律" },
        { id: "rel", label: "图形间关系" },
      ],
      items: [
        {
          id: "i1",
          text: "4×4 宫格中每幅图都有 4 个黑块，位置逐幅变化（偶有 1 幅只看到 3 个）",
          bucket: "pos",
          note: "元素完全相同、个数相等或因重合略减 → 位置规律。",
        },
        {
          id: "i2",
          text: "九宫格每格均由相同外框组成，但每幅图黑块数量为 3、5、4、2 不等",
          bucket: "style",
          note: "外轮廓完全相同 + 黑块个数不等 → 黑白运算（样式规律）。",
        },
        {
          id: "i3",
          text: "每幅图主体图形各不相同，但每幅图里都带着 2 个突兀小黑点",
          bucket: "mark",
          note: "恒定出现小黑点/箭头指示位置属性 → 功能元素标记。",
        },
        {
          id: "i4",
          text: "六幅图彼此完全不同，但每幅都很规整，频繁出现等腰三角形与 S/Z 字形",
          bucket: "attr",
          note: "无相同图案且规整美观 → 优先属性规律（对称性第一大哥）。",
        },
        {
          id: "i5",
          text: "图形凌乱不对称，但连续出现“日”字、“田”字变形、五角星与多端点图形",
          bucket: "count",
          note: "日/田/星/多端点是笔画数（数量规律）的强特征图。",
        },
        {
          id: "i6",
          text: "每幅图都由两个明显多边形紧贴而成，共有一条长短不一的公共边",
          bucket: "rel",
          note: "双图组合紧贴共享边/点/面 → 图形间关系。",
        },
      ],
      explanation: [
        [
          {
            text: "3+3 判定树的核心是先用 2 秒判断「有没有一样图案」，再按强特征直接分流，避免考场盲目逐个试规律。",
          },
        ],
      ],
    }),
  ],

  "tuxing-c1-p4": [
    makeStepDrill({
      id: "tuxing-c1-p4-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "16 宫格内外分流与步数微练",
      intro: [[{ text: "做 16 宫格黑白块平移前，先通过 3 关验证你的第一眼判断。" }]],
      steps: [
        {
          id: "s1",
          prompt: "拿到一道 16 宫格黑白块平移题（黑块总数恒定），第一步最该先数哪里？",
          options: [
            { key: "A", text: "先数中间 4 格（田字内圈）的黑块个数是否恒定" },
            { key: "B", text: "直接假设所有黑块都按顺时针绕大圈" },
            { key: "C", text: "直接按行统计每行黑块数量" },
            { key: "D", text: "先判断对称轴方向" },
          ],
          answer: "A",
          explanation: [
            [{ text: "中间 4 格黑块数恒定 → 100% 内外分开绕圈；忽多忽少 → 立刻放弃绕圈改看横竖/斜线直线平移。" }],
          ],
        },
        {
          id: "s2",
          prompt: "若 16 宫格中间 4 格黑块数依次为「1、2、0、2、1」，下一步应立刻切换什么思路？",
          options: [
            { key: "A", text: "强行继续内外绕圈，认为内圈发生了重合" },
            { key: "B", text: "果断放弃内外绕圈，改看每行左右、每列上下或斜线直线移动" },
            { key: "C", text: "直接改做黑白运算" },
            { key: "D", text: "改数白色封闭面数量" },
          ],
          answer: "B",
          explanation: [
            [{ text: "中间 4 格黑块数频繁变动，说明黑块在内外之间自由穿梭，必然是横/竖/斜线平移而非内外独立绕圈。" }],
          ],
        },
        {
          id: "s3",
          prompt: "外圈 12 格绕圈平移时，如果两个相同黑块让你分不清步数，哪种提速动作最稳？",
          options: [
            { key: "A", text: "凭直觉猜递增步数 1, 2, 3, 4" },
            { key: "B", text: "只看图 1 和图 2 两个画面就下结论" },
            { key: "C", text: "按就近原则先假设恒定步数，并连续核对至少 3 幅图与选项差异格" },
            { key: "D", text: "把所有 16 格坐标全部列方程求解" },
          ],
          answer: "C",
          explanation: [
            [{ text: "考场恒定步数远高频于递增步数；按就近假设并连验 3 幅图，再盯选项差异格即可稳杀。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c1-p6": [
    makeStepDrill({
      id: "tuxing-c1-p6-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "旋转 vs 翻转：箭头法与时针法快判",
      steps: [
        {
          id: "s1",
          prompt: "把一个不对称图形「先上下翻转，再左右翻转」，其最终效果等价于以下哪一项？",
          options: [
            { key: "A", text: "顺时针旋转 90°" },
            { key: "B", text: "平面内旋转 180°" },
            { key: "C", text: "只做了一次左右翻转" },
            { key: "D", text: "回到原图完全不变" },
          ],
          answer: "B",
          explanation: [
            [{ text: "单次翻转会改变时针方向，连翻两次（上下+左右）时针恢复原向且上下左右全颠倒，完全等价于旋转 180°！" }],
          ],
        },
        {
          id: "s2",
          prompt: "用箭头法区分旋转和翻转时，箭头朝下（↓）指向屏幕下方，某黑点在屏幕左侧，它位于箭头的哪一侧？",
          options: [
            { key: "A", text: "箭头的左侧" },
            { key: "B", text: "箭头的右侧" },
            { key: "C", text: "无法判断，必须换题" },
            { key: "D", text: "箭头正前方" },
          ],
          answer: "B",
          explanation: [
            [{ text: "核心避坑红线：左右是「相对箭头自身朝向」的左右！顺着箭头朝下看，屏幕左侧恰是箭头的右手边。" }],
          ],
        },
        {
          id: "s3",
          prompt: "两幅图用「同一起点 → 同一路径 → 同一终点」画时针，图 1 是顺时针，图 2 变成逆时针，说明图 1 到图 2 一定发生了？",
          options: [
            { key: "A", text: "纯旋转 90°" },
            { key: "B", text: "纯旋转 180°" },
            { key: "C", text: "至少发生了一次翻转（镜像）" },
            { key: "D", text: "发生了平移" },
          ],
          answer: "C",
          explanation: [
            [{ text: "平移和任意角度旋转都不改变时针方向；只有翻转（奇数次镜像）才会让顺/逆时针互换。" }],
          ],
        },
      ],
    }),
  ],

  // 第二讲 · 样式与标记
  "tuxing-c2-p2": [
    makeStepDrill({
      id: "tuxing-c2-p2-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "相减 vs 求异与差异线秒杀微练",
      steps: [
        {
          id: "s1",
          prompt: "「相减（图1 − 图2）」与「去同求异」最本质的区别是什么？",
          options: [
            { key: "A", text: "是否保留相同线条" },
            { key: "B", text: "相减只留图 1 剩下的部分；求异会把图 1、图 2 各自剩下的重新组合在一起" },
            { key: "C", text: "相减只考九宫格，求异只考两组图" },
            { key: "D", text: "两者完全等价，没有区别" },
          ],
          answer: "B",
          explanation: [
            [{ text: "牢记区别在于「是否重新组合」：图 1 − 图 2 只剩图 1 独有部分；去同求异则是删掉公共部分后把两图剩余部分拼合。" }],
          ],
        },
        {
          id: "s2",
          prompt: "做复杂线条的去同求异题时，最省时的考场动作是？",
          options: [
            { key: "A", text: "在草稿纸上把整幅结果图完整画出来再找选项" },
            { key: "B", text: "先扫 A/B/C/D 找一条最明显的差异线（有的选项有、有的没有），只算这一条线" },
            { key: "C", text: "先数每幅图总线段数再相减" },
            { key: "D", text: "把图 1 拆成对称轴再叠加" },
          ],
          answer: "B",
          explanation: [
            [{ text: "差异线秒排法：单挑 1–2 条四项有差异的线段做同异运算，往往 5 秒内就能锁定唯一选项。" }],
          ],
        },
        {
          id: "s3",
          prompt: "发现前两图直接去同求异和图 3 线条数对得上，但方向差了 90°，应立刻检查哪种拔高考法？",
          options: [
            { key: "A", text: "改数交点数量" },
            { key: "B", text: "先旋转/翻转其中一幅图，再做去同求异（或先求异再旋转）" },
            { key: "C", text: "改看开闭性" },
            { key: "D", text: "改看元素种类" },
          ],
          answer: "B",
          explanation: [
            [{ text: "「旋转/翻转 + 样式运算」是省考与国考最高频的拔高复合套路，注意用第一组/第一行验死是先转后算还是先算后转。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c2-p4": [
    makeStepDrill({
      id: "tuxing-c2-p4-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "黑白运算真值表与差异格避坑微练",
      steps: [
        {
          id: "s1",
          prompt: "第一行推出「黑 + 白 = 黑」，问号所在行遇到「白 + 黑」时，可以直接填黑吗？",
          options: [
            { key: "A", text: "可以，加法满足交换律" },
            { key: "B", text: "不可以！黑+白不一定等于白+黑，必须回题干重新核对「白+黑」规则" },
            { key: "C", text: "白+黑一定等于白" },
            { key: "D", text: "只要九宫格就可以直接交换" },
          ],
          answer: "B",
          explanation: [
            [{ text: "黑白运算头号红线：严格区分前后顺序（图 1 格 + 图 2 格 = 图 3 格），黑+白与白+黑常常对应相反结果！" }],
          ],
        },
        {
          id: "s2",
          prompt: "四个选项的左上角格子分别是「A黑、B黑、C白、D白」，右下角是「A黑、B白、C黑、D白」，最快锁答案的顺序是？",
          options: [
            { key: "A", text: "先算左上角排掉 2 项，再算右下角直接锁定唯一答案" },
            { key: "B", text: "从第 1 行第 1 格按顺序算满全部 16 格" },
            { key: "C", text: "先算四个选项颜色完全相同的中间格" },
            { key: "D", text: "先数总黑块数量" },
          ],
          answer: "A",
          explanation: [
            [{ text: "只算「能把选项一分为二」的差异格：2 次单格运算就能 4→2→1 秒杀，绝不浪费时间算全图。" }],
          ],
        },
        {
          id: "s3",
          prompt: "遇到非标准宫格（如多边形/圆被切成若干不规则区域）但外轮廓相同、黑块数不等，怎么处理？",
          options: [
            { key: "A", text: "不是宫格所以不能用黑白运算" },
            { key: "B", text: "同样是黑白运算，把「同位置对应区域」做颜色叠加即可" },
            { key: "C", text: "只能改数封闭面数量" },
            { key: "D", text: "只能改看对称性" },
          ],
          answer: "B",
          explanation: [
            [{ text: "黑白运算的本质是「外轮廓相同、内部区域位置一一对应」，圆盘、扇形、六边形等创新外框底层完全一样。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c2-p5": [
    makeSortDrill({
      id: "tuxing-c2-p5-drill-sort",
      type: "argument-sort",
      title: "互动速分：功能元素标记 4 大方向快判",
      prompt: "把以下 6 种考场常见小黑点/箭头标记，快速归类到对应考查角度：",
      buckets: [
        { id: "point-line", label: "标记点 / 线" },
        { id: "angle", label: "标记角" },
        { id: "face", label: "标记面 / 区域" },
        { id: "multi", label: "多标记连线 / 关系" },
      ],
      items: [
        { id: "m1", text: "小黑点分别压在图形的最长边与最短边上", bucket: "point-line", note: "标记边长特征（最长边/最短边或直/曲边）。" },
        { id: "m2", text: "小圆点精准落在两图形相交形成的直交点或切点上", bucket: "point-line", note: "标记交点/切点类型。" },
        { id: "m3", text: "小白圆紧贴多边形的直角顶点或锐角顶点", bucket: "angle", note: "标记直角/锐角/钝角或最大/最小角。" },
        { id: "m4", text: "小黑点落在每幅图面积最大的空白区域或两图重合面内", bucket: "face", note: "标记最大面、最小面或重合面。" },
        { id: "m5", text: "两枚黑点落在不同封闭区内，分别看两区是否相邻或隔开", bucket: "multi", note: "多标记看同区/异区及所在区域关系。" },
        { id: "m6", text: "两个小黑点连成的直线与原图对称轴互相平行或垂直", bucket: "multi", note: "双标记连线与原图对称轴/主线的位置关系。" },
      ],
      explanation: [
        [{ text: "标记题口诀：先数有几个标记（1 个看点/线/角/面，2 个及以上优先看区域分布与连线关系）。" }],
      ],
    }),
  ],

  // 第三讲 · 属性规律
  "tuxing-c3-p2": [
    makeStepDrill({
      id: "tuxing-c3-p2-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "对称性三层细化决策微练",
      steps: [
        {
          id: "s1",
          prompt: "每幅图都恰好只有「1 条对称轴」，而且四个选项也全都是轴对称图形，下一步最优先看什么？",
          options: [
            { key: "A", text: "改数面数量" },
            { key: "B", text: "画对称轴，依次查：① 轴方向旋转（45°/90°）；② 轴与原图线重合/垂直、过点/过面数" },
            { key: "C", text: "强行继续数对称轴数量" },
            { key: "D", text: "直接看开闭性" },
          ],
          answer: "B",
          explanation: [
            [{ text: "1 条对称轴的核心细化顺序：先看方向旋转，再看对称轴与原图线、点、面的位置与数量关系。" }],
          ],
        },
        {
          id: "s2",
          prompt: "看到一个正方形外框里面画了一条倾斜不对称的折线，这幅图属于轴对称图形吗？",
          options: [
            { key: "A", text: "属于，因为外框正方形对称" },
            { key: "B", text: "不属于！外框对称 ≠ 整体对称，内部线条/阴影会破坏整体对称性" },
            { key: "C", text: "属于中心对称" },
            { key: "D", text: "看选项决定" },
          ],
          answer: "B",
          explanation: [
            [{ text: "高频翻车点：判断对称性必须把外框和内部线条、黑白填充当一个整体来检验！" }],
          ],
        },
        {
          id: "s3",
          prompt: "遇到由「黑色部分 + 白色部分」各自规整组成的图形，整体看不对称时，应立刻尝试什么动作？",
          options: [
            { key: "A", text: "直接放弃对称性" },
            { key: "B", text: "分别画出黑块整体和白块整体的对称轴，看两轴平行、垂直还是相交" },
            { key: "C", text: "只数黑块个数" },
            { key: "D", text: "用时针法" },
          ],
          answer: "B",
          explanation: [
            [{ text: "「分开画黑白两轴看平行/垂直/交替」是近年国考与联考对称细化的压轴常客。" }],
          ],
        },
        {
          id: "s4",
          prompt: "怎样一眼秒判一幅图「既是轴对称又是中心对称」？",
          options: [
            { key: "A", text: "只要对称轴多于 1 条就一定是" },
            { key: "B", text: "存在两条「互相垂直」的对称轴（如矩形、菱形、正圆、十字符号）" },
            { key: "C", text: "等边三角形（3 条轴）就是" },
            { key: "D", text: "平行四边形就是" },
          ],
          answer: "B",
          explanation: [
            [{ text: "必背秒判：等边三角形有 3 条轴但「不是」中心对称；存在互相垂直的两条对称轴，必为轴+中心对称！" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c3-p3": [
    makeStepDrill({
      id: "tuxing-c3-p3-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "曲直比例与开闭性快判微练",
      steps: [
        {
          id: "s1",
          prompt: "六图分组分类题中，对称性走不通，你扫一眼发现恰有 3 幅图含曲线、3 幅图纯直线，这属于什么强信号？",
          options: [
            { key: "A", text: "1/2 曲线比例强信号 → 直接验曲直性（全直 vs 曲+直/全曲）" },
            { key: "B", text: "说明应该数面数量" },
            { key: "C", text: "说明应该数笔画" },
            { key: "D", text: "说明应该看位置平移" },
          ],
          answer: "A",
          explanation: [
            [{ text: "刘义恒口诀：6 图 3 曲（1/2）、9 图 6 曲（2/3）是曲直性极直接的命题痕迹。" }],
          ],
        },
        {
          id: "s2",
          prompt: "一个全封闭圆圈内部画了一条没连到边缘的短线段，从开闭性角度看它属于？",
          options: [
            { key: "A", text: "半开半闭图形" },
            { key: "B", text: "全封闭图形（判断开闭看外部轮廓，不被内部加线干扰）" },
            { key: "C", text: "全开放图形" },
            { key: "D", text: "既非开也非闭" },
          ],
          answer: "B",
          explanation: [
            [{ text: "避坑红线：区分全封闭与半开半闭只盯外部轮廓有没有缺口或向外伸出的出头线。" }],
          ],
        },
        {
          id: "s3",
          prompt: "生活化图标（剪刀、钥匙、字母、汉字）查完开闭性没有规律，最应顺手连查哪两个高频考点？",
          options: [
            { key: "A", text: "部分数与面数量" },
            { key: "B", text: "平移与黑白运算" },
            { key: "C", text: "六面体与截面" },
            { key: "D", text: "直角数与平行线" },
          ],
          answer: "A",
          explanation: [
            [{ text: "生活化/文字图形三剑客：开闭性、部分数（连体/断开）、白色封闭面数量。" }],
          ],
        },
      ],
    }),
  ],

  // 第四讲 · 数量规律
  "tuxing-c4-p3": [
    makeSortDrill({
      id: "tuxing-c4-p3-drill-sort",
      type: "argument-sort",
      title: "互动速分：面的细化 4 大分支快判",
      prompt: "数完总面数排不完选项时，根据以下 6 种特征秒选对应细化维度：",
      buckets: [
        { id: "all-face", label: "所有面形状" },
        { id: "max-face", label: "最大/最小面" },
        { id: "same-face", label: "相同面个数" },
        { id: "area", label: "面积占比/运算" },
      ],
      items: [
        { id: "f1", text: "每幅图被斜线切分后，里面几乎清一色全是三角形", bucket: "all-face", note: "看所有面是否全为三角形或数三角形面个数。" },
        { id: "f2", text: "每幅图内部都有一个特别显眼的超大空白块，且形状和外框一样", bucket: "max-face", note: "最大面与外框相似（超高频母题）。" },
        { id: "f3", text: "图形内部出现 2–3 个形状和大小一模一样的双胞胎空白格", bucket: "same-face", note: "数相同面的个数（注意大小和形状必须完全一致）。" },
        { id: "f4", text: "最大面明显是轴对称或中心对称图形，且与外框对称性有关", bucket: "max-face", note: "最大面属性（对称性/曲直性）。" },
        { id: "f5", text: "黑/白阴影区域恰好占规则多边形总面积的 1/2 或 1/4", bucket: "area", note: "通过割补平移看阴影/最大面面积占比。" },
        { id: "f6", text: "每幅图所有空白面都仅由三角形和四边形这两种形状构成", bucket: "all-face", note: "所有面仅含两种面形状。" },
      ],
      explanation: [
        [{ text: "牢记面细化口诀「所有、大小、相同 × 形状、属性、面积」，看到明显大面/孪生面直接切入。" }],
      ],
    }),
  ],

  "tuxing-c4-p4": [
    makeStepDrill({
      id: "tuxing-c4-p4-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "笔画奇点计数与去外框提速微练",
      steps: [
        {
          id: "s1",
          prompt: "一个标准的「田」字形图形，共有几个奇点？是几笔画？",
          options: [
            { key: "A", text: "0 个奇点，一笔画" },
            { key: "B", text: "2 个奇点，一笔画" },
            { key: "C", text: "4 个奇点（四条边中点的 4 个 T 字点），两笔画" },
            { key: "D", text: "5 个奇点，三笔画" },
          ],
          answer: "C",
          explanation: [
            [{ text: "四个顶点各引 2 条线（偶点），中心十字点引 4 条线（偶点），四边中点各引 3 条线（4 个奇点）→ 4÷2 = 2 笔画！" }],
          ],
        },
        {
          id: "s2",
          prompt: "数某连通图形奇点时，你数出了一共有「3 个奇点」，这说明什么？",
          options: [
            { key: "A", text: "它是 1.5 笔画" },
            { key: "B", text: "一定数错了！任何图形的奇点总数必定是偶数，优先检查漏数的线头端点" },
            { key: "C", text: "向上取整算 2 笔画" },
            { key: "D", text: "该图不能用笔画规律" },
          ],
          answer: "B",
          explanation: [
            [{ text: "图论握手定理铁律：奇点必成对出现（0, 2, 4, 6…），数出奇数个立刻回头找漏数的端点！" }],
          ],
        },
        {
          id: "s3",
          prompt: "一个「一笔画」图形外面，完整套上一个互不相离的纯封闭圆框，笔画数会怎么变？",
          options: [
            { key: "A", text: "不变！去外框提速法：完整封闭外框不改变内部笔画数" },
            { key: "B", text: "一定增加 1 笔" },
            { key: "C", text: "一定变成两笔画" },
            { key: "D", text: "奇点数翻倍" },
          ],
          answer: "A",
          explanation: [
            [{ text: "纯封闭外框在每个交汇点给原图增加 2 条线（偶数），不改变任何点的奇偶性，直接删外框只看内部！" }],
          ],
        },
        {
          id: "s4",
          prompt: "一幅图由「两个完全分离、互不接触的圆」组成，它是几笔画？",
          options: [
            { key: "A", text: "0 个奇点，所以是一笔画" },
            { key: "B", text: "两笔画！多部分分离图形必须把各部分笔画数分别算出再相加（1 + 1 = 2）" },
            { key: "C", text: "三笔画" },
            { key: "D", text: "无法计算笔画" },
          ],
          answer: "B",
          explanation: [
            [{ text: "避坑红线：奇点数÷2 仅适用于「单连通部分」；分离的多部分必须逐个算笔画后求和！" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c4-p5": [
    makeStepDrill({
      id: "tuxing-c4-p5-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "交点分流：切点 / 框点 / 曲直交点快判",
      steps: [
        {
          id: "s1",
          prompt: "一根单独伸出来的线段自由末端（端点），数交点时算不算 1 个点？",
          options: [
            { key: "A", text: "算，只要是线头都算点" },
            { key: "B", text: "不算！端点不是交点，只有线与线相交/相切才算点" },
            { key: "C", text: "只在九宫格里算" },
            { key: "D", text: "出头超过 2 条才算" },
          ],
          answer: "B",
          explanation: [
            [{ text: "点数量第一铁律：端点不是点（端点只在数笔画时当奇点用）。" }],
          ],
        },
        {
          id: "s2",
          prompt: "每幅图都有一个完整的圆形外框，且内部有直线与圆相交，优先怎么细化数点？",
          options: [
            { key: "A", text: "把圆内外所有点混在一起硬数" },
            { key: "B", text: "先查切点，再拆分「框上交点（线打到圆上）」与「框内交点」" },
            { key: "C", text: "只数框外交点" },
            { key: "D", text: "直接跳过点数量" },
          ],
          answer: "B",
          explanation: [
            [{ text: "有圆外框高频路径：切点 → 框上交点 → 框内交点；多边形外框同理，且外框自身顶点不算框上交点。" }],
          ],
        },
        {
          id: "s3",
          prompt: "图形中出现一条开放弧线（不是完整圆）与若干直线交叉，最优先数什么？",
          options: [
            { key: "A", text: "单独数曲线条数" },
            { key: "B", text: "优先数「曲直交点」（曲线与直线的交点个数）" },
            { key: "C", text: "数直角个数" },
            { key: "D", text: "数元素种类" },
          ],
          answer: "B",
          explanation: [
            [{ text: "口诀：有圆看切点/框点，非圆开放曲线与直线交叉优先看「曲直交点」（优先级高于单独数曲线）。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c4-p8": [
    makeStepDrill({
      id: "tuxing-c4-p8-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "2 种元素运算与等差换算公式微练",
      steps: [
        {
          id: "s1",
          prompt: "每幅图稳定只含「黑星」与「白星」两种元素，加减数量差无规律，立刻套用哪个换算公式？",
          options: [
            { key: "A", text: "图 1 × 图 3 = 图 2" },
            { key: "B", text: "图 1 + 图 3 = 2 × 图 2（等差中项公式）" },
            { key: "C", text: "图 1 + 图 2 = 图 3" },
            { key: "D", text: "黑星一定等于 2 个白星，直接代入" },
          ],
          answer: "B",
          explanation: [
            [{ text: "等差数列换算万能式：图 1 + 图 3 = 2 × 图 2（或图 2 + 图 4 = 2 × 图 3），解出 1 黑 = k 白后必须代回全列验证！" }],
          ],
        },
        {
          id: "s2",
          prompt: "如果某题图 1 是「2圆+1方」，图 2 是「1圆+3方」，图 3 是「2圆+3方」，代入图 1 + 图 3 = 2 × 图 2 得？",
          options: [
            { key: "A", text: "1 圆 = 1 方" },
            { key: "B", text: "1 圆 = 2 方" },
            { key: "C", text: "1 方 = 2 圆" },
            { key: "D", text: "1 圆 = 3 方" },
          ],
          answer: "A",
          explanation: [
            [{ text: "(2圆+1方) + (2圆+3方) = 4圆+4方；2×(1圆+3方) = 2圆+6方 → 2圆 = 2方 → 1圆 = 1方（等价于总个数等差）。" }],
          ],
        },
        {
          id: "s3",
          prompt: "全图出现 4–5 种各不相同的小元素（超过 2 种），常规运算和换算走不通时优先查什么？",
          options: [
            { key: "A", text: "「找相同」：相邻两图恰有 1 个相同元素，或每幅图自身含相同元素的位置/配比" },
            { key: "B", text: "硬列 4 元一次方程做元素换算" },
            { key: "C", text: "直接数直角个数" },
            { key: "D", text: "改看黑白运算" },
          ],
          answer: "A",
          explanation: [
            [{ text: "口诀：2 种元素→运算→换算；超过 2 种元素→立刻切换「找相同」（相邻求同 / 自身配比）。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c4-p9": [
    makeStepDrill({
      id: "tuxing-c4-p9-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "直角特征图与「直角 vs 笔画」边界快判",
      steps: [
        {
          id: "s1",
          prompt: "同样出现「十字架 / 田字」变形，什么时候优先数直角，什么时候优先数笔画？",
          options: [
            { key: "A", text: "线条干净、十字架较少 → 优先数直角；线条多、杂乱出头 → 优先数笔画" },
            { key: "B", text: "一律先数直角，再数笔画" },
            { key: "C", text: "一律先数锐角" },
            { key: "D", text: "出现十字架就只能考对称" },
          ],
          answer: "A",
          explanation: [
            [{ text: "笔记核心边界：十字架/田字特征少且干净→直角；多且复杂→笔画。" }],
          ],
        },
        {
          id: "s2",
          prompt: "看到类似「手机 SIM 卡 / 电话卡」一样带直角缺口的简洁多边形外框，最高频考点是？",
          options: [
            { key: "A", text: "内部直角个数递增（1, 2, 3, 4…）" },
            { key: "B", text: "曲线数量" },
            { key: "C", text: "部分数" },
            { key: "D", text: "三视图" },
          ],
          answer: "A",
          explanation: [
            [{ text: "电话卡缺口图、修正带折角、直角三角形网格都是直角数量递增的经典特征图。" }],
          ],
        },
        {
          id: "s3",
          prompt: "数多边形内部角数量时，一个外凸直角的外部 270° 优角要不要算进去？",
          options: [
            { key: "A", text: "要算，每个拐角算 2 个角" },
            { key: "B", text: "不算！常规数角只数图形内部小于 180° 的内角" },
            { key: "C", text: "只算大于 180° 的角" },
            { key: "D", text: "视心情决定" },
          ],
          answer: "B",
          explanation: [
            [{ text: "考场数角口径统一只数内部小于 180° 的角，且 90% 以上优先考查直角。" }],
          ],
        },
      ],
    }),
  ],

  // 第五讲 · 图形关系
  "tuxing-c5-p1": [
    makeSortDrill({
      id: "tuxing-c5-p1-drill-sort",
      type: "argument-sort",
      title: "互动速分：图形间关系 6 景速判",
      prompt: "看到两个图形组成的以下 6 种特征，1 秒锁定细分考法：",
      buckets: [
        { id: "disjoint", label: "相离 / 包含" },
        { id: "touch-pt", label: "相交于点" },
        { id: "touch-line", label: "相交于线（公共边）" },
        { id: "touch-face", label: "相交于面（重合区）" },
      ],
      items: [
        { id: "r1", text: "两个完全分开的小图形在九宫格内，间距依次为隔 1 格 / 相邻", bucket: "disjoint", note: "相离高频考两图之间的距离或方位。" },
        { id: "r2", text: "大圆完整包住内部小三角形，两者边界互不接触", bucket: "disjoint", note: "包含关系：看内外形状、属性或边数关系。" },
        { id: "r3", text: "多个简单图形像串珠一样仅靠顶点相接，区分交点在中间还是首尾", bucket: "touch-pt", note: "相交于点：查切点位置或中间/首尾分布。" },
        { id: "r4", text: "两个多边形紧贴成一体，分别共用最长边（3 图）与最短边（3 图）", bucket: "touch-line", note: "相交于线：高频考公共边长短、数量与曲直。" },
        { id: "r5", text: "两个四边形部分重叠，中间叠出的公共区域依次为三角形、四边形、五边形", bucket: "touch-face", note: "相交于面：看重合面形状、边数或与原图相似。" },
        { id: "r6", text: "两图形共享一段错位贴合的直线段，查公共边是整边重合还是部分重合", bucket: "touch-line", note: "公共边精细考法：整边 vs 错位部分重合。" },
      ],
      explanation: [
        [{ text: "双图组合题先判「相离 / 包含 / 相交」，相交立刻按点、线、面三层细拆，比盲数总面数快得多。" }],
      ],
    }),
  ],

  // 第六讲 · 空间类（交互教具 + 靶向微练双加持！）
  "tuxing-c6-p1": [
    makeVisualLab({
      id: "tuxing-c6-p1-lab-cube",
      type: "visual-lab",
      labKind: "cube-net",
      title: "六面体展开图 · 相对面 / 公共边 / 3D 交互教具",
    }),
    makeStepDrill({
      id: "tuxing-c6-p1-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "六面体相对面与箭头基准面避坑微练",
      steps: [
        {
          id: "s1",
          prompt: "展开图出现 1-4-1 或 2-3-1 结构，判断两个面是否为「相对面」的两大铁律是？",
          options: [
            { key: "A", text: "同行/同列紧挨着的两个面" },
            { key: "B", text: "同行/同列隔一个，或者构成 Z 字形（中间隔一行/列）的两端" },
            { key: "C", text: "只要有公共顶点就是相对面" },
            { key: "D", text: "空白面一定互为相对面" },
          ],
          answer: "B",
          explanation: [
            [{ text: "同行隔一 + Z 字两端（紧邻两个弯，中间恰隔一行或一列）必为相对面，立体图里绝不能同时出现。" }],
          ],
        },
        {
          id: "s2",
          prompt: "准备画箭头判断相邻面左右时，以下哪种面「绝对不能」选作箭头基准面？",
          options: [
            { key: "A", text: "带单向三角形尖头的面" },
            { key: "B", text: "半黑半白一分为二的面" },
            { key: "C", text: "中心对称面（如正圆、全空白面、十字正中心对称面）" },
            { key: "D", text: "带不对称字母 F 或箭头图案的面" },
          ],
          answer: "C",
          explanation: [
            [{ text: "红线：中心对称面旋转 180° 后一模一样，无法唯一确定箭头指向，必然导致左右判反！" }],
          ],
        },
        {
          id: "s3",
          prompt: "做六面体题时，发现相对面只能排掉 1 个选项，接下来最稳的推进顺序是？",
          options: [
            { key: "A", text: "在剩余 3 个选项里找共同出现的唯一非对称面画箭头，或核对 2 近公共边 / 3 近公共点" },
            { key: "B", text: "在脑子里凭空把整个六面体 360° 翻滚验证" },
            { key: "C", text: "继续反复找不存在的相对面" },
            { key: "D", text: "随机蒙一个" },
          ],
          answer: "A",
          explanation: [
            [{ text: "六面体标准三步流：相对面秒排 → 唯一面箭头法 → 2 近公共边 / 3 近公共点精准收口。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p2": [
    makeVisualLab({
      id: "tuxing-c6-p2-lab-cube",
      type: "visual-lab",
      labKind: "cube-net",
      title: "六面体公共边交互演示器（点击切换 4 种展开图并高亮公共边）",
    }),
    makeStepDrill({
      id: "tuxing-c6-p2-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "公共边三大铁律与 L 型滚面避坑微练",
      steps: [
        {
          id: "s1",
          prompt: "在展开图中把一个 L 型侧挂的面绕直角顶点「滚动 90°」移到相邻位置时，面内图案怎么处理？",
          options: [
            { key: "A", text: "原封不动平移过去，图案方向不变" },
            { key: "B", text: "面内图案必须跟着面本身「同步旋转 90°」" },
            { key: "C", text: "把面内图案镜像翻转" },
            { key: "D", text: "只能滚动 180°" },
          ],
          answer: "B",
          explanation: [
            [{ text: "高频翻车点：滚面本质是绕公共顶点刚体旋转 90°，面内斜线、箭头、阴影必须同步转 90°！" }],
          ],
        },
        {
          id: "s2",
          prompt: "展开图里一排连续有 4 个面（面 1—面 2—面 3—面 4），折成正方体后，面 1 的最左边与哪条边重合？",
          options: [
            { key: "A", text: "面 3 的右边" },
            { key: "B", text: "面 4 的最右边（一行四面两端重合）" },
            { key: "C", text: "面 2 的上边" },
            { key: "D", text: "不与任何边重合" },
          ],
          answer: "B",
          explanation: [
            [{ text: "4 个面排成一圈围成四个侧面，首尾两端（1 左与 4 右）必定无缝贴合成一条公共边。" }],
          ],
        },
        {
          id: "s3",
          prompt: "立体图可见的三个面交汇于中心一个顶点，用「公共点法」排错最快看什么？",
          options: [
            { key: "A", text: "看该公共点在选项里引出了几条内部线条、连着黑角还是白角，再去展开图找对应公共点核对" },
            { key: "B", text: "数三个面的总面积" },
            { key: "C", text: "只看离公共点最远的外角" },
            { key: "D", text: "数总黑块数量" },
          ],
          answer: "A",
          explanation: [
            [{ text: "公共点是三个相邻面唯一的交汇锚点，引出线条数或角颜色对不上直接 1 秒排除。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p3": [
    makeStepDrill({
      id: "tuxing-c6-p3-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "四面体与多面体防坑快判（专治四面体短板）",
      steps: [
        {
          id: "s1",
          prompt: "做正四面体（4 个三角形展开图）折纸盒题，第一步能不能先找「相对面」排除选项？",
          options: [
            { key: "A", text: "可以，先找同行隔一的相对面" },
            { key: "B", text: "绝对不能！四面体任意两面都两两相邻，根本没有相对面" },
            { key: "C", text: "只有大三角形套小三角形展开图有相对面" },
            { key: "D", text: "找 Z 字两端相对面" },
          ],
          answer: "B",
          explanation: [
            [{ text: "四面体只有 4 个面，任意 2 个面都有公共边，不存在相对面！直接选唯一面画箭头（底边中点→顶点）定左右。" }],
          ],
        },
        {
          id: "s2",
          prompt: "四面体画箭头法时，最标准不易看乱的画法是？",
          options: [
            { key: "A", text: "挑唯一有方向图案的三角形面，统一从「底边中点指向顶点」画箭头，核对左/右侧相邻面及公共边端点" },
            { key: "B", text: "在空白三角形面随意画箭头" },
            { key: "C", text: "只看三角形的颜色面积" },
            { key: "D", text: "把四面体当六面体去贴 90° 公共边" },
          ],
          answer: "A",
          explanation: [
            [{ text: "底边中点→顶点天然垂直对称且方向明确，题干与选项同标准画箭头后，左右面一眼分明。" }],
          ],
        },
        {
          id: "s3",
          prompt: "遇到三棱柱、梯形体、八面体等非正方多面体折叠，最高效的秒排切入点是？",
          options: [
            { key: "A", text: "先数各形状面数量（如梯形/矩形/三角形各几个），再查相邻面公共边是否「等长相接」" },
            { key: "B", text: "凭空间想象硬折出完整 3D 模型" },
            { key: "C", text: "只查 Z 字相对面" },
            { key: "D", text: "只数总线条数" },
          ],
          answer: "A",
          explanation: [
            [{ text: "非正方多面体折起后「长边只能接长边、短边只能接短边」，边长或面形状数对不上 1 秒排除！" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p4": [
    makeVisualLab({
      id: "tuxing-c6-p4-lab-ortho",
      type: "visual-lab",
      labKind: "ortho-views",
      title: "三视图正交投影交互工作台（3D ↔ 主 / 俯 / 左视图）",
    }),
    makeStepDrill({
      id: "tuxing-c6-p4-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "三视图遮挡法则与曲面投影快判",
      steps: [
        {
          id: "s1",
          prompt: "从正面看一个立体组合体，后方有一个矮小凸块完全被前方高墙挡住，主视图里这个矮凸块要画实线吗？",
          options: [
            { key: "A", text: "要画实线表示它存在" },
            { key: "B", text: "不画线！公考三视图铁律「可见画实线，被遮挡不画线」" },
            { key: "C", text: "必须画粗黑实线" },
            { key: "D", text: "只在俯视图里画实线" },
          ],
          answer: "B",
          explanation: [
            [{ text: "遮挡不画线、无高度差的同一平整面也不画多余分割线，这是三视图最爱挖的内部线条坑。" }],
          ],
        },
        {
          id: "s2",
          prompt: "一个正立放置的圆柱体，从正前方（主视图）与左侧（左视图）看过去的平面投影是什么形状？",
          options: [
            { key: "A", text: "圆形" },
            { key: "B", text: "带弯曲弧边的鼓形" },
            { key: "C", text: "纯直线矩形（曲面正/侧视投影变直线）" },
            { key: "D", text: "梯形" },
          ],
          answer: "C",
          explanation: [
            [{ text: "口诀「曲面变直线」：正立圆柱主/左视图为矩形，圆锥主/左视图为等腰三角形，只有俯视图见圆。" }],
          ],
        },
        {
          id: "s3",
          prompt: "做「哪个不可能是该立体的视图」反选题时，最高效的排错流程是？",
          options: [
            { key: "A", text: "先用外轮廓把 A/B/C/D 各自对应到主/俯/左/后视角，再专盯内部多余或漏画的线条与灰块数" },
            { key: "B", text: "自己先手绘全部 6 个方向视图" },
            { key: "C", text: "只看选项对称性" },
            { key: "D", text: "只数外框边数" },
          ],
          answer: "A",
          explanation: [
            [{ text: "「外部轮廓定方向，内部线条定选项」：对应好视角后，多余实线或漏线一眼现原形。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p5": [
    makeVisualLab({
      id: "tuxing-c6-p5-lab-section",
      type: "visual-lab",
      labKind: "cross-section",
      title: "常见立体合法 / 非法截面交互图鉴",
    }),
    makeStepDrill({
      id: "tuxing-c6-p5-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "截面图合法 / 非法红线 4 关快判",
      steps: [
        {
          id: "s1",
          prompt: "用一刀切一个实心正方体，以下哪一项「绝对切不出来」？",
          options: [
            { key: "A", text: "等边三角形" },
            { key: "B", text: "等腰梯形" },
            { key: "C", text: "正六边形" },
            { key: "D", text: "直角三角形" },
          ],
          answer: "D",
          explanation: [
            [{ text: "正方体截面头号红线：任何三角形截面必为锐角三角形，绝对切不出直角三角形或钝角三角形！" }],
          ],
        },
        {
          id: "s2",
          prompt: "用一刀切一个实心圆锥体，以下哪一项「绝对切不出来」？",
          options: [
            { key: "A", text: "正圆（水平横切）" },
            { key: "B", text: "椭圆（不碰底面斜切）" },
            { key: "C", text: "等腰三角形（过顶点竖切）" },
            { key: "D", text: "矩形 / 梯形" },
          ],
          answer: "D",
          explanation: [
            [{ text: "圆锥母线全部交汇于顶点，没有平行直线交线，绝切不出矩形或梯形（梯形是圆台截面）。" }],
          ],
        },
        {
          id: "s3",
          prompt: "一刀同时切过一对互相平行的平面（如正方体上底和下底），刀面在这两个平行面上留下的两条交线必定？",
          options: [
            { key: "A", text: "互相垂直" },
            { key: "B", text: "互相平行（面面平行的性质定理）" },
            { key: "C", text: "长度一定相等" },
            { key: "D", text: "相交成锐角" },
          ],
          answer: "B",
          explanation: [
            [{ text: "考场秒杀利器：平行面交线必平行！利用它既能秒排不平行的假多边形，也能在三点截面题里直接画平行线闭合图形。" }],
          ],
        },
        {
          id: "s4",
          prompt: "切一个中心带竖直圆孔的空心圆柱，如果刀面只从外侧壁竖直切下、没碰到中间圆孔，切面是什么形状？",
          options: [
            { key: "A", text: "必须是带孔圆环" },
            { key: "B", text: "一块连续的实心矩形（不经过空腔就没有断开或孔洞）" },
            { key: "C", text: "两块分离矩形" },
            { key: "D", text: "三角形" },
          ],
          answer: "B",
          explanation: [
            [{ text: "常见误区：空心立体并非「每一刀都必须带孔」，只有刀面真正切进空腔区域才会出现中空环或断开！" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p6": [
    makeStepDrill({
      id: "tuxing-c6-p6-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "立体拼合三步法与手性避坑（专治立体拼合短板）",
      steps: [
        {
          id: "s1",
          prompt: "拿到一道多块立体拼合题（如 3 块拼成 3×3×2 长方体），最优先落位哪一块？",
          options: [
            { key: "A", text: "先放最小的 2–3 格直条块" },
            { key: "B", text: "先算总方块数排错，再放「体积最大、形状最异形（L/T/Z 拐角）」的块锁死空间" },
            { key: "C", text: "从图①开始按顺序硬塞" },
            { key: "D", text: "只看每个块的底面投影" },
          ],
          answer: "B",
          explanation: [
            [{ text: "小块到处都能塞会带来大量分支；先放最大最异形块往往只有 1–2 个合法姿态，瞬间锁死剩余缺口！" }],
          ],
        },
        {
          id: "s2",
          prompt: "立体拼合允许对给定小立体块做什么空间变换？",
          options: [
            { key: "A", text: "既可以三维旋转，也可以像照镜子一样镜像翻转" },
            { key: "B", text: "只允许三维空间旋转，绝对不允许镜像翻转（左手块转不出右手块）" },
            { key: "C", text: "只能平移不能旋转" },
            { key: "D", text: "可以拆散小方块重拼" },
          ],
          answer: "B",
          explanation: [
            [{ text: "立体拼合头号失分陷阱：真实刚体只能三维旋转，不能镜面翻转！遇到对称长得很像的选项务必核对左右手性。" }],
          ],
        },
        {
          id: "s3",
          prompt: "把大块放入目标立体后，剩下缺口脑子记不住容易乱，最稳的草稿记录方式是？",
          options: [
            { key: "A", text: "在俯视网格里用数字标出每个位置还缺几层（如 0/1/2），把 3D 缺口降维成 2D 数字矩阵" },
            { key: "B", text: "纯靠脑海硬记 18 个小方块坐标" },
            { key: "C", text: "重画一遍完整立体透视图" },
            { key: "D", text: "只核对最顶层" },
          ],
          answer: "A",
          explanation: [
            [{ text: "俯视层数标号法把三维空间想象降维成二维填数，准确率提升极明显（尤其适合 15–18 格大立体）。" }],
          ],
        },
      ],
    }),
  ],

  "tuxing-c6-p7": [
    makeStepDrill({
      id: "tuxing-c6-p7-drill",
      type: "step-drill",
      preserveInTeach: true,
      title: "平面拼合平移规则与黑白面时针校验微练",
      steps: [
        {
          id: "s1",
          prompt: "常规平面拼合题（如江苏、广东真题，未特别注明允许旋转）中，碎片可以怎么移动？",
          options: [
            { key: "A", text: "只能平移，绝对禁止旋转或翻转" },
            { key: "B", text: "可以随意旋转 90°/180°" },
            { key: "C", text: "可以翻转到背面" },
            { key: "D", text: "可以缩放边长" },
          ],
          answer: "A",
          explanation: [
            [{ text: "因为只能平移，每条边的斜率和朝向绝对不变！利用最长直边/特殊斜边角度 1 秒就能排掉转过角度的假选项。" }],
          ],
        },
        {
          id: "s2",
          prompt: "使用「等长平行边消除法」拼合多边形时，两条等长且互相平行的斜边贴合后会发生什么？",
          options: [
            { key: "A", text: "它们会保留在最终图形外轮廓上" },
            { key: "B", text: "两条贴合边相互抵消进入内部，剩余未配对的边才组成最终外边界" },
            { key: "C", text: "长度翻倍" },
            { key: "D", text: "角度改变 45°" },
          ],
          answer: "B",
          explanation: [
            [{ text: "等长平行边两两消去，剩下来的独苗边必须原封不动出现在正确答案的外轮廓上！" }],
          ],
        },
        {
          id: "s3",
          prompt: "遇到双面「黑白面纸片」拼合（题干明确说明可旋转、可翻转，反面异色），某片翻转后会发生什么变化？",
          options: [
            { key: "A", text: "颜色不变、时针方向不变" },
            { key: "B", text: "时针方向反转，且原本的黑面翻成白面、白面翻成黑面" },
            { key: "C", text: "面积减半" },
            { key: "D", text: "只变颜色不变形状方向" },
          ],
          answer: "B",
          explanation: [
            [{ text: "黑白面翻转双变化：形状镜像（时针反转）+ 颜色反色（黑↔白），同时核对总面积和时针即可稳破。" }],
          ],
        },
      ],
    }),
  ],

  // 第七讲 · 总复盘（3+3 交互决策树 + 黑白块 6 步极速分流微练）
  "tuxing-c7-p1": [
    makeVisualLab({
      id: "tuxing-c7-p1-lab-tree",
      type: "visual-lab",
      labKind: "decision-tree-3x3",
      title: "3+3 考场 5 秒决策树交互器",
    }),
    makeSortDrill({
      id: "tuxing-c7-p1-drill-bw",
      type: "argument-sort",
      title: "互动速分：黑白块 6 步考场极速分流",
      prompt: "遇到黑白块题卡壳？把以下 6 种考场信号 1 秒分流到对应破解路径：",
      buckets: [
        { id: "bw-pos", label: "平移 / 相邻比较" },
        { id: "bw-op", label: "黑白运算" },
        { id: "bw-sym", label: "对称性（整体/黑白分轴）" },
        { id: "bw-part", label: "部分数 / 一笔画 / 面积" },
      ],
      items: [
        { id: "b1", text: "16 宫格每幅图都是 4 个黑块，且中间 4 格恒定有 1 个黑块", bucket: "bw-pos", note: "黑块数相等 + 内圈恒定 → 内外分开绕圈平移。" },
        { id: "b2", text: "九宫格每格都是 3×3 网格，但各图黑块数分别为 3、5、2、4 不等", bucket: "bw-op", note: "外框相同 + 黑块数不等 → 黑白运算真值表。" },
        { id: "b3", text: "黑块数不等且非九宫格，但每幅图黑块都排成工整的十字/箭头/菱形", bucket: "bw-sym", note: "排布规整美观 → 优先对称性（含黑/白各自对称轴）。" },
        { id: "b4", text: "黑块明显抱团连成 1 堆、2 堆、3 堆，且排布杂乱不对称", bucket: "bw-part", note: "连片抱团分堆 → 立刻数黑部分数或白部分数。" },
        { id: "b5", text: "5×5 宫格每相邻两幅图有 7 个黑块纹丝不动，只有 1 个黑块换了位置", bucket: "bw-pos", note: "大宫格多数不动局部微变 → 相邻比较。" },
        { id: "b6", text: "黑块连成弯弯曲曲的细长带状（无分堆且不对称），或整齐占半数格子", bucket: "bw-part", note: "细长带状查黑块一笔画，规整比例查黑块面积占比。" },
      ],
      explanation: [
        [{ text: "考场黑白块铁律：数黑块个数（等→平移、不等→运算）→ 规整看对称 → 分堆看部分数 → 细长看笔画/面积，15 秒内必出方向！" }],
      ],
    }),
  ],
};

/**
 * 将图推专属互动微练与交互教具插入在「母题精讲」或尾部收口块之前。
 */
export function injectTuxingInteractiveBlocks(
  courseKey: string,
  lessonId: string,
  teachBlocks: readonly TeachBlockIR[],
): TeachBlockIR[] {
  if (courseKey !== "tuxing") return [...teachBlocks];
  const extras = TUXING_LESSON_INTERACTIVE_BLOCKS[lessonId];
  if (!extras || extras.length === 0) return [...teachBlocks];

  const existingIds = new Set(teachBlocks.map((b) => b.id));
  const toInsert = extras.filter((b) => !existingIds.has(b.id));
  if (toInsert.length === 0) return [...teachBlocks];

  const result = [...teachBlocks];
  const anchorIdx = result.findIndex(
    (b) =>
      b.type === "worked-example" ||
      (b.type === "heading" && /母题精讲/u.test(b.title)) ||
      (b.type === "callout" && b.tone === "checklist") ||
      (b.type === "callout" && /本页总结/u.test(b.title ?? "")),
  );

  if (anchorIdx >= 0) {
    result.splice(anchorIdx, 0, ...toInsert);
  } else {
    result.push(...toInsert);
  }
  return result;
}
