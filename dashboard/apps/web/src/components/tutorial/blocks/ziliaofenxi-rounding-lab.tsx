"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import { AlertTriangle, CheckCircle2, Gauge } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 2.3.3 截位直除「ABCD 四选项落点红绿灯」实验室（Rough.js + GSAP）
// 严禁复用同课盲测池原题数字（84625/2318、43850/19360 等 13 题）
// ============================================================================

interface RoundingPreset {
  id: string;
  label: string;
  a: number;
  b: number;
  defaultGap: 2 | 3 | 5 | 10;
  decimals: number;
  asPercent?: boolean;
  story: string;
}

const ROUNDING_PRESETS: readonly RoundingPreset[] = [
  {
    id: "near-flip",
    label: "76380 ÷ 2456（近选项截 2 位翻车！）",
    a: 76380,
    b: 2456,
    defaultGap: 3,
    decimals: 1,
    story: "试试「上下四舍五入 + 截 2 位」（76000÷2500 = 30.4），亲眼看结果怎么掉进错项 A！再切换「截 3 位」立刻弹回正解 B。",
  },
  {
    id: "cross-carry",
    label: "64328 ÷ 2149（跨进位陷阱 29.9 vs 30.8）",
    a: 64328,
    b: 2149,
    defaultGap: 3,
    decimals: 1,
    story: "29.9 与 30.8 首位虽不同，但相对间距仅 3%；截 2 位按 21 除会算出 30.6 直接偏成 C，留 3 位按 215 除稳锁 B！",
  },
  {
    id: "five-digit-pct",
    label: "52748 ÷ 56184（五位占比直除）",
    a: 52748,
    b: 56184,
    defaultGap: 2,
    decimals: 1,
    asPercent: true,
    story: "对比「同向进位（=等比放缩抵消）」与「上进下舍（误差放大）」，看分子分母方向如何决定稳过还是爆红。",
  },
  {
    id: "wide-gap",
    label: "18362 ÷ 41739（宽间距 10% 截 2 位秒杀）",
    a: 18362,
    b: 41739,
    defaultGap: 10,
    decimals: 1,
    asPercent: true,
    story: "当选项间距拉宽到 10%（比如 40% vs 44% vs 48%）时，即使截 2 位也能稳稳落在绿灯走廊，不必多花时间算 3 位！",
  },
  {
    id: "reverse-fix",
    label: "482 ÷ 194（只改分母凑 200 + 反向拉回）",
    a: 482,
    b: 194,
    defaultGap: 3,
    decimals: 2,
    story: "选「只截分母」把 194 凑成 200（分母 +3.1%），商偏小 3.1% 落到 2.41；再按底部「反向拉回」公式立刻补回 2.485！",
  },
];

const GAP_OPTIONS = [2, 3, 5, 10] as const;

type RoundingMode = "denom-only" | "nearest" | "same-up" | "opposite";

const MODE_OPTIONS: readonly { id: RoundingMode; label: string; sub: string }[] = [
  { id: "denom-only", label: "只截分母（考场推荐）", sub: "分子不动，省一半误差" },
  { id: "nearest", label: "上下四舍五入", sub: "易撞「上舍下进」" },
  { id: "same-up", label: "同向进位（抵消）", sub: "原理同 2.3.2 等比放缩" },
  { id: "opposite", label: "上进下舍（放大）", sub: "红灯雷区演示" },
];

const SVG_W = 640;
const SVG_H = 242;
const AXIS_LEFT = 62;
const AXIS_RIGHT = 578;
const AXIS_MID = (AXIS_LEFT + AXIS_RIGHT) / 2;
const AXIS_HALF_SPAN = (AXIS_RIGHT - AXIS_LEFT) / 2;
const AXIS_Y = 122;

function roundSig(val: number, sig: 2 | 3, dir: "nearest" | "up" | "down"): number {
  if (val === 0) return 0;
  const mag = Math.floor(Math.log10(Math.abs(val)));
  const factor = 10 ** (sig - 1 - mag);
  const scaled = val * factor;
  const rounded =
    dir === "up"
      ? Math.ceil(scaled)
      : dir === "down"
        ? Math.floor(scaled)
        : Math.round(scaled);
  return rounded / factor;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtSigned(v: number, digits = 2): string {
  const fixed = v.toFixed(digits);
  if (Number(fixed) === 0) return (0).toFixed(digits);
  return v > 0 ? `+${fixed}` : fixed;
}

function fmtAnswerValue(raw: number, preset: RoundingPreset): string {
  const scaled = preset.asPercent ? raw * 100 : raw;
  return `${scaled.toFixed(preset.decimals)}${preset.asPercent ? "%" : ""}`;
}

function badgeForGap(absErrPct: number, gapPct: number) {
  // 两相邻选项中点位于 ±0.5 * gapPct：≤0.35*gap 稳选正解，0.35~0.50 临近中点易抖，>0.50 直接更靠近错项！
  if (absErrPct <= gapPct * 0.35) {
    return {
      tone: "positive" as const,
      text: "绿灯 · 稳选正解 B",
      cls: "border-positive/40 bg-positive-soft text-positive",
      varColor: "var(--positive)",
    };
  }
  if (absErrPct < gapPct * 0.5) {
    return {
      tone: "warning" as const,
      text: "黄灯 · 贴近中点很悬",
      cls: "border-warning/40 bg-warning-soft text-warning",
      varColor: "var(--warning)",
    };
  }
  return {
    tone: "negative" as const,
    text: "红灯 · 越过中点会选错！",
    cls: "border-negative/40 bg-negative-soft text-negative",
    varColor: "var(--negative)",
  };
}

function calcAnchor(
  rawX: number,
  overflow: "left" | "right" | null,
): { textX: number; anchor: "start" | "middle" | "end" } {
  if (overflow === "right") return { textX: AXIS_RIGHT - 8, anchor: "end" };
  if (overflow === "left") return { textX: AXIS_LEFT + 8, anchor: "start" };
  if (rawX > 465) return { textX: rawX - 8, anchor: "end" };
  if (rawX < 175) return { textX: rawX + 8, anchor: "start" };
  return { textX: clamp(rawX, 96, 544), anchor: "middle" };
}

export function ZiliaofenxiRoundingLab() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [sig, setSig] = useState<2 | 3>(2);
  const [mode, setMode] = useState<RoundingMode>("nearest");
  const [gapPct, setGapPct] = useState<(typeof GAP_OPTIONS)[number]>(
    ROUNDING_PRESETS[0].defaultGap,
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGGElement | null>(null);
  const pin3Ref = useRef<SVGGElement | null>(null);
  const pin2Ref = useRef<SVGGElement | null>(null);
  const bar3Ref = useRef<SVGRectElement | null>(null);
  const bar2Ref = useRef<SVGRectElement | null>(null);

  const preset = ROUNDING_PRESETS[presetIdx] ?? ROUNDING_PRESETS[0];

  const handleSelectPreset = (idx: number) => {
    const next = ROUNDING_PRESETS[idx] ?? ROUNDING_PRESETS[0];
    setPresetIdx(idx);
    setGapPct(next.defaultGap);
    if (next.id === "reverse-fix") {
      setMode("denom-only");
      setSig(2);
    } else if (next.id === "near-flip") {
      setMode("nearest");
      setSig(2);
    }
  };

  const metrics = useMemo(() => {
    const exact = preset.a / preset.b;
    const calcPair = (s: 2 | 3) => {
      if (mode === "denom-only") {
        return { aR: preset.a, bR: roundSig(preset.b, s, "nearest") };
      }
      const aDir = mode === "nearest" ? "nearest" : "up";
      const bDir =
        mode === "nearest" ? "nearest" : mode === "same-up" ? "up" : "down";
      return {
        aR: roundSig(preset.a, s, aDir),
        bR: roundSig(preset.b, s, bDir),
      };
    };

    const { aR: aR2, bR: bR2 } = calcPair(2);
    const est2 = aR2 / bR2;
    const signedErr2Pct = ((est2 - exact) / exact) * 100;
    const absErr2Pct = Math.abs(signedErr2Pct);

    const { aR: aR3, bR: bR3 } = calcPair(3);
    const est3 = aR3 / bR3;
    const signedErr3Pct = ((est3 - exact) / exact) * 100;
    const absErr3Pct = Math.abs(signedErr3Pct);

    const aR = sig === 2 ? aR2 : aR3;
    const bR = sig === 2 ? bR2 : bR3;
    const est = sig === 2 ? est2 : est3;
    const signedErrPct = sig === 2 ? signedErr2Pct : signedErr3Pct;
    const relErrPct = Math.abs(signedErrPct);

    const dAPct = ((aR - preset.a) / preset.a) * 100;
    const dBPct = ((bR - preset.b) / preset.b) * 100;
    const firstOrderNetPct = dAPct - dBPct;

    // 模拟真实 ABCD 四个等相对间距选项（B 为精确正解）
    const optA = exact * (1 - gapPct / 100);
    const optB = exact;
    const optC = exact * (1 + gapPct / 100);
    const optD = exact * (1 + (2 * gapPct) / 100);

    const simulatedOptions = [
      { key: "A" as const, val: optA, errPosPct: -gapPct, isAnswer: false },
      { key: "B" as const, val: optB, errPosPct: 0, isAnswer: true },
      { key: "C" as const, val: optC, errPosPct: gapPct, isAnswer: false },
      { key: "D" as const, val: optD, errPosPct: 2 * gapPct, isAnswer: false },
    ];

    const nearestOptionFor = (val: number) => {
      let best = simulatedOptions[1];
      let bestDist = Infinity;
      for (const opt of simulatedOptions) {
        const dist = Math.abs(val - opt.val);
        if (dist < bestDist) {
          bestDist = dist;
          best = opt;
        }
      }
      return best;
    };

    const picked2 = nearestOptionFor(est2);
    const picked3 = nearestOptionFor(est3);
    const pickedActive = sig === 2 ? picked2 : picked3;

    // 反向修正演示（尤其适合只截分母时）：est * (1 + dBPct/100)
    const reverseFixed = est * (1 + dBPct / 100);
    const reverseFixedErrPct = ((reverseFixed - exact) / exact) * 100;

    // 视域至少覆盖 ±1.25 * gapPct（使 A 与 C 选项桩永远可见！）
    const domainPct = Math.max(
      4,
      Math.min(14, Math.ceil(Math.max(gapPct * 1.25, Math.min(Math.max(absErr2Pct, absErr3Pct), 12) * 1.15))),
    );

    const xOf = (pct: number) =>
      AXIS_MID + (clamp(pct, -domainPct, domainPct) / domainPct) * AXIS_HALF_SPAN;

    const ov2: "left" | "right" | null =
      signedErr2Pct > domainPct
        ? "right"
        : signedErr2Pct < -domainPct
          ? "left"
          : null;
    const ov3: "left" | "right" | null =
      signedErr3Pct > domainPct
        ? "right"
        : signedErr3Pct < -domainPct
          ? "left"
          : null;

    return {
      exact,
      aR,
      bR,
      est,
      est2,
      est3,
      signedErr2Pct,
      absErr2Pct,
      signedErr3Pct,
      absErr3Pct,
      signedErrPct,
      relErrPct,
      dAPct,
      dBPct,
      firstOrderNetPct,
      simulatedOptions,
      picked2,
      picked3,
      pickedActive,
      reverseFixed,
      reverseFixedErrPct,
      domainPct,
      x2: xOf(signedErr2Pct),
      x3: xOf(signedErr3Pct),
      xOptA: xOf(-gapPct),
      xOptC: xOf(gapPct),
      ov2,
      ov3,
      safeHalf: gapPct * 0.35,
      midpointHalf: gapPct * 0.5,
    };
  }, [preset, sig, mode, gapPct]);

  const ticks = useMemo(
    () => [-gapPct, -metrics.midpointHalf, 0, metrics.midpointHalf, gapPct],
    [gapPct, metrics.midpointHalf],
  );

  // Rough.js 纸感双轨误差标尺（含 A/B/C 选项桩与中点选错红线）
  useEffect(() => {
    const g = roughRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    const safePxHalf = Math.min(
      AXIS_HALF_SPAN,
      (metrics.safeHalf / metrics.domainPct) * AXIS_HALF_SPAN,
    );
    const midPxHalf = Math.min(
      AXIS_HALF_SPAN,
      (metrics.midpointHalf / metrics.domainPct) * AXIS_HALF_SPAN,
    );

    // 黄灯临界带（0.35*gap ~ 0.5*gap）
    if (midPxHalf > safePxHalf + 1) {
      const bandW = midPxHalf - safePxHalf;
      g.appendChild(
        rc.rectangle(AXIS_MID - midPxHalf, AXIS_Y - 17, bandW, 34, {
          seed: 31,
          roughness: 0.7,
          stroke: "var(--warning)",
          strokeWidth: 1,
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.05,
        }),
      );
      g.appendChild(
        rc.rectangle(AXIS_MID + safePxHalf, AXIS_Y - 17, bandW, 34, {
          seed: 32,
          roughness: 0.7,
          stroke: "var(--warning)",
          strokeWidth: 1,
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.05,
        }),
      );
    }

    // 绿灯安全走廊（稳选正解 B）
    g.appendChild(
      rc.rectangle(AXIS_MID - safePxHalf, AXIS_Y - 19, safePxHalf * 2, 38, {
        seed: 21,
        roughness: 0.75,
        stroke: "var(--positive)",
        strokeWidth: 1.5,
        fill: "var(--riso-mint)",
        fillStyle: "hachure",
        hachureGap: 6,
        fillWeight: 1.15,
      }),
    );

    // 主水平数轴
    g.appendChild(
      rc.line(AXIS_LEFT, AXIS_Y, AXIS_RIGHT, AXIS_Y, {
        seed: 11,
        roughness: 0.8,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );

    // 正解 B (0%) 主垂线
    g.appendChild(
      rc.line(AXIS_MID, 26, AXIS_MID, 218, {
        seed: 12,
        roughness: 0.55,
        stroke: "var(--positive)",
        strokeWidth: 2,
      }),
    );

    // 左右中点「选错红线」（±0.5 * gapPct，跨过即更靠近 A 或 C！）
    for (const sign of [-1, 1] as const) {
      const bx = AXIS_MID + sign * midPxHalf;
      g.appendChild(
        rc.line(bx, AXIS_Y - 30, bx, AXIS_Y + 30, {
          seed: sign === -1 ? 41 : 42,
          roughness: 0.5,
          stroke: "var(--negative)",
          strokeWidth: 1.6,
          strokeLineDash: [4, 3],
        }),
      );
    }

    // 错项 A (-gap%) 与错项 C (+gap%) 位置垂线
    for (const [idx, ox] of [
      [1, metrics.xOptA],
      [2, metrics.xOptC],
    ] as const) {
      g.appendChild(
        rc.line(ox, 26, ox, 218, {
          seed: 60 + idx,
          roughness: 0.45,
          stroke: "var(--negative)",
          strokeWidth: 1.1,
          strokeLineDash: [2, 4],
        }),
      );
    }
  }, [metrics.domainPct, metrics.safeHalf, metrics.midpointHalf, metrics.xOptA, metrics.xOptC]);

  // GSAP 驱动双轨指针与误差跨度条位移（减动效直达无补间）
  useEffect(() => {
    const stage = stageRef.current;
    const pin3 = pin3Ref.current;
    const pin2 = pin2Ref.current;
    const bar3 = bar3Ref.current;
    const bar2 = bar2Ref.current;
    if (!stage || !pin3 || !pin2 || !bar3 || !bar2) return;

    const dx3 = metrics.x3 - AXIS_MID;
    const dx2 = metrics.x2 - AXIS_MID;
    const bar3X = Math.min(AXIS_MID, metrics.x3);
    const bar3W = Math.max(0, Math.abs(dx3));
    const bar2X = Math.min(AXIS_MID, metrics.x2);
    const bar2W = Math.max(0, Math.abs(dx2));

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set(pin3, { x: dx3 });
        gsap.set(pin2, { x: dx2 });
        gsap.set(bar3, { attr: { x: bar3X, width: bar3W } });
        gsap.set(bar2, { attr: { x: bar2X, width: bar2W } });
      } else {
        gsap.to(pin3, { x: dx3, duration: 0.35, ease: "power2.out" });
        gsap.to(pin2, { x: dx2, duration: 0.35, ease: "power2.out" });
        gsap.to(bar3, {
          attr: { x: bar3X, width: bar3W },
          duration: 0.35,
          ease: "power2.out",
        });
        gsap.to(bar2, {
          attr: { x: bar2X, width: bar2W },
          duration: 0.35,
          ease: "power2.out",
        });
      }
    }, stage);

    return () => {
      ctx.revert();
    };
  }, [metrics.x2, metrics.x3]);

  const badge2 = badgeForGap(metrics.absErr2Pct, gapPct);
  const badge3 = badgeForGap(metrics.absErr3Pct, gapPct);
  const activeBadge = sig === 2 ? badge2 : badge3;

  const label3Pos = calcAnchor(metrics.x3, metrics.ov3);
  const label2Pos = calcAnchor(metrics.x2, metrics.ov2);

  const label3Text =
    metrics.ov3 === "right"
      ? `截3位 > +${metrics.domainPct}%（${fmtSigned(metrics.signedErr3Pct, 1)}%）→`
      : metrics.ov3 === "left"
        ? `← 截3位 < −${metrics.domainPct}%（${fmtSigned(metrics.signedErr3Pct, 1)}%）`
        : `截3位 ${fmtAnswerValue(metrics.est3, preset)}（${fmtSigned(metrics.signedErr3Pct, 2)}%）`;

  const label2Text =
    metrics.ov2 === "right"
      ? `截2位 > +${metrics.domainPct}%（${fmtSigned(metrics.signedErr2Pct, 1)}%）→`
      : metrics.ov2 === "left"
        ? `← 截2位 < −${metrics.domainPct}%（${fmtSigned(metrics.signedErr2Pct, 1)}%）`
        : `截2位 ${fmtAnswerValue(metrics.est2, preset)}（${fmtSigned(metrics.signedErr2Pct, 2)}%）`;

  const maxBarDelta = Math.max(
    4,
    Math.abs(metrics.dAPct),
    Math.abs(metrics.dBPct),
    Math.abs(metrics.firstOrderNetPct),
  );
  const barHalfPct = (v: number) => Math.min(50, (Math.abs(v) / maxBarDelta) * 50);
  const sameDirection =
    metrics.dAPct !== 0 &&
    metrics.dBPct !== 0 &&
    Math.sign(metrics.dAPct) === Math.sign(metrics.dBPct);
  const oppositeDirection =
    metrics.dAPct !== 0 &&
    metrics.dBPct !== 0 &&
    Math.sign(metrics.dAPct) !== Math.sign(metrics.dBPct);

  return (
    <section
      ref={stageRef}
      data-visual-lab="zlx-rounding-lab"
      className="riso-sheet space-y-3.5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 截位直除「ABCD 四选项落点红绿灯」实验室
          </h3>
        </div>
        <span className="font-mono text-2xs text-subtle">
          亲眼看清「截 2 位怎么掉进错选项」vs「截 3 位 / 同向抵消稳锁正解 B」
        </span>
      </div>

      {/* 预设选择 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="典型除法预设">
        {ROUNDING_PRESETS.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={presetIdx === idx}
            onClick={() => handleSelectPreset(idx)}
            className={cn(
              "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              presetIdx === idx
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            <span className="font-mono num">{p.label}</span>
          </button>
        ))}
      </div>

      <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
        <span className="font-semibold text-ink">实验引导：</span>
        {preset.story}
      </p>

      {/* 三组控制项 */}
      <div className="grid gap-2.5 lg:grid-cols-3">
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">① 当前选中的截位位数</p>
          <div className="flex gap-1.5" role="group" aria-label="截位有效数字">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={sig === n}
                onClick={() => setSig(n)}
                className={cn(
                  "min-h-[44px] flex-1 rounded-control border px-2 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  sig === n
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                截 {n} 位
              </button>
            ))}
          </div>
          <p className="text-2xs text-subtle">
            间距 {gapPct}%：{gapPct >= 10 ? "＞10% 截 2 位够用" : "≤5% 强烈建议截 3 位"}
          </p>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">② 截位与修约方式</p>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="截位方式">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mode === m.id}
                onClick={() => setMode(m.id)}
                className={cn(
                  "min-h-[44px] rounded-control border px-2 py-1 text-left text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  mode === m.id
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                <span className="block leading-tight">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">③ 模拟选项相对间距</p>
          <div className="flex gap-1.5" role="group" aria-label="模拟选项间距">
            {GAP_OPTIONS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={gapPct === g}
                onClick={() => setGapPct(g)}
                className={cn(
                  "min-h-[44px] min-w-[44px] flex-1 rounded-control border px-1.5 py-1.5 font-mono text-xs font-semibold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  gapPct === g
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {g}%
              </button>
            ))}
          </div>
          <p className="text-2xs text-subtle">
            跨过 ±{(gapPct / 2).toFixed(1)}% 中点线就会错选相邻项！
          </p>
        </div>
      </div>

      {/* 模拟真实 ABCD 四选项看板 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink">
            当前模拟考场四选项（相邻间距 <span className="font-mono num">{gapPct}%</span>）
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-2xs font-bold",
              metrics.pickedActive.isAnswer
                ? "border-positive/40 bg-positive-soft text-positive"
                : "border-negative/40 bg-negative-soft text-negative",
            )}
          >
            {metrics.pickedActive.isAnswer ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-3.5" aria-hidden="true" />
            )}
            按当前「截 {sig} 位」估算值 {fmtAnswerValue(metrics.est, preset)}，你会选{" "}
            {metrics.pickedActive.key} 项（
            {metrics.pickedActive.isAnswer ? "答对 ✓" : "选错翻车 ✗"}）
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.simulatedOptions.map((opt) => {
            const isPicked = metrics.pickedActive.key === opt.key;
            return (
              <div
                key={opt.key}
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  isPicked && opt.isAnswer
                    ? "border-positive bg-positive-soft/75"
                    : isPicked && !opt.isAnswer
                      ? "border-negative bg-negative-soft/80"
                      : opt.isAnswer
                        ? "border-positive/50 bg-surface"
                        : "border-line bg-surface",
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-bold text-ink">
                    {opt.key}. {fmtAnswerValue(opt.val, preset)}
                  </span>
                  {opt.isAnswer ? (
                    <span className="rounded bg-positive-soft px-1.5 py-0.5 text-[10px] font-semibold text-positive">
                      正解
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {isPicked
                    ? opt.isAnswer
                      ? "← 你的落点在这里 ✓"
                      : "← 你的落点掉进错项了 ✗"
                    : opt.errPosPct === 0
                      ? "精确真值位置"
                      : `距正解 ${opt.errPosPct > 0 ? "+" : ""}${opt.errPosPct}%`}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 双轨 Rough.js + GSAP 四选项落点数轴 */}
      <div className="min-w-0 space-y-2.5 overflow-hidden rounded-control border-[1.5px] border-line-strong bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
          <span className="font-semibold text-ink">
            四选项落点误差数轴（选项间距 <span className="font-mono num">{gapPct}%</span> · 中点红线{" "}
            <span className="font-mono num">±{(gapPct / 2).toFixed(1)}%</span>）
          </span>
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="inline-flex items-center gap-1 text-positive">
              <span className="inline-block size-2 rounded-full bg-positive" aria-hidden="true" />
              绿灯稳选 B（≤±<span className="font-mono num">{metrics.safeHalf.toFixed(1)}%</span>）
            </span>
            <span className="inline-flex items-center gap-1 text-warning">
              <span className="inline-block size-2 rounded-full bg-warning" aria-hidden="true" />
              黄灯贴边
            </span>
            <span className="inline-flex items-center gap-1 text-negative">
              <span className="inline-block size-2 rounded-full bg-negative" aria-hidden="true" />
              越过红线错选 A/C
            </span>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-control border border-line bg-surface-2/45">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label={`四选项落点数轴：截3位结果 ${fmtAnswerValue(metrics.est3, preset)} 误差 ${fmtSigned(metrics.signedErr3Pct)}%，选 ${metrics.picked3.key}；截2位结果 ${fmtAnswerValue(metrics.est2, preset)} 误差 ${fmtSigned(metrics.signedErr2Pct)}%，选 ${metrics.picked2.key}`}
            className="block h-auto w-full"
          >
            {/* Rough.js 静态背景层 */}
            <g ref={roughRef} />

            {/* 顶部选项坐标桩文字：A / B(正解) / C */}
            <text
              x={metrics.xOptA}
              y={18}
              textAnchor="middle"
              fill="var(--negative)"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              错项 A ({fmtAnswerValue(metrics.simulatedOptions[0].val, preset)})
            </text>
            <text
              x={AXIS_MID}
              y={18}
              textAnchor="middle"
              fill="var(--positive)"
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              正解 B ({fmtAnswerValue(metrics.exact, preset)})
            </text>
            <text
              x={metrics.xOptC}
              y={18}
              textAnchor="middle"
              fill="var(--negative)"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              错项 C ({fmtAnswerValue(metrics.simulatedOptions[2].val, preset)})
            </text>

            {/* 轨道标签 */}
            <text
              x={10}
              y={70}
              fill={sig === 3 ? "var(--ink)" : "var(--subtle)"}
              fontSize={11}
              fontWeight={sig === 3 ? 700 : 500}
            >
              上轨·3位
            </text>
            <text
              x={10}
              y={180}
              fill={sig === 2 ? "var(--ink)" : "var(--subtle)"}
              fontSize={11}
              fontWeight={sig === 2 ? 700 : 500}
            >
              下轨·2位
            </text>

            {/* 刻度文字 */}
            {ticks.map((t) => {
              const tx = AXIS_MID + (t / metrics.domainPct) * AXIS_HALF_SPAN;
              return (
                <text
                  key={t}
                  x={tx}
                  y={AXIS_Y + 38}
                  textAnchor="middle"
                  fill={t === 0 ? "var(--ink)" : Math.abs(t) === metrics.midpointHalf ? "var(--negative)" : "var(--subtle)"}
                  fontSize={10.5}
                  fontWeight={t === 0 || Math.abs(t) === metrics.midpointHalf ? 700 : 500}
                  fontFamily="var(--font-mono)"
                  stroke="var(--surface-2)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  style={{ paintOrder: "stroke" }}
                >
                  {t === 0 ? "0%" : `${t > 0 ? "+" : "−"}${Math.abs(t)}%`}
                </text>
              );
            })}

            {/* 上轨误差跨度条（截 3 位） */}
            <rect
              ref={bar3Ref}
              x={AXIS_MID}
              y={68}
              width={0}
              height={10}
              rx={3}
              fill={badge3.varColor}
              fillOpacity={sig === 3 ? 0.55 : 0.3}
            />

            {/* 下轨误差跨度条（截 2 位） */}
            <rect
              ref={bar2Ref}
              x={AXIS_MID}
              y={168}
              width={0}
              height={10}
              rx={3}
              fill={badge2.varColor}
              fillOpacity={sig === 2 ? 0.55 : 0.3}
            />

            {/* 上轨指针（截 3 位） */}
            <g ref={pin3Ref}>
              <line
                x1={AXIS_MID}
                y1={60}
                x2={AXIS_MID}
                y2={AXIS_Y}
                stroke={badge3.varColor}
                strokeWidth={sig === 3 ? 2.6 : 1.8}
                strokeDasharray={metrics.ov3 ? "4 2" : undefined}
              />
              {metrics.ov3 === "right" ? (
                <polygon
                  points={`${AXIS_MID - 6},65 ${AXIS_MID + 6},73 ${AXIS_MID - 6},81`}
                  fill={badge3.varColor}
                />
              ) : metrics.ov3 === "left" ? (
                <polygon
                  points={`${AXIS_MID + 6},65 ${AXIS_MID - 6},73 ${AXIS_MID + 6},81`}
                  fill={badge3.varColor}
                />
              ) : (
                <circle
                  cx={AXIS_MID}
                  cy={73}
                  r={sig === 3 ? 7.5 : 6}
                  fill={badge3.varColor}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* 下轨指针（截 2 位） */}
            <g ref={pin2Ref}>
              <line
                x1={AXIS_MID}
                y1={AXIS_Y}
                x2={AXIS_MID}
                y2={186}
                stroke={badge2.varColor}
                strokeWidth={sig === 2 ? 2.6 : 1.8}
                strokeDasharray={metrics.ov2 ? "4 2" : undefined}
              />
              {metrics.ov2 === "right" ? (
                <polygon
                  points={`${AXIS_MID - 6},165 ${AXIS_MID + 6},173 ${AXIS_MID - 6},181`}
                  fill={badge2.varColor}
                />
              ) : metrics.ov2 === "left" ? (
                <polygon
                  points={`${AXIS_MID + 6},165 ${AXIS_MID - 6},173 ${AXIS_MID + 6},181`}
                  fill={badge2.varColor}
                />
              ) : (
                <circle
                  cx={AXIS_MID}
                  cy={173}
                  r={sig === 2 ? 7.5 : 6}
                  fill={badge2.varColor}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* 截 3 位数值标签 */}
            <text
              x={label3Pos.textX}
              y={50}
              textAnchor={label3Pos.anchor}
              fill={badge3.varColor}
              fontSize={11.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              stroke="var(--surface-2)"
              strokeWidth={5}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke" }}
            >
              {label3Text}
            </text>

            {/* 截 2 位数值标签 */}
            <text
              x={label2Pos.textX}
              y={210}
              textAnchor={label2Pos.anchor}
              fill={badge2.varColor}
              fontSize={11.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              stroke="var(--surface-2)"
              strokeWidth={5}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke" }}
            >
              {label2Text}
            </text>
          </svg>
        </div>

        {/* 分子 / 分母修约方向抵消条（大白话直译） */}
        <div
          aria-live="polite"
          className="rounded-control border border-line bg-surface-2/60 p-2.5 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              误差来源拆解（当前截 {sig} 位 ·{" "}
              {sameDirection
                ? "同向修改 = 等比放缩抵消！"
                : oppositeDirection
                  ? "反向修改 = 误差翻倍放大！"
                  : "只改分母 = 商朝反方向偏"}
              ）
            </span>
            <span
              className={cn(
                "rounded border px-2 py-0.5 font-mono text-2xs font-bold num",
                sameDirection
                  ? "border-positive/40 bg-positive-soft text-positive"
                  : oppositeDirection
                    ? "border-negative/40 bg-negative-soft text-negative"
                    : "border-line bg-surface text-muted",
              )}
            >
              分子 {fmtSigned(metrics.dAPct)}% − 分母 ({fmtSigned(metrics.dBPct)}%) ≈ 商偏{" "}
              {fmtSigned(metrics.firstOrderNetPct)}%
            </span>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex justify-between font-mono text-2xs num">
                <span className="text-muted">分子变动（{preset.a} → {metrics.aR}）</span>
                <span className="font-semibold text-accent">{fmtSigned(metrics.dAPct)}%</span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full border border-line bg-surface">
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line-strong"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 bg-accent/80 motion-safe:transition-[left,width] motion-reduce:transition-none"
                  style={{
                    left: metrics.dAPct >= 0 ? "50%" : `${50 - barHalfPct(metrics.dAPct)}%`,
                    width: `${Math.max(metrics.dAPct === 0 ? 0 : 1.5, barHalfPct(metrics.dAPct))}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-mono text-2xs num">
                <span className="text-muted">分母变动（{preset.b} → {metrics.bR}）</span>
                <span className="font-semibold text-mark">{fmtSigned(metrics.dBPct)}%</span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full border border-line bg-surface">
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line-strong"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 bg-mark/80 motion-safe:transition-[left,width] motion-reduce:transition-none"
                  style={{
                    left: metrics.dBPct >= 0 ? "50%" : `${50 - barHalfPct(metrics.dBPct)}%`,
                    width: `${Math.max(metrics.dBPct === 0 ? 0 : 1.5, barHalfPct(metrics.dBPct))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 底部 3 张结果与反向修正卡 */}
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-control border border-line bg-surface-2/40 p-3">
          <p className="text-2xs text-subtle">截 {sig} 位直除算式</p>
          <p className="mt-1 font-mono text-sm font-semibold num text-ink">
            {metrics.aR} ÷ {metrics.bR} = {fmtAnswerValue(metrics.est, preset)}
          </p>
          <p className="mt-0.5 font-mono text-2xs num text-subtle">
            精确真值 {fmtAnswerValue(metrics.exact, preset)}
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface-2/40 p-3">
          <div className="flex items-center justify-between gap-1">
            <p className="text-2xs text-subtle">实际相对误差</p>
            <span className={cn("rounded border px-1.5 py-0.5 text-2xs font-semibold", activeBadge.cls)}>
              {activeBadge.text}
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-bold num text-ink">
            {fmtSigned(metrics.signedErrPct, 2)}%
          </p>
          <p className="mt-0.5 text-2xs text-muted">
            {metrics.signedErrPct > 0.05
              ? "算偏大了"
              : metrics.signedErrPct < -0.05
                ? "算偏小了"
                : "几乎零误差"}
            {" ｜ "}3位 {metrics.absErr3Pct.toFixed(2)}% / 2位 {metrics.absErr2Pct.toFixed(2)}%
          </p>
        </div>

        <div className="rounded-control border border-positive/40 bg-positive-soft/45 p-3">
          <p className="text-2xs font-medium text-positive">
            {mode === "denom-only"
              ? "1 秒反向拉回验真（单改分母神技）"
              : "考场防翻车锦囊"}
          </p>
          {mode === "denom-only" && Math.abs(metrics.dBPct) > 0.05 ? (
            <>
              <p className="mt-1 font-mono text-xs font-bold num text-ink">
                {fmtAnswerValue(metrics.est, preset)} × (1 {metrics.dBPct >= 0 ? "+" : "−"}{" "}
                {Math.abs(metrics.dBPct).toFixed(1)}%) ={" "}
                <span className="text-positive">
                  {fmtAnswerValue(metrics.reverseFixed, preset)}
                </span>
              </p>
              <p className="mt-0.5 text-2xs text-muted">
                分母{metrics.dBPct >= 0 ? "变大" : "变小"} {Math.abs(metrics.dBPct).toFixed(1)}% → 把商
                {metrics.dBPct >= 0 ? "往上拉回" : "往下扣回"}同等比例，误差瞬间压到{" "}
                <span className="font-mono num">{Math.abs(metrics.reverseFixedErrPct).toFixed(2)}%</span>！
              </p>
            </>
          ) : (
            <p className="mt-1 text-2xs leading-relaxed text-muted">
              切到「只截分母」误差立减一半；选项间距 ≤ 3% 时直接点「截 3 位」，落点立刻锁死在正解 B 绿灯区！
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
