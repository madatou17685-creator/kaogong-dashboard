import type { RawCompareBlock, RawCompareItem } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraph } from "@/components/tutorial/rich-text";

function Column({
  title,
  items,
  media,
  tutorialKey,
  zoomable,
}: {
  title: string;
  items: RawCompareItem[];
  media?: RawCompareBlock["leftMedia"];
  tutorialKey?: string;
  zoomable: boolean;
}) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-4">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {media ? (
        <Figure
          media={media}
          className="mt-2"
          tutorialKey={tutorialKey}
          zoomable={zoomable}
        />
      ) : null}
      <ul className="mt-2 space-y-2">
        {items.map((item, index) => (
          <li key={index} className="flex gap-2">
            <span
              className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-muted"
              aria-hidden
            />
            <RichParagraph
              tokens={item.content}
              className="min-w-0 text-[13.5px] leading-[1.8]"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompareBlock({
  block,
  tutorialKey,
  zoomable = false,
}: {
  block: RawCompareBlock;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  const leftItems = block.leftItems ?? block.leftPoints ?? [];
  const rightItems = block.rightItems ?? block.rightPoints ?? [];

  return (
    <section className="space-y-3">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <Column
          title={block.leftTitle}
          items={leftItems}
          media={block.leftMedia}
          tutorialKey={tutorialKey}
          zoomable={zoomable}
        />
        <Column
          title={block.rightTitle}
          items={rightItems}
          media={block.rightMedia}
          tutorialKey={tutorialKey}
          zoomable={zoomable}
        />
      </div>
    </section>
  );
}
