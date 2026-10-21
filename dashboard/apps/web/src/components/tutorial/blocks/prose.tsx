import type { RawProseBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraphs } from "@/components/tutorial/rich-text";

export function ProseBlock({ block }: { block: RawProseBlock }) {
  return (
    <section className="space-y-2">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}
      <RichParagraphs paragraphs={block.paragraphs} />
    </section>
  );
}
