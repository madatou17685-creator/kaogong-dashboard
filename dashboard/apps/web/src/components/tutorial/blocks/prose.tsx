import type { ReactNode } from "react";
import type { RawProseBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraphs } from "@/components/tutorial/rich-text";

export function ProseBlock({
  block,
  action,
}: {
  block: RawProseBlock;
  /** 有标题时，块笔记放在标题行右端；无标题仍走包裹层右上角。 */
  action?: ReactNode;
}) {
  return (
    <section className="space-y-2">
      {block.title ? (
        <div className="flex items-start justify-between gap-2">
          <BlockHeading className="min-w-0">{block.title}</BlockHeading>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <RichParagraphs paragraphs={block.paragraphs} />
    </section>
  );
}
