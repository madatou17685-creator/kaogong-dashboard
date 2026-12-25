"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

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

export function YanyuIdiomMatrixLab() {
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
    <section
      data-visual-lab="yy-idiom-matrix"
      className="riso-card p-5 space-y-4"
    >
      <div className="border-b-2 border-line pb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          <Sparkles className="size-3.5" aria-hidden="true" />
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
              "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              axis === t.id
                ? "bg-riso-mint font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {t.id === "all" ? (
              <>
                全部高频组 (<span className="num">8</span>)
              </>
            ) : (
              t.label
            )}
          </button>
        ))}
      </div>

      {/* 词对选择胶囊 */}
      <div className="flex flex-wrap gap-2">
        {visiblePairs.map((pair) => (
          <button
            key={pair.id}
            type="button"
            aria-pressed={activePair.id === pair.id}
            onClick={() => selectPair(pair.id)}
            className={cn(
              "min-h-[44px] rounded-control border-[1.5px] px-3 py-2 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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
          <article key={side} className="riso-card-sm min-w-0 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-base font-bold text-ink">
                {data.word}
              </h4>
              <span
                className={cn(
                  "rounded-full border border-line-strong px-2.5 py-0.5 text-2xs font-bold text-riso-ink",
                  badge,
                )}
              >
                异字：{data.diffChar}
              </span>
            </div>
            <dl className="divide-y divide-line text-xs">
              <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-2">
                <dt className="text-subtle">语义侧重</dt>
                <dd className="min-w-0 font-medium text-ink">{data.focus}</dd>
              </div>
              <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-2">
                <dt className="text-subtle">搭配对象</dt>
                <dd className="min-w-0 text-muted">{data.target}</dd>
              </div>
              <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-2">
                <dt className="text-subtle">程度轻重</dt>
                <dd className="min-w-0 text-muted">{data.degree}</dd>
              </div>
              <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-2">
                <dt className="text-subtle">感情色彩</dt>
                <dd className="min-w-0 text-muted">{data.tone}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      {/* 10 秒语境实战 */}
      <div className="riso-card-active p-4 space-y-3 text-today-ink">
        <p className="text-xs font-bold text-today-ink">
          <span className="num">10</span> 秒语境秒选（核心考点：{activePair.axisLabel}）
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
                  "riso-pill tap-control min-h-[44px] px-4 py-2 text-xs font-bold motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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
          <p
            aria-live="polite"
            className="rounded-control border border-line-strong bg-surface p-3 text-xs leading-5 text-ink"
          >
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
