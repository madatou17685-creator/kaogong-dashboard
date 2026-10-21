import type { RawMediaBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";

export function MediaBlock({ block }: { block: RawMediaBlock }) {
  return (
    <section className="space-y-2">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}
      <Figure media={block} />
    </section>
  );
}
