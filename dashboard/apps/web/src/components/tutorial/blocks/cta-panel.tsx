import Link from "next/link";
import type { RawCtaPanelBlock } from "@kg/tutorial";
import { tutorialBasePath } from "@kg/tutorial/asset-url";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraphs } from "@/components/tutorial/rich-text";

export function CtaPanelBlock({
  block,
  tutorialKey = "ziliaofenxi",
}: {
  block: RawCtaPanelBlock;
  tutorialKey?: string;
}) {
  const basePath = tutorialBasePath(tutorialKey);
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div className="mt-2">
        <RichParagraphs paragraphs={block.content} compact />
      </div>

      {block.embeddedMedia ? (
        <Figure
          media={block.embeddedMedia}
          tutorialKey={tutorialKey}
          className="mt-3"
        />
      ) : null}
      {block.embeddedMediaItems?.map((media, index) => (
        <Figure
          key={index}
          media={media}
          tutorialKey={tutorialKey}
          className="mt-3"
        />
      ))}

      {block.actions.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {block.actions.map((action) => (
            <Link
              key={`${action.targetPageId}-${action.label}`}
              href={`${basePath}/${action.targetPageId}`}
              prefetch={false}
              className="tap-control inline-flex items-center rounded-control border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
            >
              {action.label}
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
