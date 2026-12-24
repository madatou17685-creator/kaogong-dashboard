"use client";

import { useMemo, useState } from "react";
import { Layers, Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  IndefSolverLab,
  ProbSimulatorLab,
  VennBuilderLab,
} from "@/components/tutorial/blocks/shuliang-visual-lab-extra";

export type ShuliangVisualLabKind =
  | "sl-perm-models"
  | "sl-indef-solver"
  | "sl-venn-builder"
  | "sl-prob-simulator";

function factorial(n: number): number {
  if (n <= 1) return 1;
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

function perm(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  let res = 1;
  for (let i = 0; i < m; i += 1) res *= n - i;
  return res;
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

const DERANGEMENT_TABLE: readonly number[] = [1, 0, 1, 2, 9, 44, 265];

// ============================================================================
// 3. 排列组合四大核心模型演示器（sl-perm-models）
// ============================================================================

type PermTab = "bundle" | "gap" | "divider" | "derange";
type DividerSub = "standard" | "zero" | "atleast";

function PermModelsLab() {
  const [tab, setTab] = useState<PermTab>("bundle");

  // Bundle state
  const [bundleN, setBundleN] = useState(5);
  const [bundleM, setBundleM] = useState(2);

  // Gap state
  const [gapN, setGapN] = useState(4);
  const [gapM, setGapM] = useState(2);
  const [gapIdentical, setGapIdentical] = useState(false);

  // Divider state
  const [divSub, setDivSub] = useState<DividerSub>("standard");
  const [divN, setDivN] = useState(8);
  const [divM, setDivM] = useState(3);
  const [divK, setDivK] = useState(2);

  // Derangement & Ring state
  const [derN, setDerN] = useState(4);

  // Safe values
  const safeBundleM = Math.min(bundleM, bundleN - 1);
  const bundleUnits = bundleN - safeBundleM + 1;
  const bundleOuter = factorial(bundleUnits);
  const bundleInner = factorial(safeBundleM);
  const bundleTotal = bundleOuter * bundleInner;

  const gapSlots = gapN + 1;
  const safeGapM = Math.min(gapM, gapSlots);
  const gapOuter = factorial(gapN);
  const gapInsert = gapIdentical ? comb(gapSlots, safeGapM) : perm(gapSlots, safeGapM);
  const gapTotal = gapOuter * gapInsert;

  // Divider effective n'
  const minDivN = divSub === "atleast" ? divM * divK : divSub === "standard" ? divM : 1;
  const safeDivN = Math.max(divN, minDivN);
  const divEffectiveN =
    divSub === "standard"
      ? safeDivN
      : divSub === "zero"
        ? safeDivN + divM
        : safeDivN - divM * (divK - 1);
  const divAns = comb(divEffectiveN - 1, divM - 1);

  // Build visual divider slots for preview (place dividers evenly in effective balls)
  const dividerPositions = useMemo(() => {
    const pos = new Set<number>();
    const gaps = divEffectiveN - 1;
    const needed = divM - 1;
    for (let i = 1; i <= needed; i += 1) {
      const idx = Math.max(1, Math.min(gaps, Math.round((i * divEffectiveN) / divM)));
      let chosen = idx;
      while (pos.has(chosen) && chosen < gaps) chosen += 1;
      while (pos.has(chosen) && chosen > 1) chosen -= 1;
      pos.add(chosen);
    }
    return pos;
  }, [divEffectiveN, divM]);

  const derVal = DERANGEMENT_TABLE[derN] ?? 0;
  const ringVal = factorial(Math.max(0, derN - 1));
  const linearVal = factorial(derN);

  return (
    <section
      data-visual-lab="sl-perm-models"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 排列组合四大核心模型演示器
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["bundle", "① 捆绑法"],
              ["gap", "② 插空法"],
              ["divider", "③ 隔板法"],
              ["derange", "④ 错排 & 环形"],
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

      {/* TAB 1: 捆绑法 */}
      {tab === "bundle" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>总元素数 n</span>
                <strong className="font-mono tabular-nums text-ink">{bundleN} 个</strong>
              </span>
              <input
                type="range"
                min={4}
                max={8}
                step={1}
                value={bundleN}
                onChange={(e) => {
                  const nextN = Number(e.target.value);
                  setBundleN(nextN);
                  if (bundleM >= nextN) setBundleM(nextN - 1);
                }}
                aria-label="调整总元素数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>必须相邻的元素数 m</span>
                <strong className="font-mono tabular-nums text-accent">{safeBundleM} 个捆成 1 团</strong>
              </span>
              <input
                type="range"
                min={2}
                max={Math.min(4, bundleN - 1)}
                step={1}
                value={safeBundleM}
                onChange={(e) => setBundleM(Number(e.target.value))}
                aria-label="调整相邻元素数 m"
                className="w-full accent-accent"
              />
            </label>
          </div>

          {/* Visual Element Pills */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              视觉模型：把 {safeBundleM} 个相邻元素捆成「1 个大整体」，与其余 {bundleN - safeBundleM}{" "}
              个元素共构成 <strong>{bundleUnits} 个大单位</strong> 排队
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-control border-2 border-dashed border-accent bg-accent-soft/45 px-2.5 py-1.5">
                <span className="mr-1 text-2xs font-semibold text-accent">捆绑大块</span>
                {Array.from({ length: safeBundleM }, (_, i) => (
                  <span
                    key={i}
                    className="inline-flex size-7 items-center justify-center rounded-control bg-accent font-mono text-xs font-bold text-accent-ink"
                  >
                    A{i + 1}
                  </span>
                ))}
              </div>
              {Array.from({ length: bundleN - safeBundleM }, (_, i) => (
                <span
                  key={i}
                  className="inline-flex size-9 items-center justify-center rounded-control border border-line-strong/40 bg-surface font-mono text-xs font-semibold text-ink"
                >
                  B{i + 1}
                </span>
              ))}
            </div>
          </div>

          {/* Step-by-step formula */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">① 整体外部全排</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                A({bundleUnits}, {bundleUnits}) = {bundleUnits}! = {bundleOuter.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-accent/35 bg-accent-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">② 捆绑内部松绑全排</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-accent">
                A({safeBundleM}, {safeBundleM}) = {safeBundleM}! = {bundleInner.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">③ 分步相乘得总排法</p>
              <p className="mt-1 font-mono text-sm font-bold tabular-nums text-positive">
                {bundleOuter.toLocaleString()} × {bundleInner.toLocaleString()} ={" "}
                {bundleTotal.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: 插空法 */}
      {tab === "gap" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>先排的其余元素 n</span>
                <strong className="font-mono tabular-nums text-ink">
                  {gapN} 个 ⇒ 产生 {gapSlots} 个空位
                </strong>
              </span>
              <input
                type="range"
                min={2}
                max={6}
                step={1}
                value={gapN}
                onChange={(e) => {
                  const nextN = Number(e.target.value);
                  setGapN(nextN);
                  if (gapM > nextN + 1) setGapM(nextN + 1);
                }}
                aria-label="调整先排元素数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>不相邻的插入元素 m</span>
                <strong className="font-mono tabular-nums text-mark">
                  {safeGapM} 个（最多 {gapSlots} 个）
                </strong>
              </span>
              <input
                type="range"
                min={1}
                max={gapSlots}
                step={1}
                value={safeGapM}
                onChange={(e) => setGapM(Number(e.target.value))}
                aria-label="调整不相邻元素数 m"
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                checked={gapIdentical}
                onChange={(e) => setGapIdentical(e.target.checked)}
                className="accent-accent"
              />
              插入元素完全相同（改用组合 C({gapSlots}, {safeGapM})，如不相邻熄灯/选座位）
            </label>
          </div>

          {/* Visual Slots with ^ carets */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              视觉模型：先排 {gapN} 个主体，自动形成 <strong>{gapSlots} 个「^」空位</strong>（含两端），挑{" "}
              {safeGapM} 个插入即绝对不相邻
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: gapSlots }, (_, slotIdx) => {
                const filled = slotIdx < safeGapM;
                return (
                  <div key={slotIdx} className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex h-8 min-w-[34px] items-center justify-center rounded-control border px-1.5 font-mono text-xs font-bold",
                        filled
                          ? "border-mark bg-mark text-mark-ink"
                          : "border-dashed border-line-strong/50 bg-surface text-subtle",
                      )}
                      title={filled ? `空位 ${slotIdx + 1}：已插入` : `空位 ${slotIdx + 1}：空闲`}
                    >
                      {filled ? (gapIdentical ? "★" : `X${slotIdx + 1}`) : "^"}
                    </span>
                    {slotIdx < gapN ? (
                      <span className="inline-flex size-9 items-center justify-center rounded-control border border-line-strong/40 bg-surface font-mono text-xs font-semibold text-ink">
                        O{slotIdx + 1}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step-by-step formula */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">① 先排其余 n 个主体</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                A({gapN}, {gapN}) = {gapN}! = {gapOuter.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-mark/35 bg-mark-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">② 从 {gapSlots} 空位选 {safeGapM} 个插入</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-mark">
                {gapIdentical ? "C" : "A"}({gapSlots}, {safeGapM}) = {gapInsert.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">③ 总排法</p>
              <p className="mt-1 font-mono text-sm font-bold tabular-nums text-positive">
                {gapOuter.toLocaleString()} × {gapInsert.toLocaleString()} ={" "}
                {gapTotal.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: 隔板法 */}
      {tab === "divider" ? (
        <div className="space-y-3">
          {/* Sub-mode switcher */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["standard", "标准型（每人 ≥ 1）"],
                ["zero", "允许为 0（先借后分）"],
                ["atleast", "至少 ≥ k（先发再分）"],
              ] as const
            ).map(([sub, label]) => (
              <button
                key={sub}
                type="button"
                onClick={() => setDivSub(sub)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  divSub === sub
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className={cn(
              "grid grid-cols-1 gap-3",
              divSub === "atleast" ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
          >
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>相同元素总数 n</span>
                <strong className="font-mono tabular-nums text-ink">{safeDivN} 个相同球</strong>
              </span>
              <input
                type="range"
                min={minDivN}
                max={14}
                step={1}
                value={safeDivN}
                onChange={(e) => setDivN(Number(e.target.value))}
                aria-label="调整相同元素总数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>分给组数 / 人数 m</span>
                <strong className="font-mono tabular-nums text-accent">
                  {divM} 组（需插 {divM - 1} 块板）
                </strong>
              </span>
              <input
                type="range"
                min={2}
                max={5}
                step={1}
                value={divM}
                onChange={(e) => {
                  const nextM = Number(e.target.value);
                  setDivM(nextM);
                  const reqMin = divSub === "atleast" ? nextM * divK : divSub === "standard" ? nextM : 1;
                  if (divN < reqMin) setDivN(reqMin);
                }}
                aria-label="调整分组数 m"
                className="w-full accent-accent"
              />
            </label>

            {divSub === "atleast" ? (
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>每人至少分 k 个</span>
                  <strong className="font-mono tabular-nums text-mark">k = {divK}</strong>
                </span>
                <input
                  type="range"
                  min={2}
                  max={3}
                  step={1}
                  value={divK}
                  onChange={(e) => {
                    const nextK = Number(e.target.value);
                    setDivK(nextK);
                    if (divN < divM * nextK) setDivN(divM * nextK);
                  }}
                  aria-label="调整下限 k"
                  className="w-full accent-accent"
                />
              </label>
            ) : null}
          </div>

          {/* Visual Balls + Dividers */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              {divSub === "standard"
                ? `标准隔板：${safeDivN} 个相同球内部有 ${safeDivN - 1} 个空隙，插入 ${divM - 1} 块隔板分成 ${divM} 堆`
                : divSub === "zero"
                  ? `先借 ${divM} 个虚球（虚线）凑成 ${divEffectiveN} 球，转化为「每人 ≥ 1」标准隔板，分完再各还 1 个！`
                  : `先给 ${divM} 人每人发 ${divK - 1} 个（共预发 ${divM * (divK - 1)} 个），剩余 ${divEffectiveN} 球走标准隔板！`}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {Array.from({ length: divEffectiveN }, (_, idx) => {
                const isBorrowed = divSub === "zero" && idx >= safeDivN;
                const ballNum = idx + 1;
                return (
                  <div key={ballNum} className="flex items-center gap-1">
                    <span
                      className={cn(
                        "inline-flex size-7 items-center justify-center rounded-full font-mono text-2xs font-bold",
                        isBorrowed
                          ? "border-2 border-dashed border-accent bg-accent-soft/40 text-accent"
                          : "bg-ink text-surface",
                      )}
                      title={isBorrowed ? "借来的虚拟球" : "相同元素"}
                    >
                      {isBorrowed ? "+1" : "●"}
                    </span>
                    {ballNum < divEffectiveN ? (
                      dividerPositions.has(ballNum) ? (
                        <span
                          className="mx-0.5 inline-flex h-8 w-2 items-center justify-center rounded-sm bg-accent text-2xs font-bold text-accent-ink"
                          title="隔板"
                        >
                          |
                        </span>
                      ) : (
                        <span className="px-0.5 text-2xs text-subtle/60">·</span>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Formula Card */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">转化为标准隔板式</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                {divSub === "standard"
                  ? `C(${safeDivN} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                  : divSub === "zero"
                    ? `C(${safeDivN} + ${divM} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                    : `n' = ${safeDivN} − ${divM}×${divK - 1} = ${divEffectiveN} ⇒ C(${divEffectiveN - 1}, ${divM - 1})`}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">分配方案总数</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-positive">
                {divAns.toLocaleString()} 种
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: 错位重排 & 环形排列 */}
      {tab === "derange" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-subtle">选择元素个数 n：</span>
            {[1, 2, 3, 4, 5, 6].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setDerN(val)}
                className={cn(
                  "min-h-[36px] min-w-[44px] rounded-control border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors",
                  derN === val
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                n = {val}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Left: 错位重排 */}
            <div className="space-y-2.5 rounded-control border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">① 错位重排 Dₙ（全不归原位）</span>
                <span className="font-mono text-sm font-bold tabular-nums text-accent">
                  D{derN} = {derVal}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-2xs tabular-nums">
                {[1, 2, 3, 4, 5].map((k) => (
                  <div
                    key={k}
                    className={cn(
                      "rounded border px-1.5 py-1.5",
                      derN === k
                        ? "border-accent bg-accent-soft font-bold text-accent"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    <div>D{k}</div>
                    <div className="text-xs font-bold">{DERANGEMENT_TABLE[k]}</div>
                  </div>
                ))}
              </div>

              <p className="font-mono text-2xs text-muted">
                {derN <= 2
                  ? "必背口诀：D₁=0，D₂=1，D₃=2，D₄=9，D₅=44（考场直接秒代！）"
                  : `递推验证：D${derN} = (${derN}−1)×(D${derN - 1} + D${derN - 2}) = ${derN - 1}×(${DERANGEMENT_TABLE[derN - 1]} + ${DERANGEMENT_TABLE[derN - 2]}) = ${derVal}`}
              </p>

              <div className="rounded border border-line bg-surface px-2.5 py-2 text-2xs text-muted">
                <strong className="text-ink">考场高频组合：</strong>
                {derN >= 3
                  ? `${derN} 封信恰有 1 封贴对 = C(${derN}, 1) × D${derN - 1} = ${derN} × ${DERANGEMENT_TABLE[derN - 1]} = ${derN * (DERANGEMENT_TABLE[derN - 1] ?? 0)} 种`
                  : "选 n ≥ 3 可查看「恰有 k 封贴对 = C(n,k)·Dₙ₋ₖ」演练。"}
              </div>
            </div>

            {/* Right: 环形排列 */}
            <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                  <Lock className="size-3.5 text-mark" aria-hidden />
                  ② 环形排列 Qₙ = (n − 1)!
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-mark">
                  ({derN} − 1)! = {ringVal}
                </span>
              </div>

              <svg
                viewBox="0 0 240 124"
                className="mx-auto w-full max-w-[240px]"
                role="img"
                aria-label="环形排列固定1人示意图"
              >
                <circle
                  cx="120"
                  cy="62"
                  r="42"
                  fill="none"
                  stroke="var(--line-strong)"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
                {Array.from({ length: derN }, (_, i) => {
                  const angle = (i / derN) * 2 * Math.PI - Math.PI / 2;
                  const cx = 120 + 42 * Math.cos(angle);
                  const cy = 62 + 42 * Math.sin(angle);
                  const isPinned = i === 0;
                  return (
                    <g key={i}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r="12"
                        fill={isPinned ? "var(--accent)" : "var(--surface)"}
                        stroke={isPinned ? "var(--accent)" : "var(--mark)"}
                        strokeWidth="2"
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isPinned ? "var(--accent-ink)" : "var(--ink)"}
                      >
                        {isPinned ? "定1" : i + 1}
                      </text>
                    </g>
                  );
                })}
                <text x="120" y="60" textAnchor="middle" fontSize="10" fill="var(--subtle)">
                  固定 1 号
                </text>
                <text x="120" y="73" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--mark)">
                  余 {Math.max(0, derN - 1)} 人全排
                </text>
              </svg>

              <p className="font-mono text-2xs tabular-nums text-muted">
                直线全排 {derN}! = {linearVal}，因旋转 {derN} 次同构 ⇒ 环形 = {linearVal} ÷ {derN} ={" "}
                <strong className="text-ink">{ringVal}</strong>
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// ============================================================================
// 统一导出入口
// ============================================================================

export function ShuliangVisualLab({ labKind }: { labKind: ShuliangVisualLabKind }) {
  switch (labKind) {
    case "sl-perm-models":
      return <PermModelsLab />;
    case "sl-indef-solver":
      return <IndefSolverLab />;
    case "sl-venn-builder":
      return <VennBuilderLab />;
    case "sl-prob-simulator":
      return <ProbSimulatorLab />;
  }
}
