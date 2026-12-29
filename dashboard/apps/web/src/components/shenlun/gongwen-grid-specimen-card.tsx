"use client";

import { useMemo, useState } from "react";
import { Check, Grid3X3, Info, Printer, ShieldAlert, X } from "lucide-react";
import {
  GONGWEN_FORMAT_SPECIMENS,
  getGongwenFormatSpecimen,
  type GongwenFormatTierId,
  type GongwenGridRegionAnnotation,
} from "@kg/tutorial/shenlun-gongwen-specimens";
import {
  createDefaultProfile,
  layoutBlock,
  withProfile,
  type ParagraphMeta,
} from "@kg/tutorial/shenlun-layout";
import { printShenlunGridSheet } from "@/lib/shenlun-print";
import { cn } from "@/lib/cn";

const GRID_COLUMNS = 25;
const SPECIMEN_PROFILE = withProfile(createDefaultProfile(), {
  columns: GRID_COLUMNS,
});

const ANNOTATION_TONE_CLS: Record<
  GongwenGridRegionAnnotation["tone"],
  { badge: string; cellTint: string }
> = {
  mark: {
    badge: "border-mark/40 bg-mark/12 text-mark",
    cellTint: "bg-mark/8 border-mark/30 font-semibold text-ink",
  },
  accent: {
    badge: "border-accent/40 bg-accent/12 text-accent",
    cellTint: "bg-accent/8 border-accent/30 font-medium text-ink",
  },
  positive: {
    badge: "border-positive/40 bg-positive/12 text-positive",
    cellTint: "bg-surface border-line text-ink",
  },
  negative: {
    badge: "border-negative/40 bg-negative/12 text-negative",
    cellTint: "bg-negative/8 border-negative/30 font-medium text-ink",
  },
};

function GongwenGridSheet({
  text,
  capacity,
  paragraphMetas,
  annotations = [],
  compact = false,
}: {
  text: string;
  capacity: number;
  paragraphMetas?: readonly Partial<ParagraphMeta>[];
  annotations?: readonly GongwenGridRegionAnnotation[];
  compact?: boolean;
}) {
  const layout = useMemo(
    () =>
      layoutBlock(
        {
          blockId: "gongwen-specimen",
          blockTitle: "公文标准占格示范",
          text,
          capacity,
          paragraphs: paragraphMetas ? [...paragraphMetas] : undefined,
        },
        SPECIMEN_PROFILE,
      ),
    [capacity, paragraphMetas, text],
  );

  const annotationByParagraph = useMemo(() => {
    const map = new Map<number, GongwenGridRegionAnnotation>();
    for (const ann of annotations) {
      map.set(ann.paragraphIndex, ann);
    }
    return map;
  }, [annotations]);

  const startRowAnnotation = useMemo(() => {
    const map = new Map<number, GongwenGridRegionAnnotation>();
    for (const para of layout.paragraphs) {
      const ann = annotationByParagraph.get(para.index);
      if (ann) {
        map.set(para.startRow, ann);
      }
    }
    return map;
  }, [annotationByParagraph, layout.paragraphs]);

  const visibleRows = useMemo(() => {
    const lastNonEmpty = layout.rows.reduce(
      (last, row, idx) => (row.cells.some((c) => !c.empty) ? idx : last),
      -1,
    );
    const count = Math.max(
      4,
      Math.min(layout.rows.length, lastNonEmpty + 2),
    );
    return layout.rows.slice(0, count);
  }, [layout.rows]);

  return (
    <div className="space-y-1.5">
      <div className="overflow-x-auto rounded-card border-2 border-line-strong bg-surface-2 p-2 shadow-card-sm">
        <div
          className={cn(
            "space-y-1",
            compact ? "min-w-[460px]" : "min-w-[520px]",
          )}
        >
          {visibleRows.map((row) => {
            const ann = startRowAnnotation.get(row.index);
            const rowParaAnn = annotationByParagraph.get(row.paragraph);
            const isClosingOrTitle =
              row.kind === "title" ||
              row.align === "right" ||
              (rowParaAnn !== undefined && rowParaAnn.tone !== "positive");
            const endCell = (row.index + 1) * GRID_COLUMNS;
            const isRuler = endCell % 100 === 0;

            return (
              <div key={row.index} className="space-y-0.5">
                {ann ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-control border px-1.5 py-0.5 font-bold",
                        ANNOTATION_TONE_CLS[ann.tone].badge,
                      )}
                    >
                      {ann.label}
                    </span>
                    <span className="text-muted">{ann.rule}</span>
                  </div>
                ) : null}

                <div
                  className="grid gap-px"
                  style={{
                    gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
                  }}
                >
                  {row.cells.map((cell) => {
                    const tint =
                      !cell.empty && isClosingOrTitle && rowParaAnn
                        ? ANNOTATION_TONE_CLS[rowParaAnn.tone].cellTint
                        : null;
                    return (
                      <span
                        key={`${row.index}-${cell.column}`}
                        className={cn(
                          "flex aspect-square items-center justify-center border text-2xs leading-none",
                          cell.empty
                            ? "border-line/80 bg-surface/40 text-transparent"
                            : tint ?? "border-line bg-surface text-ink",
                        )}
                      >
                        {cell.empty ? "·" : cell.display}
                      </span>
                    );
                  })}
                </div>

                {isRuler ? (
                  <div className="flex justify-end pr-0.5 font-mono text-2xs num text-subtle">
                    {endCell} 格
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
        <span>
          标准 25 格/行 · 居中标题 / 顶格称谓 / 首行空 2 格 / 右对齐落款真实占格还原
        </span>
        <span className="num font-mono font-semibold text-ink">
          净字 {layout.logicalCharCount} · 纸面占 {layout.physicalCellCount} 格
        </span>
      </div>
    </div>
  );
}

export function GongwenGridSpecimenCard({
  defaultTierId = "full-4",
  compact = false,
  lockTier = false,
  heading = "公文与应用文 · 5 档 25 格标准格式图鉴",
}: {
  defaultTierId?: GongwenFormatTierId;
  compact?: boolean;
  lockTier?: boolean;
  heading?: string;
}) {
  const [tierId, setTierId] = useState<GongwenFormatTierId>(defaultTierId);
  const [viewMode, setViewMode] = useState<"skeleton" | "sample">("skeleton");
  const [genreIdx, setGenreIdx] = useState(0);

  const [prevDefault, setPrevDefault] = useState(defaultTierId);
  if (prevDefault !== defaultTierId) {
    setPrevDefault(defaultTierId);
    setTierId(defaultTierId);
    setGenreIdx(0);
  }

  const tier = getGongwenFormatSpecimen(tierId);
  const activeGenre =
    tier.genres[genreIdx % Math.max(1, tier.genres.length)] ?? tier.genres[0];

  const handleSelectTier = (nextId: GongwenFormatTierId) => {
    setTierId(nextId);
    setGenreIdx(0);
  };

  return (
    <section
      data-gongwen-grid-atlas
      className={cn(
        "riso-sheet space-y-3.5",
        compact ? "p-3" : "p-4 sm:p-5",
      )}
    >
      {/* 标题与模式切换 */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong/40 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
              <Grid3X3 className="size-3" aria-hidden />
              记 5 套版式通吃全部文种
            </span>
            <span className="text-subtle">25 列真实考场方格纸</span>
          </div>
          {!compact ? (
            <h3 className="font-display text-base font-bold text-ink">
              {heading}
            </h3>
          ) : null}
        </div>

        {/* 骨架 ↔ 真题示范 切换 + 打印空白 25 格模板 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-gongwen-print-btn
            onClick={() =>
              printShenlunGridSheet({
                title: `${tier.ordinal} · ${tier.shortLabel}（公文 25 格空白练习纸）`,
                subtitle: tier.tierLabel,
                wordLimitMax: Math.max(tier.skeletonCapacity, 350),
                wordLimitLabel: `${Math.max(tier.skeletonCapacity, 350)} 格参考`,
                blankSheet: true,
              })
            }
            className="riso-tool tap-compact inline-flex h-8 items-center gap-1 px-2.5 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden />
            打印本档空白 25 格模板
          </button>
          <div
            role="tablist"
            aria-label="公文格纸视图切换"
            className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "skeleton"}
              onClick={() => setViewMode("skeleton")}
              className={cn(
                "tap-compact rounded-full px-2.5 py-1 transition-colors",
                viewMode === "skeleton"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              空白红笔占格骨架
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "sample"}
              onClick={() => setViewMode("sample")}
              className={cn(
                "tap-compact rounded-full px-2.5 py-1 transition-colors",
                viewMode === "sample"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              真题满格示范
            </button>
          </div>
        </div>
      </div>

      {/* 5 档格式切换条 */}
      {!lockTier ? (
        <div
          role="tablist"
          aria-label="选择公文格式档位"
          className="flex flex-wrap gap-1.5"
        >
          {GONGWEN_FORMAT_SPECIMENS.map((item) => {
            const active = item.id === tier.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTier(item.id)}
                className={cn(
                  "riso-pill tap-compact px-2.5 py-1 text-xs transition-colors",
                  active
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "bg-surface font-medium text-ink hover:bg-surface-2",
                )}
              >
                {item.ordinal} · {item.shortLabel}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 当前档位要素状态条 + 触发条件 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/65 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-ink">{tier.tierLabel}</p>
          <div className="flex flex-wrap gap-1 text-2xs">
            {(
              [
                ["标题", tier.elements.title],
                ["称谓", tier.elements.salutation],
                ["落款", tier.elements.signature],
                ["日期", tier.elements.date],
              ] as const
            ).map(([label, present]) => (
              <span
                key={label}
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5",
                  present
                    ? "border-positive/40 bg-positive/12 font-bold text-positive"
                    : "border-line bg-surface text-subtle line-through",
                )}
              >
                {present ? (
                  <Check className="size-3 shrink-0" aria-hidden />
                ) : (
                  <X className="size-3 shrink-0" aria-hidden />
                )}
                {label}
              </span>
            ))}
          </div>
        </div>
        <p className="text-xs leading-5 text-muted">
          <strong className="text-mark">适用文种与触发条件：</strong>
          {tier.triggerRule}
        </p>
      </div>

      {/* 真题示范模式下：同档子文种切换 */}
      {viewMode === "sample" && tier.genres.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs font-semibold text-subtle">
              同档高频真题文种：
            </span>
            {tier.genres.map((g, idx) => {
              const active = idx === genreIdx % tier.genres.length;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setGenreIdx(idx)}
                  className={cn(
                    "tap-compact rounded-full border px-2.5 py-0.5 text-2xs transition-colors",
                    active
                      ? "border-line-strong bg-riso-mint font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {g.name}
                </button>
              );
            })}
          </div>

          {activeGenre ? (
            <div className="grid gap-2 text-2xs sm:grid-cols-2">
              <div className="rounded-control border border-line bg-surface p-2.5 leading-5 text-ink">
                <p className="flex items-center gap-1 font-bold text-mark">
                  <Info className="size-3 shrink-0" aria-hidden />
                  {activeGenre.sampleTitle}（{activeGenre.frequency}）
                </p>
                <p className="mt-1 text-muted">{activeGenre.toneAndNuance}</p>
              </div>
              <div className="rounded-control border border-negative/30 bg-negative/6 p-2.5 leading-5 text-ink">
                <p className="flex items-center gap-1 font-bold text-negative">
                  <ShieldAlert className="size-3 shrink-0" aria-hidden />
                  本类格式与语体雷区
                </p>
                <p className="mt-1 text-muted">{activeGenre.pitfall}</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 25 列真实考场方格纸展示 */}
      {viewMode === "skeleton" || !activeGenre ? (
        <GongwenGridSheet
          text={tier.skeletonText}
          capacity={tier.skeletonCapacity}
          paragraphMetas={tier.skeletonParagraphMetas}
          annotations={tier.skeletonAnnotations}
          compact={compact}
        />
      ) : (
        <GongwenGridSheet
          text={activeGenre.sampleText}
          capacity={Math.max(activeGenre.sampleWordLimit, 250)}
          paragraphMetas={activeGenre.sampleParagraphMetas}
          annotations={activeGenre.sampleAnnotations}
          compact={compact}
        />
      )}

      {/* 本档占格硬规范（紧凑清单） */}
      <ul className="grid gap-1.5 rounded-control border border-line bg-surface p-3 text-2xs leading-5 text-muted sm:grid-cols-2">
        {tier.gridRules.map((rule, idx) => (
          <li key={idx} className="flex gap-1.5">
            <span className="font-mono font-bold text-mark">{idx + 1}.</span>
            <span>{rule}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
