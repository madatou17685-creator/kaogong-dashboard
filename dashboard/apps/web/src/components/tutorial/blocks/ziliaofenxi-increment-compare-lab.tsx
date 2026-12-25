"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Coordinates,
  Mafs,
  MovablePoint,
  Plot,
  Polygon,
  Text,
} from "mafs";
import "mafs/core.css";
import gsap from "gsap";
import rough from "roughjs";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";
import "./mafs-risograph.css";

// ============================================================================
// 增量等高面反转与顺差追及实验室（6.2 专属教具）
// Tab 1: Mafs (B, |R|) 等高面 · 大大则大统治区 · 珊瑚红分母反转夹带 + 试错
// Tab 2: Rough.js + GSAP 顺差追及堆叠对比柱（4 步播控 + 猜升降试错）
// ============================================================================

type LabTab = "contour" | "chase";
type SignMode = "positive" | "negative";
type GuessInc = "m1" | "m2" | "tie";
type GuessSurplus = "expand" | "shrink" | "flat";

interface ContourPreset {
  id: string;
  label: string;
  tag: string;
  signMode: SignMode;
  b1: number;
  r1: number;
  b2: number;
  r2: number;
  story: string;
}

// 全部预设经全库 30 讲 2 位数及以上数值对查重确认零撞题
const CONTOUR_PRESETS: readonly ContourPreset[] = [
  {
    id: "dada",
    label: "大大则大秒杀",
    tag: "480,+18% vs 340,+11%",
    signMode: "positive",
    b1: 480,
    r1: 18,
    b2: 340,
    r2: 11,
    story: "乙点落入甲点左下绿色「大大则大」统治区：现期更小且增速更低，零计算直接锁定甲增量更大！",
  },
  {
    id: "br-tie",
    label: "⚠ B·R 同积反转",
    tag: "660,+8% vs 220,+24%",
    signMode: "positive",
    b1: 660,
    r1: 8,
    b2: 220,
    r2: 24,
    story: "两者 B·R 乘积完全相等（都是 52.8），但甲分母 1.08 < 乙分母 1.24，低增速大基数甲以 48.89 > 42.58 稳胜！",
  },
  {
    id: "br-band",
    label: "⚠ 珊瑚红反转夹带",
    tag: "560,+8% vs 195,+24%",
    signMode: "positive",
    b1: 560,
    r1: 8,
    b2: 195,
    r2: 24,
    story: "最阴险陷阱！乙的 B·R = 46.8 甚至比甲 44.8 还大 2.0，却卡在两条等高线间的珊瑚红夹带里，被分母 1.24 反杀（37.74 < 41.48）！",
  },
  {
    id: "neg-flip",
    label: "⚠ 负增速减少量双反转",
    tag: "520,−10% vs 260,−20%",
    signMode: "negative",
    b1: 520,
    r1: 10,
    b2: 260,
    r2: 20,
    story: "负增长求减少量 |X| 时分母变成 1−|R|：|B·R| 同为 52，高降幅乙（52/0.8=65.0）逆袭低降幅甲（52/0.9=57.8）！（若问带符号增长量则 −57.8 > −65.0 反向）",
  },
];

interface ChasePreset {
  id: string;
  label: string;
  tag: string;
  exB: number;
  exR: number;
  imB: number;
  imR: number;
  story: string;
}

const CHASE_PRESETS: readonly ChasePreset[] = [
  {
    id: "chase-expand-anti",
    label: "⚠ 进口更快但顺差反扩大",
    tag: "出620(+14%) / 进380(+18%)",
    exB: 620,
    exR: 14,
    imB: 380,
    imR: 18,
    story: "进口增速 +18% 看似更快，但出口基数大得多（现期 1.63× ≫ 增速 1.29×），出口增量 +76.1 > 进口 +58.0，顺差反而扩大 +18.2！",
  },
  {
    id: "chase-shrink",
    label: "进口倍数压倒 → 缩小",
    tag: "出540(+7%) / 进370(+17%)",
    exB: 540,
    exR: 7,
    imB: 370,
    imR: 17,
    story: "进口增速是出口的 2.43 倍，远超出口现期倍数 1.46 倍 ⇒ 进口增量 +53.8 > 出口 +35.3，顺差缩小 −18.4！",
  },
  {
    id: "chase-both-neg",
    label: "⚠ 双降但进口跌更狠 → 扩大",
    tag: "出580(−5%) / 进320(−16%)",
    exB: 580,
    exR: -5,
    imB: 320,
    imR: -16,
    story: "出口和进口都在下跌，但进口跌得更狠（−61.0 < −30.5）！Δ顺差 = (−30.5) − (−61.0) = +30.4，顺差竟然扩大了！",
  },
];

const B_MIN = 60;
const B_MAX = 800;
const R_MIN = 2;
const R_MAX = 45;

const CHASE_B_MIN = 120;
const CHASE_B_MAX = 800;
const CHASE_R_MIN = -30;
const CHASE_R_MAX = 40;

const CH_SVG_W = 600;
const CH_SVG_H = 250;
const CH_MAX_STEP = 3;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtSigned(v: number, digits = 1): string {
  const safe = Math.abs(v) < 0.05 ? 0 : v;
  return `${safe > 0 ? "+" : ""}${safe.toFixed(digits)}`;
}

function calcExactX(b: number, rAbs: number, signMode: SignMode): number {
  const r = rAbs / 100;
  return signMode === "positive" ? (b * r) / (1 + r) : (b * r) / (1 - r);
}

function calcExactCurveY(b: number, xVal: number, signMode: SignMode): number {
  const denom = signMode === "positive" ? b - xVal : b + xVal;
  if (denom <= 0.1) return 100;
  return (100 * xVal) / denom;
}

function buildBandPolygon(
  bLo: number,
  bHi: number,
  br1: number,
  x1: number,
  signMode: SignMode,
  steps = 26,
): Array<[number, number]> {
  if (bHi - bLo < 4) return [];
  const xs: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    xs.push(bLo + ((bHi - bLo) * i) / steps);
  }
  const exactTopX =
    signMode === "positive" ? x1 * (1 + 100 / 47) : x1 * (100 / 47 - 1);
  const roughTopX = br1 / 47;
  for (const knot of [exactTopX, roughTopX]) {
    if (Number.isFinite(knot) && knot > bLo && knot < bHi) {
      xs.push(knot);
    }
  }
  xs.sort((a, b) => a - b);

  const upper: Array<[number, number]> = [];
  const lower: Array<[number, number]> = [];
  for (const b of xs) {
    const yRough = clamp(br1 / b, 0, 47);
    const yExact = clamp(calcExactCurveY(b, x1, signMode), 0, 47);
    upper.push([b, Math.max(yRough, yExact)]);
    lower.push([b, Math.min(yRough, yExact)]);
  }
  return [...upper, ...lower.reverse()];
}

export function ZiliaofenxiIncrementCompareLab() {
  const [activeTab, setActiveTab] = useState<LabTab>("contour");

  // ── Tab 1: 增量等高面状态 ──
  const [activePresetId, setActivePresetId] = useState<string>(CONTOUR_PRESETS[2].id);
  const [signMode, setSignMode] = useState<SignMode>(CONTOUR_PRESETS[2].signMode);
  const [b1, setB1] = useState<number>(CONTOUR_PRESETS[2].b1);
  const [r1, setR1] = useState<number>(CONTOUR_PRESETS[2].r1);
  const [b2, setB2] = useState<number>(CONTOUR_PRESETS[2].b2);
  const [r2, setR2] = useState<number>(CONTOUR_PRESETS[2].r2);
  const [story, setStory] = useState<string>(CONTOUR_PRESETS[2].story);

  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [guessInc, setGuessInc] = useState<GuessInc | null>(null);
  const [revealed, setRevealed] = useState<boolean>(false);

  const b1Id = useId();
  const r1Id = useId();
  const b2Id = useId();
  const r2Id = useId();

  // ── Tab 2: 顺差追及柱差台状态 ──
  const [chasePresetId, setChasePresetId] = useState<string>(CHASE_PRESETS[0].id);
  const [exB, setExB] = useState<number>(CHASE_PRESETS[0].exB);
  const [exR, setExR] = useState<number>(CHASE_PRESETS[0].exR);
  const [imB, setImB] = useState<number>(CHASE_PRESETS[0].imB);
  const [imR, setImR] = useState<number>(CHASE_PRESETS[0].imR);
  const [chaseStory, setChaseStory] = useState<string>(CHASE_PRESETS[0].story);
  const [chaseQuizMode, setChaseQuizMode] = useState<boolean>(false);
  const [chaseGuess, setChaseGuess] = useState<GuessSurplus | null>(null);
  const [chaseStep, setChaseStep] = useState<number>(CH_MAX_STEP);
  const [chasePlaying, setChasePlaying] = useState<boolean>(false);

  const exBId = useId();
  const exRId = useId();
  const imBId = useId();
  const imRId = useId();
  const chSeekId = useId();

  const chRoughRef = useRef<SVGGElement | null>(null);
  const chaseStepRef = useRef<number>(CH_MAX_STEP);
  const chPlayheadRef = useRef<{ step: number }>({ step: CH_MAX_STEP });
  const chTweenRef = useRef<gsap.core.Tween | null>(null);

  const showContourAnswers = !quizMode || revealed;
  const showChaseAnswers = !chaseQuizMode || chaseGuess !== null;

  // ── Tab 1 几何与诊断计算 ──
  const contour = useMemo(() => {
    const x1 = calcExactX(b1, r1, signMode);
    const x2 = calcExactX(b2, r2, signMode);
    const br1 = b1 * r1; // 实际 = 100 * B1 * (r1/100)
    const br2 = b2 * r2;
    const prod1 = br1 / 100;
    const prod2 = br2 / 100;

    const exactWinner: GuessInc =
      Math.abs(x1 - x2) < 0.15 ? "tie" : x1 > x2 ? "m1" : "m2";
    const roughWinner: GuessInc =
      Math.abs(prod1 - prod2) < 0.05 ? "tie" : prod1 > prod2 ? "m1" : "m2";

    const isDadaM1 = b1 >= b2 && r1 >= r2 && (b1 > b2 || r1 > r2);
    const isDadaM2 = b2 >= b1 && r2 >= r1 && (b2 > b1 || r2 > r1);
    const isInversion =
      !isDadaM1 &&
      !isDadaM2 &&
      exactWinner !== "tie" &&
      (roughWinner !== exactWinner);

    // 真实等高线定义域（避开正增长 B = X1 奇点）
    const exactDomainMin =
      signMode === "positive"
        ? Math.max(40, x1 * (1 + 100 / 47))
        : 40;
    const hasExactCurve = exactDomainMin < 810;

    // 珊瑚红反转夹带（左右两段拼接）
    const leftStart = Math.max(40, Math.min(exactDomainMin, br1 / 47));
    const leftBand =
      b1 > leftStart
        ? buildBandPolygon(leftStart, b1, br1, x1, signMode)
        : [];
    const rightBand = buildBandPolygon(
      Math.max(exactDomainMin, b1),
      820,
      br1,
      x1,
      signMode,
    );

    const bMult = Math.max(b1, b2) / Math.min(b1, b2);
    const rMult = Math.max(r1, r2) / Math.min(r1, r2);
    const bLeader = b1 >= b2 ? "甲" : "乙";
    const rLeader = r1 >= r2 ? "甲" : "乙";

    // 点标签安全夹紧与近点错层
    const normDist = Math.hypot((b1 - b2) / 840, (r1 - r2) / 50);
    const crowded = normDist < 0.16;
    const m1Higher = r1 >= r2;
    const m1LabelPos: [number, number] = [
      clamp(b1, 70, 745),
      clamp(r1 + (crowded ? (m1Higher ? 4.4 : -4.4) : 3.4), 2.5, 45.2),
    ];
    const m2LabelPos: [number, number] = [
      clamp(b2, 70, 745),
      clamp(r2 + (crowded ? (m1Higher ? -4.4 : 4.4) : 3.4), 2.5, 45.2),
    ];

    return {
      x1,
      x2,
      br1,
      prod1,
      prod2,
      exactWinner,
      roughWinner,
      isDadaM1,
      isDadaM2,
      isInversion,
      exactDomainMin,
      hasExactCurve,
      leftBand,
      rightBand,
      bMult,
      rMult,
      bLeader,
      rLeader,
      m1LabelPos,
      m2LabelPos,
    };
  }, [b1, r1, b2, r2, signMode]);

  // ── Tab 2 顺差追及计算 ──
  const chase = useMemo(() => {
    const exA = exB / (1 + exR / 100);
    const imA = imB / (1 + imR / 100);
    const exX = exB - exA;
    const imX = imB - imA;
    const surplusA = exA - imA;
    const surplusB = exB - imB;
    const delta = exX - imX; // 恒等于 surplusB - surplusA

    const outcome: GuessSurplus =
      Math.abs(delta) < 0.2 ? "flat" : delta > 0 ? "expand" : "shrink";

    const maxVal = Math.max(exA, exB, imA, imB, 100) * 1.1;
    const BASE_Y = 204;
    const MAX_H = 148;
    const toH = (v: number) => Math.max(4, Math.round((v / maxVal) * MAX_H));

    return {
      exA,
      exX,
      imA,
      imX,
      surplusA,
      surplusB,
      delta,
      outcome,
      BASE_Y,
      exHA: toH(exA),
      exHB: toH(exB),
      imHA: toH(imA),
      imHB: toH(imB),
      bRatio: exB / imB,
      rRatio: imR !== 0 && exR !== 0 && Math.sign(imR) === Math.sign(exR)
        ? Math.abs(imR / exR)
        : null,
    };
  }, [exB, exR, imB, imR]);

  const chaseStepMetas = useMemo(
    () => [
      {
        badge: "0 / 3 · 基期双柱",
        caption: `先立出去年基期柱：出口 A出 = ${chase.exA.toFixed(1)}，进口 A进 = ${chase.imA.toFixed(1)}（基期顺差 ${fmtSigned(chase.surplusA)}）。`,
      },
      {
        badge: "1 / 3 · 叠加增量段",
        caption: `加上今年变化量：出口 X出 = ${fmtSigned(chase.exX)}，进口 X进 = ${fmtSigned(chase.imX)}（虚线框表示负增长回扣）。`,
      },
      {
        badge: "2 / 3 · 追及比快慢",
        caption:
          chase.outcome === "expand"
            ? `出口增量（${fmtSigned(chase.exX)}）> 进口增量（${fmtSigned(chase.imX)}），出口跑得更快，差距正在拉大！`
            : chase.outcome === "shrink"
              ? `进口增量（${fmtSigned(chase.imX)}）> 出口增量（${fmtSigned(chase.exX)}），进口正在追上来，差距被压缩！`
              : "进出口增量几乎相等，顺差基本持平。",
      },
      {
        badge: "3 / 3 · 顺差结论",
        caption: showChaseAnswers
          ? `Δ(顺差) = X出 − X进 = ${fmtSigned(chase.delta)} ⇒ 顺差${chase.outcome === "expand" ? "扩大" : chase.outcome === "shrink" ? "缩小" : "持平"}（现期顺差 ${fmtSigned(chase.surplusB)}）。`
          : "试错中：先猜顺差是扩大还是缩小，提交后揭晓右侧差额卡。",
      },
    ],
    [chase, showChaseAnswers],
  );

  // ── Rough.js 绘制 Tab 2 堆叠柱 ──
  useEffect(() => {
    if (activeTab !== "chase") return;
    const g = chRoughRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    const drawStackedColumn = (
      x: number,
      w: number,
      hA: number,
      hB: number,
      isNeg: boolean,
      seedBase: number,
    ) => {
      const yA = chase.BASE_Y - hA;
      const yB = chase.BASE_Y - hB;

      // 基期 A 柱（Step 0）
      g.appendChild(
        rc.rectangle(x, yA, w, hA, {
          seed: seedBase,
          roughness: 0.72,
          stroke: "var(--line-strong)",
          strokeWidth: 1.6,
          fill: "var(--surface-3)",
          fillStyle: "solid",
        }),
      );

      // 增量段 X（Step 1）
      const deltaG = document.createElementNS("http://www.w3.org/2000/svg", "g");
      deltaG.setAttribute("data-ch-layer", "delta");
      deltaG.style.opacity = chaseStepRef.current >= 1 ? "1" : "0";
      if (!isNeg) {
        const segH = Math.max(2, hB - hA);
        deltaG.appendChild(
          rc.rectangle(x, yB, w, segH, {
            seed: seedBase + 10,
            roughness: 0.75,
            stroke: "var(--positive)",
            strokeWidth: 1.8,
            fill: "var(--riso-mint)",
            fillStyle: "hachure",
            hachureGap: 5,
            fillWeight: 1.4,
          }),
        );
      } else {
        const dropH = Math.max(2, hA - hB);
        deltaG.appendChild(
          rc.rectangle(x, yA, w, dropH, {
            seed: seedBase + 20,
            roughness: 0.75,
            stroke: "var(--negative)",
            strokeWidth: 1.8,
            strokeLineDash: [4, 3],
            fill: "var(--riso-coral)",
            fillStyle: "cross-hatch",
            hachureGap: 6,
            fillWeight: 1.2,
          }),
        );
      }
      g.appendChild(deltaG);
    };

    // 底线轴
    g.appendChild(
      rc.line(32, chase.BASE_Y, 336, chase.BASE_Y, {
        seed: 1,
        roughness: 0.65,
        stroke: "var(--line-strong)",
        strokeWidth: 1.8,
      }),
    );

    drawStackedColumn(76, 82, chase.exHA, chase.exHB, exR < 0, 11);
    drawStackedColumn(212, 82, chase.imHA, chase.imHB, imR < 0, 31);
  }, [activeTab, chase.BASE_Y, chase.exHA, chase.exHB, chase.imHA, chase.imHB, exR, imR]);

  // ── GSAP 仅控制 Rough.js 舞台内增量层显隐（避免与 JSX 文本层双重控制及 ctx.revert 闪烁） ──
  useEffect(() => {
    chaseStepRef.current = chaseStep;
    if (activeTab !== "chase") return;
    const roughRoot = chRoughRef.current;
    if (!roughRoot) return;
    const targets = roughRoot.querySelectorAll<SVGGElement>('[data-ch-layer="delta"]');
    if (targets.length === 0) return;

    const targetOpacity = chaseStep >= 1 ? 1 : 0;
    if (prefersReducedMotion()) {
      gsap.set(targets, { opacity: targetOpacity });
    } else {
      gsap.to(targets, {
        opacity: targetOpacity,
        duration: 0.2,
        ease: "power2.out",
        overwrite: true,
      });
    }

    return () => {
      gsap.killTweensOf(targets);
    };
  }, [activeTab, chaseStep, chase.exHA, chase.exHB, chase.imHA, chase.imHB, exR, imR]);

  // 自动播放时间线（减动效已于按钮层拦截，effect 中绝不同步调 setState）
  useEffect(() => {
    if (!chasePlaying || activeTab !== "chase") return;
    if (prefersReducedMotion()) return;

    chPlayheadRef.current.step = chaseStep;
    const remaining = Math.max(0.2, CH_MAX_STEP - chaseStep);
    const tween = gsap.to(chPlayheadRef.current, {
      step: CH_MAX_STEP,
      duration: remaining * 1.15,
      ease: "none",
      onUpdate: () => {
        const snapped = Math.min(CH_MAX_STEP, Math.round(chPlayheadRef.current.step));
        setChaseStep((prev) => (prev === snapped ? prev : snapped));
      },
      onComplete: () => {
        setChaseStep(CH_MAX_STEP);
        setChasePlaying(false);
      },
    });
    chTweenRef.current = tween;

    return () => {
      tween.kill();
      chTweenRef.current = null;
    };
  }, [chasePlaying, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 交互处理函数 ──
  const resetContourQuiz = () => {
    setGuessInc(null);
    setRevealed(false);
  };

  const applyContourPreset = (p: ContourPreset) => {
    setActivePresetId(p.id);
    setSignMode(p.signMode);
    setB1(p.b1);
    setR1(p.r1);
    setB2(p.b2);
    setR2(p.r2);
    setStory(p.story);
    resetContourQuiz();
  };

  const updatePoint = (which: "m1" | "m2", nextB: number, nextR: number) => {
    const safeB = clamp(Math.round(nextB), B_MIN, B_MAX);
    const safeR = clamp(Math.round(nextR), R_MIN, R_MAX);
    if (which === "m1") {
      setB1(safeB);
      setR1(safeR);
    } else {
      setB2(safeB);
      setR2(safeR);
    }
    setActivePresetId("");
    resetContourQuiz();
  };

  const applyChasePreset = (p: ChasePreset) => {
    chTweenRef.current?.kill();
    setChasePlaying(false);
    setChasePresetId(p.id);
    setExB(p.exB);
    setExR(p.exR);
    setImB(p.imB);
    setImR(p.imR);
    setChaseStory(p.story);
    setChaseGuess(null);
    setChaseStep(CH_MAX_STEP);
    chPlayheadRef.current.step = CH_MAX_STEP;
  };

  const handleChaseSeek = (next: number) => {
    chTweenRef.current?.kill();
    setChasePlaying(false);
    const clamped = clamp(Math.round(next), 0, CH_MAX_STEP);
    setChaseStep(clamped);
    chPlayheadRef.current.step = clamped;
  };

  const handleChasePlayToggle = () => {
    if (prefersReducedMotion()) {
      handleChaseSeek(chaseStep >= CH_MAX_STEP ? 0 : chaseStep + 1);
      return;
    }
    if (chasePlaying) {
      chTweenRef.current?.kill();
      setChasePlaying(false);
      return;
    }
    if (chaseStep >= CH_MAX_STEP) {
      setChaseStep(0);
      chPlayheadRef.current.step = 0;
    }
    setChasePlaying(true);
  };

  const handleChaseReplay = () => {
    chTweenRef.current?.kill();
    setChasePlaying(false);
    setChaseGuess(null);
    setChaseStep(0);
    chPlayheadRef.current.step = 0;
  };

  const rWord = signMode === "positive" ? "增速" : "降幅";
  const xWord = signMode === "positive" ? "增量 X" : "减少量 |X|";
  const signPrefix = signMode === "positive" ? "+" : "−";
  const currentChaseMeta = chaseStepMetas[chaseStep] ?? chaseStepMetas[0];

  return (
    <section
      data-visual-lab="zlx-increment-compare-lab"
      className="riso-sheet space-y-4 p-4"
    >
      {/* 标题与双 Tab 主导航 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            交互教具 · 增量等高面反转与顺差追及实验室
          </h3>
        </div>

        <div
          role="tablist"
          aria-label="增量比较教具模式切换"
          className="inline-flex flex-wrap gap-1 rounded-control border border-line-strong bg-surface-2 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "contour"}
            onClick={() => {
              setChasePlaying(false);
              setActiveTab("contour");
            }}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              activeTab === "contour"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" />
            增量等高面 & 分母反转
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "chase"}
            onClick={() => setActiveTab("chase")}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              activeTab === "chase"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden="true" />
            顺差追及柱差台
          </button>
        </div>
      </div>

      {activeTab === "contour" ? (
        <div className="space-y-3.5">
          {/* 4 套零撞题预设 */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="增量比较典型预设">
            {CONTOUR_PRESETS.map((p) => {
              const active = activePresetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyContourPreset(p)}
                  className={cn(
                    "min-h-[44px] rounded-control border px-2.5 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    active
                      ? p.id === "br-band" || p.id === "neg-flip"
                        ? "border-line-strong bg-riso-coral text-riso-ink"
                        : "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  <span>{p.label}</span>
                  <span className="ml-1 font-mono font-normal num opacity-85">
                    {p.tag}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 正负切换 + 试错开关 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="正负增长模式切换"
              className="inline-flex flex-wrap gap-1 rounded-control border border-line-strong bg-surface-2 p-0.5 text-2xs"
            >
              <button
                type="button"
                aria-pressed={signMode === "positive"}
                onClick={() => {
                  setSignMode("positive");
                  setActivePresetId("");
                  resetContourQuiz();
                }}
                className={cn(
                  "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  signMode === "positive"
                    ? "bg-riso-mint text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                正增长（求增量 X）
              </button>
              <button
                type="button"
                aria-pressed={signMode === "negative"}
                onClick={() => {
                  setSignMode("negative");
                  setActivePresetId("");
                  resetContourQuiz();
                }}
                className={cn(
                  "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  signMode === "negative"
                    ? "bg-riso-coral text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                负增长（求减少量 |X|）
              </button>
            </div>

            <button
              type="button"
              aria-pressed={quizMode}
              onClick={() => {
                setQuizMode((v) => !v);
                resetContourQuiz();
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                quizMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {quizMode ? (
                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              {quizMode ? "退出试错模式" : "先猜谁增量大"}
            </button>
          </div>

          <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
            <strong className="text-accent">等高面直觉：</strong>
            {quizMode && !revealed
              ? `已隐藏真实等高线与精确 ${xWord}！只看虚线 B·R 与两点象限位置，先猜谁更大再揭晓。`
              : story}
          </p>

          {/* Mafs (B, |R|) 等高面画布 */}
          <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
              <span className="text-subtle">
                横轴现期 B，纵轴{rWord} |R|（%）；实线为真等{xWord}，虚线为粗算等 B·R
              </span>
              <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono num text-muted">
                绿=统治区 · 珊瑚红=反转夹带
              </span>
            </div>

            <Mafs
              height={260}
              pan={false}
              zoom={false}
              preserveAspectRatio={false}
              viewBox={{ x: [-40, 840], y: [-5, 49] }}
            >
              <Coordinates.Cartesian
                subdivisions={false}
                xAxis={{ lines: 200, labels: (n) => (n >= 0 && n <= 800 ? String(n) : "") }}
                yAxis={{ lines: 10, labels: (n) => (n >= 0 && n <= 40 ? `${n}%` : "") }}
              />

              {/* 甲左下绿色「大大则大」统治区 */}
              <Polygon
                points={[
                  [0, 0],
                  [b1, 0],
                  [b1, r1],
                  [0, r1],
                ]}
                color="var(--positive)"
                fillOpacity={0.14}
                weight={0}
              />
              {/* 甲右上双大反超区 */}
              <Polygon
                points={[
                  [b1, r1],
                  [820, r1],
                  [820, 47],
                  [b1, 47],
                ]}
                color="var(--mark)"
                fillOpacity={0.07}
                weight={0}
              />

              {/* 珊瑚红反转夹带（揭晓/探索态可见） */}
              {showContourAnswers && contour.leftBand.length > 0 ? (
                <Polygon
                  points={contour.leftBand}
                  color="var(--riso-coral)"
                  fillOpacity={0.28}
                  weight={0}
                />
              ) : null}
              {showContourAnswers && contour.rightBand.length > 0 ? (
                <Polygon
                  points={contour.rightBand}
                  color="var(--riso-coral)"
                  fillOpacity={0.28}
                  weight={0}
                />
              ) : null}

              {/* 粗算虚线 B·R = const */}
              <Plot.OfX
                y={(x) => (x > 20 ? clamp(contour.br1 / x, 0, 47) : 47)}
                domain={[40, 820]}
                color="var(--muted)"
                style="dashed"
                weight={1.6}
              />

              {/* 真实等高实线 X = const */}
              {showContourAnswers && contour.hasExactCurve ? (
                <Plot.OfX
                  y={(x) => clamp(calcExactCurveY(x, contour.x1, signMode), 0, 47)}
                  domain={[contour.exactDomainMin, 820]}
                  color="var(--accent)"
                  weight={2.6}
                />
              ) : null}

              {/* 区域说明文字 */}
              <Text
                x={clamp(b1 * 0.45, 78, 340)}
                y={clamp(r1 * 0.35, 3, 20)}
                size={9.5}
                color="var(--positive)"
              >
                大大则大区
              </Text>

              {/* 甲 / 乙 点标签 */}
              <Text
                x={contour.m1LabelPos[0]}
                y={contour.m1LabelPos[1]}
                size={10}
                color="var(--accent)"
              >
                {showContourAnswers
                  ? `甲 X=${contour.x1.toFixed(1)}`
                  : `甲(${b1},${signPrefix}${r1}%)`}
              </Text>
              <Text
                x={contour.m2LabelPos[0]}
                y={contour.m2LabelPos[1]}
                size={10}
                color="var(--mark)"
              >
                {showContourAnswers
                  ? `乙 X=${contour.x2.toFixed(1)}`
                  : `乙(${b2},${signPrefix}${r2}%)`}
              </Text>

              {/* 可拖动点甲、乙 */}
              <MovablePoint
                point={[b1, r1]}
                color="var(--accent)"
                constrain={([x, y]) => [
                  clamp(Math.round(x), B_MIN, B_MAX),
                  clamp(Math.round(y), R_MIN, R_MAX),
                ]}
                onMove={([x, y]) => updatePoint("m1", x, y)}
              />
              <MovablePoint
                point={[b2, r2]}
                color="var(--mark)"
                constrain={([x, y]) => [
                  clamp(Math.round(x), B_MIN, B_MAX),
                  clamp(Math.round(y), R_MIN, R_MAX),
                ]}
                onMove={([x, y]) => updatePoint("m2", x, y)}
              />
            </Mafs>
          </div>

          {/* 窄屏友好步进微调面板 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "m1" as const,
                  title: "甲指标（参考等高线基准）",
                  colorClass: "text-accent",
                  b: b1,
                  r: r1,
                  x: contour.x1,
                  bLabelId: b1Id,
                  rLabelId: r1Id,
                },
                {
                  key: "m2" as const,
                  title: "乙指标（拖动试探反转带）",
                  colorClass: "text-mark",
                  b: b2,
                  r: r2,
                  x: contour.x2,
                  bLabelId: b2Id,
                  rLabelId: r2Id,
                },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="space-y-2 rounded-control border border-line bg-surface-2/55 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className={item.colorClass}>{item.title}</strong>
                  <span className="font-mono font-semibold num text-ink">
                    {item.b}, {signPrefix}
                    {item.r}%
                    {showContourAnswers ? ` ⇒ ${item.x.toFixed(1)}` : ""}
                  </span>
                </div>

                {/* 现期 B */}
                <div className="space-y-1">
                  <div className="flex justify-between text-2xs text-muted">
                    <label htmlFor={item.bLabelId}>现期 B（步长 ±20）</label>
                    <span className="font-mono num text-ink">{item.b}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${item.key === "m1" ? "甲" : "乙"} 现期减 20`}
                      onClick={() => updatePoint(item.key, item.b - 20, item.r)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={item.bLabelId}
                      type="range"
                      min={B_MIN}
                      max={B_MAX}
                      step={5}
                      value={item.b}
                      onChange={(e) =>
                        updatePoint(item.key, Number(e.target.value), item.r)
                      }
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${item.key === "m1" ? "甲" : "乙"} 现期加 20`}
                      onClick={() => updatePoint(item.key, item.b + 20, item.r)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* 增速/降幅 |R| */}
                <div className="space-y-1">
                  <div className="flex justify-between text-2xs text-muted">
                    <label htmlFor={item.rLabelId}>
                      {rWord} |R|（步长 ±1%）
                    </label>
                    <span className="font-mono num text-ink">
                      {signPrefix}
                      {item.r}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${item.key === "m1" ? "甲" : "乙"} ${rWord}减 1%`}
                      onClick={() => updatePoint(item.key, item.b, item.r - 1)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={item.rLabelId}
                      type="range"
                      min={R_MIN}
                      max={R_MAX}
                      step={1}
                      value={item.r}
                      onChange={(e) =>
                        updatePoint(item.key, item.b, Number(e.target.value))
                      }
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${item.key === "m1" ? "甲" : "乙"} ${rWord}加 1%`}
                      onClick={() => updatePoint(item.key, item.b, item.r + 1)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 试错提交区 */}
          {quizMode && !revealed ? (
            <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
              <p className="font-semibold text-today-ink">
                试错快判：甲（{b1}, {signPrefix}
                {r1}%）vs 乙（{b2}, {signPrefix}
                {r2}%），谁的{xWord}更大？
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    ["m1", "甲更大"],
                    ["m2", "乙更大"],
                    ["tie", "几乎相等"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={guessInc === k}
                    onClick={() => setGuessInc(k)}
                    className={cn(
                      "min-h-[44px] rounded-control border px-3 py-2 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      guessInc === k
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : "border-line bg-surface text-ink hover:bg-surface-2",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!guessInc}
                onClick={() => setRevealed(true)}
                className="min-h-[44px] w-full rounded-control border-[1.5px] border-line-strong bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                揭晓真实等高线与反转诊断
              </button>
            </div>
          ) : null}

          {/* 试错判分反馈 */}
          {quizMode && revealed ? (
            <div
              aria-live="polite"
              className={cn(
                "flex items-start gap-2 rounded-control border px-3 py-2.5 text-xs",
                guessInc === contour.exactWinner
                  ? "border-positive/55 bg-positive-soft text-ink"
                  : "border-negative/55 bg-negative-soft text-ink",
              )}
            >
              {guessInc === contour.exactWinner ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden="true" />
              )}
              <span className="leading-5 num">
                {guessInc === contour.exactWinner ? "判断正确！" : "踩进分母陷阱！"}{" "}
                精算甲 = {contour.x1.toFixed(2)}，乙 = {contour.x2.toFixed(2)}（
                {contour.exactWinner === "m1"
                  ? "甲更大"
                  : contour.exactWinner === "m2"
                    ? "乙更大"
                    : "几乎相等"}
                ）。
              </span>
            </div>
          ) : null}

          {/* 实时诊断与珊瑚红反转警报 */}
          {showContourAnswers ? (
            <div aria-live="polite" className="space-y-2.5">
              {contour.isInversion ? (
                <div className="flex items-start gap-2 rounded-control border-[1.5px] border-line-strong bg-riso-coral/35 px-3.5 py-2.5 text-xs text-ink">
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-negative"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5 leading-5">
                    <strong className="text-negative">
                      警报！已触发分母反转夹带（B·R 粗算失灵！）
                    </strong>
                    <p className="text-2xs text-ink num">
                      {signMode === "positive"
                        ? `虽然粗算乘积 甲=${contour.prod1.toFixed(1)} vs 乙=${contour.prod2.toFixed(1)}，但分母 (1+R) 分别为 ${(1 + r1 / 100).toFixed(2)} 与 ${(1 + r2 / 100).toFixed(2)}，真实增量逆转为 甲=${contour.x1.toFixed(2)} vs 乙=${contour.x2.toFixed(2)}！`
                        : `虽然粗算 |B·R| 为 甲=${contour.prod1.toFixed(1)} vs 乙=${contour.prod2.toFixed(1)}，但负增长分母 (1−|R|) 为 ${(1 - r1 / 100).toFixed(2)} 与 ${(1 - r2 / 100).toFixed(2)}，真实减少量逆转为 甲=${contour.x1.toFixed(2)} vs 乙=${contour.x2.toFixed(2)}！`}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                <div className="rounded-control border border-line bg-surface-2/55 p-3">
                  <div className="text-2xs text-subtle">① 粗算乘积 |B·R|</div>
                  <div className="mt-0.5 font-mono font-bold num text-ink">
                    甲 {contour.prod1.toFixed(1)} vs 乙 {contour.prod2.toFixed(1)}
                  </div>
                  <div className="mt-0.5 text-2xs text-muted">
                    {contour.isDadaM1
                      ? "甲双大直接秒杀"
                      : contour.isDadaM2
                        ? "乙双大直接秒杀"
                        : `B 倍数(${contour.bLeader}) ${contour.bMult.toFixed(2)}× ｜ R 倍数(${contour.rLeader}) ${contour.rMult.toFixed(2)}×`}
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface-2/55 p-3">
                  <div className="text-2xs text-subtle">
                    ② 真实{xWord}（除 1{signMode === "positive" ? "+" : "−"}|R|）
                  </div>
                  <div className="mt-0.5 font-mono font-bold num text-accent">
                    甲 {contour.x1.toFixed(2)} vs 乙 {contour.x2.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-2xs text-muted">
                    分母：{(1 + (signMode === "positive" ? r1 : -r1) / 100).toFixed(2)} vs{" "}
                    {(1 + (signMode === "positive" ? r2 : -r2) / 100).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-control border border-positive/50 bg-positive-soft/40 p-3">
                  <div className="text-2xs text-subtle">③ 最终胜出结论</div>
                  <div className="mt-0.5 font-semibold num text-ink">
                    {contour.exactWinner === "m1"
                      ? `甲胜（多 ${(contour.x1 - contour.x2).toFixed(2)}）`
                      : contour.exactWinner === "m2"
                        ? `乙胜（多 ${(contour.x2 - contour.x1).toFixed(2)}）`
                        : "两者几乎相等"}
                  </div>
                  {signMode === "negative" ? (
                    <div className="mt-0.5 text-2xs text-negative num">
                      带符号增长量：−{contour.x1.toFixed(1)} vs −{contour.x2.toFixed(1)}（
                      {contour.x1 < contour.x2 ? "甲更大" : "乙更大"}）
                    </div>
                  ) : (
                    <div className="mt-0.5 text-2xs text-muted">
                      乘积相近时低增速方（分母小）占优
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        /* ── Tab 2: 顺差追及柱差台 ── */
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="顺差追及典型预设">
              {CHASE_PRESETS.map((p) => {
                const active = chasePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyChasePreset(p)}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2.5 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? p.id === "chase-both-neg"
                          ? "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    <span>{p.label}</span>
                    <span className="ml-1 font-mono font-normal num opacity-85">
                      {p.tag}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={chaseQuizMode}
              onClick={() => {
                setChaseQuizMode((v) => !v);
                setChaseGuess(null);
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                chaseQuizMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {chaseQuizMode ? (
                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              {chaseQuizMode ? "退出猜升降" : "先猜顺差升降"}
            </button>
          </div>

          <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
            <strong className="text-accent">追及转化：</strong>
            {chaseQuizMode && !chaseGuess
              ? "别算基期顺差！只比较出口增量与进口增量谁更大，先选扩大还是缩小。"
              : chaseStory}
          </p>

          {/* Rough.js + GSAP 堆叠柱舞台 */}
          <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-2.5">
            <svg
              viewBox={`0 0 ${CH_SVG_W} ${CH_SVG_H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="出口与进口基期增量堆叠柱及顺差变化对比图"
            >
              <g ref={chRoughRef} />

              {/* 出口柱文字 */}
              <text x={117} y={224} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                出口
              </text>
              <text x={117} y={240} textAnchor="middle" fontSize={10} fill="var(--muted)">
                {`现期 ${exB} (${fmtSigned(exR, 0)}%)`}
              </text>
              <text
                x={117}
                y={chase.BASE_Y - Math.min(chase.exHA, chase.exHB) / 2 + 4}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--ink)"
              >
                {`A=${chase.exA.toFixed(0)}`}
              </text>
              <g
                data-ch-layer="delta"
                className={cn(
                  "transition-opacity duration-200 motion-reduce:transition-none",
                  chaseStep >= 1 ? "opacity-100" : "opacity-0",
                )}
              >
                <text
                  x={117}
                  y={Math.max(22, chase.BASE_Y - Math.max(chase.exHA, chase.exHB) - 10)}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill={exR >= 0 ? "var(--positive)" : "var(--negative)"}
                >
                  {`X出 = ${fmtSigned(chase.exX)}`}
                </text>
              </g>

              {/* 进口柱文字 */}
              <text x={253} y={224} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                进口
              </text>
              <text x={253} y={240} textAnchor="middle" fontSize={10} fill="var(--muted)">
                {`现期 ${imB} (${fmtSigned(imR, 0)}%)`}
              </text>
              <text
                x={253}
                y={chase.BASE_Y - Math.min(chase.imHA, chase.imHB) / 2 + 4}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--ink)"
              >
                {`A=${chase.imA.toFixed(0)}`}
              </text>
              <g
                data-ch-layer="delta"
                className={cn(
                  "transition-opacity duration-200 motion-reduce:transition-none",
                  chaseStep >= 1 ? "opacity-100" : "opacity-0",
                )}
              >
                <text
                  x={253}
                  y={Math.max(22, chase.BASE_Y - Math.max(chase.imHA, chase.imHB) - 10)}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill={imR >= 0 ? "var(--positive)" : "var(--negative)"}
                >
                  {`X进 = ${fmtSigned(chase.imX)}`}
                </text>
              </g>

              {/* Step 2: 中间追及箭头 */}
              <g
                data-ch-layer="compare"
                className={cn(
                  "transition-opacity duration-200 motion-reduce:transition-none",
                  chaseStep >= 2 ? "opacity-100" : "opacity-0",
                )}
              >
                <rect
                  x={162}
                  y={84}
                  width={46}
                  height={24}
                  rx={5}
                  fill="var(--riso-butter)"
                  stroke="var(--line-strong)"
                  strokeWidth={1.2}
                />
                <text
                  x={185}
                  y={100}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--riso-ink)"
                >
                  {chase.outcome === "expand"
                    ? "X出>X进"
                    : chase.outcome === "shrink"
                      ? "X出<X进"
                      : "≈相等"}
                </text>
              </g>

              {/* Step 3: 右侧顺差对比卡 */}
              <g
                data-ch-layer="surplus"
                className={cn(
                  "transition-opacity duration-200 motion-reduce:transition-none",
                  chaseStep >= 3 && showChaseAnswers ? "opacity-100" : "opacity-0",
                )}
              >
                <rect
                  x={356}
                  y={24}
                  width={224}
                  height={196}
                  rx={8}
                  fill="var(--surface)"
                  stroke="var(--line-strong)"
                  strokeWidth={1.6}
                />
                <text x={468} y={50} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                  Δ(顺差) = X出 − X进
                </text>
                <line x1={374} y1={62} x2={562} y2={62} stroke="var(--line)" strokeWidth={1} />
                <text x={376} y={90} fontSize={11} fill="var(--muted)">
                  基期顺差 (A出−A进)
                </text>
                <text x={560} y={90} textAnchor="end" fontSize={11.5} fontWeight={700} fill="var(--ink)">
                  {fmtSigned(chase.surplusA)}
                </text>
                <text x={376} y={118} fontSize={11} fill="var(--muted)">
                  现期顺差 (B出−B进)
                </text>
                <text x={560} y={118} textAnchor="end" fontSize={11.5} fontWeight={700} fill="var(--ink)">
                  {fmtSigned(chase.surplusB)}
                </text>
                <rect
                  x={374}
                  y={138}
                  width={188}
                  height={64}
                  rx={6}
                  fill={
                    chase.outcome === "expand"
                      ? "var(--positive-soft)"
                      : chase.outcome === "shrink"
                        ? "var(--negative-soft)"
                        : "var(--surface-2)"
                  }
                  stroke={
                    chase.outcome === "expand"
                      ? "var(--positive)"
                      : chase.outcome === "shrink"
                        ? "var(--negative)"
                        : "var(--line)"
                  }
                  strokeWidth={1.5}
                />
                <text
                  x={468}
                  y={163}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={700}
                  fill={
                    chase.outcome === "expand"
                      ? "var(--positive)"
                      : chase.outcome === "shrink"
                        ? "var(--negative)"
                        : "var(--ink)"
                  }
                >
                  {chase.outcome === "expand"
                    ? "顺差扩大 ↑"
                    : chase.outcome === "shrink"
                      ? "顺差缩小 ↓"
                      : "顺差持平 →"}
                </text>
                <text
                  x={468}
                  y={186}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={700}
                  fill="var(--ink)"
                >
                  {fmtSigned(chase.delta)}
                </text>
              </g>
            </svg>

            {/* GSAP 4 步播控条 */}
            <div className="space-y-2 border-t border-line pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                <span className="rounded border border-line-strong bg-riso-butter px-2 py-0.5 font-mono font-semibold num text-riso-ink">
                  {currentChaseMeta.badge}
                </span>
                <span className="min-w-0 flex-1 text-right text-muted sm:text-left">
                  {currentChaseMeta.caption}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleChasePlayToggle}
                  aria-label={chasePlaying ? "暂停推演" : "播放推演"}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-control border border-line-strong bg-riso-butter px-3 text-xs font-semibold text-riso-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {chasePlaying ? (
                    <Pause className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="size-3.5" aria-hidden="true" />
                  )}
                  {chasePlaying ? "暂停" : "播放"}
                </button>
                <button
                  type="button"
                  aria-label="上一步"
                  disabled={chaseStep <= 0}
                  onClick={() => handleChaseSeek(chaseStep - 1)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="下一步"
                  disabled={chaseStep >= CH_MAX_STEP}
                  onClick={() => handleChaseSeek(chaseStep + 1)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>

                <label htmlFor={chSeekId} className="sr-only">
                  拖动追及推演进度
                </label>
                <input
                  id={chSeekId}
                  type="range"
                  min={0}
                  max={CH_MAX_STEP}
                  step={1}
                  value={chaseStep}
                  onChange={(e) => handleChaseSeek(Number(e.target.value))}
                  aria-label="追及推演步骤进度条"
                  className="min-h-[44px] min-w-[100px] flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />

                <button
                  type="button"
                  onClick={handleChaseReplay}
                  aria-label="重播"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-control border border-line bg-surface px-2.5 text-2xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  重播
                </button>
              </div>
            </div>
          </div>

          {/* 试错问答：先猜顺差升降 */}
          {chaseQuizMode && !chaseGuess ? (
            <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
              <p className="font-semibold text-today-ink">
                出口 {exB}（{fmtSigned(exR, 0)}%）vs 进口 {imB}（{fmtSigned(imR, 0)}%）：顺差比去年扩大还是缩小？
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    ["expand", "顺差扩大（X出 > X进）"],
                    ["shrink", "顺差缩小（X出 < X进）"],
                    ["flat", "几乎持平"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setChaseGuess(k);
                      setChaseStep(CH_MAX_STEP);
                    }}
                    className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {chaseQuizMode && chaseGuess ? (
            <div
              aria-live="polite"
              className={cn(
                "flex items-start gap-2 rounded-control border px-3 py-2.5 text-xs",
                chaseGuess === chase.outcome
                  ? "border-positive/55 bg-positive-soft text-ink"
                  : "border-negative/55 bg-negative-soft text-ink",
              )}
            >
              {chaseGuess === chase.outcome ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden="true" />
              )}
              <span className="leading-5 num">
                {chaseGuess === chase.outcome ? "判断准确！" : "判断有误！"}{" "}
                X出 = {fmtSigned(chase.exX)}，X进 = {fmtSigned(chase.imX)} ⇒ Δ顺差 ={" "}
                {fmtSigned(chase.delta)}（
                {chase.outcome === "expand"
                  ? "顺差扩大"
                  : chase.outcome === "shrink"
                    ? "顺差缩小"
                    : "持平"}
                ）。
              </span>
            </div>
          ) : null}

          {/* 出口/进口微调滑杆 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "ex" as const,
                  title: "出口（被减项，越大顺差越大）",
                  colorClass: "text-accent",
                  b: exB,
                  r: exR,
                  x: chase.exX,
                  bId: exBId,
                  rId: exRId,
                  setB: (v: number) => setExB(clamp(Math.round(v), CHASE_B_MIN, CHASE_B_MAX)),
                  setR: (v: number) => setExR(clamp(Math.round(v), CHASE_R_MIN, CHASE_R_MAX)),
                },
                {
                  key: "im" as const,
                  title: "进口（减项，越大顺差越小）",
                  colorClass: "text-mark",
                  b: imB,
                  r: imR,
                  x: chase.imX,
                  bId: imBId,
                  rId: imRId,
                  setB: (v: number) => setImB(clamp(Math.round(v), CHASE_B_MIN, CHASE_B_MAX)),
                  setR: (v: number) => setImR(clamp(Math.round(v), CHASE_R_MIN, CHASE_R_MAX)),
                },
              ] as const
            ).map((it) => (
              <div
                key={it.key}
                className="space-y-2 rounded-control border border-line bg-surface-2/55 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className={it.colorClass}>{it.title}</strong>
                  <span className="font-mono font-semibold num text-ink">
                    {showChaseAnswers ? `X=${fmtSigned(it.x)}` : `${it.b}, ${fmtSigned(it.r, 0)}%`}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-2xs text-muted">
                    <label htmlFor={it.bId}>现期 B（步长 ±20）</label>
                    <span className="font-mono num text-ink">{it.b}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${it.key === "ex" ? "出口" : "进口"} 现期减 20`}
                      onClick={() => {
                        it.setB(it.b - 20);
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={it.bId}
                      type="range"
                      min={CHASE_B_MIN}
                      max={CHASE_B_MAX}
                      step={5}
                      value={it.b}
                      onChange={(e) => {
                        it.setB(Number(e.target.value));
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${it.key === "ex" ? "出口" : "进口"} 现期加 20`}
                      onClick={() => {
                        it.setB(it.b + 20);
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-2xs text-muted">
                    <label htmlFor={it.rId}>增速 R（步长 ±1%）</label>
                    <span className="font-mono num text-ink">{fmtSigned(it.r, 0)}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${it.key === "ex" ? "出口" : "进口"} 增速减 1%`}
                      onClick={() => {
                        it.setR(it.r - 1);
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={it.rId}
                      type="range"
                      min={CHASE_R_MIN}
                      max={CHASE_R_MAX}
                      step={1}
                      value={it.r}
                      onChange={(e) => {
                        it.setR(Number(e.target.value));
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${it.key === "ex" ? "出口" : "进口"} 增速加 1%`}
                      onClick={() => {
                        it.setR(it.r + 1);
                        setChasePresetId("");
                        setChaseGuess(null);
                      }}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
        <strong className="text-ink">考场一句话口诀：</strong>
        {activeTab === "contour"
          ? "大大则大直接秒；一大一小先比 B·R，一旦乘积接近立刻查分母：正增低增速占优，负增减少量高降幅逆袭！"
          : "判顺差扩大还是缩小绝不算基期：直接比 X出 与 X进 谁大，双降时谁跌得少谁胜出！"}
      </p>
    </section>
  );
}
