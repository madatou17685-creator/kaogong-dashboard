import type { RawAccordionBlock } from "@kg/tutorial";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraphs } from "@/components/tutorial/rich-text";

export function AccordionBlock({
  block,
  tutorialKey,
  zoomable = false,
}: {
  block: RawAccordionBlock;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  return (
    <section className="space-y-2">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      {block.items.map((item, index) => (
        <details
          key={item.id ?? index}
          className="group rounded-card border border-line bg-surface px-4 py-3"
        >
          <summary className="cursor-pointer list-none text-sm font-medium text-ink">
            <span className="mr-2 inline-block text-accent transition-transform motion-reduce:transition-none group-open:rotate-90">
              ›
            </span>
            {item.title}
            {item.summary ? (
              <span className="ml-2 text-xs font-normal text-muted">
                {item.summary}
              </span>
            ) : null}
          </summary>
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            <RichParagraphs paragraphs={item.content} compact />
            {item.sections?.map((section, sectionIndex) => (
              <div key={sectionIndex} className="space-y-2">
                {section.content && section.content.length > 0 ? (
                  <RichParagraphs paragraphs={section.content} compact />
                ) : null}
                {section.embeddedTable ? (
                  <DataTable table={section.embeddedTable} />
                ) : null}
                {section.embeddedMedia ? (
                  <Figure
                    media={section.embeddedMedia}
                    tutorialKey={tutorialKey}
                    zoomable={zoomable}
                  />
                ) : null}
                {section.embeddedMediaItems?.map((media, mediaIndex) => (
                  <Figure
                    key={mediaIndex}
                    media={media}
                    tutorialKey={tutorialKey}
                    zoomable={zoomable}
                  />
                ))}
              </div>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}
