"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  ScanSearch,
  Sparkles,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type YanyuVisualLabKind = "yy-passage-xray" | "yy-idiom-matrix";

// ════════════════════════════════════════════════════════════════════════════
// 1. 文段脉络 X 光透视器（yy-passage-xray）
// ════════════════════════════════════════════════════════════════════════════

type SegmentRole = "bg" | "example" | "pivot" | "core" | "theme";

interface PassageSegment {
  text: string;
  role: SegmentRole;
}

interface XrayCase {
  id: string;
  tag: string;
  title: string;
  themeWord: string;
  compressedThesis: string;
  segments: PassageSegment[];
  question: string;
  options: Array<{
    key: "A" | "B" | "C" | "D";
    text: string;
    verdict: string;
    correct: boolean;
  }>;
}

const XRAY_CASES: readonly XrayCase[] = [
  {
    id: "turn-theme",
    tag: "转折 + 主题词",
    title: "传统误区 → 转折亮明真实规律",
    themeWord: "深海冷泉生态",
    compressedThesis:
      "深海冷泉生态依靠化能合成菌维系繁荣生命，打破了「万物生长靠太阳」的单一认知。",
    segments: [
      {
        text: "长期以来，教科书普遍强调「万物生长靠太阳」，认为光合作用是地球生物链的唯一能量起点。",
        role: "bg",
      },
      { text: "然而，", role: "pivot" },
      { text: "近年深潜科考证实，", role: "bg" },
      { text: "深海冷泉生态", role: "theme" },
      {
        text: "在漆黑高压的海底并不依赖阳光，而是依靠化能合成菌氧化甲烷与硫化氢，独立撑起一片繁荣的生命绿洲。",
        role: "core",
      },
      {
        text: "例如，我国「奋斗者」号在南海海马冷泉区就观测到成片繁盛的贻贝与管状蠕虫群落。",
        role: "example",
      },
    ],
    question: "这段文字意在说明：",
    options: [
      {
        key: "A",
        text: "光合作用是地球生命最基础的能量来源",
        verdict: "基本不能选：转折前的旧认知铺垫，作者恰恰要打破它。",
        correct: false,
      },
      {
        key: "B",
        text: "「奋斗者」号在南海发现了大量贻贝与管状蠕虫",
        verdict: "基本不能选：「例如」后的具体案例，属于举例子非重点。",
        correct: false,
      },
      {
        key: "C",
        text: "深海冷泉生态依靠化能合成独立维系着繁荣生命",
        verdict: "唯一正解：紧扣主题词「深海冷泉生态」并精准同义替换转折后中心句。",
        correct: true,
      },
      {
        key: "D",
        text: "人类应当加快研发耐高压深潜装备探索未知海洋",
        verdict: "一定不能选：脱离文段核心的脑补无关对策。",
        correct: false,
      },
    ],
  },
  {
    id: "problem-policy",
    tag: "问题 + 反面论证",
    title: "剖析痛点 → 必要条件落脚对策",
    themeWord: "县域医疗共同体",
    compressedThesis:
      "县域医疗共同体唯有打通医保支付与人才双向流动机制，才能真正把常见病留在基层。",
    segments: [
      {
        text: "不少地区虽然挂牌成立了",
        role: "bg",
      },
      { text: "县域医疗共同体", role: "theme" },
      {
        text: "，但乡镇卫生院依然门可罗雀，群众遇小病还是习惯往大医院挤。",
        role: "bg",
      },
      {
        text: "如果只做物理合并而不改革利益分配，基层留不住骨干医生，分级诊疗就只会流于形式。",
        role: "example",
      },
      { text: "唯有", role: "pivot" },
      {
        text: "打通医保打包支付与优质人才双向流动机制，让基层「接得住、留得下」，",
        role: "core",
      },
      { text: "县域医疗共同体", role: "theme" },
      { text: "才能真正把常见病留在基层。", role: "core" },
    ],
    question: "这段文字主要强调：",
    options: [
      {
        key: "A",
        text: "群众小病大治的就医习惯短期内难以改变",
        verdict: "基本不能选：仅停留在前文现象问题，未落到尾句「唯有……才……」对策。",
        correct: false,
      },
      {
        key: "B",
        text: "建设县域医疗共同体须打通医保支付与人才流动机制",
        verdict: "唯一正解：完整承接主题词与「唯有……才……」核心对策句。",
        correct: true,
      },
      {
        key: "C",
        text: "大医院应当限制接诊常见病以倒逼分级诊疗",
        verdict: "一定不能选：文段未提及「限制大医院接诊」，属于无中生有对策。",
        correct: false,
      },
      {
        key: "D",
        text: "挂牌成立医共体已经彻底解决了基层看病难问题",
        verdict: "一定不能选：与文段「依然门可罗雀」直接相悖。",
        correct: false,
      },
    ],
  },
  {
    id: "deduction-example",
    tag: "总分 + 例子去噪",
    title: "首句总观点 → 多案例支撑",
    themeWord: "城市微更新",
    compressedThesis:
      "城市微更新贵在以小切口保留烟火气、激活老街区活力，而非大拆大建。",
    segments: [
      { text: "城市微更新", role: "theme" },
      {
        text: "贵在用「绣花功夫」保留原有肌理与烟火气，以低成本小切口激活老街区持续活力。",
        role: "core",
      },
      {
        text: "比如，成都将闲置锅炉房改造成社区书房与共享自习室，保留红砖烟囱的同时吸引年轻人回流；又如，苏州平江路在修缮青石板与水系时同步嵌入隐蔽管网，既留住姑苏韵味又改善了居民厨卫条件。",
        role: "example",
      },
      { text: "正因如此，", role: "pivot" },
      {
        text: "相比推倒重来，尊重在地记忆的渐进改造更能赢得居民认同。",
        role: "core",
      },
    ],
    question: "最适合做这段文字标题的是：",
    options: [
      {
        key: "A",
        text: "成都与苏州：老旧锅炉房的华丽转身",
        verdict: "基本不能选：抓取「比如/又如」中的具体城市案例，犯片面错误。",
        correct: false,
      },
      {
        key: "B",
        text: "下足「绣花功夫」：让城市微更新留住烟火气",
        verdict: "唯一正解：总分总首尾呼应，紧扣主题词「城市微更新」与核心特质。",
        correct: true,
      },
      {
        key: "C",
        text: "老旧小区厨卫管网改造的技术标准",
        verdict: "基本不能选：局部细节，偏离全段主旨。",
        correct: false,
      },
      {
        key: "D",
        text: "大拆大建时代的历史经验总结",
        verdict: "一定不能选：与作者倡导渐进微更新的态度相反。",
        correct: false,
      },
    ],
  },
  {
    id: "cause-counter",
    tag: "因果 + 反套路",
    title: "切忌见对策就选：识别「谈意义/成因」型因果",
    themeWord: "古籍数字化",
    compressedThesis:
      "古籍数字化使普通读者与跨学科研究者都能低门槛检索利用珍本，显著拓展了古籍的公共生命力。",
    segments: [
      {
        text: "过去珍稀善本深藏库房，受温湿度与翻阅损耗限制，往往只有极少数专家有机会一睹真容。",
        role: "bg",
      },
      {
        text: "随着高清扫描、OCR 繁简字识别与语义标引的成熟，",
        role: "bg",
      },
      { text: "古籍数字化", role: "theme" },
      {
        text: "不仅实现了珍本的异地容灾备份，还支持全文关键词秒级检索。",
        role: "core",
      },
      { text: "由此可见，", role: "pivot" },
      { text: "古籍数字化", role: "theme" },
      {
        text: "打破了时空与身份壁垒，让典籍从「藏之名山」走向全民共享，极大拓展了传统文化的公共生命力。",
        role: "core",
      },
    ],
    question: "这段文字主要说明：",
    options: [
      {
        key: "A",
        text: "应加快制定古籍高清扫描的行业统一规范",
        verdict: "反套路预警（一定不能选）：文段重点在「古籍数字化的意义与价值」，未提行业规范缺失，切忌见「应」就选。",
        correct: false,
      },
      {
        key: "B",
        text: "古籍数字化打破壁垒，让典籍焕发更广泛的公共生命力",
        verdict: "唯一正解：精准同义替换「由此可见」引导的尾句核心结论。",
        correct: true,
      },
      {
        key: "C",
        text: "传统古籍库房的温湿度保护成本居高不下",
        verdict: "基本不能选：背景铺垫且「成本居高不下」无中生有。",
        correct: false,
      },
      {
        key: "D",
        text: "OCR 繁简字识别技术已经完全取代人工校对",
        verdict: "一定不能选：绝对化表述「完全取代」在文中毫无依据。",
        correct: false,
      },
    ],
  },
];

function PassageXrayLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [xrayMode, setXrayMode] = useState(false);
  const [showPivot, setShowPivot] = useState(true);
  const [showTheme, setShowTheme] = useState(true);
  const [showCore, setShowCore] = useState(true);
  const [chosenKey, setChosenKey] = useState<string | null>(null);

  const activeCase = XRAY_CASES[caseIdx] ?? XRAY_CASES[0];

  const switchCase = (idx: number) => {
    setCaseIdx(idx);
    setChosenKey(null);
  };

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <ScanSearch className="size-3.5" aria-hidden />
            交互教具 · 文段脉络 X 光透视器
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {activeCase.title}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            点击下方结构层开关，或开启「X 光去噪压缩」，亲眼看到 150 字文段如何 3 秒缩成 1 句核心主旨。
          </p>
        </div>

        <button
          type="button"
          aria-pressed={xrayMode}
          onClick={() => setXrayMode((v) => !v)}
          className={cn(
            "riso-pill tap-control inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            xrayMode
              ? "bg-riso-coral text-riso-ink"
              : "bg-riso-mint text-riso-ink hover:bg-riso-butter",
          )}
        >
          {xrayMode ? (
            <>
              <Eye className="size-3.5" aria-hidden />
              退出 X 光压缩（恢复全文）
            </>
          ) : (
            <>
              <EyeOff className="size-3.5" aria-hidden />
              一键 X 光去噪（淡化背景与例子）
            </>
          )}
        </button>
      </div>

      {/* 案例切换 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="典型文段案例">
        {XRAY_CASES.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === caseIdx}
            onClick={() => switchCase(idx)}
            className={cn(
              "riso-pill tap-control px-3 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              idx === caseIdx
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {idx + 1}. {item.tag}
          </button>
        ))}
      </div>

      {/* 高亮层图例与开关 */}
      <div className="flex flex-wrap items-center gap-2 text-2xs">
        <span className="inline-flex items-center gap-1 font-mono text-subtle">
          <Layers className="size-3" aria-hidden />
          图层：
        </span>
        <button
          type="button"
          aria-pressed={showPivot}
          onClick={() => setShowPivot((v) => !v)}
          className={cn(
            "rounded-full border-[1.5px] px-2.5 py-0.5 font-semibold transition-colors",
            showPivot
              ? "border-line-strong bg-riso-coral text-riso-ink"
              : "border-line bg-surface-2 text-subtle",
          )}
        >
          关联枢纽词
        </button>
        <button
          type="button"
          aria-pressed={showTheme}
          onClick={() => setShowTheme((v) => !v)}
          className={cn(
            "rounded-full border-[1.5px] px-2.5 py-0.5 font-semibold transition-colors",
            showTheme
              ? "border-line-strong bg-riso-butter text-riso-ink"
              : "border-line bg-surface-2 text-subtle",
          )}
        >
          核心主题词
        </button>
        <button
          type="button"
          aria-pressed={showCore}
          onClick={() => setShowCore((v) => !v)}
          className={cn(
            "rounded-full border-[1.5px] px-2.5 py-0.5 font-semibold transition-colors",
            showCore
              ? "border-line-strong bg-riso-mint/70 text-riso-ink"
              : "border-line bg-surface-2 text-subtle",
          )}
        >
          中心主干句
        </button>
      </div>

      {/* 文段渲染区 */}
      <div className="riso-card-sm bg-surface-2 p-4 text-sm leading-8 text-ink">
        {activeCase.segments.map((seg, i) => {
          const isNoise = seg.role === "bg" || seg.role === "example";
          const cls = cn(
            "transition-opacity duration-150 motion-reduce:transition-none",
            isNoise && xrayMode && "opacity-30 line-through decoration-subtle",
            seg.role === "pivot" &&
              showPivot &&
              "mx-0.5 rounded px-1 py-0.5 font-bold bg-riso-coral text-riso-ink",
            seg.role === "theme" &&
              showTheme &&
              "mx-0.5 rounded border border-line-strong px-1 py-0.5 font-bold bg-riso-butter text-riso-ink",
            seg.role === "core" &&
              showCore &&
              "rounded bg-riso-mint/35 px-0.5 font-medium text-ink",
          );
          return (
            <span key={i} className={cls}>
              {seg.text}
            </span>
          );
        })}
      </div>

      {/* 压缩主旨条 */}
      <div className="rounded-card border-2 border-line-strong bg-surface p-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            核心主题词：{activeCase.themeWord}
          </span>
          <span className="font-semibold text-accent">一句压缩主旨：</span>
          <span className="text-ink">{activeCase.compressedThesis}</span>
        </div>
      </div>

      {/* 三层排错即时检验 */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-ink">{activeCase.question}</p>
        <div className="grid gap-2">
          {activeCase.options.map((opt) => {
            const picked = chosenKey === opt.key;
            const revealed = chosenKey !== null;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setChosenKey(opt.key)}
                className={cn(
                  "rounded-control border-[1.5px] p-3 text-left text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  !revealed
                    ? "border-line-strong bg-surface text-ink hover:bg-riso-butter/25"
                    : opt.correct
                      ? "border-line-strong bg-riso-mint/35 text-ink"
                      : picked
                        ? "border-line-strong bg-riso-coral/30 text-ink"
                        : "border-line bg-surface-2 text-muted",
                )}
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface font-mono text-2xs font-bold text-ink">
                    {opt.key}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium text-ink">{opt.text}</p>
                    {revealed ? (
                      <p className="flex items-start gap-1 text-2xs leading-5 text-muted">
                        {opt.correct ? (
                          <CheckCircle2
                            className="mt-0.5 size-3.5 shrink-0 text-positive"
                            aria-hidden
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 size-3.5 shrink-0 text-negative"
                            aria-hidden
                          />
                        )}
                        <span>{opt.verdict}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2. 高频易混成语与实词四维辨析实验室（yy-idiom-matrix）
// ════════════════════════════════════════════════════════════════════════════

type DiffAxis = "all" | "target" | "focus" | "degree" | "misread";

interface IdiomPair {
  id: string;
  axis: Exclude<DiffAxis, "all">;
  axisLabel: string;
  left: {
    word: string;
    diffChar: string;
    focus: string;
    target: string;
    degree: string;
    tone: string;
  };
  right: {
    word: string;
    diffChar: string;
    focus: string;
    target: string;
    degree: string;
    tone: string;
  };
  quizStem: string;
  answer: "left" | "right";
  explanation: string;
}

const IDIOM_PAIRS: readonly IdiomPair[] = [
  {
    id: "xiuqi-xixi",
    axis: "focus",
    axisLabel: "语义侧重",
    left: {
      word: "休戚相关",
      diffChar: "休(喜乐) / 戚(忧患)",
      focus: "利害祸福紧紧捆绑、命运相通",
      target: "国家、群体、人与生态命运共同体",
      degree: "重（强调利害一致）",
      tone: "中性偏褒",
    },
    right: {
      word: "息息相关",
      diffChar: "息(呼吸)",
      focus: "关系非常密切，不强调利害祸福",
      target: "人、事物、生活日常与各领域皆可",
      degree: "中（泛指联系密切）",
      tone: "中性",
    },
    quizStem:
      "语境：「气候安全与各国人民的生存福祉________，没有哪方能置身事外。」应选？",
    answer: "left",
    explanation:
      "「生存福祉」「没有哪方能置身事外」直指利害祸福共同承担，选「休戚相关」比泛指密切的「息息相关」更精准。",
  },
  {
    id: "yicu-yihui",
    axis: "target",
    axisLabel: "搭配对象",
    left: {
      word: "一蹴而就",
      diffChar: "蹴(踏一步)",
      focus: "事情一步就成功，常用于否定句（绝非/不能）",
      target: "改革、治理、转型、宏大目标",
      degree: "重（强调快成）",
      tone: "中性",
    },
    right: {
      word: "一挥而就",
      diffChar: "挥(挥笔)",
      focus: "才思敏捷，一动笔很快就写好画好",
      target: "诗文、书法、绘画作品",
      degree: "中",
      tone: "褒义",
    },
    quizStem:
      "语境：「产业链自主可控涉及底层材料与工艺迭代，绝非________，须久久为功。」应选？",
    answer: "left",
    explanation:
      "搭配对象为「产业链自主可控」这类系统工程，且在「绝非」否定句中，只能选「一蹴而就」；「一挥而就」限诗文书画。",
  },
  {
    id: "ezhi-ezhi",
    axis: "degree",
    axisLabel: "程度轻重",
    left: {
      word: "遏制",
      diffChar: "制(压制控制)",
      focus: "制止、控制住不良势头继续扩大",
      target: "蔓延势头、通胀、违规增量、犯罪趋势",
      degree: "中（压制趋势）",
      tone: "中性",
    },
    right: {
      word: "遏止",
      diffChar: "止(彻底停下)",
      focus: "用力阻止使之彻底停止",
      target: "洪流、历史潮流（常用于「不可遏止」）",
      degree: "重（完全停止）",
      tone: "中性",
    },
    quizStem:
      "语境：「通过联合执法与源头治理，该领域虚假宣传的蔓延势头得到有效________。」应选？",
    answer: "left",
    explanation:
      "「蔓延势头」需被压制控制而非立刻绝对归零，「遏制势头」为高频固定搭配。",
  },
  {
    id: "lvbing-zhan",
    axis: "degree",
    axisLabel: "程度轻重",
    left: {
      word: "如履薄冰",
      diffChar: "履薄冰(踩薄冰)",
      focus: "行事极为谨慎小心、心怀敬畏",
      target: "履职尽责、科研操作、风险防控",
      degree: "中（强调谨慎敬畏）",
      tone: "中性偏褒",
    },
    right: {
      word: "战战兢兢",
      diffChar: "战兢(发抖害怕)",
      focus: "因恐惧而发抖，或极其小心拘谨",
      target: "面对威胁、严厉批评时的心理状态",
      degree: "重（带明显恐惧感）",
      tone: "中性偏贬",
    },
    quizStem:
      "语境：「面对人民赋予的权力，领导干部必须常怀敬畏之心，始终保持________的审慎态度。」应选？",
    answer: "left",
    explanation:
      "褒扬「敬畏审慎」的正面态度用「如履薄冰」；「战战兢兢」带有明显胆怯发抖色彩。",
  },
  {
    id: "nanyuan-beidao",
    axis: "target",
    axisLabel: "搭配对象",
    left: {
      word: "南辕北辙",
      diffChar: "辕(车杠) / 辙(车痕)",
      focus: "自身行动与自己设定的目的完全相反",
      target: "同一主体（自己想向南却往北开）",
      degree: "重",
      tone: "贬义",
    },
    right: {
      word: "背道而驰",
      diffChar: "背道(背离道路)",
      focus: "两者方向相反，或违背某种原则/趋势",
      target: "两个不同主体，或主体与大势/规律",
      degree: "重",
      tone: "贬义",
    },
    quizStem:
      "语境：「这种只顾眼前排污获利的短视做法，与绿色可持续发展的时代潮流________。」应选？",
    answer: "right",
    explanation:
      "这里是「短视做法」与「时代潮流」两个对象方向相反，必须选「背道而驰」；「南辕北辙」只能用于同一主体行动与目的自相矛盾。",
  },
  {
    id: "shoudang-dangwu",
    axis: "misread",
    axisLabel: "望文生义",
    left: {
      word: "首当其冲",
      diffChar: "冲(要冲/冲击)",
      focus: "比喻最先受到攻击、冲击或灾难",
      target: "遭遇风险、危机、变革冲击的对象",
      degree: "重",
      tone: "中性偏贬",
    },
    right: {
      word: "当务之急",
      diffChar: "急(最急迫的事)",
      focus: "当前任务中最急切需要办的事",
      target: "亟待解决的核心工作/对策",
      degree: "重",
      tone: "中性",
    },
    quizStem:
      "语境：「极端高温干旱来袭，依赖雨水灌溉的旱作农业区往往________，减产风险最高。」应选？",
    answer: "left",
    explanation:
      "「首当其冲」绝非「冲在最前面当先锋」，而是「最先遭受灾害冲击」，此处与「极端干旱来袭、减产风险最高」严丝合缝。",
  },
  {
    id: "chaqiang-bujin",
    axis: "misread",
    axisLabel: "望文生义",
    left: {
      word: "差强人意",
      diffChar: "差(稍微) / 强(振奋)",
      focus: "大体上还能让人勉强满意（偏肯定！）",
      target: "表现、成绩、体验（虽不完美但尚可）",
      degree: "轻（勉强及格）",
      tone: "中性偏褒",
    },
    right: {
      word: "不尽人意",
      diffChar: "不尽(未达到)",
      focus: "不能完全令人满意（偏否定！）",
      target: "存在明显遗憾或短板的结果",
      degree: "中（偏不满）",
      tone: "贬义",
    },
    quizStem:
      "语境：「尽管前期筹备仓促，但这场社区音乐会的现场氛围依然________，赢得了多数居民掌声。」应选？",
    answer: "left",
    explanation:
      "「尽管……依然……赢得多数掌声」表肯定，「差强人意」本义是「大体尚可」，命题人极爱误导考生以为它是贬义。",
  },
  {
    id: "bumou-buyue",
    axis: "focus",
    axisLabel: "语义侧重",
    left: {
      word: "不谋而合",
      diffChar: "谋(商量) / 合(看法一致)",
      focus: "没商量而观点、见解、计划完全一致",
      target: "观点、思路、理念、主张",
      degree: "中",
      tone: "中性偏褒",
    },
    right: {
      word: "不约而同",
      diffChar: "约(约定) / 同(行动一致)",
      focus: "没约定而具体行动完全一致",
      target: "具体行为动作（多作状语）",
      degree: "中",
      tone: "中性",
    },
    quizStem:
      "语境：「两地规划师在『留白增绿』的治理理念上________，都把滨水空间还给了市民。」应选？",
    answer: "left",
    explanation:
      "修饰「治理理念」一致用「不谋而合」；若说「大家不约而同地鼓起掌来」则修饰具体动作。",
  },
];

const AXIS_TABS: ReadonlyArray<{ id: DiffAxis; label: string }> = [
  { id: "all", label: "全部高频组 (8)" },
  { id: "target", label: "搭配对象" },
  { id: "focus", label: "语义侧重" },
  { id: "degree", label: "程度轻重" },
  { id: "misread", label: "防望文生义" },
];

function IdiomMatrixLab() {
  const [axis, setAxis] = useState<DiffAxis>("all");
  const [pairId, setPairId] = useState<string>(IDIOM_PAIRS[0].id);
  const [picked, setPicked] = useState<"left" | "right" | null>(null);

  const visiblePairs =
    axis === "all"
      ? IDIOM_PAIRS
      : IDIOM_PAIRS.filter((item) => item.axis === axis);
  const activePair =
    visiblePairs.find((p) => p.id === pairId) ?? visiblePairs[0] ?? IDIOM_PAIRS[0];

  const selectAxis = (nextAxis: DiffAxis) => {
    setAxis(nextAxis);
    const nextList =
      nextAxis === "all"
        ? IDIOM_PAIRS
        : IDIOM_PAIRS.filter((item) => item.axis === nextAxis);
    if (nextList[0]) setPairId(nextList[0].id);
    setPicked(null);
  };

  const selectPair = (id: string) => {
    setPairId(id);
    setPicked(null);
  };

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="border-b-2 border-line pb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          <Sparkles className="size-3.5" aria-hidden />
          交互教具 · 高频易混成语与实词四维辨析实验室
        </span>
        <h3 className="mt-2 font-display text-lg font-bold text-ink">
          拆异字 · 核搭配 · 辨轻重 · 避望文生义
        </h3>
        <p className="mt-0.5 text-xs text-muted">
          按辨析维度筛选国省考高频易混词对，对照四维差异后立刻完成 10 秒语境秒选。
        </p>
      </div>

      {/* 维度筛选 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="辨析维度筛选">
        {AXIS_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={axis === t.id}
            onClick={() => selectAxis(t.id)}
            className={cn(
              "riso-pill tap-control px-3 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              axis === t.id
                ? "bg-riso-mint font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 词对选择胶囊 */}
      <div className="flex flex-wrap gap-2">
        {visiblePairs.map((pair) => (
          <button
            key={pair.id}
            type="button"
            onClick={() => selectPair(pair.id)}
            className={cn(
              "rounded-control border-[1.5px] px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              activePair.id === pair.id
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            {pair.left.word} vs {pair.right.word}
          </button>
        ))}
      </div>

      {/* 四维对照双卡 */}
      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            { side: "left", data: activePair.left, badge: "bg-riso-butter" },
            { side: "right", data: activePair.right, badge: "bg-riso-mint" },
          ] as const
        ).map(({ side, data, badge }) => (
          <article key={side} className="riso-card-sm p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-base font-bold text-ink">
                {data.word}
              </h4>
              <span
                className={cn(
                  "rounded-full border border-line-strong px-2 py-0.5 text-2xs font-bold text-riso-ink",
                  badge,
                )}
              >
                异字：{data.diffChar}
              </span>
            </div>
            <dl className="divide-y divide-line text-xs">
              <div className="grid grid-cols-12 gap-2 py-1.5">
                <dt className="col-span-4 text-subtle">语义侧重</dt>
                <dd className="col-span-8 font-medium text-ink">{data.focus}</dd>
              </div>
              <div className="grid grid-cols-12 gap-2 py-1.5">
                <dt className="col-span-4 text-subtle">搭配对象</dt>
                <dd className="col-span-8 text-muted">{data.target}</dd>
              </div>
              <div className="grid grid-cols-12 gap-2 py-1.5">
                <dt className="col-span-4 text-subtle">程度轻重</dt>
                <dd className="col-span-8 text-muted">{data.degree}</dd>
              </div>
              <div className="grid grid-cols-12 gap-2 py-1.5">
                <dt className="col-span-4 text-subtle">感情色彩</dt>
                <dd className="col-span-8 text-muted">{data.tone}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      {/* 10 秒语境实战 */}
      <div className="riso-card-active p-4 space-y-3 text-today-ink">
        <p className="text-xs font-bold text-today-ink">
          10 秒语境秒选（核心考点：{activePair.axisLabel}）
        </p>
        <p className="text-sm leading-6 text-today-ink">{activePair.quizStem}</p>
        <div className="flex flex-wrap gap-2">
          {(["left", "right"] as const).map((side) => {
            const label =
              side === "left" ? activePair.left.word : activePair.right.word;
            const isCorrect = activePair.answer === side;
            const isPicked = picked === side;
            return (
              <button
                key={side}
                type="button"
                onClick={() => setPicked(side)}
                className={cn(
                  "riso-pill tap-control px-4 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  picked === null
                    ? "bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink"
                    : isCorrect
                      ? "bg-riso-mint text-riso-ink"
                      : isPicked
                        ? "bg-riso-coral text-riso-ink"
                        : "bg-surface text-muted",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {picked !== null ? (
          <p className="rounded-control border border-line-strong bg-surface p-3 text-xs leading-5 text-ink">
            <strong className="mr-1.5">
              {picked === activePair.answer ? "✓ 命中！" : "✗ 再看异字差异："}
            </strong>
            {activePair.explanation}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export function YanyuVisualLab({ labKind }: { labKind: YanyuVisualLabKind }) {
  if (labKind === "yy-idiom-matrix") {
    return <IdiomMatrixLab />;
  }
  return <PassageXrayLab />;
}
