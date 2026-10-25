import type { RawMediaBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";

export function MediaBlock({
  block,
  tutorialKey,
  zoomable = false,
}: {
  block: RawMediaBlock;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  return (
    <section className="space-y-2">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}
      <Figure media={block} tutorialKey={tutorialKey} zoomable={zoomable} />
    </section>
  );
}
