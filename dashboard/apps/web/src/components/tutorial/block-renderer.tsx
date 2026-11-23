import type { RawBlock } from "@kg/tutorial";
import { isBlockOfType } from "@kg/tutorial";
import { AccordionBlock } from "@/components/tutorial/blocks/accordion";
import { CalloutBlock } from "@/components/tutorial/blocks/callout";
import { CardGridBlock } from "@/components/tutorial/blocks/card-grid";
import { ChecklistBlock } from "@/components/tutorial/blocks/checklist";
import { CompareBlock } from "@/components/tutorial/blocks/compare";
import { CtaPanelBlock } from "@/components/tutorial/blocks/cta-panel";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { FlowBlock } from "@/components/tutorial/blocks/flow";
import { FormulaBlock } from "@/components/tutorial/blocks/formula";
import { KeyPointBlock } from "@/components/tutorial/blocks/key-point";
import { MediaBlock } from "@/components/tutorial/blocks/media";
import { MindMapBlock } from "@/components/tutorial/blocks/mind-map";
import type { PdfPageEntry } from "@/components/tutorial/pdf-page-viewer";
import { ProseBlock } from "@/components/tutorial/blocks/prose";
import { SectionHeadingBlock } from "@/components/tutorial/blocks/section-heading";
import { SourceCompareBlock } from "@/components/tutorial/blocks/source-compare";
import { TipBlock } from "@/components/tutorial/blocks/tip";
import { UnknownBlock } from "@/components/tutorial/blocks/unknown";
import { HeavyBlock } from "@/components/tutorial/heavy-block";
import { ShenlunQuestionLinksBlock } from "@/components/tutorial/shenlun-question-links";
import { BlockNote } from "@/components/tutorial/block-note";

/**
 * type → 组件（T9.4–T9.7 / M12.3）
 *
 * 21 种块全部有落点：
 *  - prose / section-heading / callout / tip / key-point / table / formula / flow /
 *    compare / accordion / card-grid / media / cta-panel / pdf-page 是 RSC
 *  - example-reveal / material-highlight / argument-structure / argument-sort 是客户端小岛
 *  - shenlun-material / shenlun-practice / shenlun-review 是申论 RSC（M18.1 只读骨架）
 *  - shenlun-guided 由服务端投影后交给客户端带做组件（M23.1）
 *  - 未知块走 <details> 原始 JSON
 */
function renderBlock(
  block: RawBlock,
  tutorialKey: string,
  zoomable: boolean,
  pdfPageGroup: PdfPageEntry[],
  guided: GuidedBlockData | null,
) {
  if (isBlockOfType(block, "prose")) return <ProseBlock block={block} />;
  if (isBlockOfType(block, "section-heading")) {
    return <SectionHeadingBlock block={block} />;
  }
  if (isBlockOfType(block, "callout")) return <CalloutBlock block={block} />;
  if (isBlockOfType(block, "tip")) return <TipBlock block={block} />;
  if (isBlockOfType(block, "key-point")) {
    return (
      <KeyPointBlock
        block={block}
        tutorialKey={tutorialKey}
        zoomable={zoomable}
      />
    );
  }
  if (isBlockOfType(block, "table")) return <DataTable table={block} />;
  if (isBlockOfType(block, "formula")) return <FormulaBlock block={block} />;
  if (isBlockOfType(block, "flow")) return <FlowBlock block={block} />;
  if (isBlockOfType(block, "compare")) {
    return (
      <CompareBlock
        block={block}
        tutorialKey={tutorialKey}
        zoomable={zoomable}
      />
    );
  }
  if (isBlockOfType(block, "accordion")) {
    return (
      <AccordionBlock
        block={block}
        tutorialKey={tutorialKey}
        zoomable={zoomable}
      />
    );
  }
  if (isBlockOfType(block, "checklist")) {
    return <ChecklistBlock block={block} />;
  }
  if (isBlockOfType(block, "mind-map")) {
    return <MindMapBlock block={block} />;
  }
  if (isBlockOfType(block, "card-grid")) {
    return (
      <CardGridBlock
        block={block}
        tutorialKey={tutorialKey}
        zoomable={zoomable}
      />
    );
  }
  if (isBlockOfType(block, "media")) {
    return (
      <MediaBlock
        block={block}
        tutorialKey={tutorialKey}
        zoomable={zoomable}
      />
    );
  }
  if (isBlockOfType(block, "cta-panel")) {
    return <CtaPanelBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "pdf-page")) {
    return (
      <HeavyBlock
        block={block}
        tutorialKey={tutorialKey}
        pdfPageGroup={pdfPageGroup}
      />
    );
  }
  if (isBlockOfType(block, "example-reveal")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "argument-structure")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "argument-sort")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "source-compare")) {
    return <SourceCompareBlock block={block} />;
  }
  if (isBlockOfType(block, "step-drill")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "calc-input")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "material-highlight")) {
    return <HeavyBlock block={block} tutorialKey={tutorialKey} />;
  }
  if (isBlockOfType(block, "shenlun-question-links")) {
    return <ShenlunQuestionLinksBlock block={block} />;
  }
  if (block.type.startsWith("shenlun-")) {
    return null;
  }

  return <UnknownBlock block={block as Extract<RawBlock, { type: string }> & Record<string, unknown>} />;
}

const NOTE_BLOCK_TYPES = new Set([
  "prose",
  "section-heading",
  "callout",
  "tip",
  "key-point",
  "table",
  "formula",
  "flow",
  "compare",
  "source-compare",
  "accordion",
  "checklist",
  "mind-map",
  "card-grid",
  "media",
  "cta-panel",
  "pdf-page",
]);

interface GuidedBlockData {
  projection: unknown;
  error: string | null;
  planned: boolean;
}

export function BlockRenderer({
  block,
  tutorialKey = "ziliaofenxi",
  pdfPageGroup = [],
  zoomable = tutorialKey === "tuxing",
  guided = null,
}: {
  block: RawBlock;
  tutorialKey?: string;
  pdfPageGroup?: PdfPageEntry[];
  zoomable?: boolean;
  guided?: GuidedBlockData | null;
}) {
  const hasNote = NOTE_BLOCK_TYPES.has(block.type);
  const isSectionHeading = isBlockOfType(block, "section-heading");
  const isProse = isBlockOfType(block, "prose");
  const proseTitle =
    isProse && typeof block.title === "string" && block.title.trim().length > 0;
  // 标题类块把笔记按钮放进标题行右端；其他块仍放右上角。
  const inlineNote = isSectionHeading || proseTitle;
  const note = hasNote ? (
    <BlockNote blockId={block.id} inline={inlineNote} />
  ) : null;

  return (
    <div
      id={`tutorial-block-${block.id}`}
      data-block-type={block.type}
      data-tutorial-key={tutorialKey}
      className="group relative scroll-mt-40"
    >
      {hasNote && !inlineNote ? note : null}
      {isSectionHeading ? (
        <SectionHeadingBlock block={block} action={note} />
      ) : isProse ? (
        <ProseBlock block={block} action={proseTitle ? note : undefined} />
      ) : (
        renderBlock(block, tutorialKey, zoomable, pdfPageGroup, guided)
      )}
    </div>
  );
}
