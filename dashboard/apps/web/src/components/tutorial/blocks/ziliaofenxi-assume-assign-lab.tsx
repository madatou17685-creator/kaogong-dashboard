"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 3. 假设分配步进拆解沙盒（2.4 除法转换第一主武器 · GSAP + Rough.js）
// ============================================================================

interface AssumeCase {
  label: string;
  b: number;
  rPct: number;
  initialA1?: number;
}

const ASSUME_PRESETS: readonly AssumeCase[] = [
  { label: "B=588, R=12.8%（常规两层）", b: 588, rPct: 12.8 },
  { label: "B=1350, R=19%（笔记经典·三层）", b: 1350, rPct: 19, initialA1: 1000 },
  { label: "B=634, R=9.2%（就近负余数）", b: 634, rPct: 9.2 },
  { label: "B=958, R=25.4%（25% 档 4:1）", b: 958, rPct: 25.4 },
  { label: "B=740, R=33.5%（33% 档 3:1）", b: 740, rPct: 33.5 },
  { label: "B=820, R=51%（50% 档 2:1）", b: 820, rPct: 51 },
  { label: "B=4260, R=-18.5%（负增速对照）", b: 4260, rPct: -18.5 },
];

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function defaultFirstA(b: number, rPct: number): number {
  const approxA = b / (1 + rPct / 100);
  const step = b >= 2000 ? 500 : b >= 1200 ? 100 : 100;
  return Math.max(step, Math.floor(approxA / step) * step);
}

interface LastStepRuleInfo {
  tag: string;
  formula: string;
  estHint: string;
}

function describeLastStepRule(rem: number, rPct: number): LastStepRuleInfo {
  if (rPct < 0) {
    return {
      tag: "负增速提醒",
      formula: "负增速拆余数易错符号（R ∈ [-10%, 0%] 优先切化除为乘）",
      estHint: `按符号核对：余数 ${rem}，X末 与 B' 反号，A末 = B' − X末`,
    };
  }
  if (rPct < 20) {
    const roughX = round1(rem * (rPct / 100));
    const near20 =
      rPct >= 17
        ? `；近 20% 也可按 5:1（${rem} ÷ 6 ≈ ${round1(rem / 6)}）`
        : "";
    return {
      tag: "R < 20% 速拆",
      formula: "X末 ≈ B' × R，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} × ${rPct}% ≈ ${roughX}${near20}`,
    };
  }
  if (rPct < 29) {
    return {
      tag: "R ≈ 25% 档（4 : 1）",
      formula: "X末 ≈ B' ÷ 5，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 5 ≈ ${round1(rem / 5)}，余下归基期`,
    };
  }
  if (rPct < 42) {
    return {
      tag: "R ≈ 33% 档（3 : 1）",
      formula: "X末 ≈ B' ÷ 4，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 4 ≈ ${round1(rem / 4)}，余下归基期`,
    };
  }
  if (rPct < 58) {
    return {
      tag: "R ≈ 50% 档（2 : 1）",
      formula: "X末 ≈ B' ÷ 3，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 3 ≈ ${round1(rem / 3)}，余下归基期`,
    };
  }
  if (rPct < 78) {
    return {
      tag: "R ≈ 66% 档（3 : 2）",
      formula: "X末 ≈ B' × 2/5（先 ÷5 再 ×2），再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} × 2/5 ≈ ${round1((rem * 2) / 5)}，余下归基期`,
    };
  }
  const half = round1(rem / 2);
  const bias =
    rPct < 100
      ? "R < 100%，平分后给 A 略多一点"
      : rPct > 100
        ? "R > 100%，平分后给 X 略多一点"
        : "R = 100%，恰好 1:1 平分";
  return {
    tag: "R ≥ 80% 档（平分微调）",
    formula: "先按 1 : 1 平分 B'，再据 R 与 100% 的大小微调",
    estHint: `先平分 ${half} | ${half}，${bias}`,
  };
}

const SVG_W = 640;
const SVG_H = 168;
const BAR_X = 24;
const BAR_W = 592;
const BAR_Y = 66;
const BAR_H = 44;

export function ZiliaofenxiAssumeAssignLab() {
  const [cur, setCur] = useState<AssumeCase>(ASSUME_PRESETS[0]!);
  const [a1, setA1] = useState<number>(() => defaultFirstA(588, 12.8));

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const rootRef = useRef<HTMLElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  // 仅在 useEffect / 事件回调内读写，保持 Strict Mode 幂等且符合 React 19 Compiler 规则
  const desiredStepRef = useRef<number>(0);

  const roughBaseRef = useRef<SVGGElement | null>(null);
  const roughA1Ref = useRef<SVGGElement | null>(null);
  const roughX1Ref = useRef<SVGGElement | null>(null);
  const roughRem1Ref = useRef<SVGGElement | null>(null);
  const roughMidRef = useRef<SVGGElement | null>(null);
  const roughFinalRef = useRef<SVGGElement | null>(null);

  const seekId = useId();
  const a1SliderId = useId();

  const r = cur.rPct / 100;
  const isNegRate = r < 0;
  const exactA = cur.b / (1 + r);
  const exactX = cur.b - exactA;

  const x1 = round1(a1 * r);
  const consumed1 = round1(a1 + x1);
  const rem1 = round1(cur.b - consumed1);

  const hasMidLayer = r > 0 && Math.abs(rem1 / (1 + r)) >= 100;
  const a2Mid = hasMidLayer
    ? Math.sign(rem1) * Math.floor(Math.abs(rem1 / (1 + r)) / 100) * 100
    : 0;
  const x2Mid = hasMidLayer ? round1(a2Mid * r) : 0;
  const remFinal = hasMidLayer ? round1(rem1 - a2Mid - x2Mid) : rem1;

  const aFinal = round1(remFinal / (1 + r));
  const xFinal = round1(remFinal - aFinal);

  const totalA = round1(a1 + a2Mid + aFinal);
  const totalX = round1(x1 + x2Mid + xFinal);

  const lastRule = describeLastStepRule(remFinal, cur.rPct);

  const stepUnit = cur.b >= 2000 ? 100 : 50;
  const baseMinA1 = Math.max(stepUnit, Math.floor((exactA * 0.5) / stepUnit) * stepUnit);
  const baseMaxA1 = Math.ceil((exactA * 1.35) / stepUnit) * stepUnit;
  const minA1 = cur.initialA1 !== undefined ? Math.min(baseMinA1, cur.initialA1) : baseMinA1;
  const maxA1 = cur.initialA1 !== undefined ? Math.max(baseMaxA1, cur.initialA1) : baseMaxA1;

  const maxStep = hasMidLayer ? 5 : 4;

  const stepMetas = useMemo(() => {
    const base = [
      {
        badge: `0 / ${maxStep} · 锁定目标`,
        caption: `现期总量 B = ${cur.b}，增速 R = ${cur.rPct > 0 ? `+${cur.rPct}%` : `${cur.rPct}%`}，准备逐轮剥离求基期 A 与增量 X。`,
      },
      {
        badge: `1 / ${maxStep} · 抓整百 A₁`,
        caption: `先抓好算的整百/整千基期 A₁ = ${a1}（占总条主干）。`,
      },
      {
        badge: `2 / ${maxStep} · 算 X₁`,
        caption: `对应增长量 X₁ = ${a1} × ${cur.rPct}% = ${x1}${isNegRate ? "（负增速为扣减，需警惕符号）" : "，已一起剥离出"}。`,
      },
      {
        badge: `3 / ${maxStep} · 看余数 rem₁`,
        caption:
          rem1 < 0
            ? `超抓回扣！A₁ + X₁ = ${consumed1} 超过 B = ${cur.b}，余数 rem₁ = ${rem1} 需向左回扣。`
            : `剩余尾数 rem₁ = ${cur.b} − (${a1} + ${x1}) = ${rem1}，继续按比例分配。`,
      },
    ];
    if (hasMidLayer) {
      base.push({
        badge: `4 / ${maxStep} · 续抓整百 A₂`,
        caption: `余数仍大！第 2 轮续抓整百 A₂ = ${a2Mid}，配 X₂ = ${x2Mid}，尾数压到 rem₂ = ${remFinal}。`,
      });
    }
    base.push({
      badge: `${maxStep} / ${maxStep} · 精调收尾`,
      caption: `末步按「${lastRule.tag}」拆出 A末=${aFinal}｜X末=${xFinal}；汇总 A=${totalA}、X=${totalX}（精算 ${exactA.toFixed(1)} / ${exactX.toFixed(1)}）。`,
    });
    return base;
  }, [
    maxStep,
    cur.b,
    cur.rPct,
    a1,
    x1,
    isNegRate,
    rem1,
    consumed1,
    hasMidLayer,
    a2Mid,
    x2Mid,
    remFinal,
    lastRule.tag,
    aFinal,
    xFinal,
    totalA,
    totalX,
    exactA,
    exactX,
  ]);

  // 计算 SVG 剥离条带几何坐标（严格防负宽与越界）
  const geom = useMemo(() => {
    const scaleMax = Math.max(
      cur.b,
      isNegRate ? Math.max(a1, consumed1) : Math.max(consumed1, consumed1 + a2Mid + x2Mid),
      1,
    );
    const toW = (v: number) => Math.max(0, (Math.max(0, v) / scaleMax) * BAR_W);
    const toX = (v: number) => BAR_X + Math.min(BAR_W, Math.max(0, (v / scaleMax) * BAR_W));

    const bEndX = toX(cur.b);

    if (isNegRate) {
      const a1W = toW(a1);
      const xAbsW = Math.min(a1W, toW(Math.abs(x1)));
      const netEndX = toX(Math.max(0, consumed1));
      return {
        mode: "neg-rate" as const,
        scaleMax,
        bEndX,
        a1X: BAR_X,
        a1W,
        x1X: BAR_X + a1W - xAbsW,
        x1W: xAbsW,
        netEndX,
        remX: Math.min(netEndX, bEndX),
        remW: Math.abs(bEndX - netEndX),
        remNeg: rem1 < 0,
        midAX: 0,
        midAW: 0,
        midXX: 0,
        midXW: 0,
        finX: 0,
        finW: 0,
        finNeg: false,
      };
    }

    const a1W = toW(a1);
    const x1W = toW(x1);
    const x1X = BAR_X + a1W;
    const after1X = x1X + x1W;

    if (rem1 < 0 && !hasMidLayer) {
      return {
        mode: "overgrab" as const,
        scaleMax,
        bEndX,
        a1X: BAR_X,
        a1W,
        x1X,
        x1W,
        netEndX: after1X,
        remX: bEndX,
        remW: Math.max(4, after1X - bEndX),
        remNeg: true,
        midAX: 0,
        midAW: 0,
        midXX: 0,
        midXW: 0,
        finX: bEndX,
        finW: Math.max(4, after1X - bEndX),
        finNeg: true,
      };
    }

    const midDir = a2Mid >= 0 ? 1 : -1;
    const midAW = hasMidLayer ? toW(Math.abs(a2Mid)) : 0;
    const midXW = hasMidLayer ? toW(Math.abs(x2Mid)) : 0;
    const midAX = hasMidLayer
      ? midDir >= 0
        ? after1X
        : Math.max(BAR_X, after1X - midAW - midXW)
      : after1X;
    const midXX = midAX + midAW;
    const after2Pos = hasMidLayer ? consumed1 + a2Mid + x2Mid : consumed1;
    const after2X = toX(Math.max(0, after2Pos));

    const finNeg = remFinal < 0;
    const finX = finNeg ? Math.min(bEndX, after2X) : Math.min(after2X, bEndX);
    const finW = Math.max(0, Math.abs(bEndX - after2X));

    return {
      mode: "normal" as const,
      scaleMax,
      bEndX,
      a1X: BAR_X,
      a1W,
      x1X,
      x1W,
      netEndX: after1X,
      remX: Math.min(after1X, bEndX),
      remW: Math.abs(bEndX - after1X),
      remNeg: rem1 < 0,
      midAX,
      midAW,
      midXX,
      midXW,
      finX,
      finW,
      finNeg,
    };
  }, [cur.b, isNegRate, a1, x1, consumed1, rem1, hasMidLayer, a2Mid, x2Mid, remFinal]);

  // Rough.js 纸感剥离框（颜色直接传 CSS 变量，跟随双主题实时变化）
  useEffect(() => {
    const svg = roughBaseRef.current?.ownerSVGElement;
    if (!svg) return;
    const rc = rough.svg(svg);

    const drawTo = (g: SVGGElement | null, fn: () => SVGElement[]) => {
      if (!g) return;
      g.replaceChildren();
      for (const el of fn()) g.appendChild(el);
    };

    // 基础总条外框（现期 B）
    drawTo(roughBaseRef.current, () => [
      rc.rectangle(BAR_X, BAR_Y, Math.max(8, geom.bEndX - BAR_X), BAR_H, {
        seed: 101,
        roughness: 0.75,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
        fill: "var(--surface-2)",
        fillStyle: "solid",
      }),
      rc.line(geom.bEndX, BAR_Y - 22, geom.bEndX, BAR_Y + BAR_H + 14, {
        seed: 102,
        roughness: 0.5,
        stroke: "var(--ink)",
        strokeWidth: 1.8,
        strokeLineDash: [5, 3],
      }),
    ]);

    // Step 1: A₁ 整百基期
    drawTo(roughA1Ref.current, () =>
      geom.a1W > 1
        ? [
            rc.rectangle(geom.a1X, BAR_Y + 2, geom.a1W, BAR_H - 4, {
              seed: 201,
              roughness: 0.8,
              stroke: "var(--accent)",
              strokeWidth: 1.8,
              fill: "var(--accent-soft)",
              fillStyle: "hachure",
              hachureGap: 7,
              fillWeight: 1.25,
            }),
          ]
        : [],
    );

    // Step 2: X₁ = A₁ × R
    drawTo(roughX1Ref.current, () =>
      geom.x1W > 1
        ? [
            rc.rectangle(geom.x1X, BAR_Y + 2, geom.x1W, BAR_H - 4, {
              seed: 301,
              roughness: 0.8,
              stroke: isNegRate ? "var(--negative)" : "var(--mark)",
              strokeWidth: 1.8,
              strokeLineDash: isNegRate ? [4, 3] : undefined,
              fill: isNegRate ? "var(--riso-coral)" : "var(--riso-mint)",
              fillStyle: "hachure",
              hachureGap: 6,
              fillWeight: 1.2,
            }),
          ]
        : [],
    );

    // Step 3: 剩余尾数 rem₁（负余数为珊瑚红超抓回扣）
    drawTo(roughRem1Ref.current, () => {
      if (geom.remW <= 1) return [];
      const els: SVGElement[] = [
        rc.rectangle(geom.remX, BAR_Y + 2, geom.remW, BAR_H - 4, {
          seed: 401,
          roughness: 0.85,
          stroke: geom.remNeg ? "var(--negative)" : "var(--warning)",
          strokeWidth: 1.8,
          strokeLineDash: geom.remNeg ? [5, 3] : undefined,
          fill: geom.remNeg ? "var(--riso-coral)" : "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.2,
        }),
      ];
      if (geom.remNeg && geom.remW > 8) {
        const yArrow = BAR_Y + BAR_H + 14;
        els.push(
          rc.line(geom.remX + geom.remW, yArrow, geom.remX + 4, yArrow, {
            seed: 402,
            roughness: 0.5,
            stroke: "var(--negative)",
            strokeWidth: 1.8,
          }),
        );
      }
      return els;
    });

    // Optional Step 4: 三层场景第 2 轮 A₂ | X₂
    drawTo(roughMidRef.current, () => {
      if (!hasMidLayer) return [];
      const els: SVGElement[] = [];
      if (geom.midAW > 1) {
        els.push(
          rc.rectangle(geom.midAX, BAR_Y + 4, geom.midAW, BAR_H - 8, {
            seed: 501,
            roughness: 0.8,
            stroke: "var(--accent)",
            strokeWidth: 1.5,
            fill: "var(--accent-soft)",
            fillStyle: "cross-hatch",
            hachureGap: 8,
            fillWeight: 1,
          }),
        );
      }
      if (geom.midXW > 1) {
        els.push(
          rc.rectangle(geom.midXX, BAR_Y + 4, geom.midXW, BAR_H - 8, {
            seed: 502,
            roughness: 0.8,
            stroke: "var(--mark)",
            strokeWidth: 1.5,
            fill: "var(--riso-mint)",
            fillStyle: "hachure",
            hachureGap: 6,
            fillWeight: 1.1,
          }),
        );
      }
      return els;
    });

    // 末步：精调锁定高亮框
    drawTo(roughFinalRef.current, () =>
      geom.finW > 1
        ? [
            rc.rectangle(geom.finX, BAR_Y + 1, geom.finW, BAR_H - 2, {
              seed: 601,
              roughness: 0.75,
              stroke: geom.finNeg ? "var(--negative)" : "var(--positive)",
              strokeWidth: 2.2,
              fill: geom.finNeg ? "var(--riso-coral)" : "var(--riso-mint)",
              fillStyle: "solid",
            }),
          ]
        : [
            rc.rectangle(BAR_X - 2, BAR_Y - 2, Math.max(8, geom.bEndX - BAR_X) + 4, BAR_H + 4, {
              seed: 602,
              roughness: 0.7,
              stroke: "var(--positive)",
              strokeWidth: 2.4,
            }),
          ],
    );
  }, [geom, hasMidLayer, isNegRate]);

  // GSAP 逐轮剥离时间线（严格 useEffect + gsap.context() + cleanup revert）
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          const p = tl.progress() * 100;
          setProgress(p);
          setStep(Math.min(maxStep, Math.floor(tl.time() + 0.08)));
        },
        onComplete: () => {
          setPlaying(false);
          setStep(maxStep);
          setProgress(100);
          desiredStepRef.current = maxStep;
        },
      });

      tl.addLabel("s0", 0);

      // Step 1: 抓整百基期 A₁
      tl.fromTo(
        "[data-stage-step='1']",
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
        0.1,
      )
          .fromTo(
            "[data-card-step='1']",
            { opacity: 0.55 },
            { opacity: 1, duration: 0.45 },
            0.1,
          )
        .addLabel("s1", 1.0);

      // Step 2: 算对应增长量 X₁
      tl.fromTo(
        "[data-stage-step='2']",
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
        1.1,
      )
          .fromTo(
            "[data-card-step='2']",
            { opacity: 0.55 },
            { opacity: 1, duration: 0.45 },
            1.1,
          )
        .addLabel("s2", 2.0);

      // Step 3: 看剩余尾数 rem₁
      tl.fromTo(
        "[data-stage-step='3']",
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
        2.1,
      )
          .fromTo(
            "[data-card-step='3']",
            { opacity: 0.55 },
            { opacity: 1, duration: 0.45 },
            2.1,
          )
        .addLabel("s3", 3.0);

      if (hasMidLayer) {
        // Step 4: 三层续抓 A₂ | X₂
        tl.fromTo(
          "[data-stage-step='4']",
          { opacity: 0 },
          { opacity: 1, duration: 0.5, ease: "power2.out" },
          3.1,
        )
          .fromTo(
            "[data-card-step='4']",
            { opacity: 0.55 },
            { opacity: 1, duration: 0.45 },
            3.1,
          )
          .addLabel("s4", 4.0);
      }

      const finLabelTime = maxStep;
      tl.fromTo(
        "[data-stage-step='final']",
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
        finLabelTime - 0.9,
      )
          .fromTo(
            "[data-card-step='final']",
            { opacity: 0.55 },
            { opacity: 1, duration: 0.45 },
            finLabelTime - 0.9,
          )
        .addLabel("final", finLabelTime);

      const initialTarget = Math.min(maxStep, Math.max(0, desiredStepRef.current));
      tl.pause(initialTarget);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [cur.b, cur.rPct, a1, hasMidLayer, maxStep]);

  const applyCase = (next: AssumeCase) => {
    desiredStepRef.current = 0;
    setPlaying(false);
    setStep(0);
    setProgress(0);
    setCur(next);
    setA1(next.initialA1 ?? defaultFirstA(next.b, next.rPct));
  };

  const randomCase = () => {
    const b = Math.floor(320 + Math.random() * 1150);
    const rPct = Number((4 + Math.random() * 48).toFixed(1));
    applyCase({ label: `随机 B=${b}, R=${rPct}%`, b, rPct });
  };

  const handleA1Change = (nextA1: number) => {
    desiredStepRef.current = 99;
    setPlaying(false);
    const nextRem1 = round1(cur.b - round1(nextA1 + round1(nextA1 * r)));
    const nextHasMid = r > 0 && Math.abs(nextRem1 / (1 + r)) >= 100;
    const nextMax = nextHasMid ? 5 : 4;
    setStep(nextMax);
    setProgress(100);
    setA1(nextA1);
  };

  const jumpToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(maxStep, next));
    desiredStepRef.current = clamped;
    setStep(clamped);
    setPlaying(false);
    setProgress((clamped / maxStep) * 100);
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.45, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      setPlaying(false);
      jumpToStep(step >= maxStep ? 0 : step + 1);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
    } else {
      if (tl.time() >= maxStep - 0.02) {
        desiredStepRef.current = 0;
        tl.pause(0);
        setStep(0);
        setProgress(0);
      }
      setPlaying(true);
      tl.play();
    }
  };

  const handleSeek = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setPlaying(false);
    setProgress(clamped);
    const sec = (clamped / 100) * maxStep;
    const rounded = Math.round(sec);
    desiredStepRef.current = sec;
    setStep(Math.min(maxStep, rounded));
    if (tlRef.current) tlRef.current.pause(sec);
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    desiredStepRef.current = 0;
    setStep(0);
    setProgress(0);
    if (prefersReducedMotion()) {
      setPlaying(false);
      tl.pause(0);
      return;
    }
    setPlaying(true);
    tl.pause(0);
    tl.play(0);
  };

  const activeMeta = stepMetas[Math.min(step, stepMetas.length - 1)] ?? stepMetas[0]!;
  const bLabelAnchor = geom.bEndX > 520 ? "end" : "middle";
  const bLabelX = geom.bEndX > 520 ? geom.bEndX - 4 : geom.bEndX;

  return (
    <section
      ref={rootRef}
      data-visual-lab="zlx-assume-assign"
      className="riso-sheet space-y-3 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Calculator className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 假设分配步进拆解沙盒
          </h3>
        </div>
        <button
          type="button"
          onClick={randomCase}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          随机生成 (B, R)
        </button>
      </div>

      {/* 预设按钮组 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="假设分配典型预设">
        {ASSUME_PRESETS.map((p) => {
          const active = cur.b === p.b && cur.rPct === p.rPct;
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={active}
              onClick={() => applyCase(p)}
              className={cn(
                "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                active
                  ? "border-accent bg-accent-soft font-semibold text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* GSAP 完整播控条 */}
      <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 bg-riso-butter px-3 text-xs font-bold text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {playing ? (
              <Pause className="size-3.5" aria-hidden="true" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
            {playing ? "暂停" : "剥离演示"}
          </button>
          <button
            type="button"
            aria-label="上一步"
            disabled={step <= 0}
            onClick={() => jumpToStep(step - 1)}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="下一步"
            disabled={step >= maxStep}
            onClick={() => jumpToStep(step + 1)}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="重播"
            onClick={handleReplay}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1" role="group" aria-label="步骤跳转">
            {stepMetas.map((m, i) => (
              <button
                key={m.badge}
                type="button"
                aria-label={`跳到步骤 ${i}`}
                aria-pressed={step === i}
                onClick={() => jumpToStep(i)}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  step === i
                    ? "border-line-strong bg-riso-mint text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={seekId} className="sr-only">
            拖动剥离演示进度
          </label>
          <input
            id={seekId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(progress)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="拖动剥离演示进度"
            className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <span className="shrink-0 font-mono text-2xs font-semibold num text-subtle">
            {Math.round(progress)}%
          </span>
        </div>

        <p aria-live="polite" className="text-xs leading-5 text-ink">
          <span className="mr-1.5 inline-block rounded bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            {activeMeta.badge}
          </span>
          {activeMeta.caption}
        </p>
      </div>

      {/* Rough.js 纸感剥离舞台 */}
      <div className="min-w-0 overflow-hidden rounded-control border-[1.5px] border-line-strong bg-surface p-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-2xs">
          <span className="font-semibold text-ink">
            逐轮剥离条带（抓整百 → 算增量 → 看余数 → 精调收尾）
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-accent">
              <span className="inline-block size-2 rounded-sm bg-accent" aria-hidden="true" />
              基期 A
            </span>
            <span className="inline-flex items-center gap-1 text-mark">
              <span className="inline-block size-2 rounded-sm bg-mark" aria-hidden="true" />
              增量 X
            </span>
            <span className="inline-flex items-center gap-1 text-warning">
              <span className="inline-block size-2 rounded-sm bg-riso-butter" aria-hidden="true" />
              正余数
            </span>
            <span className="inline-flex items-center gap-1 text-negative">
              <span className="inline-block size-2 rounded-sm bg-riso-coral" aria-hidden="true" />
              超抓/负号
            </span>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-control border border-line bg-surface-2/40">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label={`假设分配剥离条：现期 B=${cur.b}，R=${cur.rPct}%，首轮抓整百 A1=${a1}，增量 X1=${x1}，剩余 rem1=${rem1}，汇总基期 ${totalA}、增量 ${totalX}`}
            className="block h-auto w-full"
          >
            {/* 目标现期 B 外框 */}
            <g ref={roughBaseRef} />
            <text
              x={BAR_X}
              y={26}
              fill="var(--subtle)"
              fontSize={12}
              fontWeight={600}
              fontFamily="var(--font-mono)"
            >
              0
            </text>
            <text
              x={bLabelX}
              y={34}
              textAnchor={bLabelAnchor}
              fill="var(--ink)"
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              B = {cur.b}（R = {cur.rPct > 0 ? `+${cur.rPct}%` : `${cur.rPct}%`}）
            </text>

            {/* Step 1: A₁ */}
            <g data-stage-step="1">
              <g ref={roughA1Ref} />
              {geom.a1W >= 54 ? (
                <text
                  x={geom.a1X + geom.a1W / 2}
                  y={BAR_Y + 27}
                  textAnchor="middle"
                  fill="var(--accent)"
                  fontSize={13}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                  stroke="var(--surface)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  style={{ paintOrder: "stroke" }}
                >
                  A₁={a1}
                </text>
              ) : null}
            </g>

            {/* Step 2: X₁ */}
            <g data-stage-step="2">
              <g ref={roughX1Ref} />
              {geom.x1W >= 64 ? (
                <text
                  x={geom.x1X + geom.x1W / 2}
                  y={BAR_Y + 27}
                  textAnchor="middle"
                  fill="var(--riso-ink)"
                  fontSize={12}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                  stroke={isNegRate ? "var(--riso-coral)" : "var(--riso-mint)"}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  style={{ paintOrder: "stroke" }}
                >
                  {isNegRate ? `−${Math.abs(x1)}` : `X₁=${x1}`}
                </text>
              ) : null}
              <text
                x={Math.min(595, Math.max(80, geom.x1X + geom.x1W / 2))}
                y={BAR_Y - 10}
                textAnchor={geom.x1X + geom.x1W / 2 > 500 ? "end" : "middle"}
                fill={isNegRate ? "var(--negative)" : "var(--mark)"}
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                {isNegRate ? `扣减 X₁=${x1}` : `X₁=${a1}×${cur.rPct}%`}
              </text>
            </g>

            {/* Step 3: rem₁（正余数 / 负余数超抓回扣） */}
            <g data-stage-step="3">
              <g ref={roughRem1Ref} />
              {!hasMidLayer && geom.remW >= 54 ? (
                <text
                  x={geom.remX + geom.remW / 2}
                  y={BAR_Y + 27}
                  textAnchor="middle"
                  fill="var(--riso-ink)"
                  fontSize={11}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  {rem1}
                </text>
              ) : null}
              <text
                x={
                  geom.remNeg
                    ? Math.min(612, geom.remX + geom.remW)
                    : Math.min(590, Math.max(96, geom.remX + geom.remW / 2))
                }
                y={BAR_Y + BAR_H + 34}
                textAnchor={
                  geom.remNeg || geom.remX + geom.remW / 2 > 490
                    ? "end"
                    : "middle"
                }
                fill={geom.remNeg ? "var(--negative)" : "var(--warning)"}
                fontSize={12}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                {geom.remNeg
                  ? `← 超抓回扣 rem₁ = ${rem1}`
                  : `余数 rem₁ = ${rem1}`}
              </text>
            </g>

            {/* Optional Step 4: 三层第 2 轮 */}
            {hasMidLayer ? (
              <g data-stage-step="4">
                <g ref={roughMidRef} />
                <text
                  x={Math.min(595, Math.max(100, geom.midAX + (geom.midAW + geom.midXW) / 2))}
                  y={BAR_Y + BAR_H + 52}
                  textAnchor={geom.midAX + (geom.midAW + geom.midXW) / 2 > 470 ? "end" : "middle"}
                  fill="var(--accent)"
                  fontSize={11}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  第2轮 A₂={a2Mid}｜X₂={x2Mid} → rem₂={remFinal}
                </text>
              </g>
            ) : null}

            {/* 末步汇总高亮 */}
            <g data-stage-step="final">
              <g ref={roughFinalRef} />
              <text
                x={BAR_X}
                y={SVG_H - 12}
                fill="var(--positive)"
                fontSize={12}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                汇总：A = {totalA} ＋ X = {totalX} = {round1(totalA + totalX).toFixed(1)}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Step 1 滑杆抓整百 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label htmlFor={a1SliderId} className="font-medium text-ink">
            自由试抓整千/整百基期{" "}
            <span className="font-mono font-bold num text-accent">A₁ = {a1}</span>
          </label>
          <button
            type="button"
            onClick={() => handleA1Change(cur.initialA1 ?? defaultFirstA(cur.b, cur.rPct))}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-control border border-accent/35 bg-surface px-3 text-xs font-medium text-accent transition-colors hover:bg-accent-soft/45 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            一键抓最优整百
          </button>
        </div>
        <input
          id={a1SliderId}
          type="range"
          min={minA1}
          max={maxA1}
          step={stepUnit}
          value={Math.min(maxA1, Math.max(minA1, a1))}
          onChange={(e) => handleA1Change(Number(e.target.value))}
          aria-label="调整首轮假设基期 A1"
          className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        />
        <div className="flex flex-wrap justify-between gap-1 font-mono text-2xs num text-subtle">
          <span>{minA1}</span>
          <span>
            现期 B = {cur.b}，增速 R = {cur.rPct > 0 ? `+${cur.rPct}%` : `${cur.rPct}%`}
          </span>
          <span>{maxA1}</span>
        </div>
      </div>

      {/* 多层拆解卡片（随 GSAP 时间线同步点亮） */}
      <div
        className={cn(
          "grid gap-2",
          hasMidLayer ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3",
        )}
      >
        <div
          className={cn(
            "rounded-control border p-3 transition-colors motion-reduce:transition-none",
            step === 1 || step === 2 || step === 3
              ? "border-accent/55 bg-accent-soft/35"
              : "border-accent/35 bg-accent-soft/20",
          )}
        >
          <p data-card-step="1" className="text-2xs text-subtle">
            第 1 轮抓大数
          </p>
          <p data-card-step="1" className="mt-1 font-mono text-xs num text-ink">
            A₁ = <strong>{a1}</strong>
          </p>
          <p data-card-step="2" className="font-mono text-xs num text-ink">
            X₁ = {a1} × {cur.rPct}% = <strong>{x1}</strong>
          </p>
          <p data-card-step="3" className="mt-1 font-mono text-2xs num text-muted">
            余数 B₁′ = {cur.b} − ({a1} + {x1}) ={" "}
            <strong className={rem1 < 0 ? "text-negative" : "text-ink"}>{rem1}</strong>
          </p>
        </div>

        {hasMidLayer ? (
          <div
            data-card-step="4"
            className="rounded-control border border-line bg-surface-2/60 p-3"
          >
            <p className="text-2xs text-subtle">第 2 轮续抓整百（余数仍大）</p>
            <p className="mt-1 font-mono text-xs num text-ink">
              A₂ = <strong>{a2Mid}</strong>
            </p>
            <p className="font-mono text-xs num text-ink">
              X₂ = {a2Mid} × {cur.rPct}% = <strong>{x2Mid}</strong>
            </p>
            <p className="mt-1 font-mono text-2xs num text-muted">
              余数 B₂′ = {rem1} − ({a2Mid} + {x2Mid}) = <strong>{remFinal}</strong>
            </p>
          </div>
        ) : null}

        <div
          data-card-step="final"
          className="space-y-1 rounded-control border border-line bg-surface-2/50 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-2xs num text-subtle">
              第 {hasMidLayer ? "3" : "2"} 轮 · 最后一步 B′ = {remFinal}
            </p>
            <span className="rounded border border-accent/35 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
              {lastRule.tag}
            </span>
          </div>
          <p className="font-mono text-xs num text-ink">
            A{hasMidLayer ? "₃" : "₂"} ≈ <strong>{aFinal}</strong>　｜　X
            {hasMidLayer ? "₃" : "₂"} ≈ <strong>{xFinal}</strong>
          </p>
          <p className="text-2xs leading-4 text-muted">{lastRule.formula}</p>
          <p className="font-mono text-2xs leading-4 num text-subtle">
            {lastRule.estHint}
          </p>
        </div>

        <div
          data-card-step="final"
          className="rounded-control border border-positive/40 bg-positive-soft/45 p-3"
        >
          <p className="text-2xs text-subtle">
            {hasMidLayer ? "三轮" : "两轮"}汇总（对照精确值）
          </p>
          <p className="mt-1 font-mono text-xs font-semibold num text-ink">
            基期 A = {totalA}（精算 {exactA.toFixed(1)}）
          </p>
          <p className="font-mono text-xs font-semibold num text-positive">
            增量 X = {totalX}（精算 {exactX.toFixed(1)}）
          </p>
          <p className="mt-1 text-2xs num text-muted">
            恒满足 A + X = {round1(totalA + totalX).toFixed(1)} = B
          </p>
        </div>
      </div>
    </section>
  );
}
