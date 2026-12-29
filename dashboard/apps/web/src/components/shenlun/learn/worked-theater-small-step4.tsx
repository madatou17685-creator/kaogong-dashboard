"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Grid3X3,
  MapPin,
  X,
} from "lucide-react";
import { getGongwenFormatSpecimen } from "@kg/tutorial/shenlun-gongwen-specimens";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";
import type {
  SmallGuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { cn } from "@/lib/cn";
import { ReferenceAnswer25Grid } from "./worked-theater-shared";

export function SmallTheaterStep4({
  item,
  data,
  activeTracePointId,
  onLocatePointSource,
  onPrev,
  onGoToPractice,
}: {
  item: WorkedExampleLoadedItem;
  data: SmallGuidedExampleData;
  activeTracePointId: string | null;
  onLocatePointSource: (pointId: string, paragraphId?: string) => void;
  onPrev: () => void;
  onGoToPractice: () => void;
}) {
  const [refIdx, setRefIdx] = useState(0);
  const [refView, setRefView] = useState<"grid" | "text">("text");

  const activeRef = useMemo(
    () => data.references[refIdx % Math.max(1, data.references.length)],
    [data.references, refIdx],
  );
  const gridCap = useMemo(() => {
    const wl = data.wordLimit;
    if (!wl) return null;
    if (typeof wl.max === "number" && wl.max > 0) {
      return /(?:左右|约)/u.test(wl.label ?? "") ? Math.round(wl.max * 1.1) : wl.max;
    }
    const approx = /(?:约\s*(\d+)\s*字|(\d+)\s*字左右)/u.exec(wl.label ?? "");
    return approx ? Math.round(Number(approx[1] ?? approx[2]) * 1.1) : null;
  }, [data.wordLimit]);
  const refCellCounts = useMemo(() => {
    const profile = createDefaultProfile();
    return data.references.map(
      (r) =>
        layoutBlock(
          { blockId: r.referenceId, blockTitle: r.label, text: r.answerText, capacity: 2400 },
          profile,
        ).physicalCellCount,
    );
  }, [data.references]);
  const gongwenTier = item.config.gongwenTierId
    ? getGongwenFormatSpecimen(item.config.gongwenTierId)
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-ink">
              参考成品与原文溯源
            </h3>
            <p className="text-xs text-muted">
              点击下方任意采分点，左侧材料自动定位原始出处。
            </p>
          </div>

          <div className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={refView === "text"}
              onClick={() => setRefView("text")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "text"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              纯文本
            </button>
            <button
              type="button"
              aria-pressed={refView === "grid"}
              onClick={() => setRefView("grid")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "grid"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              25 格纸
            </button>
          </div>
        </div>

        {gongwenTier ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-mark/8 px-3 py-2 text-xs">
            <span className="font-bold text-mark">
              套用版式：{gongwenTier.tierLabel}
            </span>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["标题", gongwenTier.elements.title],
                  ["称谓", gongwenTier.elements.salutation],
                  ["落款", gongwenTier.elements.signature],
                  ["日期", gongwenTier.elements.date],
                ] as const
              ).map(([label, ok]) => (
                <span
                  key={label}
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-2xs",
                    ok
                      ? "border-positive/40 bg-positive/12 font-bold text-positive"
                      : "border-line bg-surface text-subtle line-through",
                  )}
                >
                  {ok ? (
                    <Check className="size-2.5" />
                  ) : (
                    <X className="size-2.5" />
                  )}
                  {label}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {data.references.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">参考版本：</span>
            {data.references.map((r, i) => {
              const cells = refCellCounts[i] ?? 0;
              const isControlled = gridCap !== null && cells <= gridCap;
              return (
                <button
                  key={r.referenceId}
                  type="button"
                  aria-pressed={i === refIdx % data.references.length}
                  onClick={() => setRefIdx(i)}
                  className={cn(
                    "tap-compact inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs",
                    i === refIdx % data.references.length
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  <span>{r.label}</span>
                  {r.referenceGroup === "local-compact-demo" && isControlled ? (
                    <span
                      data-grid-controlled-badge
                      className="rounded border border-positive/40 bg-positive/15 px-1 text-[10px] font-bold text-positive"
                    >
                      已控格
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {activeRef ? (
          refView === "grid" ? (
            <ReferenceAnswer25Grid
              text={activeRef.answerText}
              wordLimitMax={data.wordLimit?.max ?? 400}
            />
          ) : (
            <div className="shenlun-scaled-text whitespace-pre-line rounded-r-control border-l-2 border-mark bg-surface-2/50 px-4 py-3.5 text-ink">
              {activeRef.answerText}
            </div>
          )
        ) : null}

        {data.points.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-bold text-ink">采分点反向溯源</p>
            <div className="divide-y divide-line border-y border-line">
              {data.points.map((pt, idx) => {
                const active = activeTracePointId === pt.pointId;
                const ev = pt.materialEvidence[0];
                return (
                  <button
                    key={pt.pointId}
                    type="button"
                    onClick={() =>
                      onLocatePointSource(pt.pointId, ev?.paragraphId)
                    }
                    className={cn(
                      "flex w-full items-start justify-between gap-2 px-2.5 py-2.5 text-left text-xs transition-colors",
                      active
                        ? "bg-riso-butter/35 text-ink"
                        : "hover:bg-surface-2/60",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="shenlun-scaled-xs font-medium text-ink">
                        <span className="num mr-1.5 font-mono text-2xs font-bold text-mark">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {pt.label}
                      </p>
                      {ev ? (
                        <p className="line-clamp-1 text-2xs text-muted">
                          出处：「{ev.quote}」
                        </p>
                      ) : null}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-xs font-semibold text-accent">
                      <MapPin className="size-3" aria-hidden />
                      定位
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={onPrev}
          className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          上一步
        </button>
        <button
          type="button"
          onClick={onGoToPractice}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <Grid3X3 className="size-3.5" aria-hidden />
          进入 2 · 新真题例题带练
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
