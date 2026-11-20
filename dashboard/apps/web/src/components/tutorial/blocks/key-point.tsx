import type { RawKeyPointBlock, RawKeyPointItem } from "@kg/tutorial";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { Figure } from "@/components/tutorial/figure";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

function PointList({
  points,
  showBullet,
}: {
  points: RawKeyPointItem[];
  showBullet: boolean;
}) {
  return (
    <ul className="space-y-2">
      {points.map((point, index) => (
        <li key={index} className="flex gap-2">
          {showBullet ? (
            <span
              className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-accent"
              aria-hidden
            />
          ) : null}
          <div className="min-w-0">
            {point.label ? (
              <p className="text-2xs font-medium leading-4 text-subtle">
                {point.label}
              </p>
            ) : null}
            <RichParagraph tokens={point.content} className="min-w-0" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function KeyPointBlock({
  block,
  tutorialKey,
  zoomable = false,
}: {
  block: RawKeyPointBlock;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  const showBullet = block.showBullet !== false;

  return (
    <section className="rounded-card border border-line border-l border-l-accent bg-surface p-4">
      <BlockHeading>{block.title}</BlockHeading>

      {block.points && block.points.length > 0 ? (
        <div className="mt-2">
          <PointList points={block.points} showBullet={showBullet} />
        </div>
      ) : null}

      {block.sections?.map((section, index) => {
        const layout =
          section.layout === "media-left" || section.layout === "media-right"
            ? section.layout
            : null;
        const media = section.embeddedMedia ?? section.embeddedMediaItems?.[0];
        const points = section.points ?? [];

        return (
          <div
            key={index}
            className={cn(
              "space-y-2",
              index === 0 && !block.points?.length
                ? "mt-2"
                : "mt-4 border-t border-line pt-3",
            )}
          >
            {section.title ? (
              <p className="text-sm font-medium text-ink">{section.title}</p>
            ) : null}

            {layout && media ? (
              <div className="grid gap-3 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
                <div className={layout === "media-right" ? "md:order-2" : ""}>
                  <Figure
                    media={media}
                    tutorialKey={tutorialKey}
                    zoomable={zoomable}
                  />
                </div>
                <div className={layout === "media-right" ? "md:order-1" : ""}>
                  {points.length > 0 ? (
                    <PointList points={points} showBullet={showBullet} />
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                {points.length > 0 ? (
                  <PointList points={points} showBullet={showBullet} />
                ) : null}
                {section.embeddedMedia ? (
                  <Figure
                    media={section.embeddedMedia}
                    className="mt-2"
                    tutorialKey={tutorialKey}
                    zoomable={zoomable}
                  />
                ) : null}
                {section.embeddedMediaItems?.map((item, mediaIndex) => (
                  <Figure
                    key={mediaIndex}
                    media={item}
                    className="mt-2"
                    tutorialKey={tutorialKey}
                    zoomable={zoomable}
                  />
                ))}
              </>
            )}

            {section.embeddedTable ? (
              <div className="mt-3">
                <DataTable table={section.embeddedTable} />
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
