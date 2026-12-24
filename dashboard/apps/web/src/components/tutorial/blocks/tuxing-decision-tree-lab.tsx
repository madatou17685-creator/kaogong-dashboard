"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import {
  ChevronDown,
  ChevronRight,
  Compass,
  GitBranch,
  Layers,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

type DecisionGroupId = "same" | "diff" | "space";

interface DecisionGroup {
  id: DecisionGroupId;
  short: string;
  label: string;
  sub: string;
  tone: "butter" | "mint" | "coral";
  seed: number;
}

interface DecisionBranch {
  id: string;
  group: DecisionGroupId;
  title: string;
  shortTitle: string;
  signal: string;
  priority: string[];
  redLine: string;
  lessons: Array<{ label: string; href: string }>;
}

const DECISION_GROUPS: readonly DecisionGroup[] = [
  {
    id: "same",
    short: "① 有一样图案",
    label: "有一样的图案",
    sub: "位置 · 样式 · 标记",
    tone: "butter",
    seed: 101,
  },
  {
    id: "diff",
    short: "② 无一样图案",
    label: "没有一样的图案",
    sub: "属性 · 数量 · 关系",
    tone: "mint",
    seed: 202,
  },
  {
    id: "space",
    short: "③ 空间与拼合",
    label: "空间与拼合题",
    sub: "折叠 · 视图 · 拼合",
    tone: "coral",
    seed: 303,
  },
];

const DECISION_BRANCHES: readonly DecisionBranch[] = [
  {
    id: "pos",
    group: "same",
    title: "位置规律（完全一样 / 重合略减）",
    shortTitle: "位置规律",
    signal: "每幅图元素组成完全相同、个数相等（或因重合出现 3,3,2 略减）",
    priority: [
      "宫格平移：16/25 宫格先数中间 4 格（恒定绕圈，变动走横竖/斜线）",
      "轮廓不变朝向变：旋转看角度，分不清旋转/翻转立刻上箭头法或时针法",
      "相邻两图大部分不动：切「相邻比较」，以不动为锚锁定局部移动/换色",
    ],
    redLine: "重合只会让个数变少，看到 3,3,4 直接排除平移重合！",
    lessons: [
      { label: "1.3 平移基础", href: "/tutorials/tuxing/tuxing-c1-p3" },
      { label: "1.4 16 宫格内外", href: "/tutorials/tuxing/tuxing-c1-p4" },
      { label: "1.6 旋转翻转", href: "/tutorials/tuxing/tuxing-c1-p6" },
      { label: "1.7 相邻比较", href: "/tutorials/tuxing/tuxing-c1-p7" },
    ],
  },
  {
    id: "style",
    group: "same",
    title: "样式规律（部分一样 / 外框相同）",
    shortTitle: "样式规律",
    signal: "线条部分相同（常呈两组 3+3 或九宫格），或外轮廓完全相同但黑块数不等",
    priority: [
      "线条有增减重组：加减同异（求异最高频），先比选项差异线单算 1 条秒杀",
      "基础叠加对不上：排查「先旋转/翻转再运算」「竖看」「内外拆分」",
      "外框同 + 黑块数不等：黑白运算，现推 4 条真值表并只算差异格",
    ],
    redLine: "黑白运算铁律：黑+白不一定等于白+黑；相减与求异区别在是否重组！",
    lessons: [
      { label: "2.2 加减同异基础", href: "/tutorials/tuxing/tuxing-c2-p2" },
      { label: "2.3 加减拔高", href: "/tutorials/tuxing/tuxing-c2-p3" },
      { label: "2.4 黑白运算", href: "/tutorials/tuxing/tuxing-c2-p4" },
    ],
  },
  {
    id: "mark",
    group: "same",
    title: "功能标记（都有小黑点 / 箭头）",
    shortTitle: "功能标记",
    signal: "每幅图都附带 1–2 个突兀小黑点、小白圆或箭头，主体图形各不相同",
    priority: [
      "单标记：看标记压在点（交/切点）、线（最长/短边）、角（直/锐/钝）、面（最大/小/重合面）",
      "箭头标记：看箭头指向边/角/面，或箭头与对称轴平行/垂直",
      "多标记：看两标记同区还是异区，或连线与原图线条/对称轴关系",
    ],
    redLine: "小黑点反复恒定出现时别数元素个数，95% 是功能指示器！",
    lessons: [{ label: "2.5 标记专项", href: "/tutorials/tuxing/tuxing-c2-p5" }],
  },
  {
    id: "attr",
    group: "diff",
    title: "属性规律（规整美观 · 对称大哥）",
    shortTitle: "属性规律",
    signal: "每幅图完全不同，但整体规整美观（等腰、平行四边形、S/N/Z 或生活化缺口）",
    priority: [
      "对称性（第一大哥）：先分轴/中心/轴+中心；1 条轴看方向与原图关系，多条轴数数量",
      "曲直性（二哥）：看全直/全曲/曲+直，抓住 1/2、2/3 曲线比例强信号",
      "开闭性：生活化图形或明显出头缺口，分全开/半开半闭/全封闭",
    ],
    redLine: "外框对称 ≠ 整体对称；规整黑白块别忘把黑/白分开画对称轴！",
    lessons: [
      { label: "3.2 对称性全解", href: "/tutorials/tuxing/tuxing-c3-p2" },
      { label: "3.3 曲直与开闭", href: "/tutorials/tuxing/tuxing-c3-p3" },
    ],
  },
  {
    id: "count",
    group: "diff",
    title: "数量规律（面 → 笔画 → 点 → 线 → 素 → 直角）",
    shortTitle: "数量规律",
    signal: "图形凌乱不对称，或出现强特征图（大窟窿、日/田/星、圆相切、独立小元素、十字架）",
    priority: [
      "面与细化：白色封闭窟窿多先数面，排不完立刻细化「所有/大小/相同 × 形状/属性/面积」",
      "笔画：日/田/星/圆相交/多端点 → 数奇点÷2，套纯外框直接去外框提速",
      "点/线/素/角：有圆看切点框点；曲直/横竖线作差；2 种元素运算→换算；十字架少直角多笔画",
    ],
    redLine: "线特征 > 面特征；端点不是点；黑色实心不算面；奇点必为偶数个！",
    lessons: [
      { label: "4.2–4.3 面与细化", href: "/tutorials/tuxing/tuxing-c4-p3" },
      { label: "4.4 笔画去外框", href: "/tutorials/tuxing/tuxing-c4-p4" },
      { label: "4.5 点与框点", href: "/tutorials/tuxing/tuxing-c4-p5" },
      { label: "4.7–4.8 元素换算", href: "/tutorials/tuxing/tuxing-c4-p8" },
    ],
  },
  {
    id: "rel",
    group: "diff",
    title: "图形间关系（极简 / 极繁 / 双图组合）",
    shortTitle: "图形间关系",
    signal: "由两个清晰图形组成，或每幅图都含同一简单小图案 / 明显外框",
    priority: [
      "先判三大类：相离（看间距/方位）、包含（看内外属性）、相交",
      "相交必细拆：点交（切点/首尾）、线交（公共边数量/长短）、面交（重合面形状）",
      "共同图案与外框：把圆/框单独拎出，看与复杂主体的相对位置或交点",
    ],
    redLine: "双多边形紧贴时别急着数总面数，优先盯公共边长短与重合面形状！",
    lessons: [
      { label: "5.1 相离包含相交", href: "/tutorials/tuxing/tuxing-c5-p1" },
      { label: "5.2 共同图案外框", href: "/tutorials/tuxing/tuxing-c5-p2" },
    ],
  },
  {
    id: "space-fold",
    group: "space",
    title: "空间重构（六面体 / 四面体 / 多面体）",
    shortTitle: "空间重构",
    signal: "给定外表面展开图，选能/不能折叠而成的立体图",
    priority: [
      "六面体：相对面秒排 → 唯一非对称面画箭头 → 2 近公共边 / 3 近公共点",
      "四面体：没有相对面！直接底边中点→顶点画箭头 + 核对公共边端点",
      "多面体：先数特定形状面个数，再用公共边长短匹配秒排",
    ],
    redLine: "禁选中心对称面画箭头；L 型滚面图案必须同步旋转 90°！",
    lessons: [
      { label: "6.1 六面体相对面", href: "/tutorials/tuxing/tuxing-c6-p1" },
      { label: "6.2 公共边公共点", href: "/tutorials/tuxing/tuxing-c6-p2" },
      { label: "6.3 四面体多面体", href: "/tutorials/tuxing/tuxing-c6-p3" },
    ],
  },
  {
    id: "space-vc",
    group: "space",
    title: "三视图与截面图",
    shortTitle: "视图与截面",
    signal: "从正/上/左观察立体投影，或一刀剖开立体判断合法/非法截面",
    priority: [
      "三视图：外部轮廓定方向，内部线条定选项；遮挡不画线，曲面变直线",
      "截面图：先用合法/非法红线秒排（正方体无直角△、圆锥无矩形）",
      "空心/三点截面：切空腔现中空断开；过三点先连同面两点再画平行线",
    ],
    redLine: "一刀切到底绝不拐弯；刀面与两个平行平面的交线必定互相平行！",
    lessons: [
      { label: "6.4 三视图", href: "/tutorials/tuxing/tuxing-c6-p4" },
      { label: "6.5 截面图", href: "/tutorials/tuxing/tuxing-c6-p5" },
    ],
  },
  {
    id: "space-puz",
    group: "space",
    title: "立体拼合与平面拼合",
    shortTitle: "立体/平面拼合",
    signal: "给定若干立体方块或平面碎片，选能/不能拼成的目标图形",
    priority: [
      "立体拼合：先数总方块数/灰白数 → 落位最大异形块 → 画二维俯视层数表补缺",
      "平面拼合：默认只能平移禁转禁翻 → 最长特殊边定外框 → 等长平行边两两消去",
      "黑白面拼合：翻转必致时针反转且黑白互换，用面积+时针法双校验",
    ],
    redLine: "立体拼合禁镜像翻转；常规平面拼合禁旋转翻转！",
    lessons: [
      { label: "6.6 立体拼合", href: "/tutorials/tuxing/tuxing-c6-p6" },
      { label: "6.7 平面拼合", href: "/tutorials/tuxing/tuxing-c6-p7" },
    ],
  },
];

function cubicPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string {
  const cx = (x1 + x2) / 2;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx.toFixed(1)} ${y1.toFixed(1)}, ${cx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function TuxingDecisionTreeLab() {
  const [group, setGroup] = useState<DecisionGroupId>("same");
  const [branchId, setBranchId] = useState<string>("pos");
  const [expandedStep, setExpandedStep] = useState<1 | 2 | 3>(3);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const roughSvgRef = useRef<SVGSVGElement | null>(null);
  const activeOverlayRef = useRef<SVGSVGElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rootBtnRef = useRef<HTMLButtonElement | null>(null);
  const groupRefs = useRef<Record<DecisionGroupId, HTMLButtonElement | null>>({
    same: null,
    diff: null,
    space: null,
  });
  const branchRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const visibleBranches = DECISION_BRANCHES.filter((b) => b.group === group);
  const activeGroup = DECISION_GROUPS.find((g) => g.id === group) ?? DECISION_GROUPS[0]!;
  const activeBranch =
    visibleBranches.find((b) => b.id === branchId) ?? visibleBranches[0]!;

  // Rough.js 绘制手绘节点外框与静态背景连线 + 同步激活路径 d 属性
  useEffect(() => {
    const container = canvasRef.current;
    const svg = roughSvgRef.current;
    const overlay = activeOverlayRef.current;
    if (!container || !svg || !overlay) return;

    gsap.registerPlugin(DrawSVGPlugin);

    const draw = () => {
      const hostRect = container.getBoundingClientRect();
      if (hostRect.width === 0 || hostRect.height === 0) return;

      svg.setAttribute("viewBox", `0 0 ${hostRect.width} ${hostRect.height}`);
      overlay.setAttribute("viewBox", `0 0 ${hostRect.width} ${hostRect.height}`);
      svg.replaceChildren();

      const rc = rough.svg(svg);
      const relRect = (el: HTMLElement | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          left: r.left - hostRect.left,
          right: r.right - hostRect.left,
          top: r.top - hostRect.top,
          bottom: r.bottom - hostRect.top,
          midY: r.top - hostRect.top + r.height / 2,
          w: r.width,
          h: r.height,
        };
      };

      const rootR = relRect(rootBtnRef.current);
      if (rootR) {
        svg.appendChild(
          rc.rectangle(rootR.left, rootR.top, rootR.w, rootR.h, {
            seed: 42,
            roughness: 1.05,
            bowing: 0.9,
            stroke: "var(--line-strong)",
            strokeWidth: 1.8,
            fill: "var(--surface)",
            fillStyle: "solid",
          }),
        );
      }

      let activeEdge1 = "";
      let activeEdge2 = "";

      for (const g of DECISION_GROUPS) {
        const gEl = groupRefs.current[g.id];
        const gR = relRect(gEl);
        if (!gR) continue;
        const isGroupActive = expandedStep >= 2 && g.id === group;

        if (rootR) {
          const d = cubicPath(rootR.right, rootR.midY, gR.left, gR.midY);
          svg.appendChild(
            rc.path(d, {
              seed: g.seed,
              roughness: 1.15,
              stroke: isGroupActive ? "var(--accent)" : "var(--line-sheet)",
              strokeWidth: isGroupActive ? 1.5 : 1.4,
            }),
          );
          if (isGroupActive) activeEdge1 = d;
        }

        const activeFill =
          g.tone === "butter"
            ? "var(--riso-butter)"
            : g.tone === "mint"
              ? "var(--riso-mint)"
              : "var(--riso-coral)";

        svg.appendChild(
          rc.rectangle(gR.left, gR.top, gR.w, gR.h, {
            seed: g.seed + 7,
            roughness: 1.1,
            bowing: 0.9,
            stroke: isGroupActive ? "var(--line-strong)" : "var(--line-sheet)",
            strokeWidth: isGroupActive ? 2.2 : 1.4,
            fill: isGroupActive ? activeFill : "var(--surface)",
            fillStyle: "solid",
          }),
        );
      }

      if (expandedStep >= 2) {
        const activeGR = relRect(groupRefs.current[group]);
        const groupBranches = DECISION_BRANCHES.filter((b) => b.group === group);
        groupBranches.forEach((b, idx) => {
          const bR = relRect(branchRefs.current[b.id] ?? null);
          if (!bR) return;
          const isLeafActive = expandedStep >= 3 && b.id === activeBranch.id;

          if (activeGR) {
            const d = cubicPath(activeGR.right, activeGR.midY, bR.left, bR.midY);
            svg.appendChild(
              rc.path(d, {
                seed: 500 + idx * 13,
                roughness: 1.1,
                stroke: isLeafActive ? "var(--accent)" : "var(--line-sheet)",
                strokeWidth: isLeafActive ? 1.5 : 1.35,
              }),
            );
            if (isLeafActive) activeEdge2 = d;
          }

          svg.appendChild(
            rc.rectangle(bR.left, bR.top, bR.w, bR.h, {
              seed: 700 + idx * 19,
              roughness: 1.0,
              bowing: 0.85,
              stroke: isLeafActive ? "var(--accent)" : "var(--line-sheet)",
              strokeWidth: isLeafActive ? 2.2 : 1.35,
              fill: isLeafActive ? "var(--accent-soft)" : "var(--surface)",
              fillStyle: "solid",
            }),
          );
        });
      }

      const p1 = overlay.querySelector<SVGPathElement>("[data-active-edge='1']");
      const p2 = overlay.querySelector<SVGPathElement>("[data-active-edge='2']");
      if (p1) p1.setAttribute("d", activeEdge1);
      if (p2) p2.setAttribute("d", activeEdge2);
    };

    draw();

    const ro = new ResizeObserver(() => {
      draw();
    });
    ro.observe(container);

    const ctx = gsap.context(() => {
      const p1 = overlay.querySelector<SVGPathElement>("[data-active-edge='1']");
      const p2 = overlay.querySelector<SVGPathElement>("[data-active-edge='2']");
      const reduced = prefersReducedMotion();

      if (reduced) {
        if (p1) gsap.set(p1, { drawSVG: "100%" });
        if (p2) gsap.set(p2, { drawSVG: "100%" });
        return;
      }
      if (p1 && p1.getAttribute("d")) {
        gsap.fromTo(
          p1,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.34, ease: "power2.out" },
        );
      }
      if (p2 && p2.getAttribute("d")) {
        gsap.fromTo(
          p2,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.34, delay: 0.14, ease: "power2.out" },
        );
      }
      if (cardRef.current && expandedStep === 3) {
        gsap.fromTo(
          cardRef.current,
          { opacity: 0.65, y: 6 },
          { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" },
        );
      }
    }, container);

    return () => {
      ro.disconnect();
      ctx.revert();
    };
  }, [group, branchId, expandedStep, activeBranch.id]);

  const handleSelectGroup = (nextGroup: DecisionGroupId) => {
    setGroup(nextGroup);
    const first = DECISION_BRANCHES.find((b) => b.group === nextGroup);
    if (first) setBranchId(first.id);
    setExpandedStep(3);
  };

  const handleSelectBranch = (nextId: string) => {
    setBranchId(nextId);
    setExpandedStep(3);
  };

  const handleReset = () => {
    setExpandedStep(1);
  };

  return (
    <section
      data-visual-lab="decision-tree-3x3"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <GitBranch className="size-3.5" aria-hidden />
            交互决策树 · Rough.js 手绘脉络 & 路径高亮
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            3+3 考场 5 秒决策树 · 逐层点选锁规律直达课节
          </h3>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="riso-tool tap-control px-3 py-1.5 text-xs font-semibold"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          从第 1 步演练
        </button>
      </div>

      {/* 桌面/平板：三列手绘交互判定树 */}
      <div className="hidden md:block">
        <div
          ref={canvasRef}
          className="relative riso-card-sm bg-surface-2 p-5"
        >
          {/* 底层 Rough.js 手绘边框与虚实连线 */}
          <svg
            ref={roughSvgRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          {/* 顶层 GSAP 高亮墨线路径 */}
          <svg
            ref={activeOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <path
              data-active-edge="1"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              data-active-edge="2"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>

          <div className="relative z-10 grid grid-cols-[170px_1fr_1fr] items-center gap-x-10 gap-y-3">
            {/* 列 1：根节点 */}
            <div className="flex flex-col justify-center">
              <button
                ref={rootBtnRef}
                type="button"
                onClick={() => setExpandedStep((prev) => (prev === 1 ? 3 : 1))}
                className="tap-control px-3.5 py-4 text-left text-ink transition-colors motion-reduce:transition-none"
              >
                <span className="font-mono text-2xs font-bold num text-accent">
                  STEP 0 · 拿到题
                </span>
                <p className="mt-1 font-display text-sm font-bold text-ink">
                  5 秒读图分流
                </p>
                <p className="mt-1 text-2xs text-muted">
                  先看「有没有一样图案」，再锁具体考点
                </p>
              </button>
            </div>

            {/* 列 2：三大宏观入口 */}
            <div className="flex flex-col gap-3">
              {DECISION_GROUPS.map((g) => {
                const isActive = expandedStep >= 2 && group === g.id;
                return (
                  <button
                    key={g.id}
                    ref={(el) => {
                      groupRefs.current[g.id] = el;
                    }}
                    type="button"
                    aria-expanded={isActive}
                    onClick={() => handleSelectGroup(g.id)}
                    className={cn(
                      "tap-control flex items-center justify-between gap-2 px-4 py-3 text-left transition-colors motion-reduce:transition-none",
                      isActive ? "text-riso-ink" : "text-ink hover:text-accent",
                    )}
                  >
                    <div>
                      <p className="text-xs font-bold">{g.short}</p>
                      <p
                        className={cn(
                          "mt-0.5 text-2xs",
                          isActive ? "text-riso-ink/80" : "text-subtle",
                        )}
                      >
                        {g.sub}
                      </p>
                    </div>
                    <ChevronRight className="size-4 shrink-0" aria-hidden />
                  </button>
                );
              })}
            </div>

            {/* 列 3：精确分支（按第 1 步展开） */}
            <div className="flex flex-col gap-3">
              {expandedStep >= 2 ? (
                visibleBranches.map((b) => {
                  const isActive = expandedStep >= 3 && activeBranch.id === b.id;
                  return (
                    <button
                      key={b.id}
                      ref={(el) => {
                        branchRefs.current[b.id] = el;
                      }}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSelectBranch(b.id)}
                      className="tap-control px-4 py-3 text-left transition-colors motion-reduce:transition-none"
                    >
                      <p
                        className={cn(
                          "text-xs font-bold",
                          isActive ? "text-accent" : "text-ink",
                        )}
                      >
                        {b.shortTitle}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-2xs text-muted">
                        {b.signal}
                      </p>
                    </button>
                  );
                })
              ) : (
                <div className="rounded-control border border-dashed border-line-strong bg-surface/60 px-4 py-6 text-center text-xs text-muted">
                  点击左侧三大宏观入口，展开对应 3 个细分规律分支
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 手机窄屏（390px）：纵向逐层折叠树，零横向溢出 */}
      <div className="space-y-2.5 md:hidden">
        {DECISION_GROUPS.map((g) => {
          const isOpen = expandedStep >= 2 && group === g.id;
          const items = DECISION_BRANCHES.filter((b) => b.group === g.id);
          const badgeCls =
            g.tone === "butter"
              ? "bg-riso-butter text-riso-ink"
              : g.tone === "mint"
                ? "bg-riso-mint text-riso-ink"
                : "bg-riso-coral text-riso-ink";
          return (
            <div
              key={g.id}
              className="rounded-card border-[1.5px] border-line-strong bg-surface-2 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => handleSelectGroup(g.id)}
                className={cn(
                  "tap-control flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left text-xs font-bold",
                  isOpen ? badgeCls : "text-ink",
                )}
              >
                <span>
                  {g.short}
                  <span
                    className={cn(
                      "ml-2 font-normal text-2xs",
                      isOpen ? "text-riso-ink/80" : "text-subtle",
                    )}
                  >
                    {g.sub}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 transition-transform motion-reduce:transition-none",
                    isOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>

              {isOpen ? (
                <div className="space-y-1.5 border-t border-line-strong/40 bg-surface p-2.5 pl-4">
                  <div className="space-y-1.5 border-l-2 border-accent pl-3">
                    {items.map((b) => {
                      const leafActive = expandedStep >= 3 && activeBranch.id === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          aria-pressed={leafActive}
                          onClick={() => handleSelectBranch(b.id)}
                          className={cn(
                            "tap-control w-full rounded-control border px-3 py-2 text-left text-xs",
                            leafActive
                              ? "border-accent bg-accent-soft font-bold text-accent"
                              : "border-line bg-surface-2 text-ink",
                          )}
                        >
                          {b.shortTitle}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* 第 3 层：特征 → 规律优先级 → 避坑红线 → 课节直达 */}
      {expandedStep >= 3 ? (
        <div
          ref={cardRef}
          className="riso-sheet space-y-3 bg-surface p-4 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="rounded-full border border-line-strong bg-surface-2 px-2 py-0.5 font-mono font-bold text-ink">
              5 秒读图
            </span>
            <span aria-hidden className="text-subtle">
              →
            </span>
            <span className="rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
              {activeGroup.label}
            </span>
            <span aria-hidden className="text-subtle">
              →
            </span>
            <span className="rounded-full border border-accent bg-accent-soft px-2 py-0.5 font-bold text-accent">
              {activeBranch.shortTitle}
            </span>
          </div>

          <p className="flex items-start gap-1.5 font-medium text-ink">
            <Compass className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
            <span>识别特征：{activeBranch.signal}</span>
          </p>

          <ol className="space-y-1.5">
            {activeBranch.priority.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-5 text-muted">
                <span className="mt-0.5 inline-grid size-5 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 font-mono text-2xs font-bold num text-ink">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <p className="flex items-start gap-1.5 rounded-control border-[1.5px] border-warning/45 bg-warning-soft px-3 py-2 text-ink">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            <span>避坑红线：{activeBranch.redLine}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 text-2xs font-medium text-subtle">
              <Layers className="size-3" aria-hidden />
              对应精讲直达：
            </span>
            {activeBranch.lessons.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="riso-tool tap-control px-3 py-1.5 text-2xs font-bold text-accent hover:bg-accent-soft"
              >
                {l.label} →
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="riso-sheet bg-surface p-4 text-center text-xs text-muted">
          已回到起点：观察题干图形「有没有一样的图案」，点击上方对应分支即可展开优先级与直达课节。
        </div>
      )}
    </section>
  );
}
