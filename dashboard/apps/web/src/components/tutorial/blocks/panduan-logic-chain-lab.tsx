"use client";

import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import { CheckCircle2, GitBranch, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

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

export function PanduanLogicChainLab() {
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
