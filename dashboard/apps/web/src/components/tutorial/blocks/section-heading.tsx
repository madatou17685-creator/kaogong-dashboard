import type { ReactNode } from "react";
import type { RawSectionHeadingBlock } from "@kg/tutorial";

export function SectionHeadingBlock({
  block,
  action,
}: {
  block: RawSectionHeadingBlock;
  /** 块笔记等标题行动作；放在标题右端，不压正文。 */
  action?: ReactNode;
}) {
  return (
    <section className="flex items-start justify-between gap-2 border-l border-accent pl-3">
      <div className="min-w-0 space-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          {block.title}
        </h2>
        {block.subtitle ? (
          <p className="text-sm leading-6 text-muted">{block.subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </section>
  );
}
