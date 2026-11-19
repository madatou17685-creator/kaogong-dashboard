"use client";

import type { ShenlunMaterial } from "@kg/tutorial";
import { ShenlunMaterialReader } from "@/components/shenlun/shenlun-material-reader";
import type { ShenlunAnnotationPresentation } from "@/components/shenlun/shenlun-annotation-context";
import type { ShenlunAnnotationController } from "@/components/shenlun/use-shenlun-annotations";

/**
 * 材料栏（M22.2 / M28 / M63）
 *
 * - 作答页的窄栏包装：完整材料、证据高亮、批注都由共享 reader 提供；
 * - 先渲染本题 materialIds，其余材料收进「本卷其他材料」；
 * - 若本题证据落在其他材料，其他材料默认展开，保证锚点可达；
 * - 段落 id 仍为 `shenlun-paragraph-{paragraphId}`，供作答卡证据链接跳转。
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
  /** 复盘期显示证据图例；写作期传 false */
  showEvidenceLegend?: boolean;
  annotationController: ShenlunAnnotationController;
  /** aside 用锚定浮层；抽屉用底部条 */
  annotationPresentation: Exclude<ShenlunAnnotationPresentation, "auto">;
}) {
  return (
    <ShenlunMaterialReader
      materials={materials}
      questionMaterialIds={questionMaterialIds}
      evidenceParagraphIds={evidenceParagraphIds}
      showAll={showAll}
      showEvidenceLegend={showEvidenceLegend}
      annotationController={annotationController}
      annotationPresentation={annotationPresentation}
    />
  );
}
