"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

function factorial(n: number): number {
  if (n <= 1) return 1;
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

function perm(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  let res = 1;
  for (let i = 0; i < m; i += 1) res *= n - i;
  return res;
}

function comb(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  const k = Math.min(m, n - m);
  let res = 1;
  for (let i = 1; i <= k; i += 1) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

const DERANGEMENT_TABLE: readonly number[] = [1, 0, 1, 2, 9, 44, 265];

type PermTab = "bundle" | "gap" | "divider" | "derange";
type DividerSub = "standard" | "zero" | "atleast";

interface StepMeta {
  badge: string;
  caption: string;
}

function StepControlsBar({
  steps,
  step,
  playing,
  progress,
  onTogglePlay,
  onStep,
  onSeek,
  onReplay,
}: {
  steps: readonly StepMeta[];
  step: number;
  playing: boolean;
  progress: number;
  onTogglePlay: () => void;
  onStep: (next: number) => void;
  onSeek: (pct: number) => void;
  onReplay: () => void;
}) {
  const seekId = useId();
  const maxStep = steps.length - 1;
  const activeMeta = steps[Math.min(Math.max(step, 0), maxStep)] ?? steps[0]!;

  return (
    <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onTogglePlay}
          className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 bg-riso-butter px-3 text-xs font-bold text-riso-ink"
        >
          {playing ? (
            <Pause className="size-3.5" aria-hidden />
          ) : (
            <Play className="size-3.5" aria-hidden />
          )}
          {playing ? "暂停" : "播放"}
        </button>
        <button
          type="button"
          aria-label="上一步"
          disabled={step <= 0}
          onClick={() => onStep(Math.max(0, step - 1))}
          className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="下一步"
          disabled={step >= maxStep}
          onClick={() => onStep(Math.min(maxStep, step + 1))}
          className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="重播"
          onClick={onReplay}
          className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
        >
          <RotateCcw className="size-3.5" aria-hidden />
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          {steps.map((s, idx) => (
            <button
              key={s.badge}
              type="button"
              onClick={() => onStep(idx)}
              aria-label={`跳到步骤 ${idx}`}
              className={cn(
                "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none",
                step === idx
                  ? "border-line-strong bg-riso-mint text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {idx}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor={seekId} className="sr-only">
          拖动演示进度
        </label>
        <input
          id={seekId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(progress)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="拖动演示进度"
          className="min-h-[44px] w-full accent-accent"
        />
        <span className="shrink-0 font-mono text-2xs font-semibold num text-subtle">
          {Math.round(progress)}%
        </span>
      </div>

      <p className="text-xs leading-5 text-ink">
        <span className="mr-1.5 inline-block rounded bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
          {activeMeta.badge}
        </span>
        {activeMeta.caption}
      </p>
    </div>
  );
}

// ============================================================================
// 排列组合四大核心模型演示器（sl-perm-models）
// ============================================================================

export function ShuliangPermModelsLab() {
  const [tab, setTab] = useState<PermTab>("bundle");

  // Bundle state (默认 n=6, m=2 避开盲测 c5-p2-q10 的 5 元素题)
  const [bundleN, setBundleN] = useState(6);
  const [bundleM, setBundleM] = useState(2);

  // Gap state
  const [gapN, setGapN] = useState(4);
  const [gapM, setGapM] = useState(2);
  const [gapIdentical, setGapIdentical] = useState(false);

  // Divider state
  const [divSub, setDivSub] = useState<DividerSub>("standard");
  const [divN, setDivN] = useState(8);
  const [divM, setDivM] = useState(3);
  const [divK, setDivK] = useState(2);

  // Derangement & Ring state
  const [derN, setDerN] = useState(4);

  // 统一播控状态
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const roughStageRef = useRef<SVGSVGElement | null>(null);
  const roughRingRef = useRef<SVGSVGElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  // Safe derived counts
  const safeBundleM = Math.min(bundleM, bundleN - 1);
  const bundleRest = bundleN - safeBundleM;
  const bundleUnits = bundleRest + 1;
  const bundleOuter = factorial(bundleUnits);
  const bundleInner = factorial(safeBundleM);
  const bundleTotal = bundleOuter * bundleInner;

  const gapSlots = gapN + 1;
  const safeGapM = Math.min(gapM, gapSlots);
  const gapOuter = factorial(gapN);
  const gapInsert = gapIdentical
    ? comb(gapSlots, safeGapM)
    : perm(gapSlots, safeGapM);
  const gapTotal = gapOuter * gapInsert;

  const minDivN =
    divSub === "atleast" ? divM * divK : divSub === "standard" ? divM : 1;
  const safeDivN = Math.max(divN, minDivN);
  const divEffectiveN =
    divSub === "standard"
      ? safeDivN
      : divSub === "zero"
        ? safeDivN + divM
        : safeDivN - divM * (divK - 1);
  const divAns = comb(divEffectiveN - 1, divM - 1);

  const dividerPositions = useMemo(() => {
    const pos = new Set<number>();
    const gaps = Math.max(1, divEffectiveN - 1);
    const needed = Math.max(0, Math.min(divM - 1, gaps));
    for (let i = 1; i <= needed; i += 1) {
      const idx = Math.max(
        1,
        Math.min(gaps, Math.round((i * divEffectiveN) / divM)),
      );
      let chosen = idx;
      while (pos.has(chosen) && chosen < gaps) chosen += 1;
      while (pos.has(chosen) && chosen > 1) chosen -= 1;
      pos.add(chosen);
    }
    return [...pos].sort((a, b) => a - b);
  }, [divEffectiveN, divM]);

  const divGroupBounds = useMemo(() => {
    const bounds: Array<{ start: number; end: number; count: number }> = [];
    let start = 0;
    for (const d of dividerPositions) {
      bounds.push({ start, end: d - 1, count: d - start });
      start = d;
    }
    bounds.push({
      start,
      end: divEffectiveN - 1,
      count: divEffectiveN - start,
    });
    return bounds;
  }, [dividerPositions, divEffectiveN]);

  const derVal = DERANGEMENT_TABLE[derN] ?? 0;
  const ringVal = factorial(Math.max(0, derN - 1));
  const linearVal = factorial(derN);

  const steps: readonly StepMeta[] = useMemo(() => {
    if (tab === "bundle") {
      return [
        {
          badge: "0 / 3 · 散列就位",
          caption: `共 ${bundleN} 个元素平铺待排，其中 ${safeBundleM} 个 A 元素要求必须相邻。`,
        },
        {
          badge: "1 / 3 · 捆绑成团",
          caption: `用虚线绳把 ${safeBundleM} 个相邻元素捆成「1 个大整体」，总单位数缩为 ${bundleUnits} 个。`,
        },
        {
          badge: "2 / 3 · 整体外排",
          caption: `大整体与其余 ${bundleRest} 个元素一起全排，共有 A(${bundleUnits},${bundleUnits}) = ${bundleOuter.toLocaleString()} 种大顺序。`,
        },
        {
          badge: "3 / 3 · 解捆内排",
          caption: `松开捆绑绳让内部 ${safeBundleM} 个元素互换（${bundleInner.toLocaleString()} 种），乘积得 ${bundleTotal.toLocaleString()} 种。`,
        },
      ];
    }
    if (tab === "gap") {
      return [
        {
          badge: "0 / 3 · 元素分组",
          caption: `把 ${gapN} 个主体 O 放在主轨，${safeGapM} 个不相邻元素暂放上方托盘。`,
        },
        {
          badge: "1 / 3 · 先排主体",
          caption: `先排其余 ${gapN} 个主体，有 A(${gapN},${gapN}) = ${gapOuter.toLocaleString()} 种排法。`,
        },
        {
          badge: "2 / 3 · 标出空隙",
          caption: `主体左右与中间自动产生 ${gapSlots} 个「^」合法空位（含两端！）。`,
        },
        {
          badge: "3 / 3 · 动态插空",
          caption: `挑 ${safeGapM} 个空位落入${gapIdentical ? "相同" : "不同"}元素（${gapIdentical ? "C" : "A"}(${gapSlots},${safeGapM}) = ${gapInsert.toLocaleString()}），总计 ${gapTotal.toLocaleString()} 种。`,
        },
      ];
    }
    if (tab === "divider") {
      const transformCaption =
        divSub === "standard"
          ? `标准型每人至少 1 个，无需借还，直接锁定内部 ${divEffectiveN - 1} 个空隙。`
          : divSub === "zero"
            ? `允许为 0：先向系统借 ${divM} 个虚球（虚线框），凑成 ${divEffectiveN} 球走标准隔板！`
            : `至少 ≥ ${divK}：先给 ${divM} 人各发 ${divK - 1} 个（共 ${divM * (divK - 1)} 个），余 ${divEffectiveN} 球走标准隔板！`;
      return [
        {
          badge: "0 / 3 · 同球列队",
          caption: `${safeDivN} 个完全相同的球排成一排，准备分成 ${divM} 堆。`,
        },
        {
          badge: "1 / 3 · 变式转化",
          caption: transformCaption,
        },
        {
          badge: "2 / 3 · 插挡板分堆",
          caption: `从 ${divEffectiveN - 1} 个内部空隙中选 ${divM - 1} 个插下朱砂红隔板：C(${divEffectiveN - 1},${divM - 1})。`,
        },
        {
          badge: "3 / 3 · 分堆定稿",
          caption:
            divSub === "zero"
              ? `各堆落定后再每人还 1 个虚球，最终方案数仍为 ${divAns.toLocaleString()} 种！`
              : `各堆数量一目了然，总方案数 = C(${divEffectiveN - 1},${divM - 1}) = ${divAns.toLocaleString()} 种。`,
        },
      ];
    }
    return [
      {
        badge: "0 / 2 · 原位对照",
        caption: `${derN} 封信与原位编号一一对应；环形队列先按直线排开。`,
      },
      {
        badge: "1 / 2 · 禁归原位 / 定 1",
        caption: `左：错排划叉禁止 i→i，全部错开；右：固定 1 号消除 ${derN} 次旋转重复！`,
      },
      {
        badge: "2 / 2 · 递推与结论",
        caption: `错排 D${derN} = ${derVal}；环形排列 (${derN}−1)! = ${ringVal}（直线 ${linearVal} ÷ ${derN}）。`,
      },
    ];
  }, [
    tab,
    bundleN,
    safeBundleM,
    bundleUnits,
    bundleRest,
    bundleOuter,
    bundleInner,
    bundleTotal,
    gapN,
    safeGapM,
    gapSlots,
    gapOuter,
    gapIdentical,
    gapInsert,
    gapTotal,
    divSub,
    safeDivN,
    divM,
    divK,
    divEffectiveN,
    divAns,
    derN,
    derVal,
    ringVal,
    linearVal,
  ]);

  const maxStep = steps.length - 1;
  const safeStep = Math.min(step, maxStep);

  // ── 几何布局计算（保证 390px 下 SVG 等比缩放无重叠）──
  const bundleGeom = useMemo(() => {
    const unitW = Math.min(54, 420 / Math.max(bundleN, 1));
    const gap = 8;
    const totalW = bundleN * unitW + (bundleN - 1) * gap;
    const startX = (560 - totalW) / 2;
    const aItems = Array.from({ length: safeBundleM }, (_, i) => ({
      id: `A${i + 1}`,
      x: startX + i * (unitW + gap),
    }));
    const bItems = Array.from({ length: bundleRest }, (_, i) => ({
      id: `B${i + 1}`,
      x: startX + (safeBundleM + i) * (unitW + gap),
    }));
    const bundleBoxW = safeBundleM * (unitW + gap) - gap + 16;
    const bundleBoxX = startX - 8;
    const swapShiftX = bundleRest > 0 ? unitW + gap : 0;
    const bundleShiftLeft = bundleBoxW - 6;
    return {
      unitW,
      gap,
      aItems,
      bItems,
      bundleBoxX,
      bundleBoxW,
      swapShiftX,
      bundleShiftLeft,
      firstInnerDelta:
        safeBundleM >= 2 ? (safeBundleM - 1) * (unitW + gap) : 0,
    };
  }, [bundleN, safeBundleM, bundleRest]);

  const gapGeom = useMemo(() => {
    const totalCols = gapSlots + gapN; // e.g. 5 + 4 = 9; max 7 + 6 = 13
    const slotW = totalCols > 11 ? 33 : totalCols > 9 ? 38 : 44;
    const colGap = totalCols > 11 ? 6 : 8;
    const totalW = totalCols * slotW + (totalCols - 1) * colGap;
    const startX = (560 - totalW) / 2;
    const slotX = (sIdx: number) => startX + sIdx * 2 * (slotW + colGap);
    const subjX = (oIdx: number) => startX + (oIdx * 2 + 1) * (slotW + colGap);
    // 待插元素在上方托盘的起始位置
    const trayGap = 14;
    const trayW = safeGapM * slotW + (safeGapM - 1) * trayGap;
    const trayStartX = (560 - trayW) / 2;
    const trayX = (i: number) => trayStartX + i * (slotW + trayGap);
    // 均匀选取插入目标空隙，视觉上分散直观
    const targetSlots: number[] = [];
    if (safeGapM === gapSlots) {
      for (let i = 0; i < safeGapM; i += 1) targetSlots.push(i);
    } else if (safeGapM === 1) {
      targetSlots.push(Math.floor(gapSlots / 2));
    } else {
      for (let i = 0; i < safeGapM; i += 1) {
        const chosen = Math.round((i * (gapSlots - 1)) / (safeGapM - 1));
        if (!targetSlots.includes(chosen)) targetSlots.push(chosen);
      }
      for (let s = 0; s < gapSlots && targetSlots.length < safeGapM; s += 1) {
        if (!targetSlots.includes(s)) targetSlots.push(s);
      }
      targetSlots.sort((a, b) => a - b);
    }
    return { slotW, slotX, subjX, trayX, targetSlots };
  }, [gapN, gapSlots, safeGapM]);

  const divGeom = useMemo(() => {
    const count = Math.max(1, divEffectiveN);
    const stepX = Math.min(34, 492 / count);
    const r = Math.max(8, Math.min(12.5, stepX * 0.36));
    const totalW = (count - 1) * stepX + r * 2;
    const startX = (560 - totalW) / 2 + r;
    const cx = (idx: number) => startX + idx * stepX;
    return { stepX, r, cx };
  }, [divEffectiveN]);

  // ── Rough.js 纸感手绘层（全部直传 CSS 变量，深浅色切换即时同步）──
  useEffect(() => {
    const svg = roughStageRef.current;
    if (!svg) return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    if (tab === "bundle") {
      // 外框舞台底纸
      svg.appendChild(
        rc.rectangle(10, 10, 540, 146, {
          seed: 701,
          roughness: 0.75,
          stroke: "var(--line-strong)",
          strokeWidth: 1.4,
          fill: "var(--surface)",
          fillStyle: "solid",
        }),
      );
      // 捆绑虚线框（Step 1-2）
      const bundleG = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "g",
      );
      bundleG.setAttribute("data-perm-bundle-box", "");
      bundleG.appendChild(
        rc.rectangle(
          bundleGeom.bundleBoxX,
          44,
          bundleGeom.bundleBoxW,
          70,
          {
            seed: 702,
            roughness: 1.15,
            stroke: "var(--accent)",
            strokeWidth: 2.3,
            strokeLineDash: [7, 4],
            fill: "var(--riso-coral)",
            fillStyle: "hachure",
            hachureGap: 10,
            fillWeight: 0.9,
          },
        ),
      );
      svg.appendChild(bundleG);

      // 松绑青绿框（Step 3）
      const unbundleG = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "g",
      );
      unbundleG.setAttribute("data-perm-unbundle-box", "");
      unbundleG.appendChild(
        rc.rectangle(
          bundleGeom.bundleBoxX + bundleGeom.swapShiftX,
          44,
          bundleGeom.bundleBoxW,
          70,
          {
            seed: 703,
            roughness: 1.0,
            stroke: "var(--positive)",
            strokeWidth: 2.3,
            fill: "var(--riso-mint)",
            fillStyle: "hachure",
            hachureGap: 11,
            fillWeight: 0.9,
          },
        ),
      );
      svg.appendChild(unbundleG);
      return;
    }

    if (tab === "gap") {
      svg.appendChild(
        rc.rectangle(10, 10, 540, 164, {
          seed: 711,
          roughness: 0.75,
          stroke: "var(--line-strong)",
          strokeWidth: 1.4,
          fill: "var(--surface)",
          fillStyle: "solid",
        }),
      );
      // 上托盘
      svg.appendChild(
        rc.rectangle(76, 20, 408, 52, {
          seed: 712,
          roughness: 0.9,
          stroke: "var(--line-sheet)",
          strokeWidth: 1.2,
          strokeLineDash: [5, 4],
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );
      // 空隙手绘槽框
      for (let s = 0; s < gapSlots; s += 1) {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("data-perm-gap-slot", String(s));
        const isChosen = gapGeom.targetSlots.includes(s);
        g.appendChild(
          rc.rectangle(gapGeom.slotX(s), 104, gapGeom.slotW, 44, {
            seed: 720 + s,
            roughness: 1.0,
            stroke: isChosen ? "var(--mark)" : "var(--line-strong)",
            strokeWidth: isChosen ? 2 : 1.2,
            strokeLineDash: [4, 3],
            fill: isChosen ? "var(--riso-butter)" : "var(--surface-2)",
            fillStyle: isChosen ? "hachure" : "solid",
            hachureGap: 9,
            fillWeight: 0.85,
          }),
        );
        svg.appendChild(g);
      }
      return;
    }

    if (tab === "divider") {
      svg.appendChild(
        rc.rectangle(10, 10, 540, 168, {
          seed: 731,
          roughness: 0.75,
          stroke: "var(--line-strong)",
          strokeWidth: 1.4,
          fill: "var(--surface)",
          fillStyle: "solid",
        }),
      );
      // 主轨道基线
      svg.appendChild(
        rc.line(26, 128, 534, 128, {
          seed: 732,
          roughness: 0.9,
          stroke: "var(--line-sheet)",
          strokeWidth: 1.3,
        }),
      );
      // 手绘隔板（Step 2 落下）
      dividerPositions.forEach((ballPos, idx) => {
        const gx = (divGeom.cx(ballPos - 1) + divGeom.cx(ballPos)) / 2;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("data-perm-divider", String(idx));
        g.appendChild(
          rc.rectangle(gx - 3.5, 62, 7, 68, {
            seed: 740 + idx,
            roughness: 1.05,
            stroke: "var(--accent)",
            strokeWidth: 1.8,
            fill: "var(--riso-coral)",
            fillStyle: "solid",
          }),
        );
        svg.appendChild(g);
      });
      // 手绘分组底括弧（Step 3 显现）
      divGroupBounds.forEach((b, idx) => {
        const x1 = divGeom.cx(b.start) - divGeom.r * 0.85;
        const x2 = divGeom.cx(b.end) + divGeom.r * 0.85;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("data-perm-bracket", String(idx));
        g.appendChild(
          rc.path(
            `M ${x1} 133 L ${x1} 142 L ${x2} 142 L ${x2} 133`,
            {
              seed: 750 + idx,
              roughness: 0.95,
              stroke: "var(--positive)",
              strokeWidth: 2,
            },
          ),
        );
        svg.appendChild(g);
      });
      return;
    }

    // derange 左侧信封台
    svg.appendChild(
      rc.rectangle(8, 8, 244, 134, {
        seed: 761,
        roughness: 0.8,
        stroke: "var(--line-strong)",
        strokeWidth: 1.4,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    const count = Math.min(derN, 6);
    const spacing = count > 1 ? 186 / (count - 1) : 0;
    const xOf = (i: number) => (count === 1 ? 130 : 37 + i * spacing);
    // 原位虚线 + 红叉（Step 1）
    for (let i = 0; i < count; i += 1) {
      const x = xOf(i);
      const nextX = xOf((i + 1) % count);
      const sameG = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "g",
      );
      sameG.setAttribute("data-der-same", String(i));
      sameG.appendChild(
        rc.line(x, 48, x, 98, {
          seed: 770 + i,
          roughness: 0.7,
          stroke: "var(--negative)",
          strokeWidth: 1.3,
          strokeLineDash: [3, 3],
        }),
      );
      // 叉号
      sameG.appendChild(
        rc.line(x - 5, 68, x + 5, 78, {
          seed: 780 + i,
          roughness: 0.8,
          stroke: "var(--accent)",
          strokeWidth: 2.2,
        }),
      );
      sameG.appendChild(
        rc.line(x + 5, 68, x - 5, 78, {
          seed: 790 + i,
          roughness: 0.8,
          stroke: "var(--accent)",
          strokeWidth: 2.2,
        }),
      );
      svg.appendChild(sameG);

      if (count >= 2) {
        const shiftG = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "g",
        );
        shiftG.setAttribute("data-der-shift", String(i));
        shiftG.appendChild(
          rc.line(x, 50, nextX, 96, {
            seed: 800 + i,
            roughness: 0.85,
            stroke: "var(--positive)",
            strokeWidth: 1.8,
          }),
        );
        svg.appendChild(shiftG);
      }
    }
  }, [tab, bundleGeom, gapSlots, gapGeom, dividerPositions, divGroupBounds, divGeom, derN]);

  // ── Rough.js 右侧环形桌 ──
  useEffect(() => {
    const svg = roughRingRef.current;
    if (!svg || tab !== "derange") return;
    svg.replaceChildren();
    const rc = rough.svg(svg);
    svg.appendChild(
      rc.rectangle(8, 8, 244, 134, {
        seed: 811,
        roughness: 0.8,
        stroke: "var(--line-strong)",
        strokeWidth: 1.4,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    svg.appendChild(
      rc.circle(130, 74, 88, {
        seed: 812,
        roughness: 1.0,
        stroke: "var(--line-strong)",
        strokeWidth: 1.8,
        strokeLineDash: [5, 4],
        fill: "var(--surface-2)",
        fillStyle: "solid",
      }),
    );
    const lockG = document.createElementNS("http://www.w3.org/2000/svg", "g");
    lockG.setAttribute("data-ring-lock", "");
    lockG.appendChild(
      rc.circle(130, 30, 32, {
        seed: 813,
        roughness: 1.0,
        stroke: "var(--accent)",
        strokeWidth: 2.2,
        fill: "var(--riso-butter)",
        fillStyle: "hachure",
        hachureGap: 6,
        fillWeight: 1,
      }),
    );
    svg.appendChild(lockG);
  }, [tab, derN]);

  // ── GSAP 时间线（严格包在 gsap.context() 内并 cleanup ctx.revert()）──
  useEffect(() => {
    const root = stageRootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          setProgress(tl.progress() * 100);
        },
        onComplete: () => {
          setPlaying(false);
          setStep(maxStep);
          setProgress(100);
        },
      });

      if (tab === "bundle") {
        // Step 0 -> Step 1: 捆绑成团
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-perm-bundle-box]",
            { opacity: 0, scale: 0.92, transformOrigin: "center center" },
            { opacity: 1, scale: 1, duration: 0.55, ease: "power2.out" },
            0.05,
          )
          .fromTo(
            "[data-perm-bundle-tag]",
            { opacity: 0, y: -6 },
            { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" },
            0.25,
          )
          .addLabel("step1", 1.0)
          // Step 1 -> Step 2: 整体外排（大捆与 B1 互换位置）
          .to(
            "[data-perm-bundle-group]",
            { x: bundleGeom.swapShiftX, duration: 0.75, ease: "power2.inOut" },
            1.05,
          )
          .to(
            "[data-perm-bundle-box]",
            { x: bundleGeom.swapShiftX, duration: 0.75, ease: "power2.inOut" },
            1.05,
          )
          .to(
            "[data-perm-bundle-tag]",
            { x: bundleGeom.swapShiftX, duration: 0.75, ease: "power2.inOut" },
            1.05,
          )
          .to(
            "[data-perm-b='0']",
            { x: -bundleGeom.bundleShiftLeft, duration: 0.75, ease: "power2.inOut" },
            1.05,
          )
          .fromTo(
            "[data-perm-swap-note]",
            { opacity: 0 },
            { opacity: 1, duration: 0.35 },
            1.35,
          )
          .addLabel("step2", 2.0)
          // Step 2 -> Step 3: 解捆内排（A1 与 Am 互换）
          .to("[data-perm-bundle-box]", { opacity: 0, duration: 0.3 }, 2.05)
          .fromTo(
            "[data-perm-unbundle-box]",
            { opacity: 0 },
            { opacity: 1, duration: 0.35 },
            2.1,
          )
          .to(
            "[data-perm-a='0']",
            { x: bundleGeom.firstInnerDelta, duration: 0.6, ease: "power2.inOut" },
            2.18,
          )
          .to(
            `[data-perm-a='${safeBundleM - 1}']`,
            { x: -bundleGeom.firstInnerDelta, duration: 0.6, ease: "power2.inOut" },
            2.18,
          )
          .fromTo(
            "[data-perm-inner-note]",
            { opacity: 0, y: 6 },
            { opacity: 1, y: 0, duration: 0.35 },
            2.45,
          )
          .addLabel("step3", 3.0);
      } else if (tab === "gap") {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-perm-subj]",
            { opacity: 0.55, y: 8 },
            {
              opacity: 1,
              y: 0,
              duration: 0.4,
              stagger: 0.08,
              ease: "power2.out",
            },
            0.08,
          )
          .addLabel("step1", 1.0)
          .fromTo(
            "[data-perm-gap-slot]",
            { opacity: 0, scaleY: 0.4, transformOrigin: "center bottom" },
            {
              opacity: 1,
              scaleY: 1,
              duration: 0.4,
              stagger: 0.07,
              ease: "power2.out",
            },
            1.05,
          )
          .fromTo(
            "[data-perm-gap-caret]",
            { opacity: 0 },
            { opacity: 1, duration: 0.3, stagger: 0.06 },
            1.2,
          )
          .addLabel("step2", 2.0);

        gapGeom.targetSlots.forEach((slotIdx, i) => {
          const dx = gapGeom.slotX(slotIdx) - gapGeom.trayX(i);
          tl.to(
            `[data-perm-insert='${i}']`,
            {
              x: dx,
              y: 79,
              duration: 0.6,
              ease: "power2.inOut",
            },
            2.05 + i * 0.1,
          );
        });
        tl.to("[data-perm-gap-caret]", { opacity: 0.18, duration: 0.3 }, 2.2)
          .fromTo(
            "[data-perm-gap-done]",
            { opacity: 0, y: 6 },
            { opacity: 1, y: 0, duration: 0.35 },
            2.55,
          )
          .addLabel("step3", 3.0);
      } else if (tab === "divider") {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-perm-ball-extra]",
            { opacity: 0, y: -22 },
            { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: "power2.out" },
            0.1,
          )
          .fromTo(
            "[data-perm-pre-tray]",
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.4 },
            0.15,
          )
          .fromTo(
            "[data-perm-gap-tick]",
            { opacity: 0 },
            { opacity: 1, duration: 0.3, stagger: 0.02 },
            0.35,
          )
          .addLabel("step1", 1.0)
          .fromTo(
            "[data-perm-divider]",
            { opacity: 0, y: -44 },
            {
              opacity: 1,
              y: 0,
              duration: 0.5,
              stagger: 0.12,
              ease: "bounce.out",
            },
            1.05,
          )
          .addLabel("step2", 2.0)
          .fromTo(
            "[data-perm-bracket]",
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.4, stagger: 0.08 },
            2.05,
          )
          .fromTo(
            "[data-perm-group-label]",
            { opacity: 0 },
            { opacity: 1, duration: 0.35, stagger: 0.08 },
            2.25,
          )
          .addLabel("step3", 3.0);
      } else {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-der-same]",
            { opacity: 0 },
            { opacity: 1, duration: 0.35, stagger: 0.06 },
            0.05,
          )
          .fromTo(
            "[data-der-shift]",
            { opacity: 0 },
            { opacity: 1, duration: 0.4, stagger: 0.08 },
            0.4,
          )
          .fromTo(
            "[data-ring-lock]",
            { opacity: 0, scale: 0.7, transformOrigin: "center center" },
            { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.6)" },
            0.3,
          )
          .addLabel("step1", 1.0)
          .fromTo(
            "[data-der-summary]",
            { opacity: 0.45, y: 6 },
            { opacity: 1, y: 0, duration: 0.45 },
            1.05,
          )
          .addLabel("step2", 2.0);
      }

      tl.pause(0);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [tab, bundleGeom, safeBundleM, gapGeom, divSub, divEffectiveN, derN, maxStep]);

  const jumpToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(maxStep, next));
    setStep(clamped);
    setPlaying(false);
    const tl = tlRef.current;
    if (!tl) return;
    const targetPct = maxStep === 0 ? 0 : (clamped / maxStep) * 100;
    setProgress(targetPct);
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.55, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      setPlaying(false);
      jumpToStep(safeStep >= maxStep ? 0 : safeStep + 1);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
    } else {
      if (tl.time() >= maxStep - 0.02) {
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
    const tl = tlRef.current;
    const sec = (clamped / 100) * maxStep;
    setStep(Math.round(sec));
    if (tl) tl.pause(sec);
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) return;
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

  const resetPlayback = () => {
    setPlaying(false);
    setStep(0);
    setProgress(0);
  };

  const derCount = Math.min(derN, 6);
  const derSpacing = derCount > 1 ? 186 / (derCount - 1) : 0;
  const derXOf = (i: number) => (derCount === 1 ? 130 : 37 + i * derSpacing);

  return (
    <section
      data-visual-lab="sl-perm-models"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 排列组合四大核心模型（GSAP + Rough.js）
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["bundle", "① 捆绑法"],
              ["gap", "② 插空法"],
              ["divider", "③ 隔板法"],
              ["derange", "④ 错排 & 环形"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                resetPlayback();
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none",
                tab === id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 统一播控条 */}
      <StepControlsBar
        steps={steps}
        step={safeStep}
        playing={playing}
        progress={progress}
        onTogglePlay={handleTogglePlay}
        onStep={jumpToStep}
        onSeek={handleSeek}
        onReplay={handleReplay}
      />

      <div ref={stageRootRef} className="space-y-3">
        {/* TAB 1: 捆绑法 */}
        {tab === "bundle" ? (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>总元素数 n</span>
                  <strong className="font-mono num text-ink">{bundleN} 个</strong>
                </span>
                <input
                  type="range"
                  min={4}
                  max={8}
                  step={1}
                  value={bundleN}
                  onChange={(e) => {
                    const nextN = Number(e.target.value);
                    setBundleN(nextN);
                    if (bundleM >= nextN) setBundleM(nextN - 1);
                    resetPlayback();
                  }}
                  aria-label="调整总元素数 n"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>

              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>必须相邻的元素数 m</span>
                  <strong className="font-mono num text-accent">
                    {safeBundleM} 个捆成 1 团
                  </strong>
                </span>
                <input
                  type="range"
                  min={2}
                  max={Math.min(4, bundleN - 1)}
                  step={1}
                  value={safeBundleM}
                  onChange={(e) => {
                    setBundleM(Number(e.target.value));
                    resetPlayback();
                  }}
                  aria-label="调整相邻元素数 m"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>
            </div>

            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={roughStageRef}
                  viewBox="0 0 560 166"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 166"
                  role="img"
                  aria-label="捆绑法动态演示舞台"
                  className="relative h-auto w-full"
                >
                  <text
                    data-perm-bundle-tag=""
                    x={bundleGeom.bundleBoxX + bundleGeom.bundleBoxW / 2}
                    y={34}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--accent)"
                  >
                    捆成 1 大整体（内部 {safeBundleM} 人）
                  </text>

                  <g data-perm-bundle-group="">
                    {bundleGeom.aItems.map((item, idx) => (
                      <g
                        key={item.id}
                        data-perm-a={String(idx)}
                      >
                        <rect
                          x={item.x}
                          y={58}
                          width={bundleGeom.unitW}
                          height={44}
                          rx="8"
                          fill="var(--accent)"
                          stroke="var(--line-strong)"
                          strokeWidth="1.6"
                        />
                        <text
                          x={item.x + bundleGeom.unitW / 2}
                          y={84}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="var(--accent-ink)"
                        >
                          {item.id}
                        </text>
                      </g>
                    ))}
                  </g>

                  {bundleGeom.bItems.map((item, idx) => (
                    <g key={item.id} data-perm-b={String(idx)}>
                      <rect
                        x={item.x}
                        y={58}
                        width={bundleGeom.unitW}
                        height={44}
                        rx="8"
                        fill="var(--surface)"
                        stroke="var(--line-strong)"
                        strokeWidth="1.6"
                      />
                      <text
                        x={item.x + bundleGeom.unitW / 2}
                        y={84}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        {item.id}
                      </text>
                    </g>
                  ))}

                  <text
                    data-perm-swap-note=""
                    x="280"
                    y="136"
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--mark)"
                  >
                    整体与 B₁ 互换示意：共 {bundleUnits} 个大单位自由全排 A({bundleUnits},{bundleUnits})
                  </text>
                  <text
                    data-perm-inner-note=""
                    x="280"
                    y="151"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--positive)"
                  >
                    松绑后内部 A₁ ↔ A{safeBundleM} 互换：再乘 A({safeBundleM},{safeBundleM}) = {bundleInner}
                  </text>
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 2
                    ? "border-mark bg-mark-soft/45"
                    : "border-line bg-surface-2/50",
                )}
              >
                <p className="text-2xs text-subtle">① 整体外部全排</p>
                <p className="mt-1 font-mono font-bold num text-ink">
                  A({bundleUnits}, {bundleUnits}) = {bundleUnits}! ={" "}
                  {bundleOuter.toLocaleString()}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 3
                    ? "border-accent bg-accent-soft/45"
                    : "border-accent/35 bg-accent-soft/20",
                )}
              >
                <p className="text-2xs text-subtle">② 捆绑内部松绑全排</p>
                <p className="mt-1 font-mono font-bold num text-accent">
                  A({safeBundleM}, {safeBundleM}) = {safeBundleM}! ={" "}
                  {bundleInner.toLocaleString()}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 3
                    ? "border-positive bg-positive-soft/55"
                    : "border-positive/40 bg-positive-soft/25",
                )}
              >
                <p className="text-2xs text-subtle">③ 分步相乘得总排法</p>
                <p className="mt-1 font-mono text-sm font-bold num text-positive">
                  {bundleOuter.toLocaleString()} × {bundleInner.toLocaleString()} ={" "}
                  {bundleTotal.toLocaleString()}
                </p>
              </div>
            </div>
          </>
        ) : null}

        {/* TAB 2: 插空法 */}
        {tab === "gap" ? (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>先排的其余元素 n</span>
                  <strong className="font-mono num text-ink">
                    {gapN} 个 ⇒ {gapSlots} 空位
                  </strong>
                </span>
                <input
                  type="range"
                  min={2}
                  max={6}
                  step={1}
                  value={gapN}
                  onChange={(e) => {
                    const nextN = Number(e.target.value);
                    setGapN(nextN);
                    if (gapM > nextN + 1) setGapM(nextN + 1);
                    resetPlayback();
                  }}
                  aria-label="调整先排元素数 n"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>

              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>不相邻的插入元素 m</span>
                  <strong className="font-mono num text-mark">
                    {safeGapM} 个（最多 {gapSlots} 个）
                  </strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={gapSlots}
                  step={1}
                  value={safeGapM}
                  onChange={(e) => {
                    setGapM(Number(e.target.value));
                    resetPlayback();
                  }}
                  aria-label="调整不相邻元素数 m"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={gapIdentical}
                onClick={() => {
                  setGapIdentical((v) => !v);
                  resetPlayback();
                }}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-2 rounded-control border px-3 text-xs font-medium transition-colors motion-reduce:transition-none",
                  gapIdentical
                    ? "border-mark bg-mark-soft text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-4 items-center justify-center rounded border text-2xs font-bold",
                    gapIdentical
                      ? "border-mark bg-mark text-mark-ink"
                      : "border-line-strong bg-surface text-transparent",
                  )}
                >
                  ✓
                </span>
                <span>
                  插入元素完全相同（改用组合 C({gapSlots}, {safeGapM})）
                </span>
              </button>
            </div>

            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={roughStageRef}
                  viewBox="0 0 560 184"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 184"
                  role="img"
                  aria-label="插空法动态演示舞台"
                  className="relative h-auto w-full"
                >
                  <text
                    x="86"
                    y="16"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="var(--subtle)"
                  >
                    待插托盘（Step 3 落入高亮空隙）
                  </text>

                  {/* ^ 空隙符号 */}
                  {Array.from({ length: gapSlots }, (_, s) => (
                    <g key={`caret-${s}`} data-perm-gap-caret="">
                      <text
                        x={gapGeom.slotX(s) + gapGeom.slotW / 2}
                        y={131}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="700"
                        fill="var(--mark)"
                      >
                        ^
                      </text>
                      <text
                        x={gapGeom.slotX(s) + gapGeom.slotW / 2}
                        y={162}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--subtle)"
                      >
                        {s + 1}
                      </text>
                    </g>
                  ))}

                  {/* 先排主体 O */}
                  {Array.from({ length: gapN }, (_, o) => (
                    <g key={`subj-${o}`} data-perm-subj="">
                      <rect
                        x={gapGeom.subjX(o)}
                        y={104}
                        width={gapGeom.slotW}
                        height={44}
                        rx="8"
                        fill="var(--surface)"
                        stroke="var(--line-strong)"
                        strokeWidth="1.8"
                      />
                      <text
                        x={gapGeom.subjX(o) + gapGeom.slotW / 2}
                        y={131}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        O{o + 1}
                      </text>
                    </g>
                  ))}

                  {/* 待插元素 X / ★（从 y=29 移至 y=108，位移 +79） */}
                  {Array.from({ length: safeGapM }, (_, i) => (
                    <g key={`ins-${i}`} data-perm-insert={String(i)}>
                      <rect
                        x={gapGeom.trayX(i)}
                        y={29}
                        width={gapGeom.slotW}
                        height={36}
                        rx="8"
                        fill="var(--mark)"
                        stroke="var(--line-strong)"
                        strokeWidth="1.5"
                      />
                      <text
                        x={gapGeom.trayX(i) + gapGeom.slotW / 2}
                        y={52}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="700"
                        fill="var(--mark-ink)"
                      >
                        {gapIdentical ? "★" : `X${i + 1}`}
                      </text>
                    </g>
                  ))}

                  <text
                    data-perm-gap-done=""
                    x="280"
                    y="176"
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--positive)"
                  >
                    任意两个插入元素之间至少隔着 1 个主体 O ✓
                  </text>
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 1
                    ? "border-accent bg-accent-soft/35"
                    : "border-line bg-surface-2/50",
                )}
              >
                <p className="text-2xs text-subtle">① 先排其余 n 个主体</p>
                <p className="mt-1 font-mono font-bold num text-ink">
                  A({gapN}, {gapN}) = {gapN}! = {gapOuter.toLocaleString()}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep >= 2
                    ? "border-mark bg-mark-soft/45"
                    : "border-mark/35 bg-mark-soft/20",
                )}
              >
                <p className="text-2xs text-subtle">
                  ② 从 {gapSlots} 空位选 {safeGapM} 个插入
                </p>
                <p className="mt-1 font-mono font-bold num text-mark">
                  {gapIdentical ? "C" : "A"}({gapSlots}, {safeGapM}) ={" "}
                  {gapInsert.toLocaleString()}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 3
                    ? "border-positive bg-positive-soft/55"
                    : "border-positive/40 bg-positive-soft/25",
                )}
              >
                <p className="text-2xs text-subtle">③ 总排法</p>
                <p className="mt-1 font-mono text-sm font-bold num text-positive">
                  {gapOuter.toLocaleString()} × {gapInsert.toLocaleString()} ={" "}
                  {gapTotal.toLocaleString()}
                </p>
              </div>
            </div>
          </>
        ) : null}

        {/* TAB 3: 隔板法 */}
        {tab === "divider" ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["standard", "标准型（每人 ≥ 1）"],
                  ["zero", "允许为 0（先借后分）"],
                  ["atleast", "至少 ≥ k（先发再分）"],
                ] as const
              ).map(([sub, label]) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    setDivSub(sub);
                    resetPlayback();
                  }}
                  className={cn(
                    "min-h-[44px] rounded-control border px-3 py-1 text-xs transition-colors motion-reduce:transition-none",
                    divSub === sub
                      ? "border-mark bg-mark-soft font-semibold text-mark"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              className={cn(
                "grid grid-cols-1 gap-3",
                divSub === "atleast" ? "md:grid-cols-3" : "md:grid-cols-2",
              )}
            >
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>相同元素总数 n</span>
                  <strong className="font-mono num text-ink">
                    {safeDivN} 个相同球
                  </strong>
                </span>
                <input
                  type="range"
                  min={minDivN}
                  max={14}
                  step={1}
                  value={safeDivN}
                  onChange={(e) => {
                    setDivN(Number(e.target.value));
                    resetPlayback();
                  }}
                  aria-label="调整相同元素总数 n"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>

              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>分给组数 / 人数 m</span>
                  <strong className="font-mono num text-accent">
                    {divM} 组（插 {divM - 1} 板）
                  </strong>
                </span>
                <input
                  type="range"
                  min={2}
                  max={5}
                  step={1}
                  value={divM}
                  onChange={(e) => {
                    const nextM = Number(e.target.value);
                    setDivM(nextM);
                    const reqMin =
                      divSub === "atleast"
                        ? nextM * divK
                        : divSub === "standard"
                          ? nextM
                          : 1;
                    if (divN < reqMin) setDivN(reqMin);
                    resetPlayback();
                  }}
                  aria-label="调整分组数 m"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>

              {divSub === "atleast" ? (
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>每人至少分 k 个</span>
                    <strong className="font-mono num text-mark">
                      k = {divK}
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={3}
                    step={1}
                    value={divK}
                    onChange={(e) => {
                      const nextK = Number(e.target.value);
                      setDivK(nextK);
                      if (divN < divM * nextK) setDivN(divM * nextK);
                      resetPlayback();
                    }}
                    aria-label="调整下限 k"
                    className="min-h-[44px] w-full accent-accent"
                  />
                </label>
              ) : null}
            </div>

            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={roughStageRef}
                  viewBox="0 0 560 188"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 188"
                  role="img"
                  aria-label="隔板法分堆动态演示舞台"
                  className="relative h-auto w-full"
                >
                  {divSub === "atleast" ? (
                    <g data-perm-pre-tray="">
                      <rect
                        x="110"
                        y="18"
                        width="340"
                        height="30"
                        rx="6"
                        fill="var(--mark-soft)"
                        stroke="var(--mark)"
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                      />
                      <text
                        x="280"
                        y="37"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--mark)"
                      >
                        预发区：已先给 {divM} 人各发 {divK - 1} 球（共{" "}
                        {divM * (divK - 1)} 球），余 {divEffectiveN} 球走隔板
                      </text>
                    </g>
                  ) : divSub === "zero" ? (
                    <text
                      data-perm-pre-tray=""
                      x="280"
                      y="36"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--accent)"
                    >
                      先借 {divM} 个虚球（虚线圆）凑足 {divEffectiveN} 球 → 分完各还 1 球
                    </text>
                  ) : (
                    <text
                      x="280"
                      y="36"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--subtle)"
                    >
                      标准型：{divEffectiveN} 个球内部共 {divEffectiveN - 1} 个空隙（不含两端）
                    </text>
                  )}

                  {/* 内部空隙小刻度 */}
                  {Array.from({ length: Math.max(0, divEffectiveN - 1) }, (_, g) => {
                    const gx = (divGeom.cx(g) + divGeom.cx(g + 1)) / 2;
                    return (
                      <line
                        key={`tick-${g}`}
                        data-perm-gap-tick=""
                        x1={gx}
                        y1={84}
                        x2={gx}
                        y2={114}
                        stroke="var(--line-strong)"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                        opacity={0.45}
                      />
                    );
                  })}

                  {/* 球体 */}
                  {Array.from({ length: divEffectiveN }, (_, idx) => {
                    const isBorrowed = divSub === "zero" && idx >= safeDivN;
                    return (
                      <g
                        key={`ball-${idx}`}
                        data-perm-ball-extra={isBorrowed ? "" : undefined}
                      >
                        <circle
                          cx={divGeom.cx(idx)}
                          cy={99}
                          r={divGeom.r}
                          fill={isBorrowed ? "var(--accent-soft)" : "var(--ink)"}
                          stroke={
                            isBorrowed ? "var(--accent)" : "var(--line-strong)"
                          }
                          strokeWidth={isBorrowed ? 2 : 1}
                          strokeDasharray={isBorrowed ? "3 2" : undefined}
                        />
                        {isBorrowed ? (
                          <text
                            x={divGeom.cx(idx)}
                            y={103}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="var(--accent)"
                          >
                            +1
                          </text>
                        ) : null}
                      </g>
                    );
                  })}

                  {/* 分堆数量标签 */}
                  {divGroupBounds.map((b, idx) => {
                    const midX = (divGeom.cx(b.start) + divGeom.cx(b.end)) / 2;
                    const actualLabel =
                      divSub === "zero"
                        ? `实${Math.max(0, b.count - 1)}`
                        : divSub === "atleast"
                          ? `共${b.count + (divK - 1)}`
                          : `${b.count}个`;
                    return (
                      <text
                        key={`gl-${idx}`}
                        data-perm-group-label=""
                        x={midX}
                        y={162}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        组{idx + 1}·{actualLabel}
                      </text>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
                <p className="text-2xs text-subtle">转化为标准隔板式</p>
                <p className="mt-1 font-mono font-bold num text-ink">
                  {divSub === "standard"
                    ? `C(${safeDivN} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                    : divSub === "zero"
                      ? `C(${safeDivN} + ${divM} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                      : `n' = ${safeDivN} − ${divM}×${divK - 1} = ${divEffectiveN} ⇒ C(${divEffectiveN - 1}, ${divM - 1})`}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-control border p-2.5 text-xs transition-colors motion-reduce:transition-none",
                  safeStep === 3
                    ? "border-positive bg-positive-soft/55"
                    : "border-positive/40 bg-positive-soft/25",
                )}
              >
                <p className="text-2xs text-subtle">分配方案总数</p>
                <p className="mt-1 font-mono text-base font-bold num text-positive">
                  {divAns.toLocaleString()} 种
                </p>
              </div>
            </div>
          </>
        ) : null}

        {/* TAB 4: 错位重排 & 环形排列 */}
        {tab === "derange" ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-2xs text-subtle">选择元素个数 n：</span>
              {[1, 2, 3, 4, 5, 6].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setDerN(val);
                    resetPlayback();
                  }}
                  className={cn(
                    "min-h-[44px] min-w-[52px] rounded-control border px-2.5 py-1 font-mono text-xs font-semibold num transition-colors motion-reduce:transition-none",
                    derN === val
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  n = {val}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Left: 错位重排 */}
              <div className="space-y-2.5 rounded-control border border-line bg-surface-2/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    ① 错位重排 Dₙ（全不归原位）
                  </span>
                  <span className="font-mono text-sm font-bold num text-accent">
                    D{derN} = {derVal}
                  </span>
                </div>

                <div className="relative mx-auto w-full max-w-[260px]">
                  <svg
                    ref={roughStageRef}
                    viewBox="0 0 260 150"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                  <svg
                    viewBox="0 0 260 150"
                    role="img"
                    aria-label="错位重排连线示意图"
                    className="relative h-auto w-full"
                  >
                    {Array.from({ length: derCount }, (_, i) => {
                      const x = derXOf(i);
                      return (
                        <g key={i}>
                          <rect
                            x={x - 13}
                            y={22}
                            width={26}
                            height={24}
                            rx="5"
                            fill="var(--surface-2)"
                            stroke="var(--line-strong)"
                            strokeWidth="1.4"
                          />
                          <text
                            x={x}
                            y={38}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill="var(--ink)"
                          >
                            信{i + 1}
                          </text>
                          <rect
                            x={x - 13}
                            y={100}
                            width={26}
                            height={24}
                            rx="5"
                            fill="var(--mark-soft)"
                            stroke="var(--mark)"
                            strokeWidth="1.4"
                          />
                          <text
                            x={x}
                            y={116}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill="var(--mark)"
                          >
                            封{i + 1}
                          </text>
                        </g>
                      );
                    })}
                    <text
                      x="130"
                      y="138"
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--subtle)"
                    >
                      红叉 = 禁归原位 · 绿线 = 一种合法错排
                    </text>
                  </svg>
                </div>

                <div
                  data-der-summary=""
                  className="grid grid-cols-5 gap-1.5 text-center font-mono text-2xs num"
                >
                  {[1, 2, 3, 4, 5].map((k) => (
                    <div
                      key={k}
                      className={cn(
                        "rounded border px-1.5 py-1.5",
                        derN === k
                          ? "border-accent bg-accent-soft font-bold text-accent"
                          : "border-line bg-surface text-muted",
                      )}
                    >
                      <div>D{k}</div>
                      <div className="text-xs font-bold">
                        {DERANGEMENT_TABLE[k]}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="font-mono text-2xs num text-muted">
                  {derN <= 2
                    ? "必背口诀：D₁=0，D₂=1，D₃=2，D₄=9，D₅=44（考场直接秒代！）"
                    : `递推验证：D${derN} = (${derN}−1)×(D${derN - 1} + D${derN - 2}) = ${derN - 1}×(${DERANGEMENT_TABLE[derN - 1]} + ${DERANGEMENT_TABLE[derN - 2]}) = ${derVal}`}
                </p>

                <div className="rounded border border-line bg-surface px-2.5 py-2 text-2xs text-muted">
                  <strong className="text-ink">考场高频组合：</strong>
                  {derN >= 3
                    ? `${derN} 封信恰有 1 封贴对 = C(${derN}, 1) × D${derN - 1} = ${derN} × ${DERANGEMENT_TABLE[derN - 1]} = ${derN * (DERANGEMENT_TABLE[derN - 1] ?? 0)} 种`
                    : "选 n ≥ 3 可查看「恰有 k 封贴对 = C(n,k)·Dₙ₋ₖ」演练。"}
                </div>
              </div>

              {/* Right: 环形排列 */}
              <div className="space-y-2.5 rounded-control border border-line bg-surface-2/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                    <Lock className="size-3.5 text-mark" aria-hidden />
                    ② 环形排列 Qₙ = (n − 1)!
                  </span>
                  <span className="font-mono text-sm font-bold num text-mark">
                    ({derN} − 1)! = {ringVal}
                  </span>
                </div>

                <div className="relative mx-auto w-full max-w-[260px]">
                  <svg
                    ref={roughRingRef}
                    viewBox="0 0 260 150"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                  <svg
                    viewBox="0 0 260 150"
                    role="img"
                    aria-label="环形排列固定 1 人示意图"
                    className="relative h-auto w-full"
                  >
                    {Array.from({ length: derN }, (_, i) => {
                      const angle = (i / derN) * 2 * Math.PI - Math.PI / 2;
                      const cx = 130 + 44 * Math.cos(angle);
                      const cy = 74 + 44 * Math.sin(angle);
                      const isPinned = i === 0;
                      return (
                        <g key={i}>
                          <circle
                            cx={cx}
                            cy={cy}
                            r="12"
                            fill={isPinned ? "var(--accent)" : "var(--surface)"}
                            stroke={isPinned ? "var(--accent)" : "var(--mark)"}
                            strokeWidth="2"
                          />
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="700"
                            fill={
                              isPinned ? "var(--accent-ink)" : "var(--ink)"
                            }
                          >
                            {isPinned ? "定1" : i + 1}
                          </text>
                        </g>
                      );
                    })}
                    <text
                      x="130"
                      y="71"
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--subtle)"
                    >
                      固定 1 号
                    </text>
                    <text
                      x="130"
                      y="85"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--mark)"
                    >
                      余 {Math.max(0, derN - 1)} 人全排
                    </text>
                  </svg>
                </div>

                <p
                  data-der-summary=""
                  className="font-mono text-2xs num text-muted"
                >
                  直线全排 {derN}! = {linearVal}，因旋转 {derN} 次同构 ⇒ 环形 ={" "}
                  {linearVal} ÷ {derN} ={" "}
                  <strong className="text-ink">{ringVal}</strong>
                </p>

                <div className="rounded border border-line bg-surface px-2.5 py-2 text-2xs text-muted">
                  <strong className="text-ink">避坑提示：</strong>
                  环形只消旋转重复（÷n）；若是串珠子可正反翻折，还要再除以 2。
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
