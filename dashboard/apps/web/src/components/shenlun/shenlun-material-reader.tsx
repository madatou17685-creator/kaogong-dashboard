"use client";

import { useMemo, useRef } from "react";
import type { ShenlunMaterial } from "@kg/tutorial";
import { cn } from "@/lib/cn";
import { scrollIntoViewSafe } from "@/lib/motion";
import {
  buildShenlunAnnotationParagraphMeta,
  type ShenlunAnnotationParagraphMeta,
} from "@/lib/shenlun-annotation";
import { ShenlunAnnotatedText } from "@/components/shenlun/shenlun-annotation-context";
import { ShenlunAnnotationHeader } from "@/components/shenlun/shenlun-annotation-header";
import { ShenlunAnnotationSurface } from "@/components/shenlun/shenlun-annotation-surface";
import type { ShenlunAnnotationPresentation } from "@/components/shenlun/shenlun-annotation-context";
import type { ShenlunAnnotationController } from "@/components/shenlun/use-shenlun-annotations";
import {
  useShenlunMaterialView,
  type ShenlunMaterialViewMode,
} from "@/components/shenlun/use-shenlun-material-view";

/**
 * 给定资料共享阅读器（M63）
 *
 * - 默认渲染本题完整材料，不再把材料切成「本步 1–2 段」的证据碎片；
 * - 本步焦点段落用 accent 左线 + 浅底标出，证据段落用 mark 左线标出；
 * - 同一段落只渲染一次；材料标题吸顶，材料导航在栏内跳转；
 * - 字号走 text-sm / leading-7，受阅读器 --reader-scale 控制；
 * - 批注层与作答页、带做页共用，不复制第二套选区逻辑。
 */
export function ShenlunMaterialReader({
  materials,
  questionMaterialIds,
  focusParagraphIds = [],
  evidenceParagraphIds = [],
  showAll = false,
  showEvidenceLegend = false,
  defaultMode = "full",
  defaultShowParagraphNumbers = false,
  annotationController,
  annotationPresentation = "auto",
  emptyHint,
  className,
}: {
  materials: readonly ShenlunMaterial[];
  /** 本题引用的材料；不传则展示全部材料。 */
  questionMaterialIds?: readonly string[];
  /** 本步需要精读的段落；只影响高亮，不裁剪正文。 */
  focusParagraphIds?: readonly string[];
  /** 复盘期参考要点对应段落。 */
  evidenceParagraphIds?: readonly string[];
  /** 作文题默认展开全卷材料。 */
  showAll?: boolean;
  /** 复盘期显示证据图例。 */
  showEvidenceLegend?: boolean;
  defaultMode?: ShenlunMaterialViewMode;
  defaultShowParagraphNumbers?: boolean;
  annotationController: ShenlunAnnotationController;
  annotationPresentation?: ShenlunAnnotationPresentation;
  /** 无材料时的说明；不传则用默认文案。 */
  emptyHint?: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const view = useShenlunMaterialView({
    mode: defaultMode,
    showParagraphNumbers: defaultShowParagraphNumbers,
  });
  const paragraphMeta = useMemo(
    () => buildShenlunAnnotationParagraphMeta(materials),
    [materials],
  );
  const focusSet = useMemo(
    () => new Set(focusParagraphIds),
    [focusParagraphIds],
  );
  const evidenceSet = useMemo(
    () => new Set(evidenceParagraphIds),
    [evidenceParagraphIds],
  );

  const questionMaterials = useMemo(() => {
    if (!questionMaterialIds || questionMaterialIds.length === 0) {
      return [...materials].sort((a, b) => a.ordinal - b.ordinal);
    }
    const byId = new Map(
      materials.map((material) => [material.materialId, material]),
    );
    return questionMaterialIds.flatMap((materialId) => {
      const material = byId.get(materialId);
      return material ? [material] : [];
    });
  }, [materials, questionMaterialIds]);

  const questionMaterialIdSet = useMemo(
    () => new Set(questionMaterials.map((material) => material.materialId)),
    [questionMaterials],
  );
  const otherMaterials = useMemo(
    () =>
      materials
        .filter((material) => !questionMaterialIdSet.has(material.materialId))
        .sort((a, b) => a.ordinal - b.ordinal),
    [materials, questionMaterialIdSet],
  );

  const visibleParagraphIds = useMemo(() => {
    const ids = new Set<string>();
    for (const material of showAll
      ? [...questionMaterials, ...otherMaterials]
      : questionMaterials) {
      for (const paragraph of material.paragraphs) {
        ids.add(paragraph.paragraphId);
      }
    }
    return ids;
  }, [questionMaterials, otherMaterials, showAll]);

  const focusCount = useMemo(
    () => [...focusSet].filter((id) => visibleParagraphIds.has(id)).length,
    [focusSet, visibleParagraphIds],
  );
  const hasFocus = focusCount > 0;
  const effectiveMode =
    hasFocus && view.mode === "focus" ? ("focus" as const) : ("full" as const);

  const hasOutsideFocusOrEvidence = useMemo(
    () =>
      [...focusSet, ...evidenceSet].some(
        (paragraphId) => !visibleParagraphIds.has(paragraphId),
      ),
    [focusSet, evidenceSet, visibleParagraphIds],
  );

  const scrollToMaterial = (materialId: string): void => {
    const target = rootRef.current?.querySelector<HTMLElement>(
      `[data-reader-material-id="${materialId}"]`,
    );
    scrollIntoViewSafe(target, { block: "start" });
  };

  const showEmpty =
    questionMaterials.length === 0 && otherMaterials.length === 0;

  return (
    <div ref={rootRef} data-shenlun-material-panel className={cn("min-w-0", className)}>
      {showEmpty ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-2 text-sm leading-6 text-subtle">
          {emptyHint ?? "本题没有可展示的给定资料。"}
        </p>
      ) : (
        <ShenlunAnnotationSurface
          controller={annotationController}
          paragraphMeta={paragraphMeta}
          presentation={annotationPresentation}
          className="space-y-3"
        >
          <ReaderToolbar
            hasFocus={hasFocus}
            focusCount={focusCount}
            mode={effectiveMode}
            showParagraphNumbers={view.showParagraphNumbers}
            onToggleMode={() =>
              view.setMode(effectiveMode === "focus" ? "full" : "focus")
            }
            onToggleParagraphNumbers={view.toggleParagraphNumbers}
          />
          <ShenlunAnnotationHeader paragraphMeta={paragraphMeta} />
          <MaterialNav
            materials={questionMaterials}
            onJump={scrollToMaterial}
          />
          <div
            className="space-y-4"
            data-reader-materials
            data-guided-materials
            data-guided-all-materials
          >
            {questionMaterials.map((material) => (
              <MaterialSection
                key={material.materialId}
                material={material}
                paragraphMeta={paragraphMeta}
                focusSet={focusSet}
                evidenceSet={evidenceSet}
                mode={effectiveMode}
                showParagraphNumbers={view.showParagraphNumbers}
              />
            ))}
            {showEvidenceLegend && evidenceSet.size > 0 ? (
              <p
                data-reader-evidence-legend
                data-shenlun-evidence-legend
                className="rounded-md border border-mark/30 bg-mark-soft px-2 py-1.5 text-2xs leading-4 text-muted"
              >
                黄铜左线 = 参考要点对应材料（复盘用）
              </p>
            ) : null}
            {otherMaterials.length > 0 ? (
              showAll ? (
                <div className="space-y-4 border-t border-line pt-4">
                  <p className="text-xs text-subtle">
                    本卷其他材料（{otherMaterials.length} 份）· 作文题按全卷材料展示
                  </p>
                  {otherMaterials.map((material) => (
                    <MaterialSection
                      key={material.materialId}
                      material={material}
                      paragraphMeta={paragraphMeta}
                      focusSet={focusSet}
                      evidenceSet={evidenceSet}
                      mode={effectiveMode}
                      showParagraphNumbers={view.showParagraphNumbers}
                    />
                  ))}
                </div>
              ) : (
                <details
                  open={hasOutsideFocusOrEvidence}
                  className="rounded-lg border border-line bg-surface-2"
                >
                  <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted hover:text-ink">
                    本卷其他材料（{otherMaterials.length} 份）
                    {hasOutsideFocusOrEvidence ? " · 本题有证据落在其中" : ""}
                  </summary>
                  <div className="space-y-4 border-t border-line p-3">
                    {otherMaterials.map((material) => (
                      <MaterialSection
                        key={material.materialId}
                        material={material}
                        paragraphMeta={paragraphMeta}
                        focusSet={focusSet}
                        evidenceSet={evidenceSet}
                        mode={effectiveMode}
                        showParagraphNumbers={view.showParagraphNumbers}
                      />
                    ))}
                  </div>
                </details>
              )
            ) : null}
          </div>
        </ShenlunAnnotationSurface>
      )}
    </div>
  );
}

function ReaderToolbar({
  hasFocus,
  focusCount,
  mode,
  showParagraphNumbers,
  onToggleMode,
  onToggleParagraphNumbers,
}: {
  hasFocus: boolean;
  focusCount: number;
  mode: ShenlunMaterialViewMode;
  showParagraphNumbers: boolean;
  onToggleMode: () => void;
  onToggleParagraphNumbers: () => void;
}) {
  return (
    <div
      data-reader-toolbar
      className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5"
    >
      <p className="text-2xs leading-4 text-subtle">
        {hasFocus ? (
          <>
            本步重点 <span className="num text-ink">{focusCount}</span> 段 ·
            左侧蓝线标出
          </>
        ) : (
          "本题给定资料 · 默认全文"
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        {hasFocus ? (
          <button
            type="button"
            data-reader-mode-toggle
            aria-pressed={mode === "focus"}
            onClick={onToggleMode}
            className="inline-flex min-h-7 items-center rounded-md border border-line bg-surface px-2 text-2xs text-muted hover:text-ink data-[active=true]:border-accent/40 data-[active=true]:text-accent"
            data-active={mode === "focus" ? "true" : undefined}
          >
            {mode === "focus" ? "看全文" : "只看本步"}
          </button>
        ) : null}
        <button
          type="button"
          data-reader-number-toggle
          aria-pressed={showParagraphNumbers}
          onClick={onToggleParagraphNumbers}
          className="inline-flex min-h-7 items-center rounded-md border border-line bg-surface px-2 text-2xs text-muted hover:text-ink data-[active=true]:border-accent/40 data-[active=true]:text-accent"
          data-active={showParagraphNumbers ? "true" : undefined}
        >
          段落编号
        </button>
      </div>
    </div>
  );
}

function MaterialNav({
  materials,
  onJump,
}: {
  materials: readonly ShenlunMaterial[];
  onJump: (materialId: string) => void;
}) {
  if (materials.length <= 1) return null;
  return (
    <nav
      aria-label="给定资料导航"
      data-reader-material-nav
      className="flex flex-wrap items-center gap-1"
    >
      {materials.map((material) => (
        <button
          key={material.materialId}
          type="button"
          onClick={() => onJump(material.materialId)}
          className="inline-flex min-h-7 items-center rounded-md border border-line px-2 text-2xs text-muted hover:border-accent/40 hover:text-ink"
        >
          资料 {material.ordinal}
        </button>
      ))}
    </nav>
  );
}

function MaterialSection({
  material,
  paragraphMeta,
  focusSet,
  evidenceSet,
  mode,
  showParagraphNumbers,
}: {
  material: ShenlunMaterial;
  paragraphMeta: ReadonlyMap<string, ShenlunAnnotationParagraphMeta>;
  focusSet: ReadonlySet<string>;
  evidenceSet: ReadonlySet<string>;
  mode: ShenlunMaterialViewMode;
  showParagraphNumbers: boolean;
}) {
  return (
    <section
      id={`shenlun-material-${material.materialId}`}
      data-reader-material-id={material.materialId}
      data-shenlun-material={material.materialId}
      className="scroll-mt-24"
    >
      <h3 className="sticky top-0 z-10 -mx-1 mb-2 flex flex-wrap items-baseline gap-x-2 border-b border-line bg-surface/95 px-1 py-1.5 text-sm font-semibold text-ink backdrop-blur">
        给定资料 {material.ordinal}
        {material.title ? (
          <span className="text-xs font-normal text-subtle">
            · {material.title}
          </span>
        ) : null}
        <span className="ml-auto text-2xs font-normal text-subtle num">
          {material.paragraphs.length} 段
        </span>
      </h3>
      <div className="space-y-2.5">
        {material.paragraphs.map((paragraph) => {
          const isFocus = focusSet.has(paragraph.paragraphId);
          const isEvidence = evidenceSet.has(paragraph.paragraphId);
          const meta = paragraphMeta.get(paragraph.paragraphId);
          const numberLabel = meta
            ? `资料${meta.materialOrdinal}-${meta.paragraphIndex}`
            : null;
          const dimmed =
            mode === "focus" && focusSet.size > 0 && !isFocus && !isEvidence;
          return (
            <div
              key={paragraph.paragraphId}
              data-reader-paragraph-wrap={paragraph.paragraphId}
              className={cn(
                "relative scroll-mt-24 rounded-[2px]",
                isFocus && "border-l-2 border-accent bg-accent/5 py-1",
                isEvidence && "border-l-2 border-mark bg-mark-soft py-1",
                isFocus && isEvidence && "border-l-2 border-mark",
                dimmed && "opacity-55",
              )}
            >
              {showParagraphNumbers && numberLabel ? (
                <span
                  data-reader-paragraph-number={paragraph.paragraphId}
                  className="pointer-events-none absolute left-0 top-1.5 select-none text-2xs text-subtle num"
                  aria-hidden
                >
                  {numberLabel}
                </span>
              ) : null}
              <p
                id={`shenlun-paragraph-${paragraph.paragraphId}`}
                data-shenlun-paragraph={paragraph.paragraphId}
                data-shenlun-annotation-material={material.materialId}
                data-shenlun-annotation-paragraph={paragraph.paragraphId}
                data-guided-paragraph={paragraph.paragraphId}
                data-reader-focus={isFocus ? "true" : undefined}
                data-reader-evidence={isEvidence ? "true" : undefined}
                data-shenlun-evidence={isEvidence ? "true" : undefined}
                className={cn(
                  "text-sm leading-7",
                  isFocus || isEvidence ? "text-ink" : "text-muted",
                  showParagraphNumbers && numberLabel ? "pl-12" : "pl-3",
                )}
              >
                <ShenlunAnnotatedText
                  paragraphId={paragraph.paragraphId}
                  text={paragraph.text}
                />
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
