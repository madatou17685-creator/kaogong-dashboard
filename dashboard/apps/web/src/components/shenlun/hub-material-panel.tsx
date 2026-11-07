"use client";

import { useMemo } from "react";
import type { ShenlunMaterial } from "@kg/tutorial";
import { cn } from "@/lib/cn";
import { buildShenlunAnnotationParagraphMeta } from "@/lib/shenlun-annotation";
import { ShenlunAnnotatedText } from "@/components/shenlun/shenlun-annotation-context";
import { ShenlunAnnotationHeader } from "@/components/shenlun/shenlun-annotation-header";
import { ShenlunAnnotationSurface } from "@/components/shenlun/shenlun-annotation-surface";
import type { ShenlunAnnotationPresentation } from "@/components/shenlun/shenlun-annotation-context";
import type { ShenlunAnnotationController } from "@/components/shenlun/use-shenlun-annotations";

/**
 * 材料栏（M22.2 / M28）
 *
 * - 先渲染本题 materialIds，其余材料收进「本卷其他材料」；
 * - 若本题证据落在其他材料，其他材料默认展开，保证锚点可达；
 * - 段落 id = `shenlun-paragraph-{paragraphId}`，供作答卡证据链接同页跳转；
 * - M28：整栏包在批注层里，段落支持选中高亮/写批注；批注只属于当前题。
 */
export function ShenlunMaterialPanel({
  materials,
  questionMaterialIds,
  evidenceParagraphIds,
  showAll = false,
  showEvidenceLegend = false,
  annotationController,
  annotationPresentation,
}: {
  materials: readonly ShenlunMaterial[];
  questionMaterialIds: readonly string[];
  evidenceParagraphIds: readonly string[];
  /** 作文题默认展开全卷材料：legacy 2025 q4 的 materialIds 只有 m7，保持哈希不变 */
  showAll?: boolean;
  /** 复盘期显示绿色证据图例；写作期传 false */
  showEvidenceLegend?: boolean;
  annotationController: ShenlunAnnotationController;
  /** aside 用锚定浮层；抽屉用底部条 */
  annotationPresentation: Exclude<ShenlunAnnotationPresentation, "auto">;
}) {
  const evidenceSet = useMemo(
    () => new Set(evidenceParagraphIds),
    [evidenceParagraphIds],
  );
  const questionMaterials = useMemo(() => {
    const byId = new Map(materials.map((material) => [material.materialId, material]));
    return questionMaterialIds.flatMap((materialId) => {
      const material = byId.get(materialId);
      return material ? [material] : [];
    });
  }, [materials, questionMaterialIds]);
  const questionMaterialIdSet = useMemo(
    () => new Set(questionMaterialIds),
    [questionMaterialIds],
  );
  const otherMaterials = useMemo(
    () =>
      materials
        .filter((material) => !questionMaterialIdSet.has(material.materialId))
        .sort((a, b) => a.ordinal - b.ordinal),
    [materials, questionMaterialIdSet],
  );
  const questionParagraphIds = useMemo(
    () =>
      new Set(
        questionMaterials.flatMap((material) =>
          material.paragraphs.map((paragraph) => paragraph.paragraphId),
        ),
      ),
    [questionMaterials],
  );
  const hasOutsideEvidence = useMemo(
    () =>
      [...evidenceSet].some((paragraphId) => !questionParagraphIds.has(paragraphId)),
    [evidenceSet, questionParagraphIds],
  );
  const paragraphMeta = useMemo(
    () => buildShenlunAnnotationParagraphMeta(materials),
    [materials],
  );

  return (
    <ShenlunAnnotationSurface
      controller={annotationController}
      paragraphMeta={paragraphMeta}
      presentation={annotationPresentation}
      className="space-y-4"
    >
      <ShenlunAnnotationHeader paragraphMeta={paragraphMeta} />
      <div className="space-y-4" data-shenlun-material-panel>
        {showEvidenceLegend && evidenceSet.size > 0 ? (
          <p
            data-shenlun-evidence-legend
            className="rounded-md border border-accent/30 bg-accent/5 px-2 py-1.5 text-2xs leading-4 text-muted"
          >
            绿色 = 参考要点对应材料（复盘用）
          </p>
        ) : null}
        {questionMaterials.map((material) => (
          <MaterialSection
            key={material.materialId}
            material={material}
            evidenceSet={evidenceSet}
          />
        ))}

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
                  evidenceSet={evidenceSet}
                />
              ))}
            </div>
          ) : (
            <details
              open={hasOutsideEvidence}
              className="rounded-lg border border-line bg-surface-2"
            >
              <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted hover:text-ink">
                本卷其他材料（{otherMaterials.length} 份）
                {hasOutsideEvidence ? " · 本题有证据落在其中" : ""}
              </summary>
              <div className="space-y-4 border-t border-line p-3">
                {otherMaterials.map((material) => (
                  <MaterialSection
                    key={material.materialId}
                    material={material}
                    evidenceSet={evidenceSet}
                  />
                ))}
              </div>
            </details>
          )
        ) : null}
      </div>
    </ShenlunAnnotationSurface>
  );
}

function MaterialSection({
  material,
  evidenceSet,
}: {
  material: ShenlunMaterial;
  evidenceSet: ReadonlySet<string>;
}) {
  return (
    <section
      id={`shenlun-material-${material.materialId}`}
      data-shenlun-material={material.materialId}
      className="scroll-mt-24"
    >
      <h3 className="mb-2 border-b border-line pb-1.5 text-[12px] font-semibold text-ink">
        给定资料 {material.ordinal}
        {material.title ? (
          <span className="ml-1.5 font-normal text-subtle">
            · {material.title}
          </span>
        ) : null}
      </h3>
      <div className="space-y-2.5">
        {material.paragraphs.map((paragraph) => {
          const isEvidence = evidenceSet.has(paragraph.paragraphId);
          return (
            <p
              key={paragraph.paragraphId}
              id={`shenlun-paragraph-${paragraph.paragraphId}`}
              data-shenlun-paragraph={paragraph.paragraphId}
              data-shenlun-annotation-material={material.materialId}
              data-shenlun-annotation-paragraph={paragraph.paragraphId}
              data-shenlun-evidence={isEvidence ? "true" : undefined}
              className={cn(
                "scroll-mt-24 text-[13px] leading-7 text-muted",
                isEvidence &&
                  "rounded-[2px] border-l border-accent bg-accent/5 py-1 pl-2 text-ink",
              )}
            >
              <ShenlunAnnotatedText
                paragraphId={paragraph.paragraphId}
                text={paragraph.text}
              />
            </p>
          );
        })}
      </div>
    </section>
  );
}
