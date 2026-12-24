"use client";

import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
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
import { prefersReducedMotion } from "@/lib/motion";

export type PanduanVisualLabKind =
  | "pd-logic-chain"
  | "pd-syllogism-venn"
  | "pd-yituowu-board"
  | "pd-argument-causal";

// ════════════════════════════════════════════════════════════════════════════
// 1. 假言逻辑链与逆否/摩根推演器（pd-logic-chain）
// ════════════════════════════════════════════════════════════════════════════

type ProbeMode =
  | "forward-valid"
  | "contra-valid"
  | "blocked-reverse"
  | "blocked-deny-front"
  | "sub1-valid"
  | "sub2-contra"
  | "sub1-blocked"
  | "sub2-blocked"
  | "morgan-contra"
  | "morgan-disj"
  | "morgan-blocked";

interface LogicProbe {
  id: string;
  premise: string;
  valid: boolean;
  verdict: string;
  mode: ProbeMode;
  badge: string;
}

interface LogicChainNodes {
  main: readonly string[];
  contra: readonly string[];
  dual?: {
    sub1Main: readonly [string, string];
    sub1Contra: readonly [string, string];
    sub2Main: readonly [string, string];
    sub2Contra: readonly [string, string];
  };
  morganExtra?: { label: string; result: string };
}

interface LogicCase {
  id: string;
  label: string;
  rawText: string;
  formula: string;
  contrapositive: string;
  morganNote: string;
  nodes: LogicChainNodes;
  probes: LogicProbe[];
}

const LOGIC_CASES: readonly LogicCase[] = [
  {
    id: "front-to-back",
    label: "前推后 + 逆否",
    rawText: "只要通过初审，就会进入复试；如果进入复试，就必须提交论文。",
    formula: "初审 → 复试 → 论文",
    contrapositive: "¬论文 → ¬复试 → ¬初审",
    morganNote: "连锁串联：前推后顺连，逆否整链反向且全部取非。",
    nodes: {
      main: ["初审", "复试", "论文"],
      contra: ["¬论文", "¬复试", "¬初审"],
    },
    probes: [
      {
        id: "p1",
        premise: "已知：通过了初审（肯前）",
        valid: true,
        verdict: "必真：进入复试且提交论文（肯前必肯后）",
        mode: "forward-valid",
        badge: "顺链直达",
      },
      {
        id: "p2",
        premise: "已知：未提交论文（否后）",
        valid: true,
        verdict: "必真：未进入复试且未通过初审（否后必否前）",
        mode: "contra-valid",
        badge: "逆否直达",
      },
      {
        id: "p3",
        premise: "已知：提交了论文（肯后）",
        valid: false,
        verdict: "不确定！肯后推不出肯前，未必通过初审",
        mode: "blocked-reverse",
        badge: "逆推拦停",
      },
      {
        id: "p4",
        premise: "已知：未通过初审（否前）",
        valid: false,
        verdict: "不确定！否前推不出否后，未必没交论文",
        mode: "blocked-deny-front",
        badge: "否前拦停",
      },
    ],
  },
  {
    id: "back-to-front",
    label: "后推前 + 除非否则",
    rawText: "只有具备资质，才能承接工程；除非资金到位，否则无法开工。",
    formula: "承接 → 资质；开工 → 资金到位",
    contrapositive: "¬资质 → ¬承接；¬资金到位 → ¬开工",
    morganNote: "口诀：「只有 A 才 B」＝ B → A；「除非 A 否则 B」＝ ¬A → B（即 ¬B → A）。",
    nodes: {
      main: ["承接", "资质"],
      contra: ["¬资质", "¬承接"],
      dual: {
        sub1Main: ["承接", "资质"],
        sub1Contra: ["¬资质", "¬承接"],
        sub2Main: ["开工", "资金到位"],
        sub2Contra: ["¬资金到位", "¬开工"],
      },
    },
    probes: [
      {
        id: "p1",
        premise: "已知：承接了工程",
        valid: true,
        verdict: "必真：一定具备资质（后推前肯前）",
        mode: "sub1-valid",
        badge: "链① 肯前",
      },
      {
        id: "p2",
        premise: "已知：资金未到位",
        valid: true,
        verdict: "必真：一定无法开工（¬A → B）",
        mode: "sub2-contra",
        badge: "链② 逆否",
      },
      {
        id: "p3",
        premise: "已知：具备资质",
        valid: false,
        verdict: "不确定！「具备资质」是必要条件而非充分条件",
        mode: "sub1-blocked",
        badge: "链① 肯后拦停",
      },
      {
        id: "p4",
        premise: "已知：资金到位了",
        valid: false,
        verdict: "不确定！资金到位只是开工的必要条件，未必已开工",
        mode: "sub2-blocked",
        badge: "链② 肯后拦停",
      },
    ],
  },
  {
    id: "morgan",
    label: "且/或 + 德·摩根",
    rawText: "如果甲和乙都去，那么丙或丁去；实际丙和丁都没去。",
    formula: "(甲 ∧ 乙) → (丙 ∨ 丁)",
    contrapositive: "(¬丙 ∧ ¬丁) → (¬甲 ∨ ¬乙)",
    morganNote: "德·摩根：¬(甲∧乙) ＝ ¬甲∨¬乙；¬(丙∨丁) ＝ ¬丙∧¬丁；否一推肯：¬甲∨¬乙 等价于 甲→¬乙。",
    nodes: {
      main: ["甲 ∧ 乙", "丙 ∨ 丁"],
      contra: ["¬丙 ∧ ¬丁", "¬甲 ∨ ¬乙"],
      morganExtra: { label: "否一推肯 (+甲)", result: "¬乙" },
    },
    probes: [
      {
        id: "p1",
        premise: "已知：丙和丁都没去",
        valid: true,
        verdict: "必真：¬甲 ∨ ¬乙（甲乙至少有一人不去）",
        mode: "morgan-contra",
        badge: "逆否直达",
      },
      {
        id: "p2",
        premise: "已知：丙丁都没去，且甲去了",
        valid: true,
        verdict: "必真：乙一定不去（或关系否一推肯）",
        mode: "morgan-disj",
        badge: "否一推肯",
      },
      {
        id: "p3",
        premise: "已知：丙丁都没去 ⇒ 甲乙都不去",
        valid: false,
        verdict: "错误！并非「都去」只推出「至少一人不去」，不能推出两人都不去",
        mode: "morgan-blocked",
        badge: "或≠且 拦停",
      },
    ],
  },
];

interface LogicNodeBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  state: "neutral" | "mark" | "accent" | "muted" | "danger";
  seed: number;
}

interface LogicEdgeSpec {
  d: string;
  kind: "base" | "mark" | "accent" | "blocked";
  cross?: { x: number; y: number };
  label?: string;
  lx?: number;
  ly?: number;
}

function buildLogicDiagramGeometry(
  active: LogicCase,
  probe: LogicProbe,
  vertical: boolean,
): {
  vbW: number;
  vbH: number;
  nodes: LogicNodeBox[];
  edges: LogicEdgeSpec[];
  rowLabels: Array<{ x: number; y: number; text: string; highlight: boolean }>;
  stopNote?: { x: number; y: number; text: string };
} {
  const mode = probe.mode;
  const nodes: LogicNodeBox[] = [];
  const edges: LogicEdgeSpec[] = [];
  const rowLabels: Array<{ x: number; y: number; text: string; highlight: boolean }> = [];
  let stopNote: { x: number; y: number; text: string } | undefined;

  if (active.id === "front-to-back") {
    const mainActive = mode === "forward-valid";
    const contraActive = mode === "contra-valid";
    const revBlocked = mode === "blocked-reverse";
    const denyBlocked = mode === "blocked-deny-front";

    if (!vertical) {
      const xs = [52, 250, 448];
      const w = 136;
      const h = 48;
      const y1 = 44;
      const y2 = 166;
      rowLabels.push(
        { x: 52, y: 30, text: "① 标准翻译链（前 → 后）", highlight: mainActive || revBlocked || denyBlocked },
        { x: 52, y: 152, text: "② 等价逆否链对照（¬后 → ¬前）", highlight: contraActive || revBlocked || denyBlocked },
      );

      active.nodes.main.forEach((label, i) => {
        nodes.push({
          x: xs[i] ?? 0,
          y: y1,
          w,
          h,
          label,
          state: mainActive ? "mark" : revBlocked && i === 2 ? "danger" : denyBlocked && i === 0 ? "danger" : "neutral",
          seed: 10 + i * 7,
        });
      });
      active.nodes.contra.forEach((label, i) => {
        nodes.push({
          x: xs[i] ?? 0,
          y: y2,
          w,
          h,
          label,
          state: contraActive ? "accent" : revBlocked || denyBlocked ? "accent" : "muted",
          seed: 40 + i * 7,
        });
      });

      for (let i = 0; i < 2; i += 1) {
        const x1 = (xs[i] ?? 0) + w + 4;
        const x2 = (xs[i + 1] ?? 0) - 4;
        edges.push({ d: `M ${x1} ${y1 + h / 2} L ${x2} ${y1 + h / 2}`, kind: mainActive ? "mark" : "base" });
        edges.push({ d: `M ${x1} ${y2 + h / 2} L ${x2} ${y2 + h / 2}`, kind: contraActive ? "accent" : "base" });
      }
      if (revBlocked) {
        edges.push({
          d: `M 444 ${y1 + h + 12} Q 318 ${y1 + h + 34} 192 ${y1 + h + 12}`,
          kind: "blocked",
          cross: { x: 318, y: y1 + h + 23 },
        });
        stopNote = { x: 318, y: y1 + h + 50, text: "肯后禁逆推！应看下方逆否链" };
      } else if (denyBlocked) {
        edges.push({
          d: `M 192 ${y1 + h + 12} Q 318 ${y1 + h + 34} 444 ${y1 + h + 12}`,
          kind: "blocked",
          cross: { x: 318, y: y1 + h + 23 },
        });
        stopNote = { x: 318, y: y1 + h + 50, text: "否前推不出！只有否后才能推否前" };
      }
      return { vbW: 640, vbH: 244, nodes, edges, rowLabels, stopNote };
    }

    // 窄屏纵向排版
    const ys = [46, 128, 210];
    const w = 128;
    const h = 44;
    const x1 = 18;
    const x2 = 194;
    rowLabels.push(
      { x: 18, y: 28, text: "标准链", highlight: mainActive || revBlocked || denyBlocked },
      { x: 194, y: 28, text: "等价逆否链", highlight: contraActive || revBlocked || denyBlocked },
    );
    active.nodes.main.forEach((label, i) => {
      nodes.push({
        x: x1,
        y: ys[i] ?? 0,
        w,
        h,
        label,
        state: mainActive ? "mark" : revBlocked && i === 2 ? "danger" : denyBlocked && i === 0 ? "danger" : "neutral",
        seed: 10 + i * 7,
      });
    });
    active.nodes.contra.forEach((label, i) => {
      nodes.push({
        x: x2,
        y: ys[i] ?? 0,
        w,
        h,
        label,
        state: contraActive ? "accent" : revBlocked || denyBlocked ? "accent" : "muted",
        seed: 40 + i * 7,
      });
    });
    for (let i = 0; i < 2; i += 1) {
      const yStart = (ys[i] ?? 0) + h + 3;
      const yEnd = (ys[i + 1] ?? 0) - 3;
      edges.push({ d: `M ${x1 + w / 2} ${yStart} L ${x1 + w / 2} ${yEnd}`, kind: mainActive ? "mark" : "base" });
      edges.push({ d: `M ${x2 + w / 2} ${yStart} L ${x2 + w / 2} ${yEnd}`, kind: contraActive ? "accent" : "base" });
    }
    if (revBlocked) {
      edges.push({
        d: `M ${x1 + w + 10} ${ys[2]! + h / 2} Q ${x1 + w + 32} 150 ${x1 + w + 10} ${ys[0]! + h / 2}`,
        kind: "blocked",
        cross: { x: x1 + w + 21, y: 150 },
      });
      stopNote = { x: 170, y: 294, text: "肯后禁逆推！对照右侧逆否链" };
    } else if (denyBlocked) {
      edges.push({
        d: `M ${x1 + w + 10} ${ys[0]! + h / 2} Q ${x1 + w + 32} 150 ${x1 + w + 10} ${ys[2]! + h / 2}`,
        kind: "blocked",
        cross: { x: x1 + w + 21, y: 150 },
      });
      stopNote = { x: 170, y: 294, text: "否前推不出！对照右侧逆否链" };
    }
    return { vbW: 340, vbH: 320, nodes, edges, rowLabels, stopNote };
  }

  if (active.id === "back-to-front" && active.nodes.dual) {
    const dual = active.nodes.dual;
    const s1Ok = mode === "sub1-valid";
    const s1Bad = mode === "sub1-blocked";
    const s2Ok = mode === "sub2-contra";
    const s2Bad = mode === "sub2-blocked";

    if (!vertical) {
      const w = 112;
      const h = 44;
      rowLabels.push(
        { x: 24, y: 30, text: "链① 只有资质，才承接工程", highlight: s1Ok || s1Bad },
        { x: 340, y: 30, text: "链② 除非资金到位，否则不开工", highlight: s2Ok || s2Bad },
      );
      // 链① 上主 下逆否
      nodes.push(
        { x: 24, y: 46, w, h, label: dual.sub1Main[0], state: s1Ok ? "mark" : "neutral", seed: 11 },
        { x: 184, y: 46, w, h, label: dual.sub1Main[1], state: s1Ok ? "mark" : s1Bad ? "danger" : "neutral", seed: 12 },
        { x: 24, y: 148, w, h, label: dual.sub1Contra[0], state: s1Bad ? "accent" : "muted", seed: 13 },
        { x: 184, y: 148, w, h, label: dual.sub1Contra[1], state: s1Bad ? "accent" : "muted", seed: 14 },
      );
      edges.push(
        { d: `M 140 68 L 180 68`, kind: s1Ok ? "mark" : "base" },
        { d: `M 140 170 L 180 170`, kind: "base" },
      );
      // 链② 上主 下逆否
      nodes.push(
        { x: 340, y: 46, w, h, label: dual.sub2Main[0], state: "neutral", seed: 21 },
        { x: 500, y: 46, w, h, label: dual.sub2Main[1], state: s2Bad ? "danger" : "neutral", seed: 22 },
        { x: 340, y: 148, w, h, label: dual.sub2Contra[0], state: s2Ok || s2Bad ? "accent" : "muted", seed: 23 },
        { x: 500, y: 148, w, h, label: dual.sub2Contra[1], state: s2Ok || s2Bad ? "accent" : "muted", seed: 24 },
      );
      edges.push(
        { d: `M 456 68 L 496 68`, kind: "base" },
        { d: `M 456 170 L 496 170`, kind: s2Ok ? "accent" : "base" },
      );
      if (s1Bad) {
        edges.push({ d: `M 240 94 Q 160 124 80 94`, kind: "blocked", cross: { x: 160, y: 109 } });
        stopNote = { x: 160, y: 134, text: "肯后不可逆推" };
      } else if (s2Bad) {
        edges.push({ d: `M 556 94 Q 476 124 396 94`, kind: "blocked", cross: { x: 476, y: 109 } });
        stopNote = { x: 476, y: 134, text: "必要条件 ≠ 充分条件" };
      }
      return { vbW: 640, vbH: 230, nodes, edges, rowLabels, stopNote };
    }

    // 窄屏纵向
    const w = 122;
    const h = 42;
    rowLabels.push(
      { x: 18, y: 24, text: "链① 承接 → 资质（及逆否）", highlight: s1Ok || s1Bad },
      { x: 18, y: 174, text: "链② 开工 → 资金到位（及逆否）", highlight: s2Ok || s2Bad },
    );
    nodes.push(
      { x: 18, y: 38, w, h, label: dual.sub1Main[0], state: s1Ok ? "mark" : "neutral", seed: 11 },
      { x: 198, y: 38, w, h, label: dual.sub1Main[1], state: s1Ok ? "mark" : s1Bad ? "danger" : "neutral", seed: 12 },
      { x: 18, y: 104, w, h, label: dual.sub1Contra[0], state: s1Bad ? "accent" : "muted", seed: 13 },
      { x: 198, y: 104, w, h, label: dual.sub1Contra[1], state: s1Bad ? "accent" : "muted", seed: 14 },
      { x: 18, y: 188, w, h, label: dual.sub2Main[0], state: "neutral", seed: 21 },
      { x: 198, y: 188, w, h, label: dual.sub2Main[1], state: s2Bad ? "danger" : "neutral", seed: 22 },
      { x: 18, y: 254, w, h, label: dual.sub2Contra[0], state: s2Ok || s2Bad ? "accent" : "muted", seed: 23 },
      { x: 198, y: 254, w, h, label: dual.sub2Contra[1], state: s2Ok || s2Bad ? "accent" : "muted", seed: 24 },
    );
    edges.push(
      { d: `M 144 59 L 194 59`, kind: s1Ok ? "mark" : "base" },
      { d: `M 144 125 L 194 125`, kind: "base" },
      { d: `M 144 209 L 194 209`, kind: "base" },
      { d: `M 144 275 L 194 275`, kind: s2Ok ? "accent" : "base" },
    );
    if (s1Bad) {
      edges.push({ d: `M 259 83 Q 170 98 81 83`, kind: "blocked", cross: { x: 170, y: 90 } });
      stopNote = { x: 170, y: 312, text: "肯后不可逆推（仅必要条件）" };
    } else if (s2Bad) {
      edges.push({ d: `M 259 233 Q 170 248 81 233`, kind: "blocked", cross: { x: 170, y: 240 } });
      stopNote = { x: 170, y: 312, text: "资金到位只是必要条件" };
    }
    return { vbW: 340, vbH: 326, nodes, edges, rowLabels, stopNote };
  }

  // 德·摩根
  const mContra = mode === "morgan-contra";
  const mDisj = mode === "morgan-disj";
  const mBad = mode === "morgan-blocked";

  if (!vertical) {
    const w = 154;
    const h = 48;
    rowLabels.push(
      { x: 52, y: 30, text: "① 原命题翻译链", highlight: false },
      { x: 52, y: 130, text: "② 逆否 + 德·摩根变体", highlight: mContra || mDisj || mBad },
    );
    nodes.push(
      { x: 52, y: 44, w, h, label: active.nodes.main[0] ?? "", state: "neutral", seed: 31 },
      { x: 264, y: 44, w, h, label: active.nodes.main[1] ?? "", state: "neutral", seed: 32 },
      { x: 52, y: 146, w, h, label: active.nodes.contra[0] ?? "", state: mContra || mDisj ? "accent" : "muted", seed: 33 },
      { x: 264, y: 146, w, h, label: active.nodes.contra[1] ?? "", state: mContra || mDisj ? "accent" : mBad ? "danger" : "muted", seed: 34 },
    );
    edges.push(
      { d: `M 210 68 L 260 68`, kind: "base" },
      { d: `M 210 170 L 260 170`, kind: mContra || mDisj ? "accent" : "base" },
    );
    nodes.push({
      x: 478,
      y: 146,
      w: 112,
      h,
      label: mBad ? "¬甲 ∧ ¬乙" : "¬乙",
      state: mDisj ? "mark" : mBad ? "danger" : "muted",
      seed: 35,
    });
    if (mBad) {
      edges.push({ d: `M 422 170 L 474 170`, kind: "blocked", cross: { x: 448, y: 170 } });
      stopNote = { x: 448, y: 214, text: "德·摩根：或 ≠ 且" };
    } else {
      edges.push({
        d: `M 422 170 L 474 170`,
        kind: mDisj ? "mark" : "base",
        label: "+甲",
        lx: 448,
        ly: 160,
      });
    }
    return { vbW: 640, vbH: 230, nodes, edges, rowLabels, stopNote };
  }

  // 窄屏纵向摩根
  const w = 136;
  const h = 44;
  rowLabels.push(
    { x: 18, y: 26, text: "原命题链", highlight: false },
    { x: 18, y: 108, text: "逆否 + 德·摩根展开", highlight: mContra || mDisj || mBad },
  );
  nodes.push(
    { x: 18, y: 40, w, h, label: active.nodes.main[0] ?? "", state: "neutral", seed: 31 },
    { x: 186, y: 40, w, h, label: active.nodes.main[1] ?? "", state: "neutral", seed: 32 },
    { x: 18, y: 124, w, h, label: active.nodes.contra[0] ?? "", state: mContra || mDisj ? "accent" : "muted", seed: 33 },
    { x: 186, y: 124, w, h, label: active.nodes.contra[1] ?? "", state: mContra || mDisj ? "accent" : mBad ? "danger" : "muted", seed: 34 },
    { x: 186, y: 222, w, h, label: mBad ? "¬甲 ∧ ¬乙" : "¬乙", state: mDisj ? "mark" : mBad ? "danger" : "muted", seed: 35 },
  );
  edges.push(
    { d: `M 158 62 L 182 62`, kind: "base" },
    { d: `M 158 146 L 182 146`, kind: mContra || mDisj ? "accent" : "base" },
  );
  if (mBad) {
    edges.push({ d: `M 254 172 L 254 218`, kind: "blocked", cross: { x: 254, y: 195 } });
    stopNote = { x: 170, y: 294, text: "德·摩根：¬(甲∧乙) 是「或」不是「且」" };
  } else {
    edges.push({
      d: `M 254 172 L 254 218`,
      kind: mDisj ? "mark" : "base",
      label: "否一推肯 +甲",
      lx: 180,
      ly: 199,
    });
  }
  return { vbW: 340, vbH: 312, nodes, edges, rowLabels, stopNote };
}

function LogicDiagramSvg({
  active,
  probe,
  vertical,
  replayKey,
}: {
  active: LogicCase;
  probe: LogicProbe;
  vertical: boolean;
  replayKey: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGSVGElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const markerBaseId = useId();
  const markerMarkId = `${markerBaseId}-mark`;
  const markerAccentId = `${markerBaseId}-accent`;
  const markerGrayId = `${markerBaseId}-gray`;

  const geo = buildLogicDiagramGeometry(active, probe, vertical);

  useEffect(() => {
    const host = hostRef.current;
    const roughSvg = roughRef.current;
    const overlay = overlayRef.current;
    if (!host || !roughSvg || !overlay) return;

    gsap.registerPlugin(DrawSVGPlugin);
    roughSvg.replaceChildren();
    const rc = rough.svg(roughSvg);

    for (const node of geo.nodes) {
      const fill =
        node.state === "mark"
          ? "var(--riso-mint)"
          : node.state === "accent"
            ? "var(--riso-butter)"
            : node.state === "danger"
              ? "var(--riso-coral)"
              : "var(--surface)";
      const stroke =
        node.state === "mark"
          ? "var(--mark)"
          : node.state === "accent"
            ? "var(--line-strong)"
            : node.state === "danger"
              ? "var(--negative)"
              : node.state === "muted"
                ? "var(--line-sheet)"
                : "var(--line-strong)";
      roughSvg.appendChild(
        rc.rectangle(node.x, node.y, node.w, node.h, {
          seed: node.seed,
          roughness: 1.05,
          bowing: 0.9,
          stroke,
          strokeWidth: node.state === "neutral" || node.state === "muted" ? 1.5 : 2.1,
          fill,
          fillStyle: "solid",
        }),
      );
    }

    const ctx = gsap.context(() => {
      const activeEdges = overlay.querySelectorAll<SVGPathElement>("[data-draw-edge='1']");
      const crossStrokes = overlay.querySelectorAll<SVGLineElement>("[data-cross='1']");
      const reduced = prefersReducedMotion();
      if (reduced) {
        gsap.set(activeEdges, { drawSVG: "100%" });
        gsap.set(crossStrokes, { drawSVG: "100%" });
        return;
      }
      if (activeEdges.length > 0) {
        gsap.fromTo(
          activeEdges,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.42, stagger: 0.16, ease: "power2.out" },
        );
      }
      if (crossStrokes.length > 0) {
        gsap.fromTo(
          crossStrokes,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            duration: 0.22,
            stagger: 0.1,
            delay: 0.28,
            ease: "power2.out",
          },
        );
      }
    }, host);

    return () => {
      ctx.revert();
    };
  }, [geo, replayKey]);

  return (
    <div
      ref={hostRef}
      style={{ aspectRatio: `${geo.vbW} / ${geo.vbH}` }}
      className="relative w-full touch-pan-y select-none"
    >
      {/* Rough.js 手绘节点层 */}
      <svg
        ref={roughRef}
        viewBox={`0 0 ${geo.vbW} ${geo.vbH}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {/* 矢量连线 + GSAP DrawSVG 动效 + 文字层 */}
      <svg
        ref={overlayRef}
        viewBox={`0 0 ${geo.vbW} ${geo.vbH}`}
        role="img"
        aria-label={`假言逻辑链推演图：${active.label}`}
        className="relative h-full w-full"
      >
        <defs>
          <marker
            id={markerGrayId}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--muted)" />
          </marker>
          <marker
            id={markerMarkId}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--mark)" />
          </marker>
          <marker
            id={markerAccentId}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)" />
          </marker>
        </defs>

        {geo.rowLabels.map((rl, i) => (
          <text
            key={i}
            x={rl.x}
            y={rl.y}
            fontSize="11.5"
            fontWeight={rl.highlight ? "700" : "600"}
            fill={rl.highlight ? "var(--ink)" : "var(--subtle)"}
          >
            {rl.text}
          </text>
        ))}

        {geo.edges.map((e, i) => {
          const isAnim = e.kind !== "base";
          const stroke =
            e.kind === "mark"
              ? "var(--mark)"
              : e.kind === "accent"
                ? "var(--accent)"
                : e.kind === "blocked"
                  ? "var(--negative)"
                  : "var(--muted)";
          const markerEnd =
            e.kind === "mark"
              ? `url(#${markerMarkId})`
              : e.kind === "accent" || e.kind === "blocked"
                ? `url(#${markerAccentId})`
                : `url(#${markerGrayId})`;
          return (
            <g key={i}>
              <path
                d={e.d}
                data-draw-edge={isAnim ? "1" : undefined}
                fill="none"
                stroke={stroke}
                strokeWidth={isAnim ? "3" : "1.8"}
                strokeDasharray={e.kind === "blocked" ? "6 4" : undefined}
                strokeLinecap="round"
                markerEnd={markerEnd}
              />
              {e.label && e.lx !== undefined && e.ly !== undefined ? (
                <text
                  x={e.lx}
                  y={e.ly}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={e.kind === "mark" ? "var(--mark)" : "var(--subtle)"}
                >
                  {e.label}
                </text>
              ) : null}
              {e.cross ? (
                <g>
                  <circle
                    cx={e.cross.x}
                    cy={e.cross.y}
                    r="11"
                    fill="var(--riso-coral)"
                    stroke="var(--line-strong)"
                    strokeWidth="1.5"
                  />
                  <line
                    data-cross="1"
                    x1={e.cross.x - 5}
                    y1={e.cross.y - 5}
                    x2={e.cross.x + 5}
                    y2={e.cross.y + 5}
                    stroke="var(--riso-ink)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <line
                    data-cross="1"
                    x1={e.cross.x + 5}
                    y1={e.cross.y - 5}
                    x2={e.cross.x - 5}
                    y2={e.cross.y + 5}
                    stroke="var(--riso-ink)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </g>
              ) : null}
            </g>
          );
        })}

        {geo.nodes.map((node, i) => {
          const textFill =
            node.state === "mark" ||
            node.state === "accent" ||
            node.state === "danger"
              ? "var(--riso-ink)"
              : node.state === "muted"
                ? "var(--muted)"
                : "var(--ink)";
          return (
            <text
              key={i}
              x={node.x + node.w / 2}
              y={node.y + node.h / 2 + 5}
              textAnchor="middle"
              fontSize="14"
              fontWeight="700"
              fill={textFill}
            >
              {node.label}
            </text>
          );
        })}

        {geo.stopNote ? (
          <g>
            <rect
              x={geo.stopNote.x - Math.min(130, geo.stopNote.text.length * 6.5 + 14)}
              y={geo.stopNote.y - 14}
              width={Math.min(260, geo.stopNote.text.length * 13 + 28)}
              height="20"
              rx="6"
              fill="var(--surface)"
              stroke="var(--negative)"
              strokeWidth="1.1"
            />
            <text
              x={geo.stopNote.x}
              y={geo.stopNote.y}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--negative)"
            >
              {geo.stopNote.text}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

function LogicChainLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [probeIdx, setProbeIdx] = useState(0);
  const [replayKey, setReplayKey] = useState(0);
  const active = LOGIC_CASES[caseIdx] ?? LOGIC_CASES[0];
  const probe = active.probes[probeIdx] ?? active.probes[0];

  return (
    <section
      data-visual-lab="pd-logic-chain"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <GitBranch className="size-3.5" aria-hidden />
            交互教具 · 假言逻辑链与逆否/摩根推演器
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            肯前肯后 · 否后否前 · 严防肯后/否前逆推
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setReplayKey((v) => v + 1)}
          className="riso-tool tap-control min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          重播推演
        </button>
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
              "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              idx === caseIdx
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="riso-card-sm bg-surface-2 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-ink">{active.rawText}</p>
          <span
            className={cn(
              "inline-flex items-center rounded-full border border-line-strong px-2.5 py-0.5 font-mono text-2xs font-bold",
              probe.valid
                ? "bg-riso-mint text-riso-ink"
                : "bg-riso-coral text-riso-ink",
            )}
          >
            {probe.badge}
          </span>
        </div>

        {/* 桌面水平双链 / 窄屏纵向双链（均固定 viewBox + aspect 杜绝 0px 坍塌） */}
        <div className="hidden sm:block rounded-control border border-line bg-surface p-2">
          <LogicDiagramSvg
            active={active}
            probe={probe}
            vertical={false}
            replayKey={replayKey}
          />
        </div>
        <div className="block sm:hidden rounded-control border border-line bg-surface p-2">
          <LogicDiagramSvg
            active={active}
            probe={probe}
            vertical={true}
            replayKey={replayKey}
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-control border-[1.5px] border-line-strong bg-surface p-2.5">
            <p className="text-2xs text-subtle">标准翻译链</p>
            <p className="mt-1 font-mono text-sm font-bold text-accent">
              {active.formula}
            </p>
          </div>
          <div
            className={cn(
              "rounded-control border-[1.5px] p-2.5 transition-colors motion-reduce:transition-none",
              !probe.valid || probe.mode.includes("contra")
                ? "border-line-strong bg-riso-butter/35"
                : "border-line-strong bg-surface",
            )}
          >
            <p className="text-2xs text-subtle">等价逆否链</p>
            <p className="mt-1 font-mono text-sm font-bold text-mark">
              {active.contrapositive}
            </p>
          </div>
        </div>
        <p className="text-2xs text-muted">{active.morganNote}</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold text-ink">点击已知条件，即时演播推演路径：</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {active.probes.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setProbeIdx(idx);
                setReplayKey((v) => v + 1);
              }}
              className={cn(
                "min-h-[44px] rounded-control border-[1.5px] px-3 py-2 text-left text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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

function ArgumentCausalStage({
  mode,
  active,
}: {
  mode: "strengthen" | "weaken";
  active: ArgOption;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const causalRoughRef = useRef<SVGSVGElement | null>(null);
  const scaleRoughRef = useRef<SVGSVGElement | null>(null);
  const causalAnimRef = useRef<SVGSVGElement | null>(null);
  const beamRef = useRef<SVGGElement | null>(null);
  const panLeftRef = useRef<SVGGElement | null>(null);
  const panRightRef = useRef<SVGGElement | null>(null);
  const idBase = useId();
  const arrowInk = `${idBase}-ink`;
  const arrowMark = `${idBase}-mark`;
  const arrowAccent = `${idBase}-accent`;

  const angle =
    mode === "weaken"
      ? active.id === "w-reverse"
        ? 18
        : active.id === "w-other"
          ? 12
          : 5
      : active.id === "s-bridge"
        ? -18
        : active.id === "s-no-cause"
          ? -12
          : -5;

  useEffect(() => {
    const stage = stageRef.current;
    const cRough = causalRoughRef.current;
    const sRough = scaleRoughRef.current;
    const cAnim = causalAnimRef.current;
    if (!stage || !cRough || !sRough || !cAnim) return;

    gsap.registerPlugin(DrawSVGPlugin);
    cRough.replaceChildren();
    sRough.replaceChildren();
    const rcC = rough.svg(cRough);
    const rcS = rough.svg(sRough);

    // 因果节点 A 与 B
    cRough.appendChild(
      rcC.rectangle(26, 76, 108, 48, {
        seed: 101,
        roughness: 1.05,
        stroke: "var(--line-strong)",
        strokeWidth: 1.9,
        fill: active.id === "w-reverse" ? "var(--surface)" : "var(--riso-butter)",
        fillStyle: "solid",
      }),
    );
    cRough.appendChild(
      rcC.rectangle(246, 76, 108, 48, {
        seed: 102,
        roughness: 1.05,
        stroke: "var(--line-strong)",
        strokeWidth: 1.9,
        fill: active.id === "s-bridge" ? "var(--riso-mint)" : "var(--surface)",
        fillStyle: "solid",
      }),
    );

    if (active.id === "s-bridge") {
      cRough.appendChild(
        rcC.rectangle(142, 42, 96, 32, {
          seed: 103,
          roughness: 0.95,
          stroke: "var(--mark)",
          strokeWidth: 1.8,
          fill: "var(--riso-mint)",
          fillStyle: "solid",
        }),
      );
    } else if (active.id === "s-no-cause") {
      cRough.appendChild(
        rcC.rectangle(128, 18, 124, 30, {
          seed: 104,
          roughness: 0.95,
          stroke: "var(--muted)",
          strokeWidth: 1.4,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );
      cRough.appendChild(
        rcC.rectangle(96, 146, 188, 32, {
          seed: 105,
          roughness: 0.95,
          stroke: "var(--mark)",
          strokeWidth: 1.6,
          fill: "var(--riso-mint)",
          fillStyle: "solid",
        }),
      );
    } else if (active.id === "s-example") {
      cRough.appendChild(
        rcC.rectangle(136, 144, 108, 30, {
          seed: 106,
          roughness: 1.0,
          stroke: "var(--line-sheet)",
          strokeWidth: 1.3,
          fill: "var(--surface)",
          fillStyle: "solid",
        }),
      );
    } else if (active.id === "w-other") {
      cRough.appendChild(
        rcC.rectangle(80, 144, 118, 40, {
          seed: 107,
          roughness: 1.05,
          stroke: "var(--negative)",
          strokeWidth: 1.9,
          fill: "var(--riso-coral)",
          fillStyle: "solid",
        }),
      );
    } else if (active.id === "w-data") {
      cRough.appendChild(
        rcC.rectangle(124, 146, 132, 30, {
          seed: 108,
          roughness: 1.1,
          stroke: "var(--line-sheet)",
          strokeWidth: 1.3,
          fill: "var(--surface)",
          fillStyle: "solid",
        }),
      );
    }

    // 天平底座三角形（固定）
    sRough.appendChild(
      rcS.polygon(
        [
          [140, 88],
          [116, 162],
          [164, 162],
        ],
        {
          seed: 201,
          roughness: 1.1,
          stroke: "var(--line-strong)",
          strokeWidth: 1.9,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        },
      ),
    );
    sRough.appendChild(
      rcS.line(94, 164, 186, 164, {
        seed: 202,
        roughness: 1.1,
        stroke: "var(--line-strong)",
        strokeWidth: 2.2,
      }),
    );

    const ctx = gsap.context(() => {
      const reduced = prefersReducedMotion();
      const paths = cAnim.querySelectorAll<SVGPathElement>("[data-causal-draw='1']");
      const beam = beamRef.current;
      const panL = panLeftRef.current;
      const panR = panRightRef.current;

      if (reduced) {
        gsap.set(paths, { drawSVG: "100%" });
        if (beam) gsap.set(beam, { rotation: angle, svgOrigin: "140 86" });
        if (panL) gsap.set(panL, { rotation: -angle, svgOrigin: "54 114" });
        if (panR) gsap.set(panR, { rotation: -angle, svgOrigin: "226 114" });
        return;
      }
      if (paths.length > 0) {
        gsap.fromTo(
          paths,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.45, stagger: 0.12, ease: "power2.out" },
        );
      }
      if (beam) {
        gsap.to(beam, {
          rotation: angle,
          svgOrigin: "140 86",
          duration: 0.48,
          ease: "power2.out",
        });
      }
      if (panL) {
        gsap.to(panL, {
          rotation: -angle,
          svgOrigin: "54 114",
          duration: 0.48,
          ease: "power2.out",
        });
      }
      if (panR) {
        gsap.to(panR, {
          rotation: -angle,
          svgOrigin: "226 114",
          duration: 0.48,
          ease: "power2.out",
        });
      }
    }, stage);

    return () => {
      ctx.revert();
    };
  }, [active.id, angle]);

  return (
    <div
      ref={stageRef}
      className="grid gap-3 lg:grid-cols-[1.25fr_1fr]"
    >
      {/* 因果链介入图 */}
      <div className="riso-card-sm bg-surface-2 p-3 space-y-1.5">
        <div className="flex items-center justify-between text-2xs">
          <span className="font-bold text-ink">因果链干预图</span>
          <span className="font-mono text-subtle">
            {active.id === "w-reverse"
              ? "翻转 B → A"
              : active.id === "w-other"
                ? "旁路 C → B"
                : active.id === "s-bridge"
                  ? "搭桥加固 A ══▶ B"
                  : active.id === "s-no-cause"
                    ? "排他因 + 无因无果"
                    : active.id === "s-example"
                      ? "仅局部例证"
                      : "边缘噪点"}
          </span>
        </div>
        <div className="relative aspect-[380/200] w-full rounded-control border border-line bg-surface touch-pan-y">
          <svg
            ref={causalRoughRef}
            viewBox="0 0 380 200"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <svg
            ref={causalAnimRef}
            viewBox="0 0 380 200"
            role="img"
            aria-label={`因果链干预示意图：${active.type}`}
            className="relative h-full w-full"
          >
            <defs>
              <marker id={arrowInk} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--line-strong)" />
              </marker>
              <marker id={arrowMark} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--mark)" />
              </marker>
              <marker id={arrowAccent} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--negative)" />
              </marker>
            </defs>

            {/* 基础 A → B 箭头 */}
            <path
              d="M 138 100 L 240 100"
              fill="none"
              stroke={
                active.id === "w-reverse" || active.id === "w-other"
                  ? "var(--line-sheet)"
                  : active.id === "s-bridge"
                    ? "var(--mark)"
                    : "var(--line-strong)"
              }
              strokeWidth={active.id === "s-bridge" ? "4" : "2.2"}
              strokeDasharray={
                active.id === "w-reverse" || active.id === "w-other" ? "5 4" : undefined
              }
              markerEnd={active.id === "s-bridge" ? `url(#${arrowMark})` : `url(#${arrowInk})`}
            />

            {/* 节点文字 */}
            <text
              x="80"
              y="96"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={active.id === "w-reverse" ? "var(--muted)" : "var(--riso-ink)"}
            >
              A
            </text>
            <text
              x="80"
              y="114"
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill={active.id === "w-reverse" ? "var(--muted)" : "var(--riso-ink)"}
            >
              深睡眠
            </text>
            <text
              x="300"
              y="96"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={active.id === "s-bridge" ? "var(--riso-ink)" : "var(--subtle)"}
            >
              B
            </text>
            <text
              x="300"
              y="114"
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill={active.id === "s-bridge" ? "var(--riso-ink)" : "var(--ink)"}
            >
              记忆力
            </text>

            {/* 各干预模式专属 DrawSVG 覆盖 */}
            {active.id === "s-bridge" ? (
              <g>
                <path
                  data-causal-draw="1"
                  d="M 102 74 Q 190 42 278 74"
                  fill="none"
                  stroke="var(--mark)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  markerEnd={`url(#${arrowMark})`}
                />
                <text x="190" y="62" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--riso-ink)">
                  清除代谢废物
                </text>
                <text x="190" y="130" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--mark)">
                  搭桥封口 · 双线加固
                </text>
              </g>
            ) : null}

            {active.id === "s-no-cause" ? (
              <g>
                <text x="190" y="37" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
                  饮食 / 年龄 / 用脑
                </text>
                <path
                  data-causal-draw="1"
                  d="M 136 33 L 244 33"
                  fill="none"
                  stroke="var(--negative)"
                  strokeWidth="2.4"
                />
                <text x="190" y="166" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--riso-ink)">
                  无深睡眠 → 记忆无提升
                </text>
              </g>
            ) : null}

            {active.id === "s-example" ? (
              <g>
                <path
                  data-causal-draw="1"
                  d="M 190 144 L 190 112"
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                />
                <text x="190" y="163" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--muted)">
                  个案 +1（未封口）
                </text>
              </g>
            ) : null}

            {active.id === "w-reverse" ? (
              <g>
                {/* 原箭头红叉 */}
                <circle cx="190" cy="100" r="10" fill="var(--riso-coral)" stroke="var(--line-strong)" strokeWidth="1.4" />
                <line x1="185" y1="95" x2="195" y2="105" stroke="var(--riso-ink)" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="195" y1="95" x2="185" y2="105" stroke="var(--riso-ink)" strokeWidth="2.4" strokeLinecap="round" />
                {/* 反向弧箭 B → A */}
                <path
                  data-causal-draw="1"
                  d="M 294 72 Q 190 12 86 72"
                  fill="none"
                  stroke="var(--negative)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  markerEnd={`url(#${arrowAccent})`}
                />
                <text x="190" y="28" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--negative)">
                  B → A 因果倒置！
                </text>
              </g>
            ) : null}

            {active.id === "w-other" ? (
              <g>
                <text x="139" y="169" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--riso-ink)">
                  C 有氧运动
                </text>
                <path
                  data-causal-draw="1"
                  d="M 200 162 Q 266 156 292 128"
                  fill="none"
                  stroke="var(--negative)"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  markerEnd={`url(#${arrowAccent})`}
                />
                <text x="278" y="166" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--negative)">
                  主因分流
                </text>
              </g>
            ) : null}

            {active.id === "w-data" ? (
              <g>
                <path
                  data-causal-draw="1"
                  d="M 190 144 L 190 120"
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                <text x="190" y="165" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--muted)">
                  换枕头 / 2 个月（弱干扰）
                </text>
              </g>
            ) : null}
          </svg>
        </div>
      </div>

      {/* 可视化力度天平 */}
      <div className="riso-card-sm bg-surface-2 p-3 space-y-1.5">
        <div className="flex items-center justify-between text-2xs">
          <span className="font-bold text-ink">论证力度天平</span>
          <span className="font-mono font-bold num text-accent">
            第 {active.rank} 梯队 · {active.strength}/100
          </span>
        </div>
        <div className="relative aspect-[280/200] w-full rounded-control border border-line bg-surface touch-pan-y">
          <svg
            ref={scaleRoughRef}
            viewBox="0 0 280 200"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <svg
            viewBox="0 0 280 200"
            role="img"
            aria-label={`论证力度天平倾斜示意图：${mode === "weaken" ? "削弱" : "加强"}力度 ${active.strength}/100`}
            className="relative h-full w-full"
          >
            {/* 支点轴心 */}
            <g ref={beamRef}>
              <line
                x1="44"
                y1="86"
                x2="236"
                y2="86"
                stroke="var(--line-strong)"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {/* 左吊绳 + 秤盘（原论证 / 加强盘） */}
              <g ref={panLeftRef}>
                <line x1="54" y1="86" x2="36" y2="114" stroke="var(--line-strong)" strokeWidth="1.6" />
                <line x1="54" y1="86" x2="72" y2="114" stroke="var(--line-strong)" strokeWidth="1.6" />
                <rect
                  x="22"
                  y="114"
                  width="64"
                  height="26"
                  rx="6"
                  fill={mode === "strengthen" ? "var(--riso-mint)" : "var(--surface-2)"}
                  stroke="var(--line-strong)"
                  strokeWidth="1.8"
                />
                <text
                  x="54"
                  y="131"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={mode === "strengthen" ? "var(--riso-ink)" : "var(--ink)"}
                >
                  {mode === "strengthen" ? `加强 ${active.strength}` : "原论证"}
                </text>
              </g>
              {/* 右吊绳 + 秤盘（削弱盘 / 基准） */}
              <g ref={panRightRef}>
                <line x1="226" y1="86" x2="208" y2="114" stroke="var(--line-strong)" strokeWidth="1.6" />
                <line x1="226" y1="86" x2="244" y2="114" stroke="var(--line-strong)" strokeWidth="1.6" />
                <rect
                  x="194"
                  y="114"
                  width="64"
                  height="26"
                  rx="6"
                  fill={mode === "weaken" ? "var(--riso-coral)" : "var(--surface-2)"}
                  stroke="var(--line-strong)"
                  strokeWidth="1.8"
                />
                <text
                  x="226"
                  y="131"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={mode === "weaken" ? "var(--riso-ink)" : "var(--ink)"}
                >
                  {mode === "weaken" ? `削弱 ${active.strength}` : "疑点"}
                </text>
              </g>
            </g>
            <circle cx="140" cy="86" r="7" fill="var(--riso-butter)" stroke="var(--line-strong)" strokeWidth="2" />
            <text x="140" y="184" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--subtle)">
              {mode === "weaken" ? "右沉越狠 = 削弱力度越强" : "左沉越狠 = 加强力度越强"}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}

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
    <section
      data-visual-lab="pd-argument-causal"
      className="riso-card p-5 space-y-4"
    >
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
              "min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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
              "min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              mode === "strengthen"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            加强力度梯队
          </button>
        </div>
      </div>

      {/* 手绘因果链介入图 + 动态天平 */}
      <ArgumentCausalStage mode={mode} active={active} />

      <div className="space-y-2">
        {list.map((opt) => {
          const picked = opt.id === active.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedId(opt.id)}
              className={cn(
                "min-h-[44px] w-full rounded-card border-2 p-3.5 text-left transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                picked
                  ? "border-accent bg-surface-2 shadow-card-sm"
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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGSVGElement | null>(null);
  const dEllipseRef = useRef<SVGEllipseElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const svg = roughRef.current;
    if (!host || !svg) return;

    gsap.registerPlugin(DrawSVGPlugin);
    svg.replaceChildren();
    const rc = rough.svg(svg);

    // B 圈（薄荷浅底 + 手绘轮廓）
    svg.appendChild(
      rc.circle(152, 108, 152, {
        seed: 301,
        roughness: 1.15,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
        fill: "var(--riso-mint)",
        fillStyle: "hachure",
        hachureAngle: -42,
        hachureGap: 8,
        fillWeight: 1.2,
      }),
    );

    // 排斥隔离带（B ∩ C = ∅ 斜线墙）
    svg.appendChild(
      rc.rectangle(246, 36, 34, 146, {
        seed: 309,
        roughness: 1.0,
        stroke: "var(--line-sheet)",
        strokeWidth: 1.2,
        fill: "var(--surface-3)",
        fillStyle: "hachure",
        hachureAngle: 45,
        hachureGap: 6,
        fillWeight: 1.1,
      }),
    );

    // A 圈（圆环可空时撑满接近 B）
    svg.appendChild(
      rc.circle(152, 112, ringEmpty ? 140 : 86, {
        seed: 302,
        roughness: 1.1,
        stroke: "var(--line-strong)",
        strokeWidth: 2.2,
        fill: "var(--riso-butter)",
        fillStyle: "solid",
        strokeLineDash: ringEmpty ? [6, 4] : undefined,
      }),
    );

    // C 圈（珊瑚斜线排斥填充）
    svg.appendChild(
      rc.circle(368, 108, 124, {
        seed: 303,
        roughness: 1.15,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
        fill: "var(--riso-coral)",
        fillStyle: "hachure",
        hachureAngle: 40,
        hachureGap: 7,
        fillWeight: 1.6,
      }),
    );

    const ctx = gsap.context(() => {
      const el = dEllipseRef.current;
      if (!el || !dotExpanded) return;
      if (prefersReducedMotion()) {
        gsap.set(el, { drawSVG: "100%" });
        return;
      }
      gsap.fromTo(
        el,
        { drawSVG: "0%" },
        { drawSVG: "100%", duration: 0.55, ease: "power2.out" },
      );
    }, host);

    return () => {
      ctx.revert();
    };
  }, [dotExpanded, ringEmpty]);

  return (
    <section
      data-visual-lab="pd-syllogism-venn"
      className="riso-card p-5 space-y-4"
    >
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
            "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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
            "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            ringEmpty
              ? "bg-riso-coral text-riso-ink"
              : "bg-surface text-ink hover:bg-surface-2",
          )}
        >
          {ringEmpty ? "✓ 已演示「圆环可空」（A = B 重合）" : "尝试「圆环可空」（让 A 撑满等于 B）"}
        </button>
      </div>

      <div className="riso-card-sm bg-surface-2 p-4">
        <div
          ref={hostRef}
          className="relative mx-auto aspect-[460/215] w-full max-w-[460px] rounded-control border border-line bg-surface touch-pan-y"
        >
          <svg
            ref={roughRef}
            viewBox="0 0 460 215"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <svg
            viewBox="0 0 460 215"
            role="img"
            aria-label="三段论圈点画图手绘交互示意图"
            className="relative h-full w-full"
          >
            {/* B 标题衬底 */}
            <rect x="74" y="10" width="156" height="22" rx="6" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.2" />
            <text x="152" y="25" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink)">
              B（所有 A 都在 B 内）
            </text>

            {/* 隔离带文字 */}
            <rect x="236" y="184" width="54" height="20" rx="5" fill="var(--surface)" stroke="var(--line-sheet)" strokeWidth="1" />
            <text x="263" y="198" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">
              B∩C=∅
            </text>

            {/* A 标签（奶油实心内使用 riso-ink 保障深色对比度） */}
            <text
              x="152"
              y={ringEmpty ? "84" : "106"}
              textAnchor="middle"
              fontSize={ringEmpty ? "12" : "13.5"}
              fontWeight="700"
              fill="var(--riso-ink)"
            >
              {ringEmpty ? "A = B（圆环为空）" : "A"}
            </text>

            {/* C 标签衬底 */}
            <rect x="314" y="96" width="108" height="24" rx="6" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.2" />
            <text x="368" y="112" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
              C（与 B 互斥）
            </text>

            {/* 有的 D 是 A（红点，放大时向外扩展覆盖 C） */}
            {dotExpanded ? (
              <ellipse
                ref={dEllipseRef}
                cx="260"
                cy="132"
                rx="142"
                ry="34"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.8"
                strokeDasharray="7 4"
              />
            ) : null}
            <circle cx="136" cy="132" r="7" fill="var(--accent)" stroke="var(--riso-ink)" strokeWidth="1.6" />
            <rect x="92" y="145" width="88" height="20" rx="5" fill="var(--riso-butter)" stroke="var(--line-strong)" strokeWidth="1.1" />
            <text x="136" y="159" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--riso-ink)">
              D₀{dotExpanded ? "（锚点在A）" : " 有的 D"}
            </text>
          </svg>
        </div>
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
