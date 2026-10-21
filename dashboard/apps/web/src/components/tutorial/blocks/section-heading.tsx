import type { RawSectionHeadingBlock } from "@kg/tutorial";

export function SectionHeadingBlock({
  block,
}: {
  block: RawSectionHeadingBlock;
}) {
  return (
    <section className="space-y-1 border-l-2 border-accent pl-3">
      <h2 className="text-lg font-semibold tracking-tight text-ink">
        {block.title}
      </h2>
      {block.subtitle ? (
        <p className="text-sm leading-6 text-muted">{block.subtitle}</p>
      ) : null}
    </section>
  );
}
