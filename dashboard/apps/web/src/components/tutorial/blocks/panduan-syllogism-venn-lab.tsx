"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import { CircleDot } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ════════════════════════════════════════════════════════════════════════════
// 3. 三段论「圈点画图」交互文氏图板（pd-syllogism-venn）
// ════════════════════════════════════════════════════════════════════════════

export function PanduanSyllogismVennLab() {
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
