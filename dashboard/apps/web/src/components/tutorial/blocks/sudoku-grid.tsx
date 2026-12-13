"use client";

import { useMemo, useState } from "react";
import { Eraser, Grid3X3 } from "lucide-react";
import type { SudokuSpecIR } from "@kg/tutorial/ir-types";
import { cn } from "@/lib/cn";

const TARGET_MARKERS = new Set(["①", "②", "③", "④", "⑤", "？", "?"]);

/** 异形粗线宫柔和区分底色（全部使用语义 token，避免硬编码色值） */
const REGION_TINT_CLASSES = [
  "bg-surface",
  "bg-accent-soft/28",
  "bg-positive-soft/32",
  "bg-mark-soft/32",
  "bg-warning-soft/35",
  "bg-surface-2/75",
] as const;

function isTargetMarker(val: string): boolean {
  return TARGET_MARKERS.has(val.trim());
}

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

/**
 * 交互式数独 / 拉丁方阵组件：
 * - 支持 4×4 / 5×5 / 6×6 标准拉丁方阵、对角线数独（diagonals）与异形粗线宫（regions）；
 * - 粗线宫界基于相邻格 regions[r][c] 差异自动渲染 2.5px var(--ink) 边线；
 * - 未交卷时支持点击空格/目标格填入候选词打草稿，并实时提示同行/同列/同宫/同对角线冲突。
 */
export function SudokuGrid({
  spec,
  interactive = true,
  submitted = false,
}: {
  spec: SudokuSpecIR;
  interactive?: boolean;
  submitted?: boolean;
}) {
  const { size, symbols, cells, rowHeaders, colHeaders, diagonals, regions, variantLabel } =
    spec;

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);

  const canInteract = interactive && !submitted;

  const effectiveGrid = useMemo(() => {
    return cells.map((row, r) =>
      row.map((raw, c) => {
        const trimmed = raw.trim();
        if (trimmed !== "" && !isTargetMarker(trimmed)) {
          return trimmed;
        }
        return drafts[cellKey(r, c)] ?? "";
      }),
    );
  }, [cells, drafts]);

  const conflictSet = useMemo(() => {
    const conflicts = new Set<string>();
    const markDuplicates = (coords: Array<[number, number]>) => {
      const seen = new Map<string, Array<[number, number]>>();
      for (const [r, c] of coords) {
        const val = effectiveGrid[r]?.[c] ?? "";
        if (!val) continue;
        const list = seen.get(val);
        if (list) list.push([r, c]);
        else seen.set(val, [[r, c]]);
      }
      for (const group of seen.values()) {
        if (group.length > 1) {
          for (const [r, c] of group) {
            conflicts.add(cellKey(r, c));
          }
        }
      }
    };

    for (let i = 0; i < size; i += 1) {
      markDuplicates(Array.from({ length: size }, (_, c) => [i, c]));
      markDuplicates(Array.from({ length: size }, (_, r) => [r, i]));
    }

    if (diagonals) {
      markDuplicates(Array.from({ length: size }, (_, i) => [i, i]));
      markDuplicates(Array.from({ length: size }, (_, i) => [i, size - 1 - i]));
    }

    if (regions) {
      const byRegion = new Map<number, Array<[number, number]>>();
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          const rid = regions[r]?.[c];
          if (rid === undefined) continue;
          const list = byRegion.get(rid);
          if (list) list.push([r, c]);
          else byRegion.set(rid, [[r, c]]);
        }
      }
      for (const coords of byRegion.values()) {
        markDuplicates(coords);
      }
    }

    return conflicts;
  }, [diagonals, effectiveGrid, regions, size]);

  const draftCount = Object.values(drafts).filter((v) => v.length > 0).length;

  const setCellDraft = (r: number, c: number, value: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      const k = cellKey(r, c);
      if (!value) delete next[k];
      else next[k] = value;
      return next;
    });
  };

  const hasRowHeaders = Boolean(rowHeaders && rowHeaders.length === size);
  const hasColHeaders = Boolean(colHeaders && colHeaders.length === size);
  const gridColsStyle = hasRowHeaders
    ? `minmax(3.25rem, auto) repeat(${size}, minmax(3.25rem, 1fr))`
    : `repeat(${size}, minmax(3.25rem, 1fr))`;

  return (
    <div
      data-testid="sudoku-grid"
      data-sudoku-size={size}
      data-has-regions={regions ? "true" : "false"}
      data-has-diagonals={diagonals ? "true" : "false"}
      className="space-y-2.5 rounded-card border border-line bg-surface-2/40 p-3"
    >
      {/* 顶部图例与清空草稿按钮 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface px-2 py-0.5 font-medium text-ink">
            <Grid3X3 className="size-3 text-accent" strokeWidth={1.5} aria-hidden />
            {variantLabel ?? `${size}×${size} 方阵`}
          </span>
          {regions ? (
            <span className="rounded-[4px] border border-line bg-surface px-2 py-0.5 text-[11px] text-muted">
              粗线宫内不重复
            </span>
          ) : null}
          {diagonals ? (
            <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] text-accent">
              主/副对角线不重复
            </span>
          ) : null}
        </div>

        {canInteract && draftCount > 0 ? (
          <button
            type="button"
            onClick={() => {
              setDrafts({});
              setSelected(null);
            }}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-[11px] text-muted transition-colors hover:text-ink"
          >
            <Eraser className="size-3" strokeWidth={1.5} aria-hidden />
            清空填格（{draftCount}）
          </button>
        ) : null}
      </div>

      {/* 方阵主体 */}
      <div className="overflow-x-auto pb-1">
        <div
          className="mx-auto inline-grid min-w-[260px] max-w-full"
          style={{ gridTemplateColumns: gridColsStyle }}
        >
          {hasColHeaders ? (
            <>
              {hasRowHeaders ? (
                <div className="flex items-center justify-center px-2 py-1.5 text-[11px] font-medium text-subtle" />
              ) : null}
              {colHeaders!.map((header, c) => (
                <div
                  key={`col-${c}`}
                  className="flex items-center justify-center px-1.5 py-1.5 text-center text-xs font-medium text-muted"
                >
                  {header}
                </div>
              ))}
            </>
          ) : null}

          {cells.map((row, r) => (
            <div key={`row-wrap-${r}`} className="contents">
              {hasRowHeaders ? (
                <div className="flex items-center justify-center pr-2 text-xs font-medium text-muted">
                  {rowHeaders![r]}
                </div>
              ) : null}

              {row.map((raw, c) => {
                const trimmed = raw.trim();
                const isTarget = isTargetMarker(trimmed);
                const isGiven = trimmed !== "" && !isTarget;
                const draftVal = drafts[cellKey(r, c)] ?? "";
                const isSelected =
                  canInteract && selected?.r === r && selected?.c === c;
                const isDiag = Boolean(
                  diagonals && (r === c || r + c === size - 1),
                );
                const hasConflict =
                  !isGiven && draftVal !== "" && conflictSet.has(cellKey(r, c));

                const reg = regions?.[r]?.[c];
                const boldTop =
                  r === 0 || (regions !== undefined && regions[r - 1]?.[c] !== reg);
                const boldBottom =
                  r === size - 1 ||
                  (regions !== undefined && regions[r + 1]?.[c] !== reg);
                const boldLeft =
                  c === 0 || (regions !== undefined && regions[r]?.[c - 1] !== reg);
                const boldRight =
                  c === size - 1 ||
                  (regions !== undefined && regions[r]?.[c + 1] !== reg);

                const borderStyle: React.CSSProperties = {
                  borderTop: boldTop
                    ? "2.5px solid var(--ink)"
                    : "1px solid var(--line)",
                  borderBottom:
                    r === size - 1 ? "2.5px solid var(--ink)" : "0px",
                  borderLeft: boldLeft
                    ? "2.5px solid var(--ink)"
                    : "1px solid var(--line)",
                  borderRight:
                    c === size - 1 ? "2.5px solid var(--ink)" : "0px",
                };
                const regionTintClass =
                  reg !== undefined
                    ? REGION_TINT_CLASSES[Math.abs(reg) % REGION_TINT_CLASSES.length]
                    : null;

                const cellLabel = isGiven
                  ? `第 ${r + 1} 行第 ${c + 1} 列（已知：${trimmed}）`
                  : isTarget
                    ? `第 ${r + 1} 行第 ${c + 1} 列（目标格 ${trimmed}${draftVal ? `，草稿：${draftVal}` : ""}）`
                    : `第 ${r + 1} 行第 ${c + 1} 列${draftVal ? `（草稿：${draftVal}）` : "（空格）"}`;

                return (
                  <button
                    key={cellKey(r, c)}
                    type="button"
                    disabled={!canInteract || isGiven}
                    onClick={() => {
                      if (!canInteract || isGiven) return;
                      setSelected((prev) =>
                        prev && prev.r === r && prev.c === c ? null : { r, c },
                      );
                    }}
                    aria-label={cellLabel}
                    aria-pressed={isSelected}
                    data-cell={`${r}-${c}`}
                    data-region={reg !== undefined ? String(reg) : undefined}
                    data-region-border-right={boldRight ? "1" : "0"}
                    data-region-border-bottom={boldBottom ? "1" : "0"}
                    style={borderStyle}
                    className={cn(
                      "relative flex min-h-[3.1rem] flex-col items-center justify-center px-1.5 py-1 text-center text-xs transition-colors focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                      regionTintClass
                        ? cn(
                            regionTintClass,
                            isGiven
                              ? "cursor-default font-semibold text-ink"
                              : canInteract
                                ? "cursor-pointer hover:bg-surface-2/60"
                                : "cursor-default",
                          )
                        : isGiven
                          ? "cursor-default bg-surface-2/85 font-semibold text-ink"
                          : canInteract
                            ? "cursor-pointer bg-surface hover:bg-surface-2/60"
                            : "cursor-default bg-surface",
                      isDiag && !isGiven && !hasConflict && "bg-accent-soft/35",
                      isDiag && isGiven && "bg-accent-soft/55",
                      isTarget && !draftVal && !regionTintClass && "bg-accent-soft/45",
                      hasConflict && "bg-negative-soft/70 text-negative",
                      isSelected && "ring-2 ring-inset ring-accent",
                    )}
                  >
                    {isTarget ? (
                      <span
                        className={cn(
                          "font-mono num leading-none",
                          draftVal
                            ? "absolute top-0.5 left-1 text-[10px] font-semibold text-accent"
                            : "rounded-[4px] bg-accent-soft px-1.5 py-0.5 text-sm font-semibold text-accent",
                        )}
                      >
                        {trimmed}
                      </span>
                    ) : null}

                    {isGiven ? (
                      <span className="leading-tight text-ink">{trimmed}</span>
                    ) : draftVal ? (
                      <span
                        className={cn(
                          "font-medium leading-tight",
                          hasConflict ? "text-negative" : "text-accent",
                        )}
                      >
                        {draftVal}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 交互选词条（点击空格/目标格后出现） */}
      {canInteract && selected ? (
        <div
          data-testid="sudoku-symbol-picker"
          className="flex flex-wrap items-center gap-1.5 rounded-control border border-line bg-surface p-2 text-xs"
        >
          <span className="font-mono text-[11px] num text-subtle">
            填入 ({selected.r + 1},{selected.c + 1})：
          </span>
          {symbols.map((sym) => {
            const active = drafts[cellKey(selected.r, selected.c)] === sym;
            return (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setCellDraft(selected.r, selected.c, active ? "" : sym);
                }}
                className={cn(
                  "rounded-[4px] border px-2 py-0.5 text-xs transition-colors",
                  active
                    ? "border-accent bg-accent font-medium text-accent-ink"
                    : "border-line bg-surface-2/60 text-ink hover:border-accent/50",
                )}
              >
                {sym}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCellDraft(selected.r, selected.c, "")}
            className="ml-auto rounded-[4px] border border-line px-2 py-0.5 text-[11px] text-muted hover:text-ink"
          >
            清除该格
          </button>
        </div>
      ) : canInteract ? (
        <p className="text-[11px] text-subtle">
          提示：点击任意空格或目标格（①~⑤）可直接填入候选词打草稿；冲突格会自动标红提醒。
        </p>
      ) : null}
    </div>
  );
}
