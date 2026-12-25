"use client";

import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ScanSearch,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ════════════════════════════════════════════════════════════════════════════
// 1. 文段脉络 X 光透视器（yy-passage-xray · GSAP 4 步红笔批注 + Rough.js）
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

const MAX_STEP = 4;

const STEP_METAS = [
  {
    badge: "0 / 4 · 原文通读",
    caption: "先快速通读全文，抓首尾与高频重复对象，准备按 4 步红笔批注拆解。",
  },
  {
    badge: "1 / 4 · 划去背景举例",
    caption: "淡化并划去背景铺垫与具体例子，给文段先瘦身 50%，避免被案例带偏。",
  },
  {
    badge: "2 / 4 · 圈出关联枢纽词",
    caption: "红笔圈出转折 / 因果 / 必要条件对策词，锁定作者真正发力的逻辑拐点。",
  },
  {
    badge: "3 / 4 · 波浪线突出主干",
    caption: "在中心主干句下方画波浪底线，只读留下的骨干句即可抓住核心态度。",
  },
  {
    badge: "4 / 4 · 提炼核心主题词",
    caption: "方框锁定反复出现的核心主题词，核对下方「一句压缩主旨」秒排干扰项。",
  },
] as const;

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

function buildWavePoints(
  left: number,
  right: number,
  baseY: number,
): Array<[number, number]> {
  const width = right - left;
  const step = 9;
  const count = Math.max(3, Math.floor(width / step));
  const dx = width / count;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = left + dx * i;
    const y = baseY + (i % 2 === 0 ? -1.8 : 1.8);
    pts.push([x, y]);
  }
  return pts;
}

export function YanyuPassageXrayLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [layoutTick, setLayoutTick] = useState(0);
  const [showPivot, setShowPivot] = useState(true);
  const [showTheme, setShowTheme] = useState(true);
  const [showCore, setShowCore] = useState(true);
  const [chosenKey, setChosenKey] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement | null>(null);
  const passageBoxRef = useRef<HTMLDivElement | null>(null);
  const roughSvgRef = useRef<SVGSVGElement | null>(null);
  const step1GroupRef = useRef<SVGGElement | null>(null);
  const step2GroupRef = useRef<SVGGElement | null>(null);
  const step3GroupRef = useRef<SVGGElement | null>(null);
  const step4GroupRef = useRef<SVGGElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  // 仅在 useEffect / 事件处理器内读写，保证 React 19 Compiler 零警告
  const desiredStepRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);

  const seekId = useId();
  const activeCase = XRAY_CASES[caseIdx] ?? XRAY_CASES[0];
  const xrayMode = step >= MAX_STEP;

  // Rough.js 折行自适应批注绘制（直接调用内联 <span> 的 el.getClientRects()，避免 Range.setEnd）
  useEffect(() => {
    const box = passageBoxRef.current;
    const svg = roughSvgRef.current;
    const g1 = step1GroupRef.current;
    const g2 = step2GroupRef.current;
    const g3 = step3GroupRef.current;
    const g4 = step4GroupRef.current;
    if (!box || !svg || !g1 || !g2 || !g3 || !g4) return;

    let disposed = false;
    let rafId = 0;
    let lastSignature = "";

    const drawAnnotations = () => {
      if (disposed) return;
      const boxRect = box.getBoundingClientRect();
      if (boxRect.width < 1 || boxRect.height < 1) return;

      const spans = box.querySelectorAll<HTMLSpanElement>("[data-seg-idx]");
      const entries: Array<{
        idx: number;
        role: SegmentRole;
        rects: Array<{ left: number; top: number; right: number; bottom: number; width: number; height: number }>;
      }> = [];

      spans.forEach((el) => {
        const role = (el.dataset.segRole ?? "bg") as SegmentRole;
        const idx = Number(el.dataset.segIdx ?? "0");
        const clientRects = el.getClientRects();
        const rects: Array<{ left: number; top: number; right: number; bottom: number; width: number; height: number }> = [];
        for (let i = 0; i < clientRects.length; i += 1) {
          const r = clientRects.item(i);
          if (!r || r.width < 1 || r.height < 1) continue;
          const left = r.left - boxRect.left;
          const top = r.top - boxRect.top;
          rects.push({
            left,
            top,
            right: left + r.width,
            bottom: top + r.height,
            width: r.width,
            height: r.height,
          });
        }
        entries.push({ idx, role, rects });
      });

      const sig = `${Math.round(boxRect.width)}x${Math.round(boxRect.height)}|${entries
        .map(
          (e) =>
            `${e.idx}:${e.rects
              .map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`)
              .join(";")}`,
        )
        .join("|")}`;
      if (sig === lastSignature) return;
      lastSignature = sig;

      g1.replaceChildren();
      g2.replaceChildren();
      g3.replaceChildren();
      g4.replaceChildren();

      svg.setAttribute("viewBox", `0 0 ${boxRect.width} ${boxRect.height}`);
      const rc = rough.svg(svg);

      for (const entry of entries) {
        entry.rects.forEach((r, lineIdx) => {
          const seed = 400 + entry.idx * 31 + lineIdx * 7;

          if (entry.role === "bg" || entry.role === "example") {
            const midY = r.top + r.height * 0.52;
            g1.appendChild(
              rc.line(r.left + 1, midY, r.right - 1, midY, {
                seed,
                roughness: 0.85,
                stroke: "var(--muted)",
                strokeWidth: 1.5,
              }),
            );
          } else if (entry.role === "pivot" && showPivot) {
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            g2.appendChild(
              rc.ellipse(cx, cy, r.width + 8, r.height + 6, {
                seed,
                roughness: 1.15,
                bowing: 1.05,
                stroke: "var(--accent)",
                strokeWidth: 2,
                fill: "none",
              }),
            );
          } else if (entry.role === "core" && showCore) {
            const pts = buildWavePoints(r.left + 1, r.right - 1, r.bottom + 1.5);
            g3.appendChild(
              rc.curve(pts, {
                seed,
                roughness: 0.55,
                stroke: "var(--mark)",
                strokeWidth: 1.9,
              }),
            );
          } else if (entry.role === "theme" && showTheme) {
            g4.appendChild(
              rc.rectangle(r.left - 2, r.top - 1, r.width + 4, r.height + 2, {
                seed,
                roughness: 0.9,
                stroke: "var(--line-strong)",
                strokeWidth: 1.8,
                fill: "none",
              }),
            );
          }
        });
      }

      setLayoutTick((t) => t + 1);
    };

    const scheduleDraw = () => {
      if (disposed) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(drawAnnotations);
    };

    drawAnnotations();

    const ro = new ResizeObserver(scheduleDraw);
    ro.observe(box);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!disposed) {
          lastSignature = "";
          scheduleDraw();
        }
      });
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeCase.id, showPivot, showCore, showTheme]);

  // GSAP 4 步红笔批注时间线（strict useEffect + gsap.context + cleanup revert）
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    gsap.registerPlugin(DrawSVGPlugin);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          // 仅在连续播放态下由时间线回写 step/progress，避免 tweenTo 过程中反向覆写用户刚点击的目标步态
          if (!isPlayingRef.current) return;
          const p = tl.progress() * 100;
          setProgress(p);
          setStep(Math.min(MAX_STEP, Math.floor(tl.time() + 0.08)));
        },
        onComplete: () => {
          // 仅在连续播放自然走完时同步末态，杜绝 tweenTo 快点连击时误拉到 4/4
          if (!isPlayingRef.current) return;
          isPlayingRef.current = false;
          setPlaying(false);
          setStep(MAX_STEP);
          setProgress(100);
          desiredStepRef.current = MAX_STEP;
        },
      });

      const s1Paths = root.querySelectorAll<SVGPathElement>("[data-xray-step='1'] path");
      const s2Paths = root.querySelectorAll<SVGPathElement>("[data-xray-step='2'] path");
      const s3Paths = root.querySelectorAll<SVGPathElement>("[data-xray-step='3'] path");
      const s4Paths = root.querySelectorAll<SVGPathElement>("[data-xray-step='4'] path");
      const noiseSpans = root.querySelectorAll<HTMLElement>("[data-seg-noise='1']");
      const thesisCard = root.querySelector<HTMLElement>("[data-thesis-card='1']");

      tl.addLabel("s0", 0);

      // Step 1: 淡化并划去背景与举例
      if (noiseSpans.length > 0) {
        tl.fromTo(
          noiseSpans,
          { opacity: 1 },
          { opacity: 0.32, duration: 0.45, ease: "power2.out" },
          0.08,
        );
      }
      if (s1Paths.length > 0) {
        tl.fromTo(
          s1Paths,
          { drawSVG: "0%", autoAlpha: 0 },
          {
            drawSVG: "100%",
            autoAlpha: 1,
            duration: 0.55,
            stagger: 0.04,
            ease: "power2.out",
          },
          0.18,
        );
      }
      tl.to({}, { duration: 0.01 }, 0.99).addLabel("s1", 1);

      // Step 2: 红笔圈出关联枢纽词
      if (s2Paths.length > 0) {
        tl.fromTo(
          s2Paths,
          { drawSVG: "0%", autoAlpha: 0 },
          {
            drawSVG: "100%",
            autoAlpha: 1,
            duration: 0.6,
            stagger: 0.1,
            ease: "power2.out",
          },
          1.08,
        );
      }
      tl.to({}, { duration: 0.01 }, 1.99).addLabel("s2", 2);

      // Step 3: 波浪线突出中心主干句
      if (s3Paths.length > 0) {
        tl.fromTo(
          s3Paths,
          { drawSVG: "0%", autoAlpha: 0 },
          {
            drawSVG: "100%",
            autoAlpha: 1,
            duration: 0.65,
            stagger: 0.06,
            ease: "power2.out",
          },
          2.08,
        );
      }
      tl.to({}, { duration: 0.01 }, 2.99).addLabel("s3", 3);

      // Step 4: 方框锁定核心主题词 + 点亮压缩主旨卡
      if (s4Paths.length > 0) {
        tl.fromTo(
          s4Paths,
          { drawSVG: "0%", autoAlpha: 0 },
          {
            drawSVG: "100%",
            autoAlpha: 1,
            duration: 0.55,
            stagger: 0.1,
            ease: "power2.out",
          },
          3.08,
        );
      }
      if (thesisCard) {
        tl.fromTo(
          thesisCard,
          { opacity: 0.68 },
          { opacity: 1, duration: 0.45, ease: "power2.out" },
          3.15,
        );
      }
      tl.to({}, { duration: 0.01 }, 3.99).addLabel("s4", MAX_STEP);

      const initialTarget = Math.min(MAX_STEP, Math.max(0, desiredStepRef.current));
      tl.pause(initialTarget);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [activeCase.id, showPivot, showCore, showTheme, layoutTick]);

  const jumpToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(MAX_STEP, next));
    isPlayingRef.current = false;
    desiredStepRef.current = clamped;
    setStep(clamped);
    setPlaying(false);
    setProgress((clamped / MAX_STEP) * 100);
    const tl = tlRef.current;
    if (!tl) return;
    gsap.killTweensOf(tl);
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.32, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    gsap.killTweensOf(tl);
    if (prefersReducedMotion()) {
      isPlayingRef.current = false;
      setPlaying(false);
      jumpToStep(step >= MAX_STEP ? 0 : step + 1);
      return;
    }
    if (playing) {
      isPlayingRef.current = false;
      tl.pause();
      setPlaying(false);
    } else {
      if (tl.time() >= MAX_STEP - 0.02) {
        desiredStepRef.current = 0;
        tl.pause(0);
        setStep(0);
        setProgress(0);
      }
      isPlayingRef.current = true;
      setPlaying(true);
      tl.play();
    }
  };

  const handleSeek = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    isPlayingRef.current = false;
    setPlaying(false);
    setProgress(clamped);
    const sec = (clamped / 100) * MAX_STEP;
    desiredStepRef.current = sec;
    setStep(Math.min(MAX_STEP, Math.round(sec)));
    if (tlRef.current) {
      gsap.killTweensOf(tlRef.current);
      tlRef.current.pause(sec);
    }
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    gsap.killTweensOf(tl);
    desiredStepRef.current = 0;
    setStep(0);
    setProgress(0);
    if (prefersReducedMotion()) {
      isPlayingRef.current = false;
      setPlaying(false);
      tl.pause(0);
      return;
    }
    isPlayingRef.current = true;
    setPlaying(true);
    tl.pause(0);
    tl.play(0);
  };

  const switchCase = (idx: number) => {
    isPlayingRef.current = false;
    desiredStepRef.current = 0;
    setPlaying(false);
    setStep(0);
    setProgress(0);
    setCaseIdx(idx);
    setChosenKey(null);
  };

  const activeMeta = STEP_METAS[Math.min(step, STEP_METAS.length - 1)] ?? STEP_METAS[0];

  return (
    <section
      ref={rootRef}
      data-visual-lab="yy-passage-xray"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <ScanSearch className="size-3.5" aria-hidden="true" />
            交互教具 · 文段脉络 X 光透视器
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {activeCase.title}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            按 4 步「名师红笔批注」逐层拆解，或一键开启 X 光去噪压缩，亲眼看到 150 字文段如何 3 秒缩成 1 句核心主旨。
          </p>
        </div>

        <button
          type="button"
          aria-pressed={xrayMode}
          onClick={() => jumpToStep(xrayMode ? 0 : MAX_STEP)}
          className={cn(
            "riso-pill tap-control inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 py-2 text-xs font-bold motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            xrayMode
              ? "bg-riso-coral text-riso-ink"
              : "bg-riso-mint text-riso-ink hover:bg-riso-butter",
          )}
        >
          {xrayMode ? (
            <>
              <Eye className="size-3.5" aria-hidden="true" />
              退出 X 光压缩（恢复全文）
            </>
          ) : (
            <>
              <EyeOff className="size-3.5" aria-hidden="true" />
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
              "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              idx === caseIdx
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            <span className="num">{idx + 1}.</span> {item.tag}
          </button>
        ))}
      </div>

      {/* GSAP 4 步「名师红笔批注」完整播控条 */}
      <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 bg-riso-butter px-3.5 text-xs font-bold text-riso-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {playing ? (
              <Pause className="size-3.5" aria-hidden="true" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
            {playing ? "暂停" : "名师批注演示"}
          </button>
          <button
            type="button"
            aria-label="上一步"
            disabled={step <= 0}
            onClick={() => jumpToStep(step - 1)}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="下一步"
            disabled={step >= MAX_STEP}
            onClick={() => jumpToStep(step + 1)}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="重播批注"
            onClick={handleReplay}
            className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>

          <div
            className="ml-auto flex flex-wrap items-center gap-1"
            role="group"
            aria-label="批注步骤跳转"
          >
            {STEP_METAS.map((m, i) => (
              <button
                key={m.badge}
                type="button"
                aria-label={`跳到步骤 ${i}`}
                aria-pressed={step === i}
                onClick={() => jumpToStep(i)}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border-[1.5px] px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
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
            拖动红笔批注演示进度
          </label>
          <input
            id={seekId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(progress)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="拖动红笔批注演示进度"
            className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <span className="shrink-0 font-mono text-2xs font-semibold num text-subtle">
            {Math.round(progress)}%
          </span>
        </div>

        <p aria-live="polite" className="text-xs leading-5 text-ink">
          <span className="mr-1.5 inline-block rounded border border-line-strong bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            {activeMeta.badge}
          </span>
          {activeMeta.caption}
        </p>
      </div>

      {/* 高亮层图例与开关（保留 c90c7fd 暗色高对比实底激活胶囊） */}
      <div className="flex flex-wrap items-center gap-2 text-2xs">
        <span className="inline-flex items-center gap-1 font-mono text-subtle">
          <Layers className="size-3.5" aria-hidden="true" />
          图层：
        </span>
        <button
          type="button"
          aria-pressed={showPivot}
          onClick={() => setShowPivot((v) => !v)}
          className={cn(
            "min-h-[44px] rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
            showPivot
              ? "border-line-strong bg-riso-coral text-riso-ink"
              : "border-line bg-surface-2 text-subtle hover:text-ink",
          )}
        >
          关联枢纽词（红圈）
        </button>
        <button
          type="button"
          aria-pressed={showCore}
          onClick={() => setShowCore((v) => !v)}
          className={cn(
            "min-h-[44px] rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
            showCore
              ? "border-line-strong bg-riso-mint text-riso-ink"
              : "border-line bg-surface-2 text-subtle hover:text-ink",
          )}
        >
          中心主干句（波浪线）
        </button>
        <button
          type="button"
          aria-pressed={showTheme}
          onClick={() => setShowTheme((v) => !v)}
          className={cn(
            "min-h-[44px] rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
            showTheme
              ? "border-line-strong bg-riso-butter text-riso-ink"
              : "border-line bg-surface-2 text-subtle hover:text-ink",
          )}
        >
          核心主题词（方框）
        </button>
      </div>

      {/* 文段渲染区 + Rough.js 折行自适应批注层 */}
      <div className="riso-card-sm overflow-hidden bg-surface-2">
        <div
          ref={passageBoxRef}
          className="relative px-4 py-5 text-sm leading-10 text-ink"
        >
          <p className="relative z-10 break-words">
            {activeCase.segments.map((seg, i) => {
              const isNoise = seg.role === "bg" || seg.role === "example";
              const pivotLit = seg.role === "pivot" && showPivot && step >= 2;
              const coreLit = seg.role === "core" && showCore && step >= 3;
              const themeLit = seg.role === "theme" && showTheme && step >= 4;
              const cls = cn(
                "transition-colors duration-150 motion-reduce:transition-none",
                seg.role === "pivot" && "rounded px-0.5 py-0.5",
                seg.role === "theme" && "rounded px-0.5 py-0.5",
                pivotLit && "font-semibold bg-riso-coral text-riso-ink",
                themeLit && "font-semibold bg-riso-butter text-riso-ink",
                coreLit && "rounded bg-riso-mint/35 text-ink",
              );
              return (
                <span
                  key={`${activeCase.id}-${i}`}
                  data-seg-idx={i}
                  data-seg-role={seg.role}
                  data-seg-noise={isNoise ? "1" : undefined}
                  className={cls}
                >
                  {seg.text}
                </span>
              );
            })}
          </p>

          <svg
            ref={roughSvgRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          >
            <g ref={step1GroupRef} data-xray-step="1" />
            <g ref={step2GroupRef} data-xray-step="2" />
            <g ref={step3GroupRef} data-xray-step="3" />
            <g ref={step4GroupRef} data-xray-step="4" />
          </svg>
        </div>
      </div>

      {/* 压缩主旨条 */}
      <div
        data-thesis-card="1"
        className={cn(
          "rounded-card border-2 p-3.5 text-xs transition-colors motion-reduce:transition-none",
          step >= MAX_STEP
            ? "border-line-strong bg-today-surface text-today-ink shadow-card-sm"
            : "border-line-strong bg-surface text-ink",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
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
                  "min-h-[44px] rounded-control border-[1.5px] p-3 text-left text-xs transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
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
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 size-3.5 shrink-0 text-negative"
                            aria-hidden="true"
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
