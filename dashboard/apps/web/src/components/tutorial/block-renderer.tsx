import type { RawBlock } from "@kg/tutorial";
import { isBlockOfType } from "@kg/tutorial";
import { AccordionBlock } from "@/components/tutorial/blocks/accordion";
import { CalloutBlock } from "@/components/tutorial/blocks/callout";
import { CardGridBlock } from "@/components/tutorial/blocks/card-grid";
import { CompareBlock } from "@/components/tutorial/blocks/compare";
import { CtaPanelBlock } from "@/components/tutorial/blocks/cta-panel";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { FlowBlock } from "@/components/tutorial/blocks/flow";
import { FormulaBlock } from "@/components/tutorial/blocks/formula";
import { KeyPointBlock } from "@/components/tutorial/blocks/key-point";
import { MediaBlock } from "@/components/tutorial/blocks/media";
import { ProseBlock } from "@/components/tutorial/blocks/prose";
import { SectionHeadingBlock } from "@/components/tutorial/blocks/section-heading";
import { TipBlock } from "@/components/tutorial/blocks/tip";
import { UnknownBlock } from "@/components/tutorial/blocks/unknown";

/**
 * type → 组件（T9.4 / T9.5）
 *
 * 本轮已实现 11 个简单块 + table + formula；
 * example-reveal（T9.6）与 material-highlight（T9.7）先用紧凑占位。
 * 未支持的块走 <details> 原始 JSON，不白屏。
 */
function PendingBlock({
  block,
  label,
}: {
  block: RawBlock;
  label: string;
}) {
  return (
    <section className="flex flex-wrap items-baseline justify-between gap-2 rounded-card border border-dashed border-line bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="truncate text-[11px] text-subtle">{block.id}</p>
    </section>
  );
}

function renderBlock(block: RawBlock) {
  if (isBlockOfType(block, "prose")) return <ProseBlock block={block} />;
  if (isBlockOfType(block, "section-heading")) {
    return <SectionHeadingBlock block={block} />;
  }
  if (isBlockOfType(block, "callout")) return <CalloutBlock block={block} />;
  if (isBlockOfType(block, "tip")) return <TipBlock block={block} />;
  if (isBlockOfType(block, "key-point")) {
    return <KeyPointBlock block={block} />;
  }
  if (isBlockOfType(block, "table")) return <DataTable table={block} />;
  if (isBlockOfType(block, "formula")) return <FormulaBlock block={block} />;
  if (isBlockOfType(block, "flow")) return <FlowBlock block={block} />;
  if (isBlockOfType(block, "compare")) return <CompareBlock block={block} />;
  if (isBlockOfType(block, "accordion")) {
    return <AccordionBlock block={block} />;
  }
  if (isBlockOfType(block, "card-grid")) {
    return <CardGridBlock block={block} />;
  }
  if (isBlockOfType(block, "media")) return <MediaBlock block={block} />;
  if (isBlockOfType(block, "cta-panel")) {
    return <CtaPanelBlock block={block} />;
  }

  if (isBlockOfType(block, "example-reveal")) {
    return <PendingBlock block={block} label="例题块（T9.6 接入）" />;
  }
  if (isBlockOfType(block, "material-highlight")) {
    return <PendingBlock block={block} label="材料定位（T9.7 接入）" />;
  }

  return <UnknownBlock block={block} />;
}

export function BlockRenderer({ block }: { block: RawBlock }) {
  return (
    <div
      id={`tutorial-block-${block.id}`}
      data-block-type={block.type}
      className="scroll-mt-24"
    >
      {renderBlock(block)}
    </div>
  );
}
