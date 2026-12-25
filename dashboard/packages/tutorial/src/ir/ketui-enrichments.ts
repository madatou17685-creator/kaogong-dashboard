import { richTextToPlain } from "../interactive-blocks.ts";
import type {
  RawMindMapNode,
  RawQuestionHintTerms,
  RawRichParagraph,
  RawStepDrillBlock,
} from "../raw-types.ts";
import type {
  PracticeQuestionIR,
  TeachBlockIR,
  TeachCalloutBlockIR,
  TeachDiagramBlockIR,
  TeachInteractiveDrillBlockIR,
  VisualLabPayloadIR,
} from "./types.ts";

interface MindMapSpec {
  title: string;
  rootTitle: string;
  rootSubtitle: string;
  branches: RawMindMapNode[];
  steps?: string[];
}

interface StepSpec {
  prompt: string;
  options: Array<{ key: string; text: string }>;
  answer: string;
  explanation: string;
}

interface DrillSpec {
  title: string;
  intro: string;
  steps: [StepSpec, StepSpec];
  summary: string;
}

interface DeepNoteSpec {
  title: string;
  points: string[];
}

function makeMindMap(lessonId: string, spec: MindMapSpec): TeachDiagramBlockIR {
  return {
    id: `${lessonId}-m4-mindmap`,
    type: "diagram",
    diagramKind: "mind-map",
    title: spec.title,
    rootTitle: spec.rootTitle,
    rootSubtitle: [{ text: spec.rootSubtitle }],
    rootTone: "accent",
    branches: spec.branches,
    ...(spec.steps
      ? {
          footerFlow: {
            title: "科推秒判流程",
            steps: spec.steps.map((title) => ({ title })),
          },
        }
      : {}),
    modeToggle: { defaultMode: "full" },
  };
}

function makeDeepNote(
  lessonId: string,
  spec: DeepNoteSpec,
): TeachCalloutBlockIR {
  return {
    id: `${lessonId}-m4-deepnote`,
    type: "callout",
    tone: "key-point",
    title: spec.title,
    points: spec.points.map((text) => ({ content: [{ text }] })),
    showBullet: true,
  };
}

function makeStepDrill(
  lessonId: string,
  spec: DrillSpec,
): TeachInteractiveDrillBlockIR {
  const payload: RawStepDrillBlock = {
    id: `${lessonId}-m4-stepdrill`,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    intro: [[{ text: spec.intro }]],
    steps: spec.steps.map((s, idx) => ({
      id: `${lessonId}-m4-sd-${idx + 1}`,
      prompt: s.prompt,
      options: s.options,
      answer: s.answer,
      explanation: [[{ text: s.explanation }]],
    })),
    summary: [[{ text: spec.summary }]],
  };
  return {
    id: payload.id,
    type: "interactive-drill",
    drillKind: "step-drill",
    title: payload.title,
    payload,
  };
}

function makeVisualLab(
  lessonId: string,
  labKind: "kt-physics-lab" | "kt-circuit-lab" | "kt-contour-lab",
  title: string,
): TeachInteractiveDrillBlockIR {
  const payload: VisualLabPayloadIR = {
    id: `${lessonId}-m4-lab-${labKind}`,
    type: "visual-lab",
    labKind,
    title,
  };
  return {
    id: payload.id,
    type: "interactive-drill",
    drillKind: "visual-lab",
    title,
    payload,
  };
}

export function resolveKetuiRecognitionCategoryKey(lessonId: string): string {
  switch (lessonId) {
    case "ketui-c1-p1":
    case "ketui-c2-p1":
      return "kt-motion-graph";
    case "ketui-c2-p2":
      return "kt-force-newton";
    case "ketui-c2-p3":
      return "kt-pressure-buoyancy";
    case "ketui-c2-p4":
      return "kt-work-machine";
    case "ketui-c3-p1":
    case "ketui-c3-p2":
      return "kt-optics-waves";
    case "ketui-c3-p3":
      return "kt-electricity";
    case "ketui-c4-p1":
    case "ketui-c4-p2":
      return "kt-chemistry";
    case "ketui-c5-p1":
    case "ketui-c5-p2":
      return "kt-biology";
    case "ketui-c6-p1":
    case "ketui-c6-p2":
      return "kt-geography";
    default:
      return "kt-motion-graph";
  }
}

// ── 补齐 ketui 缺失的 13 节思维导图（c1-p1 已有，共达 14/14） ───────────────
const MIND_MAP_SPECS: Record<string, MindMapSpec> = {
  "ketui-c2-p1": {
    title: "本节思维导图 · 运动学与 s-t / v-t 图像",
    rootTitle: "运动学与图像铁律",
    rootSubtitle: "先看纵轴是 s 还是 v，绝不混用斜率与面积含义",
    branches: [
      {
        title: "s-t（位移-时间）图像",
        tone: "accent",
        children: [
          { title: "斜率 ＝ 速度；水平线 ＝ 静止；倾斜直线 ＝ 匀速" },
          { title: "两线交点 ＝ 相遇（位移相同），曲线不代表轨迹" },
        ],
      },
      {
        title: "v-t（速度-时间）图像",
        tone: "positive",
        children: [
          { title: "斜率 ＝ 加速度；水平线 ＝ 匀速；过零点 ＝ 反向折返" },
          { title: "图线与时间轴围成面积 ＝ 位移（上正下负）" },
        ],
      },
      {
        title: "曲线与圆周运动",
        tone: "mark",
        children: [
          { title: "速度沿切线，合力指向轨迹凹侧；弯道防滑 μg ≥ v²/r" },
        ],
      },
    ],
  },
  "ketui-c2-p2": {
    title: "本节思维导图 · 受力分析、摩擦力与牛顿定律",
    rootTitle: "受力分析三步法",
    rootSubtitle: "一重二弹三摩擦，多体先整体后隔离",
    branches: [
      {
        title: "摩擦力辨析",
        tone: "accent",
        children: [
          { title: "静摩擦看相对运动趋势，大小由平衡 F合=0 决定（与正压力无关）" },
          { title: "滑动摩擦 f = μN，方向与相对运动方向相反（可作动力！）" },
        ],
      },
      {
        title: "牛顿三定律高频坑",
        tone: "positive",
        children: [
          { title: "惯性只与质量有关，与速度无关" },
          { title: "平衡力同体共线；相互作用力异体等大反向（同时产生消失）" },
        ],
      },
    ],
  },
  "ketui-c2-p3": {
    title: "本节思维导图 · 压强与浮力沉浮判据",
    rootTitle: "固液压强 + 浮力三法",
    rootSubtitle: "液体先算 P=ρgh 再算 F=PS；浮力灵活切换阿基米德与平衡法",
    branches: [
      {
        title: "固液气与流体压强",
        tone: "accent",
        children: [
          { title: "固体先 F 后 P=F/S；液体先 P=ρgh 后 F=PS（只与 ρ、h 有关）" },
          { title: "流体流速越大压强越小（机翼升力、高铁安全线）" },
        ],
      },
      {
        title: "浮力沉浮速判",
        tone: "positive",
        children: [
          { title: "漂浮/悬浮：F浮 = G物（漂浮 ρ液 > ρ物；悬浮 ρ液 = ρ物）" },
          { title: "沉底：F浮 = ρ液gV排 < G物（ρ液 < ρ物）；冰块融化纯水液面不变、盐水上升" },
        ],
      },
    ],
  },
  "ketui-c2-p4": {
    title: "本节思维导图 · 功、机械能与简单机械",
    rootTitle: "做功 / 守恒 / 杠杆滑轮",
    rootSubtitle: "垂直位移不做功，机械效率永远小于 1",
    branches: [
      {
        title: "功与机械能",
        tone: "accent",
        children: [
          { title: "W = Fs cosθ：有力无距、有距无力、力距垂直均不做功" },
          { title: "斜抛最高点竖直速度为 0，但水平速度非 0 ⇒ 动能 > 0！" },
        ],
      },
      {
        title: "杠杆与滑轮组",
        tone: "positive",
        children: [
          { title: "F₁L₁ = F₂L₂：L₁ > L₂ 省力费距离（羊角锤/树枝剪）；L₁ < L₂ 费力省距（镊子/钓鱼竿）" },
          { title: "动滑轮省力 F = (G物+G动)/n（n 为承重绳段数），定滑轮只改方向" },
        ],
      },
    ],
  },
  "ketui-c3-p1": {
    title: "本节思维导图 · 光学三大现象与透镜成像",
    rootTitle: "直线 / 反射 / 折射 / 透镜",
    rootSubtitle: "空气侧夹角永远最大，一倍焦距分虚实、二倍焦距分大小",
    branches: [
      {
        title: "三大光现象识别",
        tone: "accent",
        children: [
          { title: "直线传播：小孔成像（倒立实像）、日食月食、影子" },
          { title: "反射：平面镜（正立等大左右反虚像）、水中倒影" },
          { title: "折射：海市蜃楼、筷子弯折、池水变浅、彩虹色散" },
        ],
      },
      {
        title: "凸透镜成像口诀",
        tone: "positive",
        children: [
          { title: "u > 2f 倒小实（照相机）；f < u < 2f 倒大实（投影仪）；u < f 正大虚（放大镜）" },
          { title: "近视眼用凹透镜（发散），远视眼用凸透镜（会聚）" },
        ],
      },
    ],
  },
  "ketui-c3-p2": {
    title: "本节思维导图 · 声现象与物态热学",
    rootTitle: "声三要素 + 六大物态 + 比热容",
    rootSubtitle: "辨清吸放热方向与晶体熔化 0℃ 恒温平台",
    branches: [
      {
        title: "声现象三要素",
        tone: "accent",
        children: [
          { title: "音调看频率（高低）、响度看振幅（大小）、音色看材料结构" },
          { title: "真空不能传声；声速 v固 > v液 > v气" },
        ],
      },
      {
        title: "物态六变与比热容",
        tone: "positive",
        children: [
          { title: "吸热（升阶）：熔化、汽化、升华；放热（降阶）：凝固、液化、凝华" },
          { title: "白气/露/雾是液化（小水滴）；霜/雾凇/窗花是凝华" },
          { title: "Q = cmΔt：水比热容大 ⇒ 升温降温慢（沿海温差小、暖气用水）" },
        ],
      },
    ],
  },
  "ketui-c3-p3": {
    title: "本节思维导图 · 动态电路、开关设计与安全用电",
    rootTitle: "动态电路与安全用电",
    rootSubtitle: "「串反并同」速判动态，开关设计逐状态代入防电源短路",
    branches: [
      {
        title: "动态电路秒杀链",
        tone: "accent",
        children: [
          { title: "某支路 R 减小 ⇒ R总减小 ⇒ I总增大 ⇒ 串联定值电阻分压增大、并联电压减小" },
          { title: "伏安法测功率：P = UI = I²R = U²/R" },
        ],
      },
      {
        title: "家庭安全用电铁律",
        tone: "positive",
        children: [
          { title: "220V 交流电各用电器并联；开关必须接在火线与用电器之间" },
          { title: "三孔插座「左零右火上接地」；测电笔氖管发光接触的是火线" },
        ],
      },
    ],
  },
  "ketui-c4-p1": {
    title: "本节思维导图 · 化学变化、燃烧与金属活动性",
    rootTitle: "化学变化与金属置换",
    rootSubtitle: "有新物质生成即化学变化；金属活动序决定置换先后",
    branches: [
      {
        title: "物理 vs 化学变化",
        tone: "accent",
        children: [
          { title: "化学变化高频坑：石墨→金刚石、氧气→臭氧、指示剂变色、食物腐败、铁生锈" },
          { title: "物理变化高频坑：干冰升华、石油分馏、活性炭吸附、灯泡发光" },
        ],
      },
      {
        title: "燃烧灭火与金属序",
        tone: "positive",
        children: [
          { title: "燃烧三条件：可燃物 + 氧气 + 达着火点（灭火破任一条件；不能降低着火点！）" },
          { title: "K Ca Na Mg Al Zn Fe Sn Pb (H) Cu Hg Ag Pt Au：前换后、远先换" },
        ],
      },
    ],
  },
  "ketui-c4-p2": {
    title: "本节思维导图 · 溶液溶解度、酸碱盐与实验操作",
    rootTitle: "溶液、pH 与实验排雷",
    rootSubtitle: "饱和析晶、量筒仰视俯视与酸碱中和核心判据",
    branches: [
      {
        title: "水与溶解度曲线",
        tone: "accent",
        children: [
          { title: "过滤只除不溶杂质不降硬度；煮沸/蒸馏可软化硬水" },
          { title: "析出晶体后的剩余溶液必饱和；熟石灰 Ca(OH)₂ 溶解度随温度升高反而降低" },
        ],
      },
      {
        title: "酸碱盐与规范操作",
        tone: "positive",
        children: [
          { title: "浓硫酸稀释必须「酸入水、慢搅拌」；量筒仰视读数偏小（实际水偏多）" },
          { title: "pH < 7 酸性、= 7 中性、> 7 碱性；CO/CO₂/碳酸盐虽含碳仍属无机物" },
        ],
      },
    ],
  },
  "ketui-c5-p1": {
    title: "本节思维导图 · 细胞分裂、光合呼吸与调节免疫",
    rootTitle: "生命活动四大核心机制",
    rootSubtitle: "分清叶绿体/线粒体、体细胞/生殖细胞分裂与三道免疫防线",
    branches: [
      {
        title: "细胞与光合呼吸",
        tone: "accent",
        children: [
          { title: "植物细胞多细胞壁、叶绿体、大液泡；细菌无成形细胞核（原核）" },
          { title: "大棚增产：白天强光补 CO₂ 促光合，夜间降温减呼吸消耗" },
        ],
      },
      {
        title: "神经、激素与免疫",
        tone: "positive",
        children: [
          { title: "反射必须有神经系统参与（含羞草合叶/草履虫趋利是应激性非反射！）" },
          { title: "接种疫苗激发产生抗体属特异性免疫（第三道防线）" },
        ],
      },
    ],
  },
  "ketui-c5-p2": {
    title: "本节思维导图 · 生态系统、食物网与遗传规律",
    rootTitle: "食物链规则 + 伴性遗传口诀",
    rootSubtitle: "食物链绝不含分解者和阳光；无中生有必隐性",
    branches: [
      {
        title: "生态与能量流动",
        tone: "accent",
        children: [
          { title: "食物链：生产者 → 初级消费者 → ……（不含分解者与非生物成分）" },
          { title: "能量单向流动逐级递减（10%–20%）；重金属沿食物链富集，顶级消费者体内最高" },
        ],
      },
      {
        title: "遗传病秒判口诀",
        tone: "positive",
        children: [
          { title: "无中生有为隐性，隐性看女病（父子无病必常隐）" },
          { title: "有中生无为显性，显性看男病（母女无病必常显）" },
        ],
      },
    ],
  },
  "ketui-c6-p1": {
    title: "本节思维导图 · 等高线地形与地球运动",
    rootTitle: "等高线五部位 + 昼夜四季",
    rootSubtitle: "凸低为脊、凸高为谷；北极俯视逆时针",
    branches: [
      {
        title: "等高线速判",
        tone: "accent",
        children: [
          { title: "等高线密集＝坡陡；凸向低处＝山脊（分水岭）；凸向高处＝山谷（易成河，忌宿营）" },
          { title: "两峰间凹地＝鞍部（宜露营）；多线重叠＝陡崖（宜攀岩/瀑布）" },
        ],
      },
      {
        title: "地球自转与公转",
        tone: "positive",
        children: [
          { title: "自西向东（北逆南顺），东早西晚；北半球水平运动物体向右偏转" },
          { title: "春分(3.21)→秋分(9.23)太阳直射北半球，北半球昼长夜短、夏至越往北昼越长" },
        ],
      },
    ],
  },
  "ketui-c6-p2": {
    title: "本节思维导图 · 锋面降水、海陆风与等压线风向",
    rootTitle: "热力环流与锋面风向",
    rootSubtitle: "热升冷降形成气压差，风永远从高压吹向低压（北右偏）",
    branches: [
      {
        title: "海陆风与山谷风",
        tone: "accent",
        children: [
          { title: "水比热容大：白天陆热低气压→海风（海吹向陆）；夜间陆冷高气压→陆风" },
          { title: "白天山坡暖升→谷风；夜间山坡冷降→山风" },
        ],
      },
      {
        title: "锋面与等压线风向",
        tone: "positive",
        children: [
          { title: "冷锋过境大风降温暴雨（雨在锋后）；暖锋过境连续阴雨（雨在锋前）" },
          { title: "画风向两步：① 垂直等压线由高压指向低压；② 北半球向右偏转 30°–45°（高空偏至平行）" },
        ],
      },
    ],
  },
};

// ── 14 节正文深度扩写（底层模型 + 高频误区精炼对照） ─────────────────────
const DEEP_NOTES: Record<string, DeepNoteSpec> = {
  "ketui-c1-p1": {
    title: "深度拓展 · 广东省考科推定性秒杀三板斧",
    points: [
      "极值代入法：遇到含角度 θ、质量 m、电阻 R 变化的物理定性题，直接令 θ→0°/90° 或 R→0/∞，2 秒排除违背常识的选项。",
      "量纲与方向检验法：力学看合力方向与加速度同向，电学看电流从正极出发回到负极，先排方向/单位荒谬项。",
      "学科配重策略：广东科推物理约占 50%–60%（力学+电学+光学为核心），化生地下半场重在排除绝对化错项，单题目标 40–50 秒。",
    ],
  },
  "ketui-c2-p1": {
    title: "深度拓展 · s-t 与 v-t 图像 5 组必考对照坑",
    points: [
      "折返判定：s-t 图拐点（斜率变号）＝折返；v-t 图穿过横轴（速度变号）＝折返，v-t 图拐点只是加速度变化、速度方向未变！",
      "平均速度陷阱：匀速往返同一路段，平均速度为 0（位移为 0），平均速率 = 2v₁v₂/(v₁+v₂)（调和平均而非算术平均）。",
      "相遇与追及：两物体同时同地出发，v-t 图围成面积相等时才追上，两线相交时刻只是「共速、间距达到极值」时刻！",
      "初始位置与截距坑：s-t 图纵轴截距表示 t=0 时的出发位置（非零不代表已有初速度）；v-t 图纵轴截距才是初速度 v₀。",
      "曲线斜率变化坑：s-t 曲线切线越来越陡代表加速、越来越缓代表减速；v-t 曲线切线越来越陡代表加速度增大、而非速度一定反向。",
    ],
  },
  "ketui-c2-p2": {
    title: "深度拓展 · 摩擦力方向与超重失重高频坑",
    points: [
      "摩擦力绝非总是阻力：人走路时脚蹬地受向前的静摩擦力（动力），传送带把静止货箱加速带走靠的也是向前的滑动摩擦力。",
      "静摩擦突变坑：推箱子未推动时，推力增大静摩擦力同步增大；一旦滑动起来，摩擦力立刻锁死在 μN 不再随推力变化。",
      "超重与失重只看加速度方向：加速度向上（加速上升或减速下降）＝超重；加速度向下（加速下降或减速上升）＝失重，与运动方向无关！",
    ],
  },
  "ketui-c2-p3": {
    title: "深度拓展 · 柱形/扩口/缩口容器底压与冰融液面模型",
    points: [
      "液体对容器底的压力 F底 与液体重力 G液 关系：直筒容器 F底 = G液；上宽下窄（缩口）F底 < G液；上窄下宽（扩口）F底 > G液。",
      "容器对桌面的总压强永远按固体算：P桌 = (G容 + G液) ÷ S底，与容器形状无关！",
      "冰块漂浮融化三大结论：纯冰在纯水中融化液面不变；纯冰在盐水中融化液面上升（ρ盐 > ρ水）；含铁钉冰块融化铁钉沉底液面下降。",
    ],
  },
  "ketui-c2-p4": {
    title: "深度拓展 · 能量转化与滑轮组省力效率对照",
    points: [
      "机械能守恒前提：只有重力或弹力做功（无摩擦/空气阻力）；匀速上升的电梯动能不变、重力势能增大 ⇒ 机械能增大（拉力做正功）。",
      "人造卫星轨道切换：近地点速度最大（动能大、势能小），远地点速度最小（势能大、动能小），全过程机械能守恒。",
      "提高滑轮组机械效率 η = G物/(G物+G动) 的方法：增加物重、减轻动滑轮自重、减小绳轴摩擦；与提升高度和绕绳段数无关！",
    ],
  },
  "ketui-c3-p1": {
    title: "深度拓展 · 平面镜与透镜成像实战规律",
    points: [
      "平面镜成像大小永远等于物高（人走近镜子只是视角变大，像本身大小绝不改变！）。",
      "凸透镜成实像时「物近像远像变大」：物体靠近焦点（u 减小），像距 v 增大且像变大；遮挡凸透镜一半镜面，依然成完整的像，只是亮度变暗！",
      "色光穿透规则：透明物体只透过与自身颜色相同的光（绿玻璃挡红光呈黑色）；不透明物体只反射与自身相同的光。",
    ],
  },
  "ketui-c3-p2": {
    title: "深度拓展 · 物态变化吸放热与比热容实战",
    points: [
      "水蒸气是无色透明看不见的！日常看见的「白气」「白雾」都是水蒸气遇冷液化成的小液滴（放热过程）。",
      "晶体（冰、海波、金属）有固定熔点，熔化过程持续吸热但温度保持水平平台不变；非晶体（玻璃、松香、沥青）无固定熔点。",
      "高压锅原理：气压越高水的沸点越高（高原气压低，水不到 100℃ 就沸腾，食物不易煮熟）。",
    ],
  },
  "ketui-c3-p3": {
    title: "深度拓展 · 电路故障秒判与串并联功率比",
    points: [
      "电路故障速查：串联中一灯灭、电流表为 0、电压表有示数且接近电源电压 ⇒ 电压表所并联的那盏灯发生断路！",
      "定值串联分压比等于电阻比（U₁:U₂ = R₁:R₂），并联分流比等于电阻反比（I₁:I₂ = R₂:R₁）。",
      "家庭电路跳闸（空气开关断开）的两大原因：发生短路，或同时开启大功率电器导致总功率过大。",
    ],
  },
  "ketui-c4-p1": {
    title: "深度拓展 · 质量守恒微观不变与金属置换顺序",
    points: [
      "化学反应微观「五不变」：原子种类、原子数目、原子质量、元素种类、物质总质量；分子种类必变，分子数目可能变。",
      "灭火三路径：隔绝氧气（锅盖/泡沫）、降温至着火点以下（浇水，绝非「降低着火点」）、清除可燃物（开辟隔离带）。",
      "金属与混合盐溶液反应遵循「远先换」：将铁粉放入 AgNO₃ 与 Cu(NO₃)₂ 混合液中，铁先置换出最不活泼的 Ag，再置换 Cu。",
    ],
  },
  "ketui-c4-p2": {
    title: "深度拓展 · 溶液配制误差与常见气体/物质检验",
    points: [
      "配制一定质量分数溶液：量筒仰视读数→实际量取水偏多→溶液浓度偏稀；俯视读数→水偏少→浓度偏浓。",
      "常见物质俗名对照：烧碱/火碱＝NaOH（强碱腐蚀性）；纯碱/苏打＝Na₂CO₃（盐类，水溶液显碱性）；小苏打＝NaHCO₃（焙制糕点/治胃酸）；熟石灰＝Ca(OH)₂（改良酸性土壤）。",
      "酸雨界定：正常雨水因溶有 CO₂ 呈弱酸性（pH ≈ 5.6），只有 pH < 5.6 的降水才称为酸雨。",
    ],
  },
  "ketui-c5-p1": {
    title: "深度拓展 · 呼吸作用、人体激素与酶特性",
    points: [
      "储粮/果蔬保鲜核心是抑制呼吸作用：粮食需低温、干燥、低氧；果蔬需低温、适当湿度、低氧高 CO₂。",
      "酶的高效性与专一性：高温会破坏酶的空间结构使其永久失活；低温只是抑制酶活性，回温后活性可恢复！",
      "常见激素缺乏症：胰岛素不足→糖尿病；甲状腺激素幼年不足→呆小症；生长激素幼年不足→侏儒症（智力正常）。",
    ],
  },
  "ketui-c5-p2": {
    title: "深度拓展 · 种间关系辨析与伴性遗传速判",
    points: [
      "种间关系四分法：互利共生（同生共死，如根瘤菌与豆科）、捕食（此消彼长先增先减为被捕食者）、竞争（争夺同资源，弱者被淘汰）、寄生（寄主受损但通常不立刻死亡）。",
      "伴 X 显性遗传规律：「男患母女必患」（男性患者把 X 显性基因传给全部女儿，且必来自母亲）；伴 X 隐性：「女患父子必患」。",
    ],
  },
  "ketui-c6-p1": {
    title: "深度拓展 · 经纬网、太阳高度角与日出方位",
    points: [
      "日出日落方位口诀：太阳直射北半球（夏半年），全球（除极昼极夜区）东北日出、西北日落；直射南半球（冬半年），东南日出、西南日落；二分日正东升正西落。",
      "正午太阳高度角 H = 90° − |当地纬度 − 直射点纬度|；影子长短与 H 成反比，北回归线以北地区全年正午日影朝正北。",
    ],
  },
  "ketui-c6-p2": {
    title: "深度拓展 · 气旋/反气旋与季风气候成因",
    points: [
      "低压中心（气旋）：气流辐合上升→多阴雨天气（台风即强热带气旋），北半球逆时针向中心旋转；高压中心（反气旋）：气流下沉辐散→多晴朗干燥，北半球顺时针。",
      "东亚季风（我国东部）主因是海陆热力性质差异：夏季吹东南季风（暖湿多雨），冬季吹西北季风（寒冷干燥）。",
    ],
  },
};

// ── 14 节无剧透步进微练 ──────────────────────────────────────────────────
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "ketui-c1-p1": {
    title: "无剧透方法微练 · 科推定性秒杀技巧",
    intro: "演练极值法与方向排错法，3 秒秒杀物理定性题。",
    steps: [
      {
        prompt: "某题问斜面倾角 θ 增大时，静止物块所受支持力 N = mg cosθ 如何变化。用极值代入法（令 θ=0° 与 θ=90°）立得？",
        options: [
          { key: "A", text: "θ=0° 时平放 N=mg，θ=90° 时贴竖直墙 N=0 ⇒ θ 增大时支持力 N 必然减小！" },
          { key: "B", text: "支持力 N 随 θ 增大而增大" },
          { key: "C", text: "支持力始终不变" },
        ],
        answer: "A",
        explanation: "遇到角度/长度变化题，代入 0° 和 90° 两个极限状态，不用背三角函数也能 2 秒锁定！",
      },
      {
        prompt: "面对广东科推 10 道题，考场最稳的时间预算与做题策略是？",
        options: [
          { key: "A", text: "每题 40–50 秒，先用定性定律/极值排除 2–3 项，绝不在繁琐代数计算上耗时超过 90 秒" },
          { key: "B", text: "每道物理题都用高中微积分硬算" },
          { key: "C", text: "全部凭生活直觉秒选不看原理" },
        ],
        answer: "A",
        explanation: "广东科推重「物理图像与定性推理」，极少考复杂运算。",
      },
    ],
    summary: "善用极值代入、方向检验与因果守恒，定性秒杀 80% 科推题。",
  },
  "ketui-c2-p1": {
    title: "无剧透方法微练 · s-t 与 v-t 图像快速辨析",
    intro: "专治把 s-t 图当 v-t 图看反的头号失分坑。",
    steps: [
      {
        prompt: "一物体运动的 v-t 图像是一条从正值向下穿过横轴到达负值的倾斜直线。图线与横轴交点 t₀ 时刻表示？",
        options: [
          { key: "A", text: "速度减为 0 并反向运动（此时离出发点最远！）" },
          { key: "B", text: "物体回到了出发点" },
          { key: "C", text: "加速度变为 0" },
        ],
        answer: "A",
        explanation: "v-t 图面积才是位移：t₀ 前面积全为正（一直在远离出发点），过 t₀ 后速度变负开始折返。",
      },
      {
        prompt: "若甲乙两车同时同地出发，在 v-t 图像中两车曲线于 t₁ 时刻相交。t₁ 时刻两车的关系是？",
        options: [
          { key: "A", text: "速度相等（共速时刻，此时两车间距达到最大或最小，尚未追上！）" },
          { key: "B", text: "乙车刚好追上甲车" },
          { key: "C", text: "两车加速度相等" },
        ],
        answer: "A",
        explanation: "s-t 图交点＝相遇；v-t 图交点＝共速（间距极值点），面积相等才相遇！",
      },
    ],
    summary: "看图先圈纵轴字母：s-t 斜率是速度，v-t 斜率是加速度、面积是位移。",
  },
  "ketui-c2-p2": {
    title: "无剧透方法微练 · 摩擦力与相互作用力辨析",
    intro: "精准区分静/滑摩擦及平衡力 vs 相互作用力。",
    steps: [
      {
        prompt: "用 20N 水平力推重 100N 的木箱，木箱纹丝不动；改用 35N 水平力推，木箱依然纹丝不动。此时木箱受到的摩擦力大小是？",
        options: [
          { key: "A", text: "从 20N 增大到 35N（静止态受静摩擦力，大小恒等于水平推力！）" },
          { key: "B", text: "始终不变" },
          { key: "C", text: "等于 100N" },
        ],
        answer: "A",
        explanation: "静止物体水平合力为 0，静摩擦力随推力等大变化，绝不套滑动公式 μN。",
      },
      {
        prompt: "水平桌面上静止放着一本书，「书对桌面的压力」与「桌面对书的支持力」属于？",
        options: [
          { key: "A", text: "一对相互作用力（分别作用在桌面和书两个不同物体上）" },
          { key: "B", text: "一对平衡力" },
          { key: "C", text: "同一个力" },
        ],
        answer: "A",
        explanation: "同体＝平衡力（如书的重力与桌面对书的支持力）；异体＝相互作用力。",
      },
    ],
    summary: "静止看平衡、滑动看 μN；平衡力同体、相互作用力异体。",
  },
  "ketui-c2-p3": {
    title: "无剧透方法微练 · 浮力沉浮与冰块融化",
    intro: "3 秒秒杀浮力大小比较与液面升降经典题。",
    steps: [
      {
        prompt: "同一艘轮船从淡水河驶入密度更大的海水里（均处于漂浮状态），轮船受到的浮力 F浮 与吃水深度 V排 如何变化？",
        options: [
          { key: "A", text: "浮力不变（始终等于船重 G），因海水密度更大，故 V排 减小、船身上浮！" },
          { key: "B", text: "浮力变大，船身下沉" },
          { key: "C", text: "浮力变小，船身上浮" },
        ],
        answer: "A",
        explanation: "漂浮物体先用平衡法：F浮 = G船（不变），再代入 F浮 = ρ液gV排 得 ρ 增大则 V排 减小。",
      },
      {
        prompt: "把一块纯冰放入盛满饱和盐水的杯中漂浮，待冰完全融化后，杯中液面将？",
        options: [
          { key: "A", text: "上升（溢出）：因冰排开的盐水体积 V排 = m/ρ盐，融化后变成的水体积 V水 = m/ρ水 > V排！" },
          { key: "B", text: "保持不变" },
          { key: "C", text: "下降" },
        ],
        answer: "A",
        explanation: "记住速判口诀：冰融化在纯水不变、在盐水上升、含铁钉下沉。",
      },
    ],
    summary: "漂浮悬浮先锁 F浮=G，沉底用 F浮=ρ液gV排。",
  },
  "ketui-c2-p4": {
    title: "无剧透方法微练 · 做功判定与杠杆分类",
    intro: "快速判断力是否做功，以及日常工具省力还是费力。",
    steps: [
      {
        prompt: "运动员提着重 100N 的哑铃在水平跑道上匀速前进了 20 米，此过程中「向上的拉力」对哑铃做的功为？",
        options: [
          { key: "A", text: "0 J（拉力竖直向上，位移水平向前，力与位移垂直不做功！）" },
          { key: "B", text: "2000 J" },
          { key: "C", text: "100 J" },
        ],
        answer: "A",
        explanation: "W = Fs cos90° = 0，垂直于运动方向的力绝不做功。",
      },
      {
        prompt: "以下常见工具中，与「羊角锤拔钉子、核桃夹」同属省力杠杆（动力臂 L₁ > 阻力臂 L₂）的是？",
        options: [
          { key: "A", text: "园艺树枝剪 / 瓶起子（费距离省力）" },
          { key: "B", text: "镊子 / 筷子 / 钓鱼竿" },
          { key: "C", text: "天平" },
        ],
        answer: "A",
        explanation: "支点离阻力近、离手远就是省力杠杆；镊子/筷子/钓鱼竿/理发剪属费力省距离杠杆。",
      },
    ],
    summary: "垂直不做功；支点近重物则省力，支点近手则费力省距。",
  },
  "ketui-c3-p1": {
    title: "无剧透方法微练 · 光学现象归类与透镜成像",
    intro: "3 秒分清反射与折射，秒答凸透镜成像规律。",
    steps: [
      {
        prompt: "「水中倒影」与「池水看起来比实际浅」分别对应的光学原理是？",
        options: [
          { key: "A", text: "前者是光的反射（平面镜成像），后者是光的折射（光从水斜射入空气远离法线）" },
          { key: "B", text: "两者都是光的折射" },
          { key: "C", text: "前者是直线传播，后者是反射" },
        ],
        answer: "A",
        explanation: "倒影=反射；变浅/弯折/海市蜃楼/彩虹=折射；影子/小孔成像/日食=直线传播。",
      },
      {
        prompt: "用照相机拍完远景合影后，想走近给某人拍一张更大的特写照，镜头调整方向应为？",
        options: [
          { key: "A", text: "物距减小，按「物近像远像变大」需把镜头向前伸出（增大像距 v）" },
          { key: "B", text: "把镜头向内缩回减小像距" },
          { key: "C", text: "镜头无需移动" },
        ],
        answer: "A",
        explanation: "实像铁律：物近像远像变大，物远像近像变小。",
      },
    ],
    summary: "反射倒影、折射变浅；实像记「物近像远像变大」。",
  },
  "ketui-c3-p2": {
    title: "无剧透方法微练 · 物态变化与比热容应用",
    intro: "精准判断白气、霜冻属于哪种物态变化及吸放热。",
    steps: [
      {
        prompt: "夏天从冰箱拿出的冰棍周围冒出「白气」，冬天窗户玻璃内侧结出「冰花」，它们分别是？",
        options: [
          { key: "A", text: "「白气」是空气中水蒸气遇冷液化（放热）；「冰花」是室内水蒸气遇冷凝华（放热）" },
          { key: "B", text: "「白气」是冰棍汽化吸热" },
          { key: "C", text: "「冰花」是液化凝固在玻璃外侧" },
        ],
        answer: "A",
        explanation: "水蒸气遇冷直接变液态小水滴＝液化，直接变固态小冰晶＝凝华，均放热且发生在温暖水蒸气一侧（室内侧）。",
      },
      {
        prompt: "质量相等的水和沙子吸收相同热量时，沙子升温快得多、夜晚降温也快得多，原因是？",
        options: [
          { key: "A", text: "水的比热容远大于沙子（由 Q = cmΔt，c 越大 Δt 越小）" },
          { key: "B", text: "水的密度小于沙子" },
          { key: "C", text: "沙子吸收的热量更多" },
        ],
        answer: "A",
        explanation: "比热容是物质调温本领的标尺，c 越大温度越稳定。",
      },
    ],
    summary: "白气液化、霜花凝华均放热；水比热容大温变最稳。",
  },
  "ketui-c3-p3": {
    title: "无剧透方法微练 · 动态电路与安全用电",
    intro: "用「总阻→总流→分压」链秒杀滑变电路，守住安全用电红线。",
    steps: [
      {
        prompt: "电源电压恒定，定值电阻 R₁ 与滑动变阻器 R₂ 串联。当滑片移动使 R₂ 接入阻值变大时，总电流 I 与 R₁ 两端电压 U₁ 如何变化？",
        options: [
          { key: "A", text: "R总 变大 ⇒ 总电流 I 变小 ⇒ U₁ = I·R₁ 变小（同时 U₂ = U总 − U₁ 变大）" },
          { key: "B", text: "总电流 I 变大，U₁ 变大" },
          { key: "C", text: "总电流 I 不变" },
        ],
        answer: "A",
        explanation: "串联电路牢记「大电阻分大电压」：R₂ 变大，R₂ 自己分压增大，串联的 R₁ 分压和总电流同步减小。",
      },
      {
        prompt: "家庭照明电路安装时，电灯开关必须接在？",
        options: [
          { key: "A", text: "火线与电灯之间（断开开关时电灯与火线彻底隔离，换灯泡不触电）" },
          { key: "B", text: "零线与电灯之间" },
          { key: "C", text: "地线与电灯之间" },
        ],
        answer: "A",
        explanation: "安全用电口诀：火线进开关、再进灯头顶，零线接螺旋；三孔左零右火上接地。",
      },
    ],
    summary: "串联看大阻分大压，安全用电记「开关控火线、三孔左零右火上接地」。",
  },
  "ketui-c4-p1": {
    title: "无剧透方法微练 · 化学变化与金属活动性",
    intro: "识破物理/化学变化易混案例，用金属活动序秒判置换。",
    steps: [
      {
        prompt: "下列四个过程中，属于「化学变化（有新物质生成）」的是？",
        options: [
          { key: "A", text: "高温高压下石墨转化为金刚石（两种不同单质，有新物质生成！）" },
          { key: "B", text: "干冰升华制造舞台烟雾" },
          { key: "C", text: "石油分馏得到汽油和柴油" },
        ],
        answer: "A",
        explanation: "同素异形体转化（石墨↔金刚石、O₂↔O₃）属于化学变化；升华、分馏、吸附属物理变化。",
      },
      {
        prompt: "把等质量的铁片分别投入稀硫酸和硫酸铜溶液中，依据金属活动性顺序（Fe > H > Cu），结果是？",
        options: [
          { key: "A", text: "均能发生置换反应：前者放出氢气，后者表面析出红色金属铜" },
          { key: "B", text: "只能与稀硫酸反应，不能与硫酸铜反应" },
          { key: "C", text: "两者均不反应" },
        ],
        answer: "A",
        explanation: "排在氢前的金属能置换酸中的氢，排在前面的金属能把后面的金属从其盐溶液中置换出来。",
      },
    ],
    summary: "同素异形体转化是化学变化，金属置换牢记前换后、远先换。",
  },
  "ketui-c4-p2": {
    title: "无剧透方法微练 · 溶液饱和与酸碱操作",
    intro: "排查溶解度、量筒读数与浓硫酸稀释高频考坑。",
    steps: [
      {
        prompt: "某温度下，向一杯氯化钠溶液中不断加盐搅拌，发现杯底留有未溶解的白色固体，则上层清液一定是？",
        options: [
          { key: "A", text: "该温度下氯化钠的饱和溶液（只要有未溶溶质共存，溶液必饱和！）" },
          { key: "B", text: "不饱和溶液" },
          { key: "C", text: "无法判断" },
        ],
        answer: "A",
        explanation: "有固体剩余/析出晶体的溶液在该温度下 100% 是饱和溶液。",
      },
      {
        prompt: "实验室稀释浓硫酸时，以下哪种操作才安全规范？",
        options: [
          { key: "A", text: "把浓硫酸沿器壁慢慢注入水中，并用玻璃棒不断搅拌散热（酸入水！）" },
          { key: "B", text: "把水直接倒进浓硫酸里" },
          { key: "C", text: "在量筒内直接稀释" },
        ],
        answer: "A",
        explanation: "浓硫酸密度大于水且溶解放出大量热，若水入酸会瞬间沸腾飞溅伤人！",
      },
    ],
    summary: "析晶必饱和、量筒仰视偏稀、稀释浓硫酸牢记「酸入水」。",
  },
  "ketui-c5-p1": {
    title: "无剧透方法微练 · 光合呼吸与反射判定",
    intro: "区分光合/呼吸应用与真正的神经反射。",
    steps: [
      {
        prompt: "北方温室大棚种植蔬菜，农民在夜间适当降低棚内温度，其生物学目的是？",
        options: [
          { key: "A", text: "减弱夜间植物的呼吸作用，减少有机物消耗以增加产量" },
          { key: "B", text: "增强夜间光合作用" },
          { key: "C", text: "彻底停止植物生命活动" },
        ],
        answer: "A",
        explanation: "夜间无光不进行光合作用，降温降低呼吸酶活性，减少白天合成的有机物损耗。",
      },
      {
        prompt: "下列现象中，属于生物学意义上「反射」的是？",
        options: [
          { key: "A", text: "人手意外碰到滚烫水壶瞬间缩回（具备完整反射弧与神经系统）" },
          { key: "B", text: "含羞草叶片被轻触后迅速合拢" },
          { key: "C", text: "草履虫游向肉汁、躲避食盐" },
        ],
        answer: "A",
        explanation: "反射必须有「神经系统」参与！植物和单细胞动物没有神经系统，只叫「应激性」。",
      },
    ],
    summary: "夜降温减呼吸增产；无神经系统绝不叫反射。",
  },
  "ketui-c5-p2": {
    title: "无剧透方法微练 · 食物链书写与遗传速判",
    intro: "3 秒排查非法食物链，套口诀秒定显隐性遗传。",
    steps: [
      {
        prompt: "以下四条链条中，完全符合生态学规范的食物链写法是？",
        options: [
          { key: "A", text: "草 → 蝗虫 → 青蛙 → 蛇（起于生产者、箭头指向捕食者、不含阳光与分解者）" },
          { key: "B", text: "阳光 → 草 → 兔 → 鹰" },
          { key: "C", text: "草 → 兔 → 狐 → 细菌" },
        ],
        answer: "A",
        explanation: "食物链两大禁区：绝对不写阳光/非生物成分，绝对不写细菌/真菌等分解者！",
      },
      {
        prompt: "一对表现正常的夫妇生下了一个患某单基因遗传病的女儿。由此可直接断定该病为？",
        options: [
          { key: "A", text: "常染色体隐性遗传（无中生有必隐性，女患父正常排伴 X 隐性！）" },
          { key: "B", text: "伴 X 隐性遗传" },
          { key: "C", text: "显性遗传" },
        ],
        answer: "A",
        explanation: "口诀秒杀：「无中生有为隐性，隐性看女病，父子无病必常隐」。",
      },
    ],
    summary: "食物链去阳光去分解者；遗传病死记无中生有隐、有中生无显。",
  },
  "ketui-c6-p1": {
    title: "无剧透方法微练 · 等高线与昼夜长短速判",
    intro: "一眼识别山脊山谷，3 秒定位夏至日昼长分布。",
    steps: [
      {
        prompt: "在等高线地形图上，某处等高线向数值更「高」的方向弯曲凸出。此处地形与宿营安全结论是？",
        options: [
          { key: "A", text: "「凸高为谷」（山谷易汇水形成河流，雨季有山洪泥石流风险，严禁在谷底宿营！）" },
          { key: "B", text: "山脊（分水岭，最适合宿营）" },
          { key: "C", text: "鞍部" },
        ],
        answer: "A",
        explanation: "牢记四字铁律：「凸低为脊，凸高为谷」。",
      },
      {
        prompt: "6 月 22 日（夏至日），哈尔滨（45°N）、北京（40°N）、广州（23°N）三地白昼时间从长到短排序为？",
        options: [
          { key: "A", text: "哈尔滨 > 北京 > 广州（北半球夏半年，纬度越往北白昼越长！）" },
          { key: "B", text: "广州 > 北京 > 哈尔滨" },
          { key: "C", text: "三地白昼一样长" },
        ],
        answer: "A",
        explanation: "太阳直射北回归线时，越往北昼越长、北极圈内出现极昼；冬至日正好相反。",
      },
    ],
    summary: "凸低为脊、凸高为谷；太阳直射哪个半球，那个半球越向极点昼越长。",
  },
  "ketui-c6-p2": {
    title: "无剧透方法微练 · 海陆风与等压线风向",
    intro: "用比热容推海陆风，两步画出北半球风向。",
    steps: [
      {
        prompt: "晴朗的夏日午后，沿海沙滩迅速升温而海水温度相对较低。此时近地面风向应为？",
        options: [
          { key: "A", text: "海风（陆地热空气上升形成低压，海洋凉形成高压，近地面风从海洋吹向陆地）" },
          { key: "B", text: "陆风（从陆地吹向海洋）" },
          { key: "C", text: "无风" },
        ],
        answer: "A",
        explanation: "白天陆热海凉→海风（海→陆）；夜间陆凉海暖→陆风（陆→海）。",
      },
      {
        prompt: "北半球近地面某点西侧为高气压、东侧为低气压，该点的实际风向最可能是？",
        options: [
          { key: "A", text: "西北风（气压梯度力由西指向东，受地转偏向力向右偏转指向东南 ⇒ 风从西北来！）" },
          { key: "B", text: "东南风" },
          { key: "C", text: "西南风" },
        ],
        answer: "A",
        explanation: "风向指「风吹来的方向」：向右偏转后吹向东南，即来自西北方的西北风。",
      },
    ],
    summary: "白海风夜陆风；风向高压指低压，北右南左偏，读「来向」。",
  },
};

export const KETUI_VISUAL_LABS: Readonly<
  Record<string, TeachInteractiveDrillBlockIR>
> = {
  "ketui-c2-p1": makeVisualLab(
    "ketui-c2-p1",
    "kt-physics-lab",
    "交互教具 · 运动学 s-t / v-t 实时联动与斜面受力分解器",
  ),
  "ketui-c3-p3": makeVisualLab(
    "ketui-c3-p3",
    "kt-circuit-lab",
    "交互教具 · 动态串联电路滑变模拟",
  ),
  "ketui-c6-p1": makeVisualLab(
    "ketui-c6-p1",
    "kt-contour-lab",
    "交互教具 · 等高线山脊与山谷剖面联动器",
  ),
};

const KETUI_HINT_SIGNALS: readonly string[] = [
  "下列说法正确",
  "下列说法错误",
  "说法不正确",
  "加速度",
  "匀速",
  "静止",
  "摩擦力",
  "合力",
  "压强",
  "浮力",
  "漂浮",
  "悬浮",
  "做功",
  "机械能",
  "杠杆",
  "滑轮",
  "折射",
  "反射",
  "凸透镜",
  "平面镜",
  "液化",
  "凝华",
  "比热容",
  "电路",
  "电阻",
  "开关",
  "功率",
  "化学变化",
  "饱和",
  "溶解度",
  "pH",
  "光合",
  "呼吸",
  "反射",
  "食物链",
  "遗传",
  "等高线",
  "山谷",
  "山脊",
  "锋面",
  "气压",
  "风向",
  "自转",
  "公转",
  "如图",
  "所示",
  "正确",
  "错误",
  "可能",
];

export function deriveKetuiHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const hits: string[] = [];
  for (const sig of KETUI_HINT_SIGNALS) {
    if (plain.includes(sig) && !hits.some((h) => h.includes(sig))) {
      hits.push(sig);
      if (hits.length >= 4) break;
    }
  }
  if (hits.length === 0) {
    const fallback = ["物体", "实验", "装置", "图中", "以下", "下列"].find((w) =>
      plain.includes(w),
    );
    if (fallback) hits.push(fallback);
  }
  return hits.length > 0 ? { stem: hits } : undefined;
}

export function injectKetuiTeachBlocks(
  lessonId: string,
  blocks: readonly TeachBlockIR[],
): TeachBlockIR[] {
  const out = [...blocks];

  const hasMindMap = out.some(
    (b) => b.type === "diagram" && b.diagramKind === "mind-map",
  );
  const mmSpec = MIND_MAP_SPECS[lessonId];
  if (!hasMindMap && mmSpec) {
    out.unshift(makeMindMap(lessonId, mmSpec));
  }

  const deep = DEEP_NOTES[lessonId];
  if (deep && !out.some((b) => b.id === `${lessonId}-m4-deepnote`)) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    const noteBlock = makeDeepNote(lessonId, deep);
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, noteBlock);
    else out.push(noteBlock);
  }

  const lab = KETUI_VISUAL_LABS[lessonId];
  if (lab && !out.some((b) => b.id === lab.id)) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, lab);
    else out.push(lab);
  }

  const hasStepDrill = out.some(
    (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
  );
  const sdSpec = STEP_DRILL_SPECS[lessonId];
  if (!hasStepDrill && sdSpec) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, makeStepDrill(lessonId, sdSpec));
    else out.push(makeStepDrill(lessonId, sdSpec));
  }

  return out;
}

interface KetuiExtraSpec {
  id: string;
  lessonId: string;
  methodHintTitle: string;
  recognitionCategoryKey: string;
  stem: string;
  options: Array<{ key: "A" | "B" | "C" | "D"; text: string; note: string }>;
  answer: "A" | "B" | "C" | "D";
  analysis: string[];
}

const KETUI_EXTRA_SPECS: readonly KetuiExtraSpec[] = [
  // ketui-c1-p1: 去重后剩 B, A, A (3 题) → 补 2 道原创微测（答案 C、D），形成 5 题均衡 A,A,B,C,D
  {
    id: "ketui-c1-p1-d01",
    lessonId: "ketui-c1-p1",
    methodHintTitle: "定性反比与极值代入 · 陌生情境快速排除",
    recognitionCategoryKey: "kt-force-newton",
    stem: "某工程团队在设计山区盘山公路时，发现坡道越陡，车辆匀速上坡所需牵引力越大。若忽略阻力，利用极值法令坡道倾角 θ 趋近于 0°（水平路面）与 90°（竖直壁面），可知沿坡向下的重力分力 G∥ 与 θ 的关系是（ ）。",
    options: [
      { key: "A", text: "θ 越大，G∥ 越小", note: "θ=0° 时水平面重力沿路面分力为 0，θ=90° 时等于全部重力 G，因此应随 θ 增大而增大而非减小。" },
      { key: "B", text: "θ 变化时，G∥ 始终等于物重 G", note: "只有在竖直方向（θ=90°）才等于 G，水平放置时 G∥=0。" },
      { key: "C", text: "θ 越大，G∥ 越大且趋近于 G", note: "正确。G∥ = mg sinθ，令 θ=0° 得 0，令 θ=90° 得 G，故 θ 增大时 G∥ 单调增大并趋近于 G。" },
      { key: "D", text: "θ 增大时，G∥ 先增大后减小", note: "在 0°~90° 区间内 sinθ 单调递增，不存在先增后减。" },
    ],
    answer: "C",
    analysis: [
      "第一步定模型：斜面重力分力公式 G∥ = mg sinθ（无需死算三角值）。",
      "第二步极值代入：θ=0°（平放）⇒ G∥=0；θ=90°（竖直）⇒ G∥=G。直接锁定 C。",
    ],
  },
  {
    id: "ketui-c1-p1-d02",
    lessonId: "ketui-c1-p1",
    methodHintTitle: "控制变量与对照思想 · 科推排除法",
    recognitionCategoryKey: "kt-chem-concept",
    stem: "某实验小组想探究「温度是否会影响食盐在水中的溶解速率」。按控制变量原则设计对照实验时，下列说法最合理的是（ ）。",
    options: [
      { key: "A", text: "一杯热水加粗盐并搅拌，另一杯冷水加细盐不搅拌", note: "同时改变了温度、颗粒大小和搅拌三个变量，无法归因。" },
      { key: "B", text: "两杯水温相同，一杯加 5g 细盐，另一杯加 10g 细盐", note: "未改变自变量「温度」，反而改变了溶质质量。" },
      { key: "C", text: "一杯 100mL 热水加 5g 细盐，另一杯 50mL 冷水加 5g 细盐", note: "同时改变了温度和溶剂体积两个变量，不符合单一变量原则。" },
      { key: "D", text: "两杯均为 100mL 水且均不搅拌，分别在 20℃ 和 60℃ 下各加 5g 同规格食盐", note: "正确。仅「温度」为唯一变量，溶剂体积、溶质质量与颗粒规格及搅拌条件全部保持一致。" },
    ],
    answer: "D",
    analysis: [
      "对照实验铁律：想探究哪个因素，就只改变那个因素，其余条件（水量、盐量、颗粒大小、搅拌状态）必须完全一致。",
      "逐项排错：A、C 均改变多个变量，B 根本没改温度，仅 D 严格满足单一变量控制。",
    ],
  },
  // ketui-c3-p1: 去重后剩 B, D, B (3 题) → 补 2 道原创微测（答案 A、C），形成 5 题均衡 A,B,B,C,D
  {
    id: "ketui-c3-p1-d01",
    lessonId: "ketui-c3-p1",
    methodHintTitle: "凸透镜成像分界点 · 物距变化速判",
    recognitionCategoryKey: "kt-optics-waves",
    stem: "某同学用焦距为 f 的凸透镜做实验，将一支点燃的蜡烛从距离透镜 3f 处缓缓移近至 1.5f 处。在此过程中，光屏上所成的实像变化规律是（ ）。",
    options: [
      { key: "A", text: "像始终是倒立的，且逐渐变大、远离透镜", note: "正确。物距 u 从 3f 减小到 1.5f 均大于 f，成倒立实像；遵循「物近像远像变大」，像逐步变大并向远离透镜方向移动。" },
      { key: "B", text: "像始终是正立的，且逐渐变小", note: "凸透镜仅在物距 u < f 时才成正立放大虚像；u > f 一律成倒立实像。" },
      { key: "C", text: "像先变小后变大，且一直靠近透镜", note: "u > f 时物距单调减小，像距与像高应单调增大，不存在先变小再变大。" },
      { key: "D", text: "像的大小保持不变，仅亮度减弱", note: "仅在平面镜成像时物像等大，凸透镜成像大小随物距变化。" },
    ],
    answer: "A",
    analysis: [
      "记住凸透镜实像口诀：「一倍焦距分虚实（u>f 成倒立实像），物近像远像变大」。",
      "蜡烛从 3f 移向 1.5f（始终 u>f），故实像始终倒立、像距变大、像高变大，选 A。",
    ],
  },
  {
    id: "ketui-c3-p1-d02",
    lessonId: "ketui-c3-p1",
    methodHintTitle: "光的折射与视深变浅 · 生活现象归类",
    recognitionCategoryKey: "kt-optics-waves",
    stem: "渔民站在清澈的岸边用鱼叉叉鱼时，往往需要瞄准看到「鱼」的位置略下方才能命中，其光学原理与下列哪一现象相同（ ）。",
    options: [
      { key: "A", text: "平静湖面映出岸边柳树的倒影", note: "水中倒影属于光的反射（平面镜成像）。" },
      { key: "B", text: "阳光穿过茂密树叶在地面形成圆形光斑", note: "树荫下的圆形光斑是小孔成像，属于光的直线传播。" },
      { key: "C", text: "插入装水玻璃杯中的铅笔在水面处看起来「折断」", note: "正确。鱼看起来变浅与铅笔水面处「折断」，都是光从水斜射入空气时发生折射造成的虚像偏移。" },
      { key: "D", text: "晴朗午后路灯杆在地面拉出的清晰影子", note: "影子形成属于光的直线传播。" },
    ],
    answer: "C",
    analysis: [
      "光从水中斜射入空气时，折射角大于入射角，人眼逆着折射光线看过去，会觉得物体位置偏高（视浅）。",
      "A 为光的反射，B、D 为光的直线传播，只有 C（水中铅笔弯折）同属光的折射。",
    ],
  },
];

export function appendKetuiExtraQuestions(
  lessonId: string,
  keypoints: string[],
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  const extras = KETUI_EXTRA_SPECS.filter((s) => s.lessonId === lessonId);
  if (extras.length === 0) return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const out = [...existing];
  for (const spec of extras) {
    if (seen.has(spec.id)) continue;
    out.push({
      id: spec.id,
      courseKey: "ketui",
      lessonId: spec.lessonId,
      kind: "choice",
      methodHintTitle: spec.methodHintTitle,
      sourceLabel: "教研方法微测",
      sourceTier: "handout-drill",
      isRealQuestion: false,
      isFiveOption: false,
      sourcePageNumbers: [],
      keypoints,
      stem: spec.stem,
      options: spec.options.map((o) => ({
        key: o.key,
        text: o.text,
        note: o.note,
        noteTone: o.key === spec.answer ? "positive" : "negative",
      })),
      answer: spec.answer,
      analysis: spec.analysis.map((line) => [{ text: line }]),
      hintTerms: deriveKetuiHintTerms(spec.stem),
      recognitionCategoryKey: spec.recognitionCategoryKey,
    });
    seen.add(spec.id);
  }
  return out;
}
