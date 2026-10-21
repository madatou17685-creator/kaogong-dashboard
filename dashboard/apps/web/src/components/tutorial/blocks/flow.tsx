import type { RawFlowBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

export function FlowBlock({ block }: { block: RawFlowBlock }) {
  return (
    <section className="space-y-3">
      <BlockHeading>{block.title}</BlockHeading>

      <ol className="space-y-3">
        {block.steps.map((step, index) => (
          <li key={index} className="flex gap-3">
            <span
              className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-xs font-medium tabular-nums text-accent"
              aria-hidden
            >
              {index + 1}
            </span>
            <div
              className={cn(
                "min-w-0 flex-1 space-y-1 pb-3",
                index === block.steps.length - 1
                  ? ""
                  : "border-b border-line",
              )}
            >
              <p className="text-sm font-medium text-ink">{step.title}</p>
              {step.description ? (
                typeof step.description === "string" ? (
                  <p className="text-[13.5px] leading-[1.8] text-muted">
                    {step.description}
                  </p>
                ) : (
                  <RichParagraph
                    tokens={step.description}
                    className="text-[13.5px] leading-[1.8] text-muted"
                  />
                )
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
