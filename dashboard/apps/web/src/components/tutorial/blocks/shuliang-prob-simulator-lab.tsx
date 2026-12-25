"use client";

import { useMemo, useState } from "react";
import { Dices } from "lucide-react";
import { cn } from "@/lib/cn";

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
// 7. 概率定位法与伯努利重复试验沙盒（sl-prob-simulator）
// ============================================================================

type ProbTab = "locate" | "bernoulli";
type LocateMode = "circle" | "row" | "group";
type MatchMode = "exact" | "bo3" | "bo5";

export function ShuliangProbSimulatorLab() {
  const [tab, setTab] = useState<ProbTab>("locate");
  const [locateMode, setLocateMode] = useState<LocateMode>("circle");
  const [circleN, setCircleN] = useState(8);
  const [rows, setRows] = useState(4);
  const [perRow, setPerRow] = useState(5);
  const [groups, setGroups] = useState(3);
  const [perGroup, setPerGroup] = useState(4);

  const [matchMode, setMatchMode] = useState<MatchMode>("bo3");
  const [pWin, setPWin] = useState(0.6);
  const [nTrials, setNTrials] = useState(5);
  const [kHits, setKHits] = useState(3);

  const safeK = Math.min(kHits, nTrials);

  // Locate calculation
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
        explain: `先固定甲坐 1 号位，圆桌余 ${denom} 个空位中只有甲左右紧邻的 2 个位置合法 ⇒ 2/${denom} = ${numer / g}/${denom / g}`,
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

  // Bernoulli / series calculation
  const bernCalc = useMemo(() => {
    const q = 1 - pWin;
    if (matchMode === "exact") {
      const dist = Array.from({ length: nTrials + 1 }, (_, k) => ({
        k,
        prob: comb(nTrials, k) * Math.pow(pWin, k) * Math.pow(q, nTrials - k),
      }));
      const selected = dist[safeK]?.prob ?? 0;
      return {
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
      return {
        dist: [
          { k: 0, label: "2:0 完胜", prob: p20 },
          { k: 1, label: "2:1 险胜", prob: p21 },
          { k: 2, label: "总胜率", prob: p20 + p21 },
        ],
        headline: `三局两胜总胜率 = ${((p20 + p21) * 100).toFixed(2)}%（2:0 占 ${(p20 * 100).toFixed(1)}% + 2:1 占 ${(p21 * 100).toFixed(1)}%）`,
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

  return (
    <section
      data-visual-lab="sl-prob-simulator"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Dices className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 概率定位法与伯努利赛制沙盒
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["locate", "① 定位法秒杀（圆桌/同排/同组）"],
              ["bernoulli", "② 伯努利 & 多局胜负树"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-xs transition-colors",
                tab === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "locate" ? (
        <div className="space-y-3">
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
                onClick={() => setLocateMode(id)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  locateMode === id
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {locateMode === "circle" ? (
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs md:col-span-2">
                <span className="flex justify-between text-muted">
                  <span>圆桌总人数 n</span>
                  <strong className="font-mono tabular-nums text-ink">{circleN} 人</strong>
                </span>
                <input
                  type="range"
                  min={4}
                  max={16}
                  step={1}
                  value={circleN}
                  onChange={(e) => setCircleN(Number(e.target.value))}
                  aria-label="调整圆桌人数"
                  className="w-full accent-accent"
                />
              </label>
            ) : locateMode === "row" ? (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>排数 R</span>
                    <strong className="font-mono tabular-nums text-ink">{rows} 排</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={rows}
                    onChange={(e) => setRows(Number(e.target.value))}
                    aria-label="调整排数"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>每排座位数 k</span>
                    <strong className="font-mono tabular-nums text-ink">{perRow} 座</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={perRow}
                    onChange={(e) => setPerRow(Number(e.target.value))}
                    aria-label="调整每排座位数"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>小组数 G</span>
                    <strong className="font-mono tabular-nums text-ink">{groups} 组</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={5}
                    step={1}
                    value={groups}
                    onChange={(e) => setGroups(Number(e.target.value))}
                    aria-label="调整小组数"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>每组人数 m</span>
                    <strong className="font-mono tabular-nums text-ink">{perGroup} 人</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={perGroup}
                    onChange={(e) => setPerGroup(Number(e.target.value))}
                    aria-label="调整每组人数"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            )}
          </div>

          {/* Seat visualization */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3">
            {locateMode === "circle" ? (
              <svg
                viewBox="0 0 360 185"
                className="mx-auto w-full max-w-[360px]"
                role="img"
                aria-label="圆桌定位法座位示意图"
              >
                <circle
                  cx="180"
                  cy="92"
                  r="48"
                  fill="var(--surface)"
                  stroke="var(--line-strong)"
                  strokeWidth="2"
                />
                <text x="180" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
                  {circleN} 人圆桌
                </text>
                {Array.from({ length: circleN }, (_, idx) => {
                  const angle = (idx / circleN) * 2 * Math.PI - Math.PI / 2;
                  const sx = 180 + 68 * Math.cos(angle);
                  const sy = 92 + 68 * Math.sin(angle);
                  const isAnchor = idx === 0;
                  const isValid = idx === 1 || idx === circleN - 1;
                  return (
                    <g key={idx}>
                      <circle
                        cx={sx}
                        cy={sy}
                        r={isAnchor ? 12 : 10}
                        fill={
                          isAnchor
                            ? "var(--accent)"
                            : isValid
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
                        y={sy + 3.5}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fill={isAnchor || isValid ? "var(--accent-ink)" : "var(--subtle)"}
                      >
                        {isAnchor ? "甲" : isValid ? "可" : idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="space-y-2">
                {Array.from(
                  { length: locateMode === "row" ? rows : groups },
                  (_, rIdx) => {
                    const count = locateMode === "row" ? perRow : perGroup;
                    return (
                      <div key={rIdx} className="flex flex-wrap items-center gap-1.5">
                        <span className="w-12 text-2xs font-medium text-subtle">
                          第 {rIdx + 1} {locateMode === "row" ? "排" : "组"}
                        </span>
                        {Array.from({ length: count }, (_, cIdx) => {
                          const isAnchor = rIdx === 0 && cIdx === 0;
                          const isValid = rIdx === 0 && cIdx > 0;
                          return (
                            <span
                              key={cIdx}
                              className={cn(
                                "inline-flex size-7 items-center justify-center rounded-control border font-mono text-2xs font-bold",
                                isAnchor
                                  ? "border-accent bg-accent text-accent-ink"
                                  : isValid
                                    ? "border-positive bg-positive-soft text-positive"
                                    : "border-line bg-surface text-subtle",
                              )}
                            >
                              {isAnchor ? "甲" : isValid ? "可" : "·"}
                            </span>
                          );
                        })}
                      </div>
                    );
                  },
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive-soft/35 px-3 py-2.5 text-xs">
            <span className="font-mono text-sm font-bold tabular-nums text-positive">
              P = {locateCalc.frac}（{locateCalc.pct.toFixed(1)}%）
            </span>
            <span className="text-muted">{locateCalc.explain}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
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
                onClick={() => setMatchMode(id)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  matchMode === id
                    ? "border-mark bg-mark-soft font-medium text-mark"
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
                <strong className="font-mono tabular-nums text-accent">
                  {Math.round(pWin * 100)}%
                </strong>
              </span>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={pWin}
                onChange={(e) => setPWin(Number(e.target.value))}
                aria-label="调整单局胜率 p"
                className="w-full accent-accent"
              />
            </label>

            {matchMode === "exact" ? (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>总试验次数 n</span>
                    <strong className="font-mono tabular-nums text-ink">{nTrials} 次</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={nTrials}
                    onChange={(e) => setNTrials(Number(e.target.value))}
                    aria-label="调整总试验次数 n"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>目标命中次数 k</span>
                    <strong className="font-mono tabular-nums text-mark">{safeK} 次</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={nTrials}
                    step={1}
                    value={safeK}
                    onChange={(e) => setKHits(Number(e.target.value))}
                    aria-label="调整命中次数 k"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            ) : null}
          </div>

          {/* Probability bar chart */}
          <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
            <p className="font-mono text-xs font-bold tabular-nums text-ink">
              {bernCalc.headline}
            </p>
            <div className="space-y-1.5">
              {bernCalc.dist.map((item) => {
                const label = "label" in item && item.label ? item.label : `k = ${item.k}`;
                const isTarget =
                  matchMode === "exact" ? item.k === safeK : label === "总胜率";
                return (
                  <div key={label} className="flex items-center gap-2 text-2xs font-mono">
                    <span className="w-16 shrink-0 text-right text-muted">{label}</span>
                    <div className="h-4 flex-1 overflow-hidden rounded bg-surface">
                      <div
                        className={cn(
                          "h-full rounded transition-[width] motion-reduce:transition-none",
                          isTarget ? "bg-accent" : "bg-mark/60",
                        )}
                        style={{ width: `${Math.max(2, item.prob * 100)}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        "w-14 shrink-0 tabular-nums",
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

          <div className="rounded-control border border-warning/45 bg-warning-soft/35 px-3 py-2 text-xs leading-5 text-ink">
            {bernCalc.trap}
          </div>
        </div>
      )}
    </section>
  );
}

