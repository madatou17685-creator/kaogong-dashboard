"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import { Zap } from "lucide-react";
import { prefersReducedMotion } from "@/lib/motion";

interface RoughPathItem {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
}

function renderRough(items: RoughPathItem[], keyPrefix: string) {
  return items.map((item, idx) => (
    <path
      key={`${keyPrefix}-${idx}`}
      d={item.d}
      stroke={item.stroke}
      strokeWidth={item.strokeWidth}
      fill={item.fill ?? "none"}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ));
}

// 闭合串联电路电流脉冲轨迹（顺时针：电源+ → 左侧 A → 上左 R1 → 上右 R2 → 右下 → 电源-）
const CIRCUIT_LOOP_D =
  "M 235 212 L 84 212 L 84 82 L 476 82 L 476 212 L 325 212";

export function KetuiCircuitLab() {
  const [rVar, setRVar] = useState(6);
  const [isReducedMotion, setIsReducedMotion] = useState(false);

  const circuitRootRef = useRef<HTMLDivElement | null>(null);
  const rSliderId = useId();

  const uTotal = 12;
  const rFixed = 6;
  const rTotal = rFixed + rVar;
  const current = uTotal / rTotal;
  const uFixed = current * rFixed;
  const uVar = current * rVar;

  // 滑变滑片位置映射（R₂: 2Ω..24Ω => x: 306..428）
  const r2Ratio = (rVar - 2) / 22;
  const sliderX = 306 + r2Ratio * 122;

  useEffect(() => {
    const sync = () => setIsReducedMotion(prefersReducedMotion());
    sync();
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = () => setIsReducedMotion(mq.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    const root = circuitRootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const flowPath = root.querySelector<SVGPathElement>("[data-current-flow]");
      if (!flowPath) return;
      if (prefersReducedMotion()) {
        gsap.set(flowPath, { strokeDashoffset: 0 });
        return;
      }
      const duration = Math.min(2.2, Math.max(0.35, 0.9 / Math.max(0.1, current)));
      gsap.fromTo(
        flowPath,
        { strokeDashoffset: 0 },
        {
          strokeDashoffset: -28,
          duration,
          repeat: -1,
          ease: "none",
        },
      );
    }, root);

    return () => {
      ctx.revert();
    };
  }, [current, isReducedMotion]);

  const circuitPaths = useMemo(() => {
    const gen = rough.generator();
    const out: RoughPathItem[] = [];
    const push = (drawable: ReturnType<typeof gen.line>) => {
      out.push(...gen.toPaths(drawable));
    };

    // 主回路外框导线
    push(gen.line(84, 212, 260, 212, { seed: 11, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(300, 212, 476, 212, { seed: 12, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(84, 212, 84, 82, { seed: 13, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(476, 212, 476, 82, { seed: 14, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(84, 82, 132, 82, { seed: 15, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(232, 82, 296, 82, { seed: 16, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));
    push(gen.line(438, 82, 476, 82, { seed: 17, roughness: 0.7, stroke: "var(--line-strong)", strokeWidth: 2 }));

    // 定值电阻 R₁ 方框
    push(
      gen.rectangle(132, 66, 100, 32, {
        seed: 21,
        roughness: 0.9,
        stroke: "var(--mark)",
        strokeWidth: 2.2,
        fill: "var(--riso-mint)",
        fillStyle: "hachure",
        fillWeight: 0.8,
        hachureGap: 6,
      }),
    );

    // 滑变 R₂ 方框外廓
    push(
      gen.rectangle(296, 66, 142, 32, {
        seed: 22,
        roughness: 0.9,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    // 电流表 A 圆盘
    push(
      gen.circle(84, 148, 38, {
        seed: 31,
        roughness: 0.9,
        stroke: "var(--accent)",
        strokeWidth: 2.2,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    // 电压表 V₁ 与支路
    push(gen.line(118, 82, 118, 34, { seed: 41, roughness: 0.6, stroke: "var(--mark)", strokeWidth: 1.5 }));
    push(gen.line(118, 34, 162, 34, { seed: 42, roughness: 0.6, stroke: "var(--mark)", strokeWidth: 1.5 }));
    push(gen.line(202, 34, 246, 34, { seed: 43, roughness: 0.6, stroke: "var(--mark)", strokeWidth: 1.5 }));
    push(gen.line(246, 34, 246, 82, { seed: 44, roughness: 0.6, stroke: "var(--mark)", strokeWidth: 1.5 }));
    push(
      gen.circle(182, 34, 34, {
        seed: 45,
        roughness: 0.85,
        stroke: "var(--mark)",
        strokeWidth: 2,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    // 电压表 V₂ 与支路
    push(gen.line(282, 82, 282, 34, { seed: 51, roughness: 0.6, stroke: "var(--warning)", strokeWidth: 1.5 }));
    push(gen.line(282, 34, 347, 34, { seed: 52, roughness: 0.6, stroke: "var(--warning)", strokeWidth: 1.5 }));
    push(gen.line(387, 34, 452, 34, { seed: 53, roughness: 0.6, stroke: "var(--warning)", strokeWidth: 1.5 }));
    push(gen.line(452, 34, 452, 82, { seed: 54, roughness: 0.6, stroke: "var(--warning)", strokeWidth: 1.5 }));
    push(
      gen.circle(367, 34, 34, {
        seed: 55,
        roughness: 0.85,
        stroke: "var(--warning)",
        strokeWidth: 2,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    return out;
  }, []);

  const activeR2Paths = useMemo(() => {
    const gen = rough.generator();
    const w = Math.max(10, sliderX - 296);
    return gen.toPaths(
      gen.rectangle(296, 66, w, 32, {
        seed: 61,
        roughness: 0.9,
        stroke: "var(--accent)",
        strokeWidth: 1.6,
        fill: "var(--riso-coral)",
        fillStyle: "hachure",
        fillWeight: 0.9,
        hachureGap: 5,
      }),
    );
  }, [sliderX]);

  return (
    <section
      data-visual-lab="kt-circuit-lab"
      className="riso-card min-w-0 max-w-full space-y-4 overflow-hidden p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Zap className="size-3.5" aria-hidden />
            交互教具 · 动态串联电路模拟
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            串联动态电路：R₂ 增大 ⇒ I总 减小、U₁ 减小、U₂ 增大
          </h3>
        </div>
      </div>

      <div ref={circuitRootRef} className="space-y-4">
        <div className="riso-card-sm space-y-2 p-3 text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <label htmlFor={rSliderId} className="text-subtle">
              电源 U = 12V · 定值 R₁ = 6Ω · 滑动变阻器 R₂
            </label>
            <span className="font-mono font-bold num text-accent">
              {rVar} Ω
            </span>
          </div>
          <input
            id={rSliderId}
            type="range"
            min={2}
            max={24}
            step={2}
            value={rVar}
            onChange={(e) => setRVar(Number(e.target.value))}
            aria-label="调节滑动变阻器阻值 R2"
            className="min-h-[44px] w-full cursor-pointer accent-accent sm:min-h-8"
          />
        </div>

        <div className="riso-card-sm bg-surface-2 p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-2xs text-subtle">
            <span>手绘串联电路图（滑片 P 随 R₂ 实时移动）</span>
            <span className="font-mono num">
              {isReducedMotion
                ? `减动效模式 · 静态箭头（I = ${current.toFixed(2)} A）`
                : `电流脉冲速率 ∝ I总 = ${current.toFixed(2)} A`}
            </span>
          </div>
          <svg
            viewBox="0 0 560 264"
            className="mx-auto w-full max-w-[560px] touch-pan-y"
            role="img"
            aria-label={`动态串联电路图，电源 12 伏，定值电阻 6 欧，滑变 ${rVar} 欧`}
          >
            {renderRough(circuitPaths, "ckt")}
            {renderRough(activeR2Paths, "r2")}

            <path
              data-current-flow
              d={CIRCUIT_LOOP_D}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3"
              strokeDasharray="10 18"
              strokeLinecap="round"
              opacity={isReducedMotion ? 0.25 : 0.72}
            />

            {isReducedMotion ? (
              <g fill="var(--accent)">
                <polygon points="84,112 78,122 90,122" />
                <polygon points="270,82 260,76 260,88" />
                <polygon points="476,156 470,146 482,146" />
              </g>
            ) : null}

            {/* 滑动变阻器滑片箭头 P（标签随滑片并在 R₂ 框下方居中展示，避免极值错位） */}
            <g>
              <line
                x1={sliderX}
                y1={56}
                x2={sliderX}
                y2={98}
                stroke="var(--accent)"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <polygon
                points={`${sliderX},66 ${sliderX - 6},55 ${sliderX + 6},55`}
                fill="var(--accent)"
              />
              <text
                x={sliderX}
                y={114}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--accent)"
              >
                P
              </text>
            </g>

            {/* 底部电源 12V 极板 */}
            <line x1="260" y1="212" x2="274" y2="212" stroke="var(--line-strong)" strokeWidth="2.2" />
            <line x1="274" y1="194" x2="274" y2="230" stroke="var(--accent)" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="286" y1="202" x2="286" y2="222" stroke="var(--line-strong)" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="286" y1="212" x2="300" y2="212" stroke="var(--line-strong)" strokeWidth="2.2" />
            <text x="262" y="196" textAnchor="end" fontSize="13" fontWeight="700" fill="var(--accent)">+</text>
            <text x="296" y="196" textAnchor="start" fontSize="13" fontWeight="700" fill="var(--subtle)">−</text>
            <text x="280" y="250" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
              电源 U = 12 V
            </text>

            {/* 元件实时数值标签 */}
            <text x="182" y="86" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink)">
              R₁ = 6Ω
            </text>
            <text x="367" y="136" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
              滑片 P 接入左段：R₂ = {rVar}Ω
            </text>
            <text x="84" y="145" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
              A
            </text>
            <text x="84" y="159" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--ink)">
              {current.toFixed(2)}A
            </text>
            <text x="182" y="31" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--mark)">
              V₁
            </text>
            <text x="182" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--ink)">
              {uFixed.toFixed(1)}V
            </text>
            <text x="367" y="31" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--warning)">
              V₂
            </text>
            <text x="367" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--ink)">
              {uVar.toFixed(1)}V
            </text>
          </svg>
        </div>

        <div className="grid gap-3 text-xs font-mono num sm:grid-cols-4">
          <div className="riso-card-sm bg-surface-2 p-3">
            <p className="text-2xs text-subtle">总电阻 R总</p>
            <p className="mt-1 text-lg font-bold text-ink">{rTotal} Ω</p>
          </div>
          <div className="riso-card-sm bg-surface-2 p-3">
            <p className="text-2xs text-subtle">总电流 I总</p>
            <p className="mt-1 text-lg font-bold text-accent">
              {current.toFixed(2)} A
            </p>
          </div>
          <div className="riso-card-sm bg-surface-2 p-3">
            <p className="text-2xs text-subtle">定值分压 U₁</p>
            <p className="mt-1 text-lg font-bold text-mark">
              {uFixed.toFixed(2)} V
            </p>
          </div>
          <div className="riso-card-active p-3 text-today-ink">
            <p className="text-2xs text-today-muted">滑变分压 U₂</p>
            <p className="mt-1 text-lg font-bold text-today-ink">
              {uVar.toFixed(2)} V
            </p>
          </div>
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex flex-wrap justify-between gap-2 font-mono text-2xs num text-muted">
            <span>U₁ = {uFixed.toFixed(2)} V ({((uFixed / uTotal) * 100).toFixed(0)}%)</span>
            <span>U₁ + U₂ = 12.00 V（串联分压守恒）</span>
            <span>U₂ = {uVar.toFixed(2)} V ({((uVar / uTotal) * 100).toFixed(0)}%)</span>
          </div>
          <div className="flex h-4 w-full overflow-hidden rounded-full border-2 border-line-strong bg-surface">
            <div
              className="h-full bg-mark transition-[width] motion-reduce:transition-none"
              style={{ width: `${(uFixed / uTotal) * 100}%` }}
            />
            <div
              className="h-full bg-riso-butter transition-[width] motion-reduce:transition-none"
              style={{ width: `${(uVar / uTotal) * 100}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
