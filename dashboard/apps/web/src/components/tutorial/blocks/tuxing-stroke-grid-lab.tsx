"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import {
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  Pause,
  PenTool,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

export type TuxingExtraVisualLabKind = "tx-stroke-grid-lab";

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  degree: number;
}

interface StrokeShape {
  id: string;
  name: string;
  desc: string;
  basePaths: string[];
  stroke1: {
    d: string;
    label: string;
    drawEnd: number; // timeline seconds
    midStop?: number; // optional intermediate stop ratio on stroke1 (e.g. ri top half)
  };
  stroke2?: {
    d: string;
    hintD: string;
    trapNode: { x: number; y: number; reason: string };
    liftStart: number;
    totalEnd: number;
  };
  totalDuration: number;
  stepTimes: readonly [number, number, number, number];
  stepCaptions: readonly [string, string, string, string];
  nodes: NodeSpec[];
}

const STROKE_SHAPES: readonly StrokeShape[] = [
  {
    id: "ri",
    name: "日字形（1 笔）",
    desc: "只有中间横线两端各引出 3 条线（2 个奇点）→ 2 ÷ 2 = 1 笔画！",
    basePaths: [
      "M 90 30 L 210 30 L 210 150 L 90 150 Z",
      "M 90 90 L 210 90",
    ],
    stroke1: {
      d: "M 90 90 L 90 30 L 210 30 L 210 90 L 210 150 L 90 150 L 90 90 L 210 90",
      label: "第 1 笔（全程不抬笔）",
      drawEnd: 3.6,
      midStop: 0.4,
    },
    totalDuration: 3.6,
    stepTimes: [0, 1.44, 2.88, 3.6],
    stepCaptions: [
      "起点就位：左右中点各引 3 条线（2 奇点），必从一奇点下笔、另一奇点收尾。",
      "第 1 笔推进：从左奇点沿上框绕至右奇点，途经偶点一进一出绝不堵路。",
      "继续绕底框：沿右→下→左回到左奇点，墨笔依然连续不断。",
      "穿中横收官：从左奇点直达右奇点，7 段线条 1 笔完稿，0 次抬笔！",
    ],
    nodes: [
      { id: "n1", x: 90, y: 30, degree: 2 },
      { id: "n2", x: 210, y: 30, degree: 2 },
      { id: "n3", x: 90, y: 90, degree: 3 },
      { id: "n4", x: 210, y: 90, degree: 3 },
      { id: "n5", x: 90, y: 150, degree: 2 },
      { id: "n6", x: 210, y: 150, degree: 2 },
    ],
  },
  {
    id: "tian",
    name: "田字形（2 笔）",
    desc: "四边中点各引出 3 条线（4 个奇点），中心十字点引出 4 条线（偶点！）→ 4 ÷ 2 = 2 笔画。",
    basePaths: [
      "M 90 30 L 210 30 L 210 150 L 90 150 Z",
      "M 90 90 L 210 90",
      "M 150 30 L 150 150",
    ],
    stroke1: {
      d: "M 90 90 L 90 30 L 210 30 L 210 150 L 90 150 L 90 90 L 210 90",
      label: "第 1 笔（外框 + 中横）",
      drawEnd: 2.0,
      midStop: 0.8,
    },
    stroke2: {
      d: "M 150 30 L 150 150",
      hintD: "M 150 30 L 150 150",
      trapNode: {
        x: 210,
        y: 90,
        reason: "右奇点 3 条线已走满，中竖未画必须抬笔！",
      },
      liftStart: 2.8,
      totalEnd: 4.0,
    },
    totalDuration: 4.0,
    stepTimes: [0, 1.6, 2.8, 4.0],
    stepCaptions: [
      "起点就位：四边中点各 3 线（4 奇点），中心十字为 4 线偶点。",
      "第 1 笔绕外框：从左奇点顺时针绕回左奇点，外框 4 边一笔封闭。",
      "受阻右奇点：穿中横抵达右奇点后 3 线全耗尽，中竖断开只能抬笔换第 2 笔！",
      "第 2 笔补中竖：青绿墨笔从上奇点直下底奇点，4 ÷ 2 = 2 笔完稿。",
    ],
    nodes: [
      { id: "n1", x: 90, y: 30, degree: 2 },
      { id: "n2", x: 150, y: 30, degree: 3 },
      { id: "n3", x: 210, y: 30, degree: 2 },
      { id: "n4", x: 90, y: 90, degree: 3 },
      { id: "n5", x: 150, y: 90, degree: 4 },
      { id: "n6", x: 210, y: 90, degree: 3 },
      { id: "n7", x: 90, y: 150, degree: 2 },
      { id: "n8", x: 150, y: 150, degree: 3 },
      { id: "n9", x: 210, y: 150, degree: 2 },
    ],
  },
  {
    id: "ant",
    name: "出头十字（2 笔）",
    desc: "4 个自由端点各引出 1 条线（1 是奇数，端点必算奇点！），中心引 4 线为偶点 → 4 奇点 = 2 笔画。",
    basePaths: ["M 70 90 L 230 90", "M 150 20 L 150 160"],
    stroke1: {
      d: "M 70 90 L 230 90",
      label: "第 1 笔（横线）",
      drawEnd: 1.2,
    },
    stroke2: {
      d: "M 150 20 L 150 160",
      hintD: "M 150 20 L 150 160",
      trapNode: {
        x: 230,
        y: 90,
        reason: "右端点只连 1 条线（奇点死胡同），必须抬笔！",
      },
      liftStart: 2.2,
      totalEnd: 3.6,
    },
    totalDuration: 3.6,
    stepTimes: [0, 1.2, 2.2, 3.6],
    stepCaptions: [
      "起点就位：4 个自由端点各引 1 线（端点必为奇点），中心十字为 4 线偶点。",
      "第 1 笔走横线：从左端点穿过中心偶点抵达右端点。",
      "受阻端点：右端点无第二条线可出（1 度奇点死胡同），必须抬笔！",
      "第 2 笔补竖线：抬笔至上端点直下底端点，4 奇点 ÷ 2 = 2 笔完稿。",
    ],
    nodes: [
      { id: "n1", x: 70, y: 90, degree: 1 },
      { id: "n2", x: 230, y: 90, degree: 1 },
      { id: "n3", x: 150, y: 20, degree: 1 },
      { id: "n4", x: 150, y: 160, degree: 1 },
      { id: "n5", x: 150, y: 90, degree: 4 },
    ],
  },
];

// 16 宫格 SVG 几何参数
const CELL = 48;
const GAP = 8;
const PAD = 16;
const BOARD_SIZE = PAD * 2 + CELL * 4 + GAP * 3; // 248

function cellOrigin(idx: number): { x: number; y: number } {
  const col = idx % 4;
  const row = Math.floor(idx / 4);
  return {
    x: PAD + col * (CELL + GAP),
    y: PAD + row * (CELL + GAP),
  };
}

function cellCenter(idx: number): { x: number; y: number } {
  const o = cellOrigin(idx);
  return { x: o.x + CELL / 2, y: o.y + CELL / 2 };
}

const OUTER_RING = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4] as const;
const INNER_RING = [5, 6, 10, 9] as const;

type GridMode = "ring" | "wrap-bounce";

// 穿墙 + 折返模式帧序列（中 4 格个数：0 → 2 → 2 → 0 → 1，波动明显）
const WRAP_ROW_FRAMES = [4, 5, 6, 7, 4] as const;
const BOUNCE_COL_FRAMES = [2, 6, 10, 14, 10] as const;

const RING_CAPTIONS: readonly string[] = [
  "图 1（起点）：外圈 2 黑块（红），内圈 1 黑块（黄）；中 4 格 = 1。",
  "图 2：外圈沿边框顺时针各滑 2 格（拐角不跳斜线），内圈逆时针滑 1 格。",
  "图 3：内外圈独立轮转，中 4 格始终保持 1 个黑块（恒定铁律）。",
  "图 4：继续按「外 +2 CW / 内 −1 CCW」推进，准备预测问号图。",
  "问号 ?：外 2 黑块落于左下/左上，内 1 黑块回归左上内格，中 4 格仍为 1！",
];

const WRAP_CAPTIONS: readonly string[] = [
  "图 1（起点）：「穿」在左壁（中 4 格外），「折」在顶壁；中 4 格 = 0。",
  "图 2：「穿」向右进中 4 格，「折」向下进中 4 格；中 4 格跃升至 2。",
  "图 3：两者都在中 4 格内继续横竖前进；中 4 格 = 2。",
  "图 4：「穿」抵右壁准备穿墙，「折」触底壁（下步反弹）；中 4 格跌回 0。",
  "问号 ?：「穿」从右壁穿墙回左壁，「折」触底反弹向上；中 4 格 = 1！",
];

function computeGridInnerCount(mode: GridMode, frame: number): number {
  const f = Math.max(0, Math.min(4, frame));
  if (mode === "ring") return 1;
  const wrapCell = WRAP_ROW_FRAMES[f]!;
  const bounceCell = BOUNCE_COL_FRAMES[f]!;
  let count = 0;
  if ((INNER_RING as readonly number[]).includes(wrapCell)) count += 1;
  if ((INNER_RING as readonly number[]).includes(bounceCell)) count += 1;
  return count;
}

function getNearestStep(progress: number, times: readonly number[], total: number): number {
  const sec = progress * total;
  let best = 0;
  let minDiff = Infinity;
  for (let i = 0; i < times.length; i += 1) {
    const diff = Math.abs(times[i]! - sec);
    if (diff < minDiff) {
      minDiff = diff;
      best = i;
    }
  }
  return best;
}

export function TuxingStrokeGridLab() {
  const [tab, setTab] = useState<"stroke" | "grid16">("stroke");
  const [shapeIdx, setShapeIdx] = useState(0);
  const [markedIds, setMarkedIds] = useState<string[]>([]);

  // ── 一笔画演播状态 ──
  const strokeRootRef = useRef<HTMLDivElement | null>(null);
  const strokeTlRef = useRef<gsap.core.Timeline | null>(null);
  const [strokePlaying, setStrokePlaying] = useState(false);
  const [strokeProgress, setStrokeProgress] = useState(0); // 0..100
  const [strokeStep, setStrokeStep] = useState(0); // 0..3
  const strokeSeekId = useId();

  // ── 16 宫格演播状态 ──
  const gridRootRef = useRef<HTMLDivElement | null>(null);
  const gridTlRef = useRef<gsap.core.Timeline | null>(null);
  const [gridMode, setGridMode] = useState<GridMode>("ring");
  const [gridPlaying, setGridPlaying] = useState(false);
  const [gridProgress, setGridProgress] = useState(0); // 0..100
  const [gridStep, setGridStep] = useState(0); // 0..4
  const gridSeekId = useId();

  const shape = STROKE_SHAPES[shapeIdx] ?? STROKE_SHAPES[0]!;
  const trueOddIds = shape.nodes
    .filter((n) => n.degree % 2 === 1)
    .map((n) => n.id);
  const allFound =
    trueOddIds.length === markedIds.length &&
    trueOddIds.every((id) => markedIds.includes(id));

  const toggleNode = (id: string) => {
    setMarkedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // 构建一笔画 GSAP 时间线（随形状切换重建，严格 gsap.context 清理）
  useEffect(() => {
    if (tab !== "stroke") return;
    const root = strokeRootRef.current;
    if (!root) return;

    gsap.registerPlugin(DrawSVGPlugin);
    const activeShape = STROKE_SHAPES[shapeIdx] ?? STROKE_SHAPES[0]!;
    const reduced = prefersReducedMotion();

    const ctx = gsap.context(() => {
      const s1 = root.querySelector<SVGPathElement>("[data-stroke='1']");
      const s2 = root.querySelector<SVGPathElement>("[data-stroke='2']");
      const hint2 = root.querySelector<SVGPathElement>("[data-stroke-hint='2']");
      const trapRing = root.querySelector<SVGCircleElement>("[data-trap-ring]");
      const trapBadge = root.querySelector<SVGGElement>("[data-trap-badge]");
      const baseGroup = root.querySelector<SVGGElement>("[data-base-paths]");

      if (s1) gsap.set(s1, { drawSVG: "0%" });
      if (s2) gsap.set(s2, { drawSVG: "0%" });
      if (hint2) gsap.set(hint2, { opacity: 0 });
      if (trapRing) gsap.set(trapRing, { opacity: 0, attr: { r: 10 } });
      if (trapBadge) gsap.set(trapBadge, { opacity: 0 });
      if (baseGroup) gsap.set(baseGroup, { opacity: 1 });

      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          const p = tl.progress();
          setStrokeProgress(Math.round(p * 100));
          setStrokeStep(
            getNearestStep(p, activeShape.stepTimes, activeShape.totalDuration),
          );
        },
        onComplete: () => {
          setStrokePlaying(false);
        },
      });

      if (baseGroup) {
        tl.to(baseGroup, { opacity: 0.25, duration: 0.2, ease: "none" }, 0);
      }

      if (s1) {
        tl.to(
          s1,
          { drawSVG: "100%", duration: activeShape.stroke1.drawEnd, ease: "none" },
          0,
        );
      }

      if (activeShape.stroke2 && s2) {
        const pauseStart = activeShape.stroke1.drawEnd;
        const pauseLen = activeShape.stroke2.liftStart - pauseStart;

        if (hint2) {
          tl.to(hint2, { opacity: 0.95, duration: 0.22, ease: "power1.out" }, pauseStart);
          tl.to(hint2, { opacity: 0, duration: 0.18 }, activeShape.stroke2.liftStart);
        }
        if (trapBadge) {
          tl.to(trapBadge, { opacity: 1, duration: 0.2 }, pauseStart);
          tl.to(trapBadge, { opacity: 0, duration: 0.2 }, activeShape.stroke2.liftStart + 0.1);
        }
        if (trapRing) {
          if (reduced) {
            tl.set(trapRing, { opacity: 0.95, attr: { r: 18 } }, pauseStart);
            tl.set(trapRing, { opacity: 0 }, activeShape.stroke2.liftStart + 0.1);
          } else {
            tl.to(trapRing, { opacity: 0.95, duration: 0.15 }, pauseStart);
            tl.to(
              trapRing,
              {
                attr: { r: 22 },
                opacity: 0.35,
                duration: pauseLen * 0.5,
                ease: "sine.inOut",
                yoyo: true,
                repeat: 1,
              },
              pauseStart + 0.05,
            );
            tl.to(
              trapRing,
              { opacity: 0, duration: 0.15 },
              activeShape.stroke2.liftStart + 0.1,
            );
          }
        }
        tl.to(
          s2,
          {
            drawSVG: "100%",
            duration: activeShape.stroke2.totalEnd - activeShape.stroke2.liftStart,
            ease: "none",
          },
          activeShape.stroke2.liftStart,
        );
      }

      strokeTlRef.current = tl;
    }, root);

    return () => {
      strokeTlRef.current = null;
      ctx.revert();
    };
  }, [tab, shapeIdx]);

  const jumpStrokeStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(3, nextIdx));
    const targetSec = shape.stepTimes[clamped]!;
    setStrokePlaying(false);
    setStrokeStep(clamped);
    setStrokeProgress(Math.round((targetSec / shape.totalDuration) * 100));
    const tl = strokeTlRef.current;
    if (!tl) return;
    tl.pause();
    if (prefersReducedMotion()) {
      tl.time(targetSec);
    } else {
      tl.tweenTo(targetSec, { duration: 0.45, ease: "power2.out" });
    }
  };

  const handleStrokeTogglePlay = () => {
    const tl = strokeTlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      // 减动效模式：不连续播放，直接按步离散推进
      const next = strokeStep >= 3 ? 0 : strokeStep + 1;
      jumpStrokeStep(next);
      return;
    }
    if (strokePlaying) {
      tl.pause();
      setStrokePlaying(false);
    } else {
      if (tl.progress() >= 0.995) {
        tl.time(0);
      }
      setStrokePlaying(true);
      tl.play();
    }
  };

  const handleStrokeSeek = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setStrokePlaying(false);
    setStrokeProgress(clamped);
    const tl = strokeTlRef.current;
    if (!tl) return;
    tl.pause();
    tl.progress(clamped / 100);
    setStrokeStep(
      getNearestStep(clamped / 100, shape.stepTimes, shape.totalDuration),
    );
  };

  const handleStrokeReplay = () => {
    const tl = strokeTlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      jumpStrokeStep(0);
      return;
    }
    tl.pause(0);
    setStrokeProgress(0);
    setStrokeStep(0);
    setStrokePlaying(true);
    tl.play(0);
  };

  // 构建 16 宫格 GSAP 平移时间线（含外圈沿边折线转弯 + 穿墙滑出淡入）
  useEffect(() => {
    if (tab !== "grid16") return;
    const root = gridRootRef.current;
    if (!root) return;

    const stepTimes = [0, 1, 2, 3, 4] as const;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          const p = tl.progress();
          setGridProgress(Math.round(p * 100));
          setGridStep(getNearestStep(p, stepTimes, 4));
        },
        onComplete: () => {
          setGridPlaying(false);
        },
      });

      if (gridMode === "ring") {
        const o1 = root.querySelector<SVGGElement>("[data-token='outer-1']");
        const o2 = root.querySelector<SVGGElement>("[data-token='outer-2']");
        const inn = root.querySelector<SVGGElement>("[data-token='inner']");

        const pO1Start = cellCenter(OUTER_RING[0]!);
        const pO2Start = cellCenter(OUTER_RING[4]!);
        const pInStart = cellCenter(INNER_RING[0]!);

        if (o1) gsap.set(o1, { x: pO1Start.x, y: pO1Start.y, opacity: 1 });
        if (o2) gsap.set(o2, { x: pO2Start.x, y: pO2Start.y, opacity: 1 });
        if (inn) gsap.set(inn, { x: pInStart.x, y: pInStart.y, opacity: 1 });

        for (let s = 0; s < 4; s += 1) {
          const t0 = s;
          // 外圈每次顺时针走 2 格：拆为 2 段 0.42s 直线沿边滑动，绝不抄斜角近路
          const o1Mid = cellCenter(OUTER_RING[(s * 2 + 1) % OUTER_RING.length]!);
          const o1End = cellCenter(OUTER_RING[(s * 2 + 2) % OUTER_RING.length]!);
          const o2Mid = cellCenter(OUTER_RING[(4 + s * 2 + 1) % OUTER_RING.length]!);
          const o2End = cellCenter(OUTER_RING[(4 + s * 2 + 2) % OUTER_RING.length]!);
          const inEnd = cellCenter(
            INNER_RING[(0 - (s + 1) + INNER_RING.length * 4) % INNER_RING.length]!,
          );

          if (o1) {
            tl.to(o1, { x: o1Mid.x, y: o1Mid.y, duration: 0.42, ease: "power1.inOut" }, t0 + 0.08);
            tl.to(o1, { x: o1End.x, y: o1End.y, duration: 0.42, ease: "power1.inOut" }, t0 + 0.5);
          }
          if (o2) {
            tl.to(o2, { x: o2Mid.x, y: o2Mid.y, duration: 0.42, ease: "power1.inOut" }, t0 + 0.08);
            tl.to(o2, { x: o2End.x, y: o2End.y, duration: 0.42, ease: "power1.inOut" }, t0 + 0.5);
          }
          if (inn) {
            tl.to(inn, { x: inEnd.x, y: inEnd.y, duration: 0.84, ease: "power1.inOut" }, t0 + 0.08);
          }
        }
      } else {
        const wrapTok = root.querySelector<SVGGElement>("[data-token='wrap']");
        const bounceTok = root.querySelector<SVGGElement>("[data-token='bounce']");
        const wrapCue = root.querySelector<SVGTextElement>("[data-wrap-cue]");
        const bounceCue = root.querySelector<SVGTextElement>("[data-bounce-cue]");

        const w0 = cellCenter(WRAP_ROW_FRAMES[0]!);
        const b0 = cellCenter(BOUNCE_COL_FRAMES[0]!);
        if (wrapTok) gsap.set(wrapTok, { x: w0.x, y: w0.y, opacity: 1 });
        if (bounceTok) gsap.set(bounceTok, { x: b0.x, y: b0.y, opacity: 1 });
        if (wrapCue) gsap.set(wrapCue, { opacity: 0 });
        if (bounceCue) gsap.set(bounceCue, { opacity: 0 });

        for (let s = 0; s < 4; s += 1) {
          const t0 = s;
          const bEnd = cellCenter(BOUNCE_COL_FRAMES[s + 1]!);
          if (bounceTok) {
            tl.to(
              bounceTok,
              { x: bEnd.x, y: bEnd.y, duration: 0.8, ease: "power2.inOut" },
              t0 + 0.1,
            );
          }
          if (bounceCue) {
            if (s === 3) {
              tl.to(bounceCue, { opacity: 1, duration: 0.2 }, t0 + 0.05);
            } else {
              tl.set(bounceCue, { opacity: 0 }, t0);
            }
          }

          if (wrapTok) {
            if (s < 3) {
              const wEnd = cellCenter(WRAP_ROW_FRAMES[s + 1]!);
              tl.to(
                wrapTok,
                { x: wEnd.x, y: wEnd.y, duration: 0.8, ease: "power2.inOut" },
                t0 + 0.1,
              );
            } else {
              // 第 4 步：从右壁滑出（淡出）→ 瞬移左壁外 → 滑入第 1 列（淡入）
              const wRight = cellCenter(7);
              const wLeft = cellCenter(4);
              tl.to(
                wrapTok,
                { x: wRight.x + 34, opacity: 0, duration: 0.36, ease: "power1.in" },
                t0 + 0.1,
              );
              if (wrapCue) {
                tl.to(wrapCue, { opacity: 1, duration: 0.2 }, t0 + 0.12);
              }
              tl.set(wrapTok, { x: wLeft.x - 34, opacity: 0 }, t0 + 0.48);
              tl.to(
                wrapTok,
                { x: wLeft.x, opacity: 1, duration: 0.4, ease: "power1.out" },
                t0 + 0.5,
              );
            }
          }
        }
      }

      gridTlRef.current = tl;
    }, root);

    return () => {
      gridTlRef.current = null;
      ctx.revert();
    };
  }, [tab, gridMode]);

  const jumpGridStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(4, nextIdx));
    setGridPlaying(false);
    setGridStep(clamped);
    setGridProgress(clamped * 25);
    const tl = gridTlRef.current;
    if (!tl) return;
    tl.pause();
    if (prefersReducedMotion()) {
      tl.time(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.55, ease: "power2.out" });
    }
  };

  const handleGridTogglePlay = () => {
    const tl = gridTlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      const next = gridStep >= 4 ? 0 : gridStep + 1;
      jumpGridStep(next);
      return;
    }
    if (gridPlaying) {
      tl.pause();
      setGridPlaying(false);
    } else {
      if (tl.progress() >= 0.995) {
        tl.time(0);
      }
      setGridPlaying(true);
      tl.play();
    }
  };

  const handleGridSeek = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setGridPlaying(false);
    setGridProgress(clamped);
    const tl = gridTlRef.current;
    if (!tl) return;
    tl.pause();
    tl.progress(clamped / 100);
    setGridStep(getNearestStep(clamped / 100, [0, 1, 2, 3, 4], 4));
  };

  const handleGridReplay = () => {
    const tl = gridTlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      jumpGridStep(0);
      return;
    }
    tl.pause(0);
    setGridProgress(0);
    setGridStep(0);
    setGridPlaying(true);
    tl.play(0);
  };

  const innerCount = computeGridInnerCount(gridMode, gridStep);
  const gridCaption = (gridMode === "ring" ? RING_CAPTIONS : WRAP_CAPTIONS)[gridStep]!;

  // 初始 token 位置（避免首帧闪烁到 0,0）
  const initO1 = cellCenter(OUTER_RING[0]!);
  const initO2 = cellCenter(OUTER_RING[4]!);
  const initIn = cellCenter(INNER_RING[0]!);
  const initWrap = cellCenter(WRAP_ROW_FRAMES[0]!);
  const initBounce = cellCenter(BOUNCE_COL_FRAMES[0]!);

  const outerLoopPath = useMemo(() => {
    const pts = OUTER_RING.map((idx) => cellCenter(idx));
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + " Z";
  }, []);

  const innerLoopPath = useMemo(() => {
    const pts = [INNER_RING[0], INNER_RING[3], INNER_RING[2], INNER_RING[1]].map((idx) =>
      cellCenter(idx),
    );
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + " Z";
  }, []);

  return (
    <section
      data-visual-lab="tx-stroke-grid-lab"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "stroke" ? (
              <PenTool className="size-3.5" aria-hidden />
            ) : (
              <Grid3X3 className="size-3.5" aria-hidden />
            )}
            交互教具 · 奇点走线演播 & 16 宫格轨迹实验室
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "stroke"
              ? "边点奇点自测 + 朱砂红一笔走线动态演示"
              : "16 宫格先数中 4 格：恒定绕内外圈，变化走横竖穿墙/折返"}
          </h3>
        </div>
        <div
          className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs"
          role="tablist"
          aria-label="切换实验模式"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "stroke"}
            onClick={() => {
              setStrokePlaying(false);
              setGridPlaying(false);
              setTab("stroke");
            }}
            className={cn(
              "tap-control rounded-full px-3 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "stroke"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            一笔画走线演播
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "grid16"}
            onClick={() => {
              setStrokePlaying(false);
              setGridPlaying(false);
              setTab("grid16");
            }}
            className={cn(
              "tap-control rounded-full px-3 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "grid16"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            16 宫格平移轨迹
          </button>
        </div>
      </div>

      {tab === "stroke" ? (
        <div ref={strokeRootRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {STROKE_SHAPES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setShapeIdx(idx);
                    setMarkedIds([]);
                    setStrokePlaying(false);
                    setStrokeProgress(0);
                    setStrokeStep(0);
                  }}
                  className={cn(
                    "riso-pill tap-control px-3 py-1 text-xs font-bold",
                    idx === shapeIdx
                      ? "bg-riso-butter text-riso-ink"
                      : "bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMarkedIds(trueOddIds)}
                className="riso-pill tap-control bg-riso-mint px-3 py-1 text-2xs font-bold text-riso-ink"
              >
                显示全部奇点
              </button>
              <button
                type="button"
                onClick={() => setMarkedIds([])}
                className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                清空标点
              </button>
            </div>
          </div>

          <div className="riso-card-sm bg-surface-2 p-4">
            <svg
              viewBox="0 -8 300 200"
              className="mx-auto w-full max-w-[360px]"
              role="img"
              aria-label={`${shape.name} 奇点标点与一笔画走线演播图`}
            >
              {/* 底层骨架 */}
              <g data-base-paths>
                {shape.basePaths.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="none"
                    stroke="var(--line-strong)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              {/* 第 2 笔剩余待画虚线提示（受阻时高亮） */}
              {shape.stroke2 ? (
                <path
                  data-stroke-hint="2"
                  d={shape.stroke2.hintD}
                  fill="none"
                  stroke="var(--riso-coral)"
                  strokeWidth="4"
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                  opacity={0}
                />
              ) : null}

              {/* 第 1 笔（朱砂红 DrawSVG） */}
              <path
                data-stroke="1"
                d={shape.stroke1.d}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* 第 2 笔（青绿 DrawSVG） */}
              {shape.stroke2 ? (
                <path
                  data-stroke="2"
                  d={shape.stroke2.d}
                  fill="none"
                  stroke="var(--mark)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* 奇点受阻脉冲环 */}
              {shape.stroke2 ? (
                <g pointerEvents="none">
                  <circle
                    data-trap-ring
                    cx={shape.stroke2.trapNode.x}
                    cy={shape.stroke2.trapNode.y}
                    r={12}
                    fill="none"
                    stroke="var(--riso-coral)"
                    strokeWidth="3"
                    opacity={0}
                  />
                  <g data-trap-badge opacity={0}>
                    <rect
                      x={Math.min(182, Math.max(8, shape.stroke2.trapNode.x - 48))}
                      y={shape.stroke2.trapNode.y - 36}
                      width="110"
                      height="20"
                      rx="10"
                      fill="var(--riso-coral)"
                      stroke="var(--line-strong)"
                      strokeWidth="1.5"
                    />
                    <text
                      x={Math.min(182, Math.max(8, shape.stroke2.trapNode.x - 48)) + 55}
                      y={shape.stroke2.trapNode.y - 22.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="var(--riso-ink)"
                    >
                      死胡同 · 必须抬笔!
                    </text>
                  </g>
                </g>
              ) : null}

              {/* 可点击节点（保留标点自测功能） */}
              {shape.nodes.map((n) => {
                const marked = markedIds.includes(n.id);
                const isOdd = n.degree % 2 === 1;
                return (
                  <g
                    key={n.id}
                    onClick={() => toggleNode(n.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleNode(n.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={
                      marked
                        ? `节点（已标记，${n.degree}条线，${isOdd ? "奇点" : "偶点"}），点击取消`
                        : "点击标记此节点是否为奇点"
                    }
                    className="cursor-pointer"
                  >
                    <circle cx={n.x} cy={n.y} r={26} fill="transparent" />
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={marked ? 12 : 9.5}
                      fill={
                        marked
                          ? isOdd
                            ? "var(--riso-coral)"
                            : "var(--riso-butter)"
                          : "var(--surface)"
                      }
                      stroke="var(--line-strong)"
                      strokeWidth="2"
                    />
                    <text
                      x={n.x}
                      y={n.y + 3.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill={marked ? "var(--riso-ink)" : "var(--ink)"}
                    >
                      {marked ? `${n.degree}线` : "?"}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-2xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-4 rounded-full bg-accent" />
                {shape.stroke1.label}
              </span>
              {shape.stroke2 ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-4 rounded-full bg-mark" />
                  第 2 笔（抬笔补齐）
                </span>
              ) : null}
              <span>提示：也可直接点击「?」节点自测奇偶性</span>
            </div>
          </div>

          {/* 标准播控条 */}
          <div className="riso-sheet space-y-2.5 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStrokeTogglePlay}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink"
              >
                {strokePlaying ? (
                  <>
                    <Pause className="size-3.5" aria-hidden />
                    暂停
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" aria-hidden />
                    播放
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => jumpStrokeStep(strokeStep - 1)}
                disabled={strokeStep <= 0}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                aria-label="上一步"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                上一步
              </button>
              <button
                type="button"
                onClick={() => jumpStrokeStep(strokeStep + 1)}
                disabled={strokeStep >= 3}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                aria-label="下一步"
              >
                下一步
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={handleStrokeReplay}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                重播
              </button>
              <span className="ml-auto rounded-full border border-line-strong bg-surface-2 px-2.5 py-0.5 font-mono text-2xs font-bold num text-ink">
                步骤 {strokeStep + 1} / 4
              </span>
            </div>

            <div className="flex items-center gap-3 text-2xs">
              <label htmlFor={strokeSeekId} className="shrink-0 font-medium text-subtle">
                走线进度
              </label>
              <input
                id={strokeSeekId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={strokeProgress}
                onChange={(e) => handleStrokeSeek(Number(e.target.value))}
                className="w-full"
              />
              <span className="w-10 shrink-0 text-right font-mono font-bold num text-ink">
                {strokeProgress}%
              </span>
            </div>

            <p className="text-xs leading-5 text-ink" aria-live="polite">
              {shape.stepCaptions[strokeStep]}
            </p>
          </div>

          <div
            className={cn(
              "rounded-card border-2 border-line-strong p-3.5 text-xs",
              allFound ? "bg-riso-mint/35 text-ink" : "bg-surface text-muted",
            )}
          >
            <p className="font-bold num text-ink">
              已标记 {markedIds.length} 个点（真实奇点数：{trueOddIds.length} → 最少{" "}
              {Math.max(1, trueOddIds.length / 2)} 笔画）
              {allFound ? " · 全部奇点精准命中！" : ""}
            </p>
            <p className="mt-1">{shape.desc}</p>
          </div>
        </div>
      ) : (
        <div ref={gridRootRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setGridPlaying(false);
                  setGridMode("ring");
                  setGridStep(0);
                  setGridProgress(0);
                }}
                className={cn(
                  "riso-pill tap-control px-3 py-1 text-xs font-bold",
                  gridMode === "ring"
                    ? "bg-riso-mint text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                内外圈绕圈（中 4 格恒定）
              </button>
              <button
                type="button"
                onClick={() => {
                  setGridPlaying(false);
                  setGridMode("wrap-bounce");
                  setGridStep(0);
                  setGridProgress(0);
                }}
                className={cn(
                  "riso-pill tap-control px-3 py-1 text-xs font-bold",
                  gridMode === "wrap-bounce"
                    ? "bg-riso-butter text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                横竖穿墙与折返（中 4 格变化）
              </button>
            </div>
            <span className="rounded-full border-[1.5px] border-line-strong bg-surface-2 px-2.5 py-0.5 font-mono text-2xs font-bold num text-ink">
              当前中 4 格 = {innerCount}（
              {gridMode === "ring" ? "恒定 1 → 内外分开" : "0→2→2→0→1 → 横竖"}）
            </span>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {[0, 1, 2, 3, 4].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => jumpGridStep(s)}
                className={cn(
                  "riso-pill tap-control px-3 py-1 font-mono text-xs font-bold num",
                  gridStep === s
                    ? "bg-riso-butter text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                {s === 4 ? "问号 ?" : `图 ${s + 1}`}
              </button>
            ))}
          </div>

          <div className="riso-card-sm bg-surface-2 p-4">
            <svg
              viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
              className="mx-auto w-full max-w-[272px]"
              role="img"
              aria-label={
                gridMode === "ring"
                  ? "16 宫格内外圈平移轨迹演示"
                  : "16 宫格横竖穿墙与折返轨迹演示"
              }
            >
              <defs>
                <clipPath id="tx-grid16-clip">
                  <rect
                    x={PAD - 2}
                    y={PAD - 2}
                    width={BOARD_SIZE - PAD * 2 + 4}
                    height={BOARD_SIZE - PAD * 2 + 4}
                    rx="10"
                  />
                </clipPath>
              </defs>

              {/* 棋盘 16 格 */}
              {Array.from({ length: 16 }, (_, idx) => {
                const o = cellOrigin(idx);
                const isInner = (INNER_RING as readonly number[]).includes(idx);
                return (
                  <rect
                    key={idx}
                    x={o.x}
                    y={o.y}
                    width={CELL}
                    height={CELL}
                    rx="8"
                    fill={isInner ? "var(--mark-soft)" : "var(--surface)"}
                    stroke={isInner ? "var(--mark)" : "var(--line-strong)"}
                    strokeWidth={isInner ? "1.8" : "1.4"}
                  />
                );
              })}

              {/* 轨迹导引虚线 */}
              {gridMode === "ring" ? (
                <g pointerEvents="none" opacity={0.65}>
                  <path
                    d={outerLoopPath}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="1.6"
                    strokeDasharray="4 4"
                  />
                  <path
                    d={innerLoopPath}
                    fill="none"
                    stroke="var(--mark)"
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                  />
                </g>
              ) : (
                <g pointerEvents="none" opacity={0.7}>
                  <line
                    x1={PAD}
                    y1={cellCenter(4).y}
                    x2={BOARD_SIZE - PAD}
                    y2={cellCenter(4).y}
                    stroke="var(--accent)"
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                  />
                  <line
                    x1={cellCenter(2).x}
                    y1={PAD}
                    x2={cellCenter(2).x}
                    y2={BOARD_SIZE - PAD}
                    stroke="var(--warning)"
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                  />
                  <text
                    data-wrap-cue
                    x={BOARD_SIZE - 12}
                    y={cellCenter(4).y - 16}
                    textAnchor="end"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="var(--accent)"
                    opacity={0}
                  >
                    穿墙→左
                  </text>
                  <text
                    data-bounce-cue
                    x={cellCenter(14).x}
                    y={BOARD_SIZE - 4}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="var(--warning)"
                    opacity={0}
                  >
                    触底折返↑
                  </text>
                </g>
              )}

              {/* 动态滑动滑块（GSAP transform 驱动，clipPath 防穿墙溢出） */}
              <g clipPath="url(#tx-grid16-clip)">
                {gridMode === "ring" ? (
                  <>
                    <g
                      data-token="outer-1"
                      transform={`translate(${initO1.x}, ${initO1.y})`}
                    >
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx="7"
                        fill="var(--riso-coral)"
                        stroke="var(--line-strong)"
                        strokeWidth="2"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--riso-ink)"
                      >
                        外1
                      </text>
                    </g>
                    <g
                      data-token="outer-2"
                      transform={`translate(${initO2.x}, ${initO2.y})`}
                    >
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx="7"
                        fill="var(--riso-coral)"
                        stroke="var(--line-strong)"
                        strokeWidth="2"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--riso-ink)"
                      >
                        外2
                      </text>
                    </g>
                    <g
                      data-token="inner"
                      transform={`translate(${initIn.x}, ${initIn.y})`}
                    >
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx="7"
                        fill="var(--riso-butter)"
                        stroke="var(--line-strong)"
                        strokeWidth="2"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--riso-ink)"
                      >
                        内
                      </text>
                    </g>
                  </>
                ) : (
                  <>
                    <g
                      data-token="wrap"
                      transform={`translate(${initWrap.x}, ${initWrap.y})`}
                    >
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx="7"
                        fill="var(--riso-coral)"
                        stroke="var(--line-strong)"
                        strokeWidth="2"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--riso-ink)"
                      >
                        穿
                      </text>
                    </g>
                    <g
                      data-token="bounce"
                      transform={`translate(${initBounce.x}, ${initBounce.y})`}
                    >
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx="7"
                        fill="var(--riso-butter)"
                        stroke="var(--line-strong)"
                        strokeWidth="2"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--riso-ink)"
                      >
                        折
                      </text>
                    </g>
                  </>
                )}
              </g>
            </svg>
          </div>

          {/* 16 宫格标准播控条 */}
          <div className="riso-sheet space-y-2.5 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGridTogglePlay}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink"
              >
                {gridPlaying ? (
                  <>
                    <Pause className="size-3.5" aria-hidden />
                    暂停
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" aria-hidden />
                    播放
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => jumpGridStep(gridStep - 1)}
                disabled={gridStep <= 0}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                aria-label="上一帧"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                上一步
              </button>
              <button
                type="button"
                onClick={() => jumpGridStep(gridStep + 1)}
                disabled={gridStep >= 4}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                aria-label="下一帧"
              >
                下一步
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={handleGridReplay}
                className="riso-tool tap-control px-2.5 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                重播
              </button>
              <span className="ml-auto rounded-full border border-line-strong bg-surface-2 px-2.5 py-0.5 font-mono text-2xs font-bold num text-ink">
                步骤 {gridStep + 1} / 5
              </span>
            </div>

            <div className="flex items-center gap-3 text-2xs">
              <label htmlFor={gridSeekId} className="shrink-0 font-medium text-subtle">
                轨迹进度
              </label>
              <input
                id={gridSeekId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={gridProgress}
                onChange={(e) => handleGridSeek(Number(e.target.value))}
                className="w-full"
              />
              <span className="w-10 shrink-0 text-right font-mono font-bold num text-ink">
                {gridProgress}%
              </span>
            </div>

            <p className="text-xs leading-5 text-ink" aria-live="polite">
              {gridCaption}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
