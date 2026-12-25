"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0 ? 1 : x;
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

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

// ============================================================================
// 概率定位法与伯努利赛制沙盒（sl-prob-simulator）
// ============================================================================

type ProbTab = "locate" | "bernoulli";
type LocateMode = "circle" | "row" | "group";
type MatchMode = "exact" | "bo3" | "bo5";

interface FreqPoint {
  trial: number;
  freq: number;
}

export function ShuliangProbSimulatorLab() {
  const [tab, setTab] = useState<ProbTab>("locate");
  const [locateMode, setLocateMode] = useState<LocateMode>("circle");

  // 默认参数避开 shuliang-c5-p4 盲测题 q10(4排)/q14(3×4)/q23(8座圆桌)
  const [circleN, setCircleN] = useState(7);
  const [rows, setRows] = useState(3);
  const [perRow, setPerRow] = useState(5);
  const [groups, setGroups] = useState(3);
  const [perGroup, setPerGroup] = useState(5);

  const [matchMode, setMatchMode] = useState<MatchMode>("bo3");
  const [pWin, setPWin] = useState(0.6);
  const [nTrials, setNTrials] = useState(5);
  const [kHits, setKHits] = useState(3);

  // 播控状态（Locate 0..2 / Bernoulli 0..2）
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  // 频率收敛模拟状态
  const [simTotal, setSimTotal] = useState(0);
  const [simWins, setSimWins] = useState(0);
  const [simHistory, setSimHistory] = useState<FreqPoint[]>([]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const locateRoughRef = useRef<SVGSVGElement | null>(null);
  const treeRoughRef = useRef<SVGSVGElement | null>(null);
  const freqRoughRef = useRef<SVGSVGElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const seekId = useId();

  const safeK = Math.min(kHits, nTrials);

  const locateCalc = useMemo(() => {
    if (locateMode === "circle") {
      const denom = circleN - 1;
      const numer = 2;
      const g = gcd(numer, denom);
      return {
        total: circleN,
        numer,
        denom,
        frac: `${numer / g}/${denom / g}`,
        pct: (numer / denom) * 100,
        explain: `先固定甲坐 1 号位，圆桌余 ${denom} 个空位中只有左右紧邻的 2 位合法 ⇒ 2/${denom} = ${numer / g}/${denom / g}`,
      };
    }
    if (locateMode === "row") {
      const total = rows * perRow;
      const denom = total - 1;
      const numer = perRow - 1;
      const g = gcd(numer, denom);
      return {
        total,
        numer,
        denom,
        frac: `${numer / g}/${denom / g}`,
        pct: (numer / denom) * 100,
        explain: `先固定甲在第 1 排，全厅余 ${denom} 座中同排仅剩 ${numer} 个空位 ⇒ ${numer}/${denom} = ${numer / g}/${denom / g}`,
      };
    }
    const total = groups * perGroup;
    const denom = total - 1;
    const numer = perGroup - 1;
    const g = gcd(numer, denom);
    return {
      total,
      numer,
      denom,
      frac: `${numer / g}/${denom / g}`,
      pct: (numer / denom) * 100,
      explain: `先固定甲在第 1 组，其余 ${denom} 个名额中同组剩 ${numer} 个空位 ⇒ ${numer}/${denom} = ${numer / g}/${denom / g}`,
    };
  }, [locateMode, circleN, rows, perRow, groups, perGroup]);

  const bernCalc = useMemo(() => {
    const q = 1 - pWin;
    if (matchMode === "exact") {
      const dist = Array.from({ length: nTrials + 1 }, (_, k) => ({
        k,
        label: `k = ${k}`,
        prob: comb(nTrials, k) * Math.pow(pWin, k) * Math.pow(q, nTrials - k),
      }));
      const selected = dist[safeK]?.prob ?? 0;
      return {
        targetProb: selected,
        dist,
        headline: `P(X = ${safeK}) = C(${nTrials},${safeK}) × ${fmtNum(pWin, 2)}^${safeK} × ${fmtNum(q, 2)}^${nTrials - safeK} = ${(selected * 100).toFixed(2)}%`,
        breakdown: [
          `组合系数 C(${nTrials}, ${safeK}) = ${comb(nTrials, safeK)} 种位置排布`,
          `单条路径概率 = ${fmtNum(pWin, 2)}^${safeK} × ${fmtNum(q, 2)}^${nTrials - safeK}`,
        ],
        trap: "常规 n 次独立重复试验可直接乘 C(n, k)；但一旦遇到「打满/提前结束比赛」，必须拆出最后一局必胜！",
      };
    }
    if (matchMode === "bo3") {
      const p20 = pWin * pWin;
      const p21 = comb(2, 1) * pWin * q * pWin;
      const pWrong = comb(3, 2) * pWin * pWin * q;
      const total = p20 + p21;
      return {
        targetProb: total,
        dist: [
          { k: 0, label: "2:0 完胜", prob: p20 },
          { k: 1, label: "2:1 险胜", prob: p21 },
          { k: 2, label: "总胜率", prob: total },
        ],
        headline: `三局两胜总胜率 = ${(total * 100).toFixed(2)}%（2:0 占 ${(p20 * 100).toFixed(1)}% + 2:1 占 ${(p21 * 100).toFixed(1)}%）`,
        breakdown: [
          `① 2:0 结束：p² = ${(p20 * 100).toFixed(2)}%`,
          `② 2:1 结束：前 2 局 1 胜 1 负 × 第 3 局必胜 = C(2,1)·p(1−p)·p = ${(p21 * 100).toFixed(2)}%`,
        ],
        trap: `避坑红线：若错用 C(3,2)p²(1−p) = ${(pWrong * 100).toFixed(1)}%，会把「前两局已 2:0 结束还要再打第 3 局输」算进去！`,
      };
    }
    const p30 = Math.pow(pWin, 3);
    const p31 = comb(3, 2) * Math.pow(pWin, 2) * q * pWin;
    const p32 = comb(4, 2) * Math.pow(pWin, 2) * Math.pow(q, 2) * pWin;
    const total = p30 + p31 + p32;
    return {
      targetProb: total,
      dist: [
        { k: 0, label: "3:0", prob: p30 },
        { k: 1, label: "3:1", prob: p31 },
        { k: 2, label: "3:2", prob: p32 },
        { k: 3, label: "总胜率", prob: total },
      ],
      headline: `五局三胜总胜率 = ${(total * 100).toFixed(2)}%（3:0 + 3:1 + 3:2）`,
      breakdown: [
        `① 3:0 = p³ = ${(p30 * 100).toFixed(2)}%`,
        `② 3:1 = C(3,2)p²q · p = ${(p31 * 100).toFixed(2)}%`,
        `③ 3:2 = C(4,2)p²q² · p = ${(p32 * 100).toFixed(2)}%`,
      ],
      trap: "五局三胜（k 胜制）铁律：最后 1 局必为胜方拿下，只在前面 (m−1) 局里用组合数挑胜局位置！",
    };
  }, [matchMode, pWin, nTrials, safeK]);

  const stepMetas = useMemo(() => {
    if (tab === "locate") {
      return [
        {
          badge: "0 / 2 · 全员待选",
          caption: `共 ${locateCalc.total} 个席位，直接算「甲乙同时抽位置」很容易多乘少除。`,
        },
        {
          badge: "1 / 2 · 固定甲",
          caption: `先让甲任意落座 1 号位（概率为 1），分母立刻锁定为剩余 ${locateCalc.denom} 个空位！`,
        },
        {
          badge: "2 / 2 · 扫亮乙",
          caption: `乙只能落入青绿合法位（共 ${locateCalc.numer} 个），秒得 P = ${locateCalc.frac}（${locateCalc.pct.toFixed(1)}%）。`,
        },
      ];
    }
    if (matchMode === "exact") {
      return [
        {
          badge: "0 / 2 · 分布框架",
          caption: `独立重复 ${nTrials} 次、单次胜率 ${Math.round(pWin * 100)}%，共有 ${nTrials + 1} 种命中数可能。`,
        },
        {
          badge: "1 / 2 · 展开各柱",
          caption: `按二项分布公式逐柱展开 P(X = 0..${nTrials})，全部柱高之和恒为 100%。`,
        },
        {
          badge: "2 / 2 · 高亮目标",
          caption: `锁定目标 k = ${safeK}：${comb(nTrials, safeK)} 条等价路径叠加得 ${(bernCalc.targetProb * 100).toFixed(2)}%。`,
        },
      ];
    }
    return [
      {
        badge: "0 / 2 · 开赛首局",
        caption: `${matchMode === "bo3" ? "三局两胜" : "五局三胜"}从 0:0 出发，按单局胜率 p = ${Math.round(pWin * 100)}% 逐层分叉。`,
      },
      {
        badge: "1 / 2 · 提前终结",
        caption: `${matchMode === "bo3" ? "连胜 2 局（2:0）立即结束" : "连胜 3 局（3:0）立即结束"}，红虚线警示绝不再画下一局！`,
      },
      {
        badge: "2 / 2 · 决胜汇聚",
        caption: `所有合法终局（末局必胜）相加，总胜率 = ${(bernCalc.targetProb * 100).toFixed(2)}%。`,
      },
    ];
  }, [tab, locateCalc, matchMode, nTrials, pWin, safeK, bernCalc.targetProb]);

  // ── Rough.js：定位法圆桌 / 排座手绘图 ──
  useEffect(() => {
    const svg = locateRoughRef.current;
    if (!svg || tab !== "locate") return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    svg.appendChild(
      rc.rectangle(8, 8, 544, 184, {
        seed: 1001,
        roughness: 0.75,
        stroke: "var(--line-strong)",
        strokeWidth: 1.4,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    if (locateMode === "circle") {
      svg.appendChild(
        rc.circle(280, 100, 96, {
          seed: 1002,
          roughness: 1.0,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );
      // 合法相邻弧线指示（Step 2 显现）
      const validG = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "g",
      );
      validG.setAttribute("data-loc-link", "");
      [1, circleN - 1].forEach((idx, i) => {
        const a0 = -Math.PI / 2;
        const a1 = (idx / circleN) * 2 * Math.PI - Math.PI / 2;
        const x0 = 280 + 70 * Math.cos(a0);
        const y0 = 100 + 70 * Math.sin(a0);
        const x1 = 280 + 70 * Math.cos(a1);
        const y1 = 100 + 70 * Math.sin(a1);
        validG.appendChild(
          rc.line(x0, y0, x1, y1, {
            seed: 1010 + i,
            roughness: 0.9,
            stroke: "var(--positive)",
            strokeWidth: 2.4,
          }),
        );
      });
      svg.appendChild(validG);
      return;
    }

    const rCount = locateMode === "row" ? rows : groups;
    const cCount = locateMode === "row" ? perRow : perGroup;
    const rowH = Math.min(34, 152 / Math.max(rCount, 1));
    const startY = (200 - rCount * rowH) / 2;
    // 第 1 排/组高亮框
    const rowHighlight = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    rowHighlight.setAttribute("data-loc-link", "");
    const cellW = Math.min(48, 360 / Math.max(cCount, 1));
    const startX = 112;
    rowHighlight.appendChild(
      rc.rectangle(startX - 8, startY + 2, cCount * cellW + 10, rowH - 6, {
        seed: 1020,
        roughness: 1.0,
        stroke: "var(--positive)",
        strokeWidth: 2.2,
        fill: "var(--riso-mint)",
        fillStyle: "hachure",
        hachureGap: 10,
        fillWeight: 0.85,
      }),
    );
    svg.appendChild(rowHighlight);
  }, [tab, locateMode, circleN, rows, perRow, groups, perGroup]);

  // ── Rough.js：伯努利分布柱状图 / 多局胜负树 ──
  useEffect(() => {
    const svg = treeRoughRef.current;
    if (!svg || tab !== "bernoulli") return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    svg.appendChild(
      rc.rectangle(8, 8, 544, 212, {
        seed: 1101,
        roughness: 0.75,
        stroke: "var(--line-strong)",
        strokeWidth: 1.4,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    if (matchMode === "exact") {
      const bars = bernCalc.dist;
      const maxProb = Math.max(0.05, ...bars.map((b) => b.prob));
      const chartLeft = 48;
      const chartW = 468;
      const chartBottom = 180;
      const chartH = 132;
      const slotW = chartW / Math.max(bars.length, 1);
      const barW = Math.max(18, Math.min(48, slotW * 0.62));

      svg.appendChild(
        rc.line(chartLeft, chartBottom, chartLeft + chartW, chartBottom, {
          seed: 1102,
          roughness: 0.8,
          stroke: "var(--line-strong)",
          strokeWidth: 1.5,
        }),
      );

      bars.forEach((b, i) => {
        const bx = chartLeft + i * slotW + (slotW - barW) / 2;
        const bh = Math.max(4, (b.prob / maxProb) * chartH);
        const by = chartBottom - bh;
        const isTarget = b.k === safeK;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("data-prob-bar", isTarget ? "target" : "other");
        g.appendChild(
          rc.rectangle(bx, by, barW, bh, {
            seed: 1110 + i,
            roughness: 0.9,
            stroke: isTarget ? "var(--accent)" : "var(--mark)",
            strokeWidth: isTarget ? 2.2 : 1.5,
            fill: isTarget ? "var(--riso-coral)" : "var(--riso-mint)",
            fillStyle: isTarget ? "hachure" : "solid",
            hachureGap: 7,
            fillWeight: 1.1,
          }),
        );
        svg.appendChild(g);
      });
      return;
    }

    // 多局胜负路径树（bo3 与 bo5 共用简洁分叉骨架）
    const addBranch = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      stroke: string,
      layer: string,
      seed: number,
      dashed = false,
    ) => {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("data-tree-layer", layer);
      g.appendChild(
        rc.line(x1, y1, x2, y2, {
          seed,
          roughness: 0.85,
          stroke,
          strokeWidth: dashed ? 1.8 : 2.2,
          strokeLineDash: dashed ? [5, 4] : undefined,
        }),
      );
      svg.appendChild(g);
    };

    if (matchMode === "bo3") {
      // 0:0 -> 局1
      addBranch(66, 114, 174, 62, "var(--positive)", "1", 1121);
      addBranch(66, 114, 174, 166, "var(--accent)", "1", 1122);
      // 局1 -> 局2
      addBranch(174, 62, 310, 38, "var(--positive)", "1", 1123);
      addBranch(174, 62, 310, 96, "var(--accent)", "2", 1124);
      addBranch(174, 166, 310, 134, "var(--positive)", "2", 1125);
      addBranch(174, 166, 310, 188, "var(--accent)", "1", 1126);
      // 局2 -> 局3（只有 1:1 才进入第 3 局）
      addBranch(310, 96, 446, 78, "var(--positive)", "2", 1127);
      addBranch(310, 96, 446, 112, "var(--accent)", "2", 1128);
      addBranch(310, 134, 446, 118, "var(--positive)", "2", 1129);
      addBranch(310, 134, 446, 152, "var(--accent)", "2", 1130);

      // 2:0 提前结束红虚警示框
      const stopBox = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "g",
      );
      stopBox.setAttribute("data-tree-stop", "");
      stopBox.appendChild(
        rc.rectangle(340, 22, 184, 34, {
          seed: 1135,
          roughness: 1.0,
          stroke: "var(--accent)",
          strokeWidth: 1.9,
          strokeLineDash: [5, 3],
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 10,
          fillWeight: 0.85,
        }),
      );
      svg.appendChild(stopBox);
      return;
    }

    // bo5 精简路径树（聚焦 3:0 / 3:1 / 3:2 胜支结构）
    addBranch(66, 114, 188, 48, "var(--positive)", "1", 1141);
    addBranch(66, 114, 188, 114, "var(--mark)", "2", 1142);
    addBranch(66, 114, 188, 178, "var(--mark)", "2", 1143);
    addBranch(188, 48, 360, 48, "var(--positive)", "1", 1144);
    addBranch(188, 114, 360, 114, "var(--positive)", "2", 1145);
    addBranch(188, 178, 360, 178, "var(--positive)", "2", 1146);

    const stopBox = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    stopBox.setAttribute("data-tree-stop", "");
    stopBox.appendChild(
      rc.rectangle(348, 28, 178, 40, {
        seed: 1150,
        roughness: 1.0,
        stroke: "var(--accent)",
        strokeWidth: 1.9,
        strokeLineDash: [5, 3],
        fill: "var(--riso-butter)",
        fillStyle: "hachure",
        hachureGap: 10,
        fillWeight: 0.85,
      }),
    );
    svg.appendChild(stopBox);
  }, [tab, matchMode, bernCalc.dist, safeK]);

  // ── Rough.js：频率收敛折线坐标系 ──
  useEffect(() => {
    const svg = freqRoughRef.current;
    if (!svg || tab !== "bernoulli") return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    svg.appendChild(
      rc.rectangle(8, 8, 544, 132, {
        seed: 1201,
        roughness: 0.75,
        stroke: "var(--line-strong)",
        strokeWidth: 1.3,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    // 坐标轴
    svg.appendChild(
      rc.line(48, 118, 526, 118, {
        seed: 1202,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 1.3,
      }),
    );
    svg.appendChild(
      rc.line(48, 24, 48, 118, {
        seed: 1203,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 1.3,
      }),
    );
    // 理论概率虚线
    const theoY = 118 - bernCalc.targetProb * 92;
    svg.appendChild(
      rc.line(48, theoY, 526, theoY, {
        seed: 1204,
        roughness: 0.6,
        stroke: "var(--positive)",
        strokeWidth: 1.8,
        strokeLineDash: [6, 4],
      }),
    );

    if (simHistory.length >= 2) {
      const maxT = Math.max(10, simHistory[simHistory.length - 1]!.trial);
      const pts: Array<[number, number]> = simHistory.map((pt) => [
        48 + (pt.trial / maxT) * 474,
        118 - pt.freq * 92,
      ]);
      svg.appendChild(
        rc.linearPath(pts, {
          seed: 1210,
          roughness: 0.45,
          stroke: "var(--accent)",
          strokeWidth: 2.2,
        }),
      );
    }
  }, [tab, bernCalc.targetProb, simHistory]);

  // ── GSAP 3 步时间线（0..2）──
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          setProgress(tl.progress() * 100);
        },
        onComplete: () => {
          setPlaying(false);
          setStep(2);
          setProgress(100);
        },
      });

      if (tab === "locate") {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-loc-anchor]",
            { scale: 1, transformOrigin: "center center" },
            { scale: 1.2, duration: 0.45, ease: "back.out(2)" },
            0.12,
          )
          .fromTo(
            "[data-loc-denom-badge]",
            { opacity: 0, y: 6 },
            { opacity: 1, y: 0, duration: 0.35 },
            0.35,
          )
          .addLabel("step1", 1.0)
          .fromTo(
            "[data-loc-link]",
            { opacity: 0 },
            { opacity: 1, duration: 0.4 },
            1.08,
          )
          .fromTo(
            "[data-loc-valid]",
            { scale: 1, transformOrigin: "center center" },
            {
              scale: 1.16,
              duration: 0.35,
              stagger: 0.08,
              ease: "back.out(1.8)",
            },
            1.2,
          )
          .addLabel("step2", 2.0);
      } else if (matchMode === "exact") {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-prob-bar]",
            { scaleY: 0.1, opacity: 0.4, transformOrigin: "center bottom" },
            {
              scaleY: 1,
              opacity: 1,
              duration: 0.55,
              stagger: 0.06,
              ease: "power2.out",
            },
            0.1,
          )
          .addLabel("step1", 1.0)
          .to("[data-prob-bar='other']", { opacity: 0.45, duration: 0.35 }, 1.1)
          .fromTo(
            "[data-prob-bar='target']",
            { scaleY: 1, transformOrigin: "center bottom" },
            { scaleY: 1.03, duration: 0.35, ease: "back.out(1.8)" },
            1.15,
          )
          .addLabel("step2", 2.0);
      } else {
        tl.addLabel("step0", 0)
          .fromTo(
            "[data-tree-layer='1']",
            { opacity: 0.15 },
            { opacity: 1, duration: 0.45, stagger: 0.08 },
            0.08,
          )
          .fromTo(
            "[data-tree-stop]",
            { opacity: 0, scale: 0.9, transformOrigin: "center center" },
            { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.6)" },
            0.4,
          )
          .addLabel("step1", 1.0)
          .fromTo(
            "[data-tree-layer='2']",
            { opacity: 0.12 },
            { opacity: 1, duration: 0.5, stagger: 0.08 },
            1.08,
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
  }, [tab, locateMode, circleN, rows, perRow, groups, perGroup, matchMode, nTrials, safeK, pWin]);

  const jumpToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(2, next));
    setStep(clamped);
    setPlaying(false);
    setProgress((clamped / 2) * 100);
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.5, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      setPlaying(false);
      jumpToStep(step >= 2 ? 0 : step + 1);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
    } else {
      if (tl.time() >= 1.98) {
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
    const sec = (clamped / 100) * 2;
    setStep(Math.round(sec));
    if (tlRef.current) tlRef.current.pause(sec);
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

  const resetSim = () => {
    setSimTotal(0);
    setSimWins(0);
    setSimHistory([]);
  };

  const runSimulation = (batch: number) => {
    let total = simTotal;
    let wins = simWins;
    const nextHist = [...simHistory];
    const targetP = bernCalc.targetProb;
    const stride = batch <= 10 ? 1 : 5;
    for (let i = 1; i <= batch; i += 1) {
      total += 1;
      if (Math.random() < targetP) wins += 1;
      if (i % stride === 0 || i === batch) {
        nextHist.push({ trial: total, freq: wins / total });
      }
    }
    setSimTotal(total);
    setSimWins(wins);
    setSimHistory(nextHist.slice(-60));
  };

  const activeMeta = stepMetas[step] ?? stepMetas[0]!;
  const empiricalFreq = simTotal > 0 ? simWins / simTotal : null;

  return (
    <section
      data-visual-lab="sl-prob-simulator"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Dices className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 概率定位法与伯努利赛制（GSAP + Rough.js）
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["locate", "① 定位法秒杀"],
              ["bernoulli", "② 伯努利 & 胜负树"],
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
                "min-h-[44px] rounded-control border px-3 py-1 text-xs transition-colors motion-reduce:transition-none",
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
      <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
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
            onClick={() => jumpToStep(Math.max(0, step - 1))}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="下一步"
            disabled={step >= 2}
            onClick={() => jumpToStep(Math.min(2, step + 1))}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="重播"
            onClick={handleReplay}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {stepMetas.map((m, i) => (
              <button
                key={m.badge}
                type="button"
                aria-label={`跳到步骤 ${i}`}
                onClick={() => jumpToStep(i)}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none",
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
            拖动演示进度
          </label>
          <input
            id={seekId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(progress)}
            onChange={(e) => handleSeek(Number(e.target.value))}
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

      <div ref={rootRef} className="space-y-3">
        {tab === "locate" ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["circle", "圆桌相邻（2/(n−1)）"],
                  ["row", "多排同排（(k−1)/(Rk−1)）"],
                  ["group", "均匀分组同组（(m−1)/(Gm−1)）"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setLocateMode(id);
                    resetPlayback();
                  }}
                  className={cn(
                    "min-h-[44px] rounded-control border px-3 py-1 text-2xs transition-colors motion-reduce:transition-none",
                    locateMode === id
                      ? "border-mark bg-mark-soft font-semibold text-mark"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {locateMode === "circle" ? (
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs md:col-span-2">
                  <span className="flex justify-between text-muted">
                    <span>圆桌总人数 n</span>
                    <strong className="font-mono num text-ink">
                      {circleN} 人
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={14}
                    step={1}
                    value={circleN}
                    onChange={(e) => {
                      setCircleN(Number(e.target.value));
                      resetPlayback();
                    }}
                    aria-label="调整圆桌人数"
                    className="min-h-[44px] w-full accent-accent"
                  />
                </label>
              ) : locateMode === "row" ? (
                <>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>排数 R</span>
                      <strong className="font-mono num text-ink">
                        {rows} 排
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={5}
                      step={1}
                      value={rows}
                      onChange={(e) => {
                        setRows(Number(e.target.value));
                        resetPlayback();
                      }}
                      aria-label="调整排数"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>每排座位数 k</span>
                      <strong className="font-mono num text-ink">
                        {perRow} 座
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={7}
                      step={1}
                      value={perRow}
                      onChange={(e) => {
                        setPerRow(Number(e.target.value));
                        resetPlayback();
                      }}
                      aria-label="调整每排座位数"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>小组数 G</span>
                      <strong className="font-mono num text-ink">
                        {groups} 组
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={5}
                      step={1}
                      value={groups}
                      onChange={(e) => {
                        setGroups(Number(e.target.value));
                        resetPlayback();
                      }}
                      aria-label="调整小组数"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>每组人数 m</span>
                      <strong className="font-mono num text-ink">
                        {perGroup} 人
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={6}
                      step={1}
                      value={perGroup}
                      onChange={(e) => {
                        setPerGroup(Number(e.target.value));
                        resetPlayback();
                      }}
                      aria-label="调整每组人数"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                </>
              )}
            </div>

            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={locateRoughRef}
                  viewBox="0 0 560 200"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 200"
                  role="img"
                  aria-label="定位法座位手绘示意图"
                  className="relative h-auto w-full"
                >
                  {locateMode === "circle" ? (
                    <>
                      <text
                        x="280"
                        y="98"
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        {circleN} 人圆桌
                      </text>
                      <text
                        data-loc-denom-badge=""
                        x="280"
                        y="115"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--mark)"
                      >
                        余 {circleN - 1} 空位
                      </text>
                      {Array.from({ length: circleN }, (_, idx) => {
                        const angle =
                          (idx / circleN) * 2 * Math.PI - Math.PI / 2;
                        const sx = 280 + 70 * Math.cos(angle);
                        const sy = 100 + 70 * Math.sin(angle);
                        const isAnchor = idx === 0;
                        const isValid = idx === 1 || idx === circleN - 1;
                        return (
                          <g
                            key={idx}
                            data-loc-anchor={isAnchor ? "" : undefined}
                            data-loc-valid={isValid ? "" : undefined}
                          >
                            <circle
                              cx={sx}
                              cy={sy}
                              r={isAnchor ? 13 : 11}
                              fill={
                                isAnchor
                                  ? "var(--accent)"
                                  : isValid && step >= 2
                                    ? "var(--positive)"
                                    : "var(--surface)"
                              }
                              stroke={
                                isAnchor
                                  ? "var(--accent)"
                                  : isValid
                                    ? "var(--positive)"
                                    : "var(--line-strong)"
                              }
                              strokeWidth="1.8"
                            />
                            <text
                              x={sx}
                              y={sy + 4}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill={
                                isAnchor || (isValid && step >= 2)
                                  ? "var(--accent-ink)"
                                  : "var(--subtle)"
                              }
                            >
                              {isAnchor
                                ? "甲"
                                : isValid && step >= 2
                                  ? "可"
                                  : idx + 1}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  ) : (
                    (() => {
                      const rCount = locateMode === "row" ? rows : groups;
                      const cCount = locateMode === "row" ? perRow : perGroup;
                      const rowH = Math.min(34, 152 / Math.max(rCount, 1));
                      const startY = (200 - rCount * rowH) / 2;
                      const cellW = Math.min(48, 360 / Math.max(cCount, 1));
                      const startX = 112;
                      return (
                        <>
                          {Array.from({ length: rCount }, (_, rIdx) => {
                            const cy = startY + rIdx * rowH + rowH / 2;
                            return (
                              <g key={rIdx}>
                                <text
                                  x="96"
                                  y={cy + 4}
                                  textAnchor="end"
                                  fontSize="11"
                                  fontWeight="600"
                                  fill="var(--subtle)"
                                >
                                  第 {rIdx + 1}{" "}
                                  {locateMode === "row" ? "排" : "组"}
                                </text>
                                {Array.from({ length: cCount }, (_, cIdx) => {
                                  const isAnchor = rIdx === 0 && cIdx === 0;
                                  const isValid = rIdx === 0 && cIdx > 0;
                                  const cx = startX + cIdx * cellW + 14;
                                  return (
                                    <g
                                      key={cIdx}
                                      data-loc-anchor={
                                        isAnchor ? "" : undefined
                                      }
                                      data-loc-valid={isValid ? "" : undefined}
                                    >
                                      <rect
                                        x={cx - 12}
                                        y={cy - 11}
                                        width="24"
                                        height="22"
                                        rx="5"
                                        fill={
                                          isAnchor
                                            ? "var(--accent)"
                                            : isValid && step >= 2
                                              ? "var(--positive)"
                                              : "var(--surface)"
                                        }
                                        stroke={
                                          isAnchor
                                            ? "var(--accent)"
                                            : isValid
                                              ? "var(--positive)"
                                              : "var(--line-strong)"
                                        }
                                        strokeWidth="1.5"
                                      />
                                      <text
                                        x={cx}
                                        y={cy + 4}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="700"
                                        fill={
                                          isAnchor || (isValid && step >= 2)
                                            ? "var(--accent-ink)"
                                            : "var(--subtle)"
                                        }
                                      >
                                        {isAnchor
                                          ? "甲"
                                          : isValid && step >= 2
                                            ? "可"
                                            : "·"}
                                      </text>
                                    </g>
                                  );
                                })}
                              </g>
                            );
                          })}
                          <text
                            data-loc-denom-badge=""
                            x="530"
                            y="30"
                            textAnchor="end"
                            fontSize="11"
                            fontWeight="700"
                            fill="var(--mark)"
                          >
                            余 {locateCalc.denom} 空位
                          </text>
                        </>
                      );
                    })()
                  )}
                </svg>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive-soft/35 px-3 py-2.5 text-xs">
              <span className="font-mono text-sm font-bold num text-positive">
                P = {locateCalc.frac}（{locateCalc.pct.toFixed(1)}%）
              </span>
              <span className="text-muted">{locateCalc.explain}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["exact", "标准 n 次恰中 k 次"],
                  ["bo3", "三局两胜（防末局陷阱）"],
                  ["bo5", "五局三胜（防末局陷阱）"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMatchMode(id);
                    resetPlayback();
                    resetSim();
                  }}
                  className={cn(
                    "min-h-[44px] rounded-control border px-3 py-1 text-2xs transition-colors motion-reduce:transition-none",
                    matchMode === id
                      ? "border-mark bg-mark-soft font-semibold text-mark"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>单次/单局胜率 p</span>
                  <strong className="font-mono num text-accent">
                    {Math.round(pWin * 100)}%
                  </strong>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={pWin}
                  onChange={(e) => {
                    setPWin(Number(e.target.value));
                    resetPlayback();
                    resetSim();
                  }}
                  aria-label="调整单局胜率 p"
                  className="min-h-[44px] w-full accent-accent"
                />
              </label>

              {matchMode === "exact" ? (
                <>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>总试验次数 n</span>
                      <strong className="font-mono num text-ink">
                        {nTrials} 次
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={8}
                      step={1}
                      value={nTrials}
                      onChange={(e) => {
                        setNTrials(Number(e.target.value));
                        resetPlayback();
                        resetSim();
                      }}
                      aria-label="调整总试验次数 n"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                  <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                    <span className="flex justify-between text-muted">
                      <span>目标命中次数 k</span>
                      <strong className="font-mono num text-mark">
                        {safeK} 次
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={nTrials}
                      step={1}
                      value={safeK}
                      onChange={(e) => {
                        setKHits(Number(e.target.value));
                        resetPlayback();
                        resetSim();
                      }}
                      aria-label="调整命中次数 k"
                      className="min-h-[44px] w-full accent-accent"
                    />
                  </label>
                </>
              ) : null}
            </div>

            {/* Rough.js 胜负路径树 / 二项分布图 */}
            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={treeRoughRef}
                  viewBox="0 0 560 228"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 228"
                  role="img"
                  aria-label={
                    matchMode === "exact"
                      ? "二项分布手绘柱状图"
                      : "多局赛制胜负路径树"
                  }
                  className="relative h-auto w-full"
                >
                  {matchMode === "exact" ? (
                    (() => {
                      const bars = bernCalc.dist;
                      const maxProb = Math.max(
                        0.05,
                        ...bars.map((b) => b.prob),
                      );
                      const chartLeft = 48;
                      const chartW = 468;
                      const chartBottom = 180;
                      const chartH = 132;
                      const slotW = chartW / Math.max(bars.length, 1);
                      return (
                        <>
                          <text
                            x="280"
                            y="26"
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="700"
                            fill="var(--ink)"
                          >
                            二项分布 P(X = k)（红斜线为目标 k = {safeK}）
                          </text>
                          {bars.map((b, i) => {
                            const cx = chartLeft + i * slotW + slotW / 2;
                            const bh = Math.max(4, (b.prob / maxProb) * chartH);
                            const labelY = Math.max(42, chartBottom - bh - 6);
                            return (
                              <g key={b.label}>
                                <text
                                  x={cx}
                                  y={labelY}
                                  textAnchor="middle"
                                  fontSize="10"
                                  fontWeight="700"
                                  fill={
                                    b.k === safeK
                                      ? "var(--accent)"
                                      : "var(--muted)"
                                  }
                                >
                                  {(b.prob * 100).toFixed(1)}%
                                </text>
                                <text
                                  x={cx}
                                  y={198}
                                  textAnchor="middle"
                                  fontSize="10.5"
                                  fontWeight="600"
                                  fill="var(--ink)"
                                >
                                  k={b.k}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      );
                    })()
                  ) : matchMode === "bo3" ? (
                    <>
                      <text
                        x="66"
                        y="118"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        0:0
                      </text>
                      <text
                        x="174"
                        y="52"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        胜 1:0
                      </text>
                      <text
                        x="174"
                        y="182"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--accent)"
                      >
                        负 0:1
                      </text>
                      <text
                        x="312"
                        y="42"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        2:0 ✓
                      </text>
                      <text
                        x="432"
                        y="43"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--accent)"
                      >
                        已结束！禁打第 3 局
                      </text>
                      <text
                        x="310"
                        y="90"
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--ink)"
                      >
                        1:1
                      </text>
                      <text
                        x="310"
                        y="147"
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--ink)"
                      >
                        1:1
                      </text>
                      <text
                        x="312"
                        y="198"
                        textAnchor="middle"
                        fontSize="10.5"
                        fill="var(--accent)"
                      >
                        0:2 淘汰
                      </text>
                      <text
                        x="490"
                        y="82"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        2:1 险胜
                      </text>
                      <text
                        x="490"
                        y="122"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        2:1 险胜
                      </text>
                      <text
                        x="490"
                        y="156"
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--subtle)"
                      >
                        1:2 负
                      </text>
                    </>
                  ) : (
                    <>
                      <text
                        x="66"
                        y="118"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        0:0
                      </text>
                      <text
                        x="188"
                        y="40"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        连胜3局 (p³)
                      </text>
                      <text
                        x="437"
                        y="52"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--accent)"
                      >
                        3:0 完胜 · 禁打第4局
                      </text>
                      <text
                        x="188"
                        y="104"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--mark)"
                      >
                        前3局2胜1负 · 末局必胜
                      </text>
                      <text
                        x="442"
                        y="118"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        3:1 = C(3,2)p²q·p
                      </text>
                      <text
                        x="188"
                        y="168"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--mark)"
                      >
                        前4局2胜2负 · 末局必胜
                      </text>
                      <text
                        x="442"
                        y="182"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="var(--positive)"
                      >
                        3:2 = C(4,2)p²q²·p
                      </text>
                    </>
                  )}
                </svg>
              </div>
            </div>

            {/* 保留 c90c7fd 显式宽度过渡条 */}
            <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
              <p className="font-mono text-xs font-bold num text-ink">
                {bernCalc.headline}
              </p>
              <div className="space-y-1.5">
                {bernCalc.dist.map((item) => {
                  const isTarget =
                    matchMode === "exact"
                      ? item.k === safeK
                      : item.label === "总胜率";
                  return (
                    <div
                      key={item.label}
                      className="flex items-center gap-2 font-mono text-2xs"
                    >
                      <span className="w-16 shrink-0 text-right text-muted">
                        {item.label}
                      </span>
                      <div className="h-4 flex-1 overflow-hidden rounded bg-surface">
                        <div
                          className={cn(
                            "h-full rounded transition-[width] motion-reduce:transition-none",
                            isTarget ? "bg-accent" : "bg-mark/60",
                          )}
                          style={{
                            width: `${Math.max(2, item.prob * 100)}%`,
                          }}
                        />
                      </div>
                      <span
                        className={cn(
                          "w-14 shrink-0 num",
                          isTarget ? "font-bold text-accent" : "text-muted",
                        )}
                      >
                        {(item.prob * 100).toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-0.5 pt-1 text-2xs text-muted">
                {bernCalc.breakdown.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>

            {/* 互动频率收敛模拟器 */}
            <div className="space-y-2.5 rounded-control border border-line bg-surface-2/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink">
                    大数定律体验：实测频率收敛曲线
                  </p>
                  <p className="font-mono text-2xs num text-subtle">
                    理论 {(bernCalc.targetProb * 100).toFixed(1)}% ｜ 已模拟{" "}
                    {simTotal} 次 ｜ 实测{" "}
                    {empiricalFreq !== null
                      ? `${(empiricalFreq * 100).toFixed(1)}%（偏差 ${((empiricalFreq - bernCalc.targetProb) * 100).toFixed(1)}%）`
                      : "等待点击模拟"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => runSimulation(10)}
                    className="riso-tool min-h-[44px] px-3 text-xs font-bold"
                  >
                    模拟 +10 次
                  </button>
                  <button
                    type="button"
                    onClick={() => runSimulation(100)}
                    className="riso-tool min-h-[44px] bg-riso-mint px-3 text-xs font-bold text-riso-ink"
                  >
                    模拟 +100 次
                  </button>
                  <button
                    type="button"
                    onClick={resetSim}
                    disabled={simTotal === 0}
                    className="riso-tool min-h-[44px] px-3 text-xs disabled:opacity-40"
                  >
                    清零
                  </button>
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-[560px]">
                <svg
                  ref={freqRoughRef}
                  viewBox="0 0 560 148"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
                <svg
                  viewBox="0 0 560 148"
                  role="img"
                  aria-label="频率收敛折线图"
                  className="relative h-auto w-full"
                >
                  <text
                    x="42"
                    y="30"
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--subtle)"
                  >
                    100%
                  </text>
                  <text
                    x="42"
                    y="75"
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--subtle)"
                  >
                    50%
                  </text>
                  <text
                    x="42"
                    y="121"
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--subtle)"
                  >
                    0%
                  </text>
                  <text
                    x="524"
                    y="134"
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--subtle)"
                  >
                    绿虚线 = 理论概率 · 红折线 = 实测频率（N = {simTotal}）
                  </text>
                  {simHistory.length === 0 ? (
                    <text
                      x="288"
                      y="72"
                      textAnchor="middle"
                      fontSize="11.5"
                      fill="var(--subtle)"
                    >
                      点击「模拟 +10 次 / +100 次」观察红线向绿虚线收敛
                    </text>
                  ) : null}
                </svg>
              </div>
            </div>

            <div className="rounded-control border border-warning/45 bg-warning-soft/35 px-3 py-2 text-xs leading-5 text-ink">
              {bernCalc.trap}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
