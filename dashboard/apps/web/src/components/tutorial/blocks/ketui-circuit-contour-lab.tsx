"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import { Mountain, Zap } from "lucide-react";
import { cn } from "@/lib/cn";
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

export function KetuiCircuitContourLab() {
  const [tab, setTab] = useState<"circuit" | "contour">("circuit");
  const [rVar, setRVar] = useState(6);
  const [terrain, setTerrain] = useState<"ridge" | "valley">("ridge");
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

  // 订阅系统减动效偏好，避免在 render 读取 window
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

  // GSAP 电流脉冲动画（速度随 I总 变化；减动效关闭循环）
  useEffect(() => {
    if (tab !== "circuit") return;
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
  }, [tab, current, isReducedMotion]);

  // Rough.js 静态电路骨架路径（固定 seed 防重渲染抖动）
  const circuitPaths = useMemo(() => {
    const gen = rough.generator();
    const out: RoughPathItem[] = [];
    const push = (drawable: ReturnType<typeof gen.line>) => {
      out.push(...gen.toPaths(drawable));
    };

    // 主回路外框导线
    push(
      gen.line(84, 212, 260, 212, {
        seed: 11,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(300, 212, 476, 212, {
        seed: 12,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(84, 212, 84, 82, {
        seed: 13,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(476, 212, 476, 82, {
        seed: 14,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(84, 82, 132, 82, {
        seed: 15,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(232, 82, 296, 82, {
        seed: 16,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    push(
      gen.line(438, 82, 476, 82, {
        seed: 17,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );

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
    push(
      gen.line(118, 82, 118, 34, {
        seed: 41,
        roughness: 0.6,
        stroke: "var(--mark)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(118, 34, 162, 34, {
        seed: 42,
        roughness: 0.6,
        stroke: "var(--mark)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(202, 34, 246, 34, {
        seed: 43,
        roughness: 0.6,
        stroke: "var(--mark)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(246, 34, 246, 82, {
        seed: 44,
        roughness: 0.6,
        stroke: "var(--mark)",
        strokeWidth: 1.5,
      }),
    );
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
    push(
      gen.line(282, 82, 282, 34, {
        seed: 51,
        roughness: 0.6,
        stroke: "var(--warning)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(282, 34, 347, 34, {
        seed: 52,
        roughness: 0.6,
        stroke: "var(--warning)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(387, 34, 452, 34, {
        seed: 53,
        roughness: 0.6,
        stroke: "var(--warning)",
        strokeWidth: 1.5,
      }),
    );
    push(
      gen.line(452, 34, 452, 82, {
        seed: 54,
        roughness: 0.6,
        stroke: "var(--warning)",
        strokeWidth: 1.5,
      }),
    );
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

  // Rough.js 滑变有效电阻段（随 R₂ 实时伸长）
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

  // Rough.js 等高线俯视图 + 切面海拔剖面图
  const contourArt = useMemo(() => {
    const gen = rough.generator();
    const topDown: RoughPathItem[] = [];
    const profile: RoughPathItem[] = [];

    const isRidge = terrain === "ridge";
    const lineColor = isRidge ? "var(--accent)" : "var(--mark)";

    // 三条手绘弯曲等高线
    [0, 1, 2].forEach((i) => {
      const y = 40 + i * 42;
      const d = `M 44 ${y} Q 180 ${y + 44} 316 ${y}`;
      topDown.push(
        ...gen.toPaths(
          gen.path(d, {
            seed: 100 + i * 7,
            roughness: 1.15,
            stroke: "var(--line-strong)",
            strokeWidth: 2.1,
          }),
        ),
      );
    });

    // 纵轴山脊/山谷线
    topDown.push(
      ...gen.toPaths(
        gen.line(180, 26, 180, 166, {
          seed: 130,
          roughness: 0.9,
          stroke: lineColor,
          strokeWidth: 2.2,
        }),
      ),
    );

    // 水平剖面切线 A — M — B
    topDown.push(
      ...gen.toPaths(
        gen.line(40, 114, 320, 114, {
          seed: 135,
          roughness: 0.6,
          stroke: "var(--ink)",
          strokeWidth: 1.5,
        }),
      ),
    );

    // 海拔剖面图坐标轴
    profile.push(
      ...gen.toPaths(
        gen.line(46, 158, 324, 158, {
          seed: 201,
          roughness: 0.7,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      ),
    );
    profile.push(
      ...gen.toPaths(
        gen.line(46, 26, 46, 158, {
          seed: 202,
          roughness: 0.7,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      ),
    );

    // 山体剖面闭合填充（山脊拱高，山谷凹低）
    const ridgePoints: [number, number][] = [
      [54, 158],
      [54, 128],
      [96, 112],
      [138, 76],
      [182, 46],
      [226, 76],
      [268, 112],
      [310, 128],
      [310, 158],
    ];
    const valleyPoints: [number, number][] = [
      [54, 158],
      [54, 62],
      [96, 78],
      [138, 112],
      [182, 136],
      [226, 112],
      [268, 78],
      [310, 62],
      [310, 158],
    ];
    const polyPts = isRidge ? ridgePoints : valleyPoints;
    profile.push(
      ...gen.toPaths(
        gen.polygon(polyPts, {
          seed: isRidge ? 210 : 220,
          roughness: 1.05,
          stroke: lineColor,
          strokeWidth: 2.3,
          fill: isRidge ? "var(--riso-butter)" : "var(--riso-mint)",
          fillStyle: "hachure",
          fillWeight: 0.85,
          hachureGap: 6,
        }),
      ),
    );

    return { topDown, profile, lineColor };
  }, [terrain]);

  return (
    <section
      data-visual-lab="kt-circuit-contour"
      className="riso-card space-y-4 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "circuit" ? (
              <Zap className="size-3.5" aria-hidden />
            ) : (
              <Mountain className="size-3.5" aria-hidden />
            )}
            交互教具 · 动态电路模拟 & 等高线山脊山谷辨析
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "circuit"
              ? "串联动态电路：R₂ 增大 ⇒ I总 减小、U₁ 减小、U₂ 增大"
              : "等高线四字铁律：凸低为脊（分水岭）· 凸高为谷（易成河）"}
          </h3>
        </div>
        <div
          className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs"
          role="tablist"
          aria-label="切换科学推理教具"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "circuit"}
            onClick={() => setTab("circuit")}
            className={cn(
              "tap-control min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "circuit"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            动态串联电路
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "contour"}
            onClick={() => setTab("contour")}
            className={cn(
              "tap-control min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "contour"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            等高线脊/谷
          </button>
        </div>
      </div>

      {tab === "circuit" ? (
        <div ref={circuitRootRef} className="space-y-4">
          <div className="riso-card-sm space-y-1.5 p-3 text-xs">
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
              className="w-full accent-accent"
            />
          </div>

          {/* Rough.js 手绘 Risograph 串联电路图 */}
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
              {/* Rough.js 静态电路元件 */}
              {renderRough(circuitPaths, "ckt")}
              {/* Rough.js 滑变有效接入段 */}
              {renderRough(activeR2Paths, "r2")}

              {/* GSAP 电流脉冲叠加轨迹 */}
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

              {/* 减动效模式静态方向箭头 */}
              {isReducedMotion ? (
                <g fill="var(--accent)">
                  <polygon points="84,112 78,122 90,122" />
                  <polygon points="270,82 260,76 260,88" />
                  <polygon points="476,156 470,146 482,146" />
                </g>
              ) : null}

              {/* 滑动变阻器滑片箭头 P */}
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
                  滑片 P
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
              <text x="367" y="128" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
                R₂ = {rVar}Ω（接入左段）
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

          {/* 4 格实时读数 */}
          <div className="grid gap-3 sm:grid-cols-4 text-xs font-mono num">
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

          {/* U1 + U2 = 12V 分压条 */}
          <div className="space-y-1 text-xs">
            <div className="flex justify-between font-mono text-2xs num text-muted">
              <span>U₁ = {uFixed.toFixed(2)} V ({((uFixed / uTotal) * 100).toFixed(0)}%)</span>
              <span>U₁ + U₂ = 12.00 V（串联分压守恒）</span>
              <span>U₂ = {uVar.toFixed(2)} V ({((uVar / uTotal) * 100).toFixed(0)}%)</span>
            </div>
            <div className="flex h-4 w-full overflow-hidden rounded-full border-2 border-line-strong bg-surface">
              <div
                className="h-full bg-mark transition-all motion-reduce:transition-none"
                style={{ width: `${(uFixed / uTotal) * 100}%` }}
              />
              <div
                className="h-full bg-riso-butter transition-all motion-reduce:transition-none"
                style={{ width: `${(uVar / uTotal) * 100}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTerrain("ridge")}
              className={cn(
                "riso-pill tap-control min-h-[44px] px-3.5 py-1.5 text-xs font-bold",
                terrain === "ridge"
                  ? "bg-riso-butter text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山脊（等高线凸向低海拔）
            </button>
            <button
              type="button"
              onClick={() => setTerrain("valley")}
              className={cn(
                "riso-pill tap-control min-h-[44px] px-3.5 py-1.5 text-xs font-bold",
                terrain === "valley"
                  ? "bg-riso-mint text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山谷（等高线凸向高海拔）
            </button>
          </div>

          {/* Rough.js 等高线俯视图 + 海拔剖面图并排对比 */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="mb-1 text-2xs font-bold text-subtle">
                ① 等高线俯视图（沿虚线 A—M—B 横切）
              </p>
              <svg
                viewBox="0 0 360 200"
                className="mx-auto w-full max-w-[360px] touch-pan-y"
                role="img"
                aria-label={terrain === "ridge" ? "山脊等高线俯视图" : "山谷等高线俯视图"}
              >
                {renderRough(contourArt.topDown, "td")}

                {[0, 1, 2].map((i) => {
                  const elev = terrain === "ridge" ? 300 - i * 100 : 100 + i * 100;
                  const y = 40 + i * 42;
                  return (
                    <text
                      key={elev}
                      x="64"
                      y={y - 6}
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--ink)"
                    >
                      {elev}m
                    </text>
                  );
                })}

                {/* 切面线端点 A / M / B */}
                <circle cx="48" cy="114" r="3.5" fill="var(--ink)" />
                <circle cx="180" cy="114" r="4" fill={contourArt.lineColor} />
                <circle cx="312" cy="114" r="3.5" fill="var(--ink)" />
                <text x="36" y="118" textAnchor="end" fontSize="11" fontWeight="700" fill="var(--ink)">A</text>
                <text x="192" y="109" fontSize="11" fontWeight="700" fill={contourArt.lineColor}>M</text>
                <text x="324" y="118" textAnchor="start" fontSize="11" fontWeight="700" fill="var(--ink)">B</text>

                {/* 分流 / 汇水方向箭头 */}
                {terrain === "ridge" ? (
                  <g stroke="var(--accent)" strokeWidth="1.8" fill="var(--accent)">
                    <line x1="168" y1="86" x2="128" y2="98" />
                    <polygon points="124,99 133,93 135,100" />
                    <line x1="192" y1="86" x2="232" y2="98" />
                    <polygon points="236,99 225,100 227,93" />
                  </g>
                ) : (
                  <g stroke="var(--mark)" strokeWidth="1.8" fill="var(--mark)">
                    <line x1="124" y1="98" x2="164" y2="86" />
                    <polygon points="168,85 159,84 161,91" />
                    <line x1="236" y1="98" x2="196" y2="86" />
                    <polygon points="192,85 199,91 201,84" />
                  </g>
                )}

                <text
                  x="180"
                  y="186"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={contourArt.lineColor}
                >
                  {terrain === "ridge"
                    ? "山脊线（凸向低处 100m · 水往两侧分流）"
                    : "山谷线（凸向高处 300m · 水向谷底汇集）"}
                </text>
              </svg>
            </div>

            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="mb-1 text-2xs font-bold text-subtle">
                ② 对应切面 A—M—B 海拔剖面曲线
              </p>
              <svg
                viewBox="0 0 360 200"
                className="mx-auto w-full max-w-[360px] touch-pan-y"
                role="img"
                aria-label={terrain === "ridge" ? "山脊海拔剖面图" : "山谷海拔剖面图"}
              >
                {/* 海拔虚线标尺 */}
                {[
                  { label: "300m", y: 46 },
                  { label: "200m", y: 92 },
                  { label: "100m", y: 136 },
                ].map((lvl) => (
                  <g key={lvl.label}>
                    <line
                      x1="46"
                      y1={lvl.y}
                      x2="320"
                      y2={lvl.y}
                      stroke="var(--line)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <text
                      x="40"
                      y={lvl.y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--subtle)"
                    >
                      {lvl.label}
                    </text>
                  </g>
                ))}

                {renderRough(contourArt.profile, "pf")}

                {/* 谷底河流高亮 */}
                {terrain === "valley" ? (
                  <g>
                    <ellipse
                      cx="182"
                      cy="136"
                      rx="18"
                      ry="6"
                      fill="var(--mark-soft)"
                      stroke="var(--mark)"
                      strokeWidth="1.6"
                    />
                    <text
                      x="182"
                      y="124"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--mark)"
                    >
                      汇水成河
                    </text>
                  </g>
                ) : (
                  <text
                    x="182"
                    y="38"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--accent)"
                  >
                    分水岭（最高点 M）
                  </text>
                )}

                <text x="58" y="176" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                  A（侧）
                </text>
                <text x="182" y="176" textAnchor="middle" fontSize="11" fontWeight="700" fill={contourArt.lineColor}>
                  M（中）
                </text>
                <text x="306" y="176" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                  B（侧）
                </text>
              </svg>
            </div>
          </div>

          <p className="text-xs leading-5 text-muted">
            {terrain === "ridge"
              ? "中心海拔高于两侧 ⇒ 凸低为脊，剖面呈拱背状，属于分水岭，不能发育河流，视野开阔。"
              : "中心海拔低于两侧 ⇒ 凸高为谷，剖面呈凹槽状，水流由两侧高处向谷底汇集，易发育河流且雨季忌宿营。"}
          </p>
        </div>
      )}
    </section>
  );
}
