import type { RawCardGridBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";
import { RichText } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

const COLUMN_CLASSES: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

export function CardGridBlock({
  block,
  tutorialKey,
  zoomable = false,
}: {
  block: RawCardGridBlock;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  const columns = block.columns ?? block.cards.length;

  return (
    <section className="space-y-3">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div className={cn("grid gap-3", COLUMN_CLASSES[columns] ?? "")}>
        {block.cards.map((card, index) => (
          <div
            key={card.id ?? index}
            className="min-w-0 rounded-card border border-line bg-surface p-4"
          >
            {card.media ? (
              <Figure
                media={card.media}
                className="mb-3"
                tutorialKey={tutorialKey}
                zoomable={zoomable}
              />
            ) : null}
            <h3 className="text-sm font-semibold text-ink">{card.title}</h3>
            <ul className="mt-2 space-y-1.5">
              {card.points.map((point, pointIndex) => (
                <li key={pointIndex} className="flex gap-2">
                  <span
                    className="mt-[0.7em] size-1 shrink-0 rounded-full bg-muted"
                    aria-hidden
                  />
                  <span className="min-w-0 text-[13.5px] leading-[1.8] text-ink">
                    <RichText tokens={point} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
