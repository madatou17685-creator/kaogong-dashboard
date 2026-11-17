"use client";

import dynamic from "next/dynamic";
import type { RawBlock, RawKnownBlock } from "@kg/tutorial";
import type { ShenlunGuidedProjection } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import type { PdfPageEntry } from "@/components/tutorial/pdf-page-viewer";
import { BlockSkeleton } from "@/components/tutorial/block-skeleton";

/**
 * 重块懒加载包装层（M38.1）
 *
 * 为什么需要这一层：在 RSC 里直接 next/dynamic 客户端组件不会拆包
 * （Next 文档明确说明；2026-11-15 探针 751KB vs 静态 748KB）。
 * 把 dynamic() 放进客户端包装层后同一探针降到 452KB。
 *
 * 这里只做「按 type 分发 + dynamic」：
 *  - 不引入业务状态、不读 localStorage；
 *  - 不使用 ssr:false，SSR HTML 仍保留块内容；
 *  - 未知/非重块返回 null，由 BlockRenderer 只对重块调用。
 */

const QuestionCard = dynamic(
  () => import("@/components/tutorial/question-card").then((m) => m.QuestionCard),
  { loading: () => <BlockSkeleton height={320} /> },
);

const ShenlunPracticeCard = dynamic(
  () =>
    import("@/components/tutorial/shenlun-practice-card").then(
      (m) => m.ShenlunPracticeCard,
    ),
  { loading: () => <BlockSkeleton height={420} /> },
);

const ShenlunGuidedPractice = dynamic(
  () =>
    import("@/components/tutorial/shenlun-guided-practice").then(
      (m) => m.ShenlunGuidedPractice,
    ),
  { loading: () => <BlockSkeleton height={360} /> },
);

const ShenlunPaperReview = dynamic(
  () =>
    import("@/components/tutorial/shenlun-paper-review").then(
      (m) => m.ShenlunPaperReview,
    ),
  { loading: () => <BlockSkeleton height={360} /> },
);

const PdfPageBlock = dynamic(
  () =>
    import("@/components/tutorial/blocks/pdf-page").then(
      (m) => m.PdfPageBlock,
    ),
  { loading: () => <BlockSkeleton height={360} /> },
);

const ArgumentStructureBlock = dynamic(
  () =>
    import("@/components/tutorial/argument-structure").then(
      (m) => m.ArgumentStructureBlock,
    ),
  { loading: () => <BlockSkeleton height={280} /> },
);

const ArgumentSortBlock = dynamic(
  () =>
    import("@/components/tutorial/argument-sort").then(
      (m) => m.ArgumentSortBlock,
    ),
  { loading: () => <BlockSkeleton height={240} /> },
);

const StepDrillBlock = dynamic(
  () =>
    import("@/components/tutorial/step-drill").then(
      (m) => m.StepDrillBlock,
    ),
  { loading: () => <BlockSkeleton height={320} /> },
);

const CalcInputBlock = dynamic(
  () =>
    import("@/components/tutorial/calc-input").then(
      (m) => m.CalcInputBlock,
    ),
  { loading: () => <BlockSkeleton height={260} /> },
);

const MaterialHighlightBlock = dynamic(
  () =>
    import("@/components/tutorial/material-highlight").then(
      (m) => m.MaterialHighlightBlock,
    ),
  { loading: () => <BlockSkeleton height={240} /> },
);

/**
 * 与 @kg/tutorial 的 isBlockOfType 等价，但只在客户端运行时判断，
 * 避免把整个 tutorial 包（registry / keypoints）拖进客户端 chunk。
 */
function isType<T extends RawKnownBlock["type"]>(
  block: RawBlock,
  type: T,
): block is Extract<RawKnownBlock, { type: T }> {
  return block.type === type;
}

export function HeavyBlock({
  block,
  tutorialKey,
  pdfPageGroup = [],
}: {
  block: RawBlock;
  tutorialKey: string;
  pdfPageGroup?: PdfPageEntry[];
}) {
  if (isType(block, "example-reveal")) {
    return <QuestionCard block={block} tutorialKey={tutorialKey} />;
  }
  if (isType(block, "shenlun-practice")) {
    return <ShenlunPracticeCard block={block} tutorialKey={tutorialKey} />;
  }
  if (isType(block, "shenlun-review")) {
    return <ShenlunPaperReview block={block} tutorialKey={tutorialKey} />;
  }
  if (isType(block, "pdf-page")) {
    return (
      <PdfPageBlock
        block={block}
        tutorialKey={tutorialKey}
        group={pdfPageGroup}
      />
    );
  }
  if (isType(block, "argument-structure")) {
    return <ArgumentStructureBlock block={block} />;
  }
  if (isType(block, "argument-sort")) {
    return <ArgumentSortBlock block={block} />;
  }
  if (isType(block, "step-drill")) {
    return <StepDrillBlock block={block} />;
  }
  if (isType(block, "calc-input")) {
    return <CalcInputBlock block={block} />;
  }
  if (isType(block, "material-highlight")) {
    return <MaterialHighlightBlock block={block} />;
  }
  return null;
}

/** 带做块需要服务端投影，不来自 RawBlock 本身，单独出口。 */
export function GuidedPracticeBlock({
  projection,
}: {
  projection: ShenlunGuidedProjection;
}) {
  return <ShenlunGuidedPractice projection={projection} />;
}
