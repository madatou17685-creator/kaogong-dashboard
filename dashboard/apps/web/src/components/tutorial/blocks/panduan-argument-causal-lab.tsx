"use client";

import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import { Scale } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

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

export function PanduanArgumentCausalLab() {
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
