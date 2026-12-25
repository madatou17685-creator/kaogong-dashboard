"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  ScanSearch,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";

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

export function YanyuPassageXrayLab() {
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
              ? "border-line-strong bg-riso-mint text-riso-ink"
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
