"use client";

import { useState } from "react";
import {
  CheckCircle2,
  GitBranch,
  Scale,
  CircleDot,
  LayoutGrid,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type PanduanVisualLabKind =
  | "pd-logic-chain"
  | "pd-syllogism-venn"
  | "pd-yituowu-board"
  | "pd-argument-causal";

// ════════════════════════════════════════════════════════════════════════════
// 1. 假言逻辑链与逆否/摩根推演器（pd-logic-chain）
// ════════════════════════════════════════════════════════════════════════════

interface LogicCase {
  id: string;
  label: string;
  rawText: string;
  formula: string;
  contrapositive: string;
  morganNote: string;
  probes: Array<{
    id: string;
    premise: string;
    valid: boolean;
    verdict: string;
  }>;
}

const LOGIC_CASES: readonly LogicCase[] = [
  {
    id: "front-to-back",
    label: "前推后 + 逆否",
    rawText: "只要通过初审，就会进入复试；如果进入复试，就必须提交论文。",
    formula: "初审 → 复试 → 论文",
    contrapositive: "¬论文 → ¬复试 → ¬初审",
    morganNote: "连锁串联：前推后顺连，逆否整链反向且全部取非。",
    probes: [
      { id: "p1", premise: "已知：通过了初审（肯前）", valid: true, verdict: "必真：进入复试且提交论文（肯前必肯后）" },
      { id: "p2", premise: "已知：未提交论文（否后）", valid: true, verdict: "必真：未进入复试且未通过初审（否后必否前）" },
      { id: "p3", premise: "已知：提交了论文（肯后）", valid: false, verdict: "不确定！肯后推不出肯前，未必通过初审" },
      { id: "p4", premise: "已知：未通过初审（否前）", valid: false, verdict: "不确定！否前推不出否后，未必没交论文" },
    ],
  },
  {
    id: "back-to-front",
    label: "后推前 + 除非否则",
    rawText: "只有具备资质，才能承接工程；除非资金到位，否则无法开工。",
    formula: "承接 → 资质；开工 → 资金到位",
    contrapositive: "¬资质 → ¬承接；¬资金到位 → ¬开工",
    morganNote: "口诀：「只有 A 才 B」＝ B → A；「除非 A 否则 B」＝ ¬A → B（即 ¬B → A）。",
    probes: [
      { id: "p1", premise: "已知：承接了工程", valid: true, verdict: "必真：一定具备资质（后推前肯前）" },
      { id: "p2", premise: "已知：资金未到位", valid: true, verdict: "必真：一定无法开工（¬A → B）" },
      { id: "p3", premise: "已知：具备资质", valid: false, verdict: "不确定！「具备资质」是必要条件而非充分条件" },
      { id: "p4", premise: "已知：资金到位了", valid: false, verdict: "不确定！资金到位只是开工的必要条件，未必已开工" },
    ],
  },
  {
    id: "morgan",
    label: "且/或 + 德·摩根",
    rawText: "如果甲和乙都去，那么丙或丁去；实际丙和丁都没去。",
    formula: "(甲 ∧ 乙) → (丙 ∨ 丁)",
    contrapositive: "(¬丙 ∧ ¬丁) → (¬甲 ∨ ¬乙)",
    morganNote: "德·摩根：¬(甲∧乙) ＝ ¬甲∨¬乙；¬(丙∨丁) ＝ ¬丙∧¬丁；否一推肯：¬甲∨¬乙 等价于 甲→¬乙。",
    probes: [
      { id: "p1", premise: "已知：丙和丁都没去", valid: true, verdict: "必真：¬甲 ∨ ¬乙（甲乙至少有一人不去）" },
      { id: "p2", premise: "已知：丙丁都没去，且甲去了", valid: true, verdict: "必真：乙一定不去（或关系否一推肯）" },
      { id: "p3", premise: "已知：丙丁都没去 ⇒ 甲乙都不去", valid: false, verdict: "错误！并非「都去」只推出「至少一人不去」，不能推出两人都不去" },
    ],
  },
];

function LogicChainLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [probeIdx, setProbeIdx] = useState(0);
  const active = LOGIC_CASES[caseIdx] ?? LOGIC_CASES[0];
  const probe = active.probes[probeIdx] ?? active.probes[0];

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="border-b-2 border-line pb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          <GitBranch className="size-3.5" aria-hidden />
          交互教具 · 假言逻辑链与逆否/摩根推演器
        </span>
        <h3 className="mt-2 font-display text-lg font-bold text-ink">
          肯前肯后 · 否后否前 · 严防肯后/否前逆推
        </h3>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="假言模型">
        {LOGIC_CASES.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={idx === caseIdx}
            onClick={() => {
              setCaseIdx(idx);
              setProbeIdx(0);
            }}
            className={cn(
              "riso-pill tap-control px-3 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              idx === caseIdx
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="riso-card-sm bg-surface-2 p-4 space-y-2.5 text-xs">
        <p className="text-sm font-medium text-ink">{active.rawText}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-control border-[1.5px] border-line-strong bg-surface p-2.5">
            <p className="text-2xs text-subtle">标准翻译链</p>
            <p className="mt-1 font-mono text-sm font-bold text-accent">
              {active.formula}
            </p>
          </div>
          <div className="rounded-control border-[1.5px] border-line-strong bg-surface p-2.5">
            <p className="text-2xs text-subtle">等价逆否链</p>
            <p className="mt-1 font-mono text-sm font-bold text-mark">
              {active.contrapositive}
            </p>
          </div>
        </div>
        <p className="text-2xs text-muted">{active.morganNote}</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold text-ink">点击已知条件，即时检验是否必然推出：</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {active.probes.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setProbeIdx(idx)}
              className={cn(
                "rounded-control border-[1.5px] px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                idx === probeIdx
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                  : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
              )}
            >
              {p.premise}
            </button>
          ))}
        </div>
        <div
          className={cn(
            "flex items-start gap-2 rounded-card border-2 border-line-strong p-3.5 text-xs",
            probe.valid ? "bg-riso-mint/30 text-ink" : "bg-riso-coral/25 text-ink",
          )}
        >
          {probe.valid ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden />
          )}
          <div>
            <p className="font-bold">
              {probe.valid ? "有效推理（必然为真）" : "无效推理（考场高频陷阱）"}
            </p>
            <p className="mt-0.5 text-muted">{probe.verdict}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2. 论证因果图谱与加强削弱力度天平（pd-argument-causal）
// ════════════════════════════════════════════════════════════════════════════

interface ArgOption {
  id: string;
  type: string;
  rank: number;
  strength: number;
  text: string;
  why: string;
}

const STRENGTHEN_OPTIONS: readonly ArgOption[] = [
  {
    id: "s-bridge",
    type: "搭桥（第一梯队 · 最强）",
    rank: 1,
    strength: 98,
    text: "深睡眠时长的增加直接促进大脑清除代谢废物，从而提升次日记忆力。",
    why: "同时具备「建立必然联系 + 解释因果机理」，论证加强稳居天花板。",
  },
  {
    id: "s-no-cause",
    type: "排他因 / 无因无果（第二梯队）",
    rank: 2,
    strength: 82,
    text: "两组受试者饮食、年龄与用脑强度均相同；且被剥夺深睡眠的对照组记忆力未见提升。",
    why: "排除其他干扰因素并补齐无因无果对照，力度显著强于单纯举正面例证。",
  },
  {
    id: "s-example",
    type: "补充正面例证（第三梯队 · 较弱）",
    rank: 3,
    strength: 52,
    text: "某高校实验室几名同学早睡后期末考试成绩有所提高。",
    why: "个案举例力度最弱，仅在没有搭桥/解释因果/排他因时作为兜底项。",
  },
];

const WEAKEN_OPTIONS: readonly ArgOption[] = [
  {
    id: "w-reverse",
    type: "因果倒置 / 拆桥（第一梯队 · 最强）",
    rank: 1,
    strength: 98,
    text: "并非深睡眠提升了记忆力，而是记忆力强、情绪稳定的受试者本身更容易进入深睡眠。",
    why: "把 A→B 直接翻转为 B→A（因果倒置），一击摧毁原论证核心逻辑链！",
  },
  {
    id: "w-other",
    type: "另有他因 / 起点不同（第二梯队）",
    rank: 2,
    strength: 80,
    text: "实验组受试者长期坚持有氧运动，而有氧运动才是提升记忆力的真正主因。",
    why: "引入他因分摊/替代原原因，力度强于单纯举个案反例或否定论据。",
  },
  {
    id: "w-data",
    type: "否定论据 / 个别反例（第三梯队 · 较弱）",
    rank: 3,
    strength: 48,
    text: "该实验仅追踪了两个月，部分参与者中途更换了枕头。",
    why: "未直接击中核心因果链，仅在缺乏因果倒置/拆桥/另有他因时次选。",
  },
];

function ArgumentCausalLab() {
  const [mode, setMode] = useState<"strengthen" | "weaken">("weaken");
  const [selectedId, setSelectedId] = useState<string>(WEAKEN_OPTIONS[0].id);

  const list = mode === "strengthen" ? STRENGTHEN_OPTIONS : WEAKEN_OPTIONS;
  const active = list.find((item) => item.id === selectedId) ?? list[0];

  const switchMode = (next: "strengthen" | "weaken") => {
    setMode(next);
    setSelectedId(
      next === "strengthen" ? STRENGTHEN_OPTIONS[0].id : WEAKEN_OPTIONS[0].id,
    );
  };

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-coral px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Scale className="size-3.5" aria-hidden />
            交互教具 · 论证因果力度阶梯天平
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            论点模型：深睡眠增加（A） → 记忆力提升（B）
          </h3>
        </div>
        <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => switchMode("weaken")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              mode === "weaken"
                ? "bg-riso-coral text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            削弱力度梯队
          </button>
          <button
            type="button"
            onClick={() => switchMode("strengthen")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              mode === "strengthen"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            加强力度梯队
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {list.map((opt) => {
          const picked = opt.id === active.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedId(opt.id)}
              className={cn(
                "w-full rounded-card border-2 p-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                picked
                  ? "border-line-strong bg-riso-butter/35 shadow-card-sm"
                  : "border-line bg-surface hover:border-line-strong",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink">{opt.type}</span>
                <span className="font-mono text-2xs font-bold num text-accent">
                  力度指数 {opt.strength}/100
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-line-strong bg-surface-2">
                <div
                  className={cn(
                    "h-full transition-[width] duration-200 motion-reduce:transition-none",
                    mode === "weaken" ? "bg-riso-coral" : "bg-riso-mint",
                  )}
                  style={{ width: `${opt.strength}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-ink">{opt.text}</p>
            </button>
          );
        })}
      </div>

      <div className="riso-card-sm bg-surface-2 p-3.5 text-xs leading-6 text-ink">
        <strong className="mr-1.5 text-accent">择优裁决：</strong>
        {active.why}
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 3. 三段论「圈点画图」交互文氏图板（pd-syllogism-venn）
// ════════════════════════════════════════════════════════════════════════════

function SyllogismVennLab() {
  const [dotExpanded, setDotExpanded] = useState(false);
  const [ringEmpty, setRingEmpty] = useState(false);

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="border-b-2 border-line pb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          <CircleDot className="size-3.5" aria-hidden />
          交互教具 · 三段论「圈点画图」交互文氏图板
        </span>
        <h3 className="mt-2 font-display text-lg font-bold text-ink">
          前提：① 所有 A 是 B；② 所有 B 非 C；③ 有的 D 是 A
        </h3>
        <p className="mt-0.5 text-xs text-muted">
          点击下方「点可放大 / 圆环可空」开关，直观验证为什么「有的 D 非 C」必真，而「有的 D 非 B」和「有的 B 非 A」都不确定！
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={dotExpanded}
          onClick={() => setDotExpanded((v) => !v)}
          className={cn(
            "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            dotExpanded
              ? "bg-riso-butter text-riso-ink"
              : "bg-surface text-ink hover:bg-surface-2",
          )}
        >
          {dotExpanded ? "✓ 已放大「有的 D」（D 覆盖至 C）" : "尝试「点可放大」（把 D 扩到 B/C 外）"}
        </button>
        <button
          type="button"
          aria-pressed={ringEmpty}
          onClick={() => setRingEmpty((v) => !v)}
          className={cn(
            "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            ringEmpty
              ? "bg-riso-coral text-riso-ink"
              : "bg-surface text-ink hover:bg-surface-2",
          )}
        >
          {ringEmpty ? "✓ 已演示「圆环可空」（A = B 重合）" : "尝试「圆环可空」（让 A 撑满等于 B）"}
        </button>
      </div>

      <div className="riso-card-sm bg-surface-2 p-4">
        <svg
          viewBox="0 0 460 190"
          className="mx-auto w-full max-w-[460px]"
          role="img"
          aria-label="三段论圈点画图交互示意图"
        >
          {/* B 圈 */}
          <circle
            cx="155"
            cy="95"
            r="72"
            fill="var(--riso-mint)"
            fillOpacity="0.24"
            stroke="var(--line-strong)"
            strokeWidth="2"
          />
          <text x="155" y="38" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
            B（所有 A 都在 B 内）
          </text>

          {/* A 圈（圆环可空时撑满接近 B） */}
          <circle
            cx="155"
            cy="102"
            r={ringEmpty ? 66 : 40}
            fill="var(--riso-butter)"
            fillOpacity="0.55"
            stroke="var(--line-strong)"
            strokeWidth="2"
            strokeDasharray={ringEmpty ? "5 3" : undefined}
          />
          <text x="155" y="106" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--riso-ink)">
            {ringEmpty ? "A = B（圆环为空）" : "A"}
          </text>

          {/* C 圈（与 B 完全分离） */}
          <circle
            cx="365"
            cy="95"
            r="56"
            fill="var(--riso-coral)"
            fillOpacity="0.3"
            stroke="var(--line-strong)"
            strokeWidth="2"
          />
          <text x="365" y="99" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
            C（与 B 互斥）
          </text>

          {/* 有的 D 是 A（红点，放大时向外扩展覆盖 C） */}
          {dotExpanded ? (
            <ellipse
              cx="260"
              cy="128"
              rx="135"
              ry="34"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
          ) : null}
          <circle cx="138" cy="124" r="6" fill="var(--accent)" />
          <text x="138" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
            D 点{dotExpanded ? "（可向外放大）" : ""}
          </text>
        </svg>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 text-xs">
        <div className="rounded-control border-[1.5px] border-line-strong bg-riso-mint/30 p-3">
          <p className="font-bold text-ink">✓ 有的 D 非 C（必真）</p>
          <p className="mt-1 text-2xs text-muted">
            落进 A 内的那个 D 点一定在 B 内，而 B 与 C 完全隔离，无论怎么放大该点永不在 C 内。
          </p>
        </div>
        <div className="rounded-control border-[1.5px] border-line-strong bg-riso-coral/20 p-3">
          <p className="font-bold text-ink">✗ 有的 B 非 A（不确定）</p>
          <p className="mt-1 text-2xs text-muted">
            点击「圆环可空」可见：A 可以等于 B，此时不存在在 B 内却不在 A 内的元素。
          </p>
        </div>
        <div className="rounded-control border-[1.5px] border-line-strong bg-riso-coral/20 p-3">
          <p className="font-bold text-ink">✗ 所有 D 都是 B（不确定）</p>
          <p className="mt-1 text-2xs text-muted">
            点击「点可放大」可见：D 除落进 A 的点外，其余部分完全可能伸到 B 甚至 C 里。
          </p>
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 4. 一拖五队列约束排座沙盘（pd-yituowu-board）
// ════════════════════════════════════════════════════════════════════════════

const PEOPLE = ["甲", "乙", "丙", "丁", "戊"] as const;

function YituowuBoardLab() {
  const [slots, setSlots] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
    null,
  ]);
  const [activePerson, setActivePerson] = useState<string>("丁");

  const placeAt = (idx: number) => {
    setSlots((prev) => {
      const next = prev.map((p) => (p === activePerson ? null : p));
      next[idx] = prev[idx] === activePerson ? null : activePerson;
      return next;
    });
  };

  const posOf = (name: string) => slots.indexOf(name);
  const pJia = posOf("甲");
  const pYi = posOf("乙");
  const pBing = posOf("丙");
  const pDing = posOf("丁");
  const pWu = posOf("戊");

  // 约束检验（唯一解：[丁, 甲, 乙, 戊, 丙]）：
  // 1. 丁在戊左侧且中间恰好隔 2 人（大跨度块：丁 _ _ 戊 ⇒ 下标差 3）
  const rule1Done = pDing >= 0 && pWu >= 0;
  const rule1Ok = rule1Done && pWu - pDing === 3;
  // 2. 甲紧挨乙且甲在乙左
  const rule2Done = pJia >= 0 && pYi >= 0;
  const rule2Ok = rule2Done && pYi - pJia === 1;
  // 3. 丙不在 1 号位
  const rule3Done = pBing >= 0;
  const rule3Ok = rule3Done && pBing !== 0;

  const allPlaced = slots.every((s) => s !== null);
  const allSolved = allPlaced && rule1Ok && rule2Ok && rule3Ok;

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <LayoutGrid className="size-3.5" aria-hidden />
            交互教具 · 一拖五队列大跨度约束沙盘
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            体会「先放最大跨度块（丁 _ _ 戊）」如何瞬间锁死唯一排座
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSlots(["丁", "甲", "乙", "戊", "丙"])}
            className="riso-pill tap-control bg-riso-mint px-3 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter"
          >
            一键填出唯一解
          </button>
          <button
            type="button"
            onClick={() => setSlots([null, null, null, null, null])}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            清空沙盘
          </button>
        </div>
      </div>

      {/* 选人条 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-subtle">1. 选择人物：</span>
        {PEOPLE.map((person) => {
          const placedIdx = posOf(person);
          const selected = activePerson === person;
          return (
            <button
              key={person}
              type="button"
              onClick={() => setActivePerson(person)}
              className={cn(
                "riso-pill tap-control px-3 py-1 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selected
                  ? "bg-riso-butter text-riso-ink"
                  : placedIdx >= 0
                    ? "bg-riso-mint/60 text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {person}
              {placedIdx >= 0 ? ` (#${placedIdx + 1})` : ""}
            </button>
          );
        })}
      </div>

      {/* 5 格槽位 */}
      <div className="grid grid-cols-5 gap-2">
        {slots.map((occupant, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => placeAt(idx)}
            className={cn(
              "riso-card-sm flex flex-col items-center justify-center gap-1 py-4 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              occupant
                ? "bg-riso-butter/40 text-ink"
                : "bg-surface text-muted hover:bg-surface-2",
            )}
          >
            <span className="font-mono text-2xs font-bold num text-subtle">
              {idx + 1} 号位
            </span>
            <span className="font-display text-lg font-bold text-ink">
              {occupant ?? "空"}
            </span>
          </button>
        ))}
      </div>

      {/* 实时约束校验条 */}
      <div className="grid gap-2 sm:grid-cols-3 text-xs">
        {[
          {
            label: "条件①（大跨度）",
            desc: "丁在戊左且中间隔 2 人（丁 _ _ 戊）",
            done: rule1Done,
            ok: rule1Ok,
          },
          {
            label: "条件②（捆绑块）",
            desc: "甲紧挨乙且甲在乙左（甲乙）",
            done: rule2Done,
            ok: rule2Ok,
          },
          {
            label: "条件③（否定排位）",
            desc: "丙不在 1 号位",
            done: rule3Done,
            ok: rule3Ok,
          },
        ].map((r) => (
          <div
            key={r.label}
            className={cn(
              "rounded-control border-[1.5px] p-3",
              !r.done
                ? "border-line bg-surface-2 text-muted"
                : r.ok
                  ? "border-line-strong bg-riso-mint/35 text-ink"
                  : "border-line-strong bg-riso-coral/30 text-ink",
            )}
          >
            <p className="font-bold">
              {r.done ? (r.ok ? "✓ " : "✗ ") : "○ "}
              {r.label}
            </p>
            <p className="mt-0.5 text-2xs">{r.desc}</p>
          </div>
        ))}
      </div>

      {allSolved ? (
        <div className="riso-card-active p-3.5 text-xs leading-6 text-today-ink">
          <strong>✓ 唯一解锁定：1丁 · 2甲 · 3乙 · 4戊 · 5丙！</strong>
          大跨度块（丁 _ _ 戊）在 5 格中仅剩 (1,4) 与 (2,5) 两种落位；若选 (2,5)，捆绑块（甲乙）只能塞进 3、4 号，逼得丙落入 1 号位违背条件③，因此 (1,4) 为唯一可行骨架。
        </div>
      ) : (
        <div className="rounded-control border border-line bg-surface-2 px-3.5 py-2.5 text-2xs text-muted">
          提示：先放最大跨度块（丁 _ _ 戊）仅 (1,4) 或 (2,5) 两种落位，再塞进相邻块（甲乙）并用「丙不在 1 号」淘汰冲突分支。
        </div>
      )}
    </section>
  );
}

export function PanduanVisualLab({ labKind }: { labKind: PanduanVisualLabKind }) {
  switch (labKind) {
    case "pd-logic-chain":
      return <LogicChainLab />;
    case "pd-argument-causal":
      return <ArgumentCausalLab />;
    case "pd-syllogism-venn":
      return <SyllogismVennLab />;
    case "pd-yituowu-board":
      return <YituowuBoardLab />;
  }
}
