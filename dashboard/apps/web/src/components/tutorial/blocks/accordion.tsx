import type { RawAccordionBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraphs } from "@/components/tutorial/rich-text";

export function AccordionBlock({ block }: { block: RawAccordionBlock }) {
  return (
    <section className="space-y-2">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      {block.items.map((item, index) => (
        <details
          key={index}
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
          <div className="mt-3 border-t border-line pt-3">
            <RichParagraphs paragraphs={item.content} compact />
          </div>
        </details>
      ))}
    </section>
  );
}
