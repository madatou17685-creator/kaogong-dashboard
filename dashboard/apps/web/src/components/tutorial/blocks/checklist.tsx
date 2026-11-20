import type { RawChecklistBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

/**
 * 上岸啦清单块（M65）
 *
 * 只读勾选列表：用于「学习任务」「易错检查」「考前清单」。
 * 与 shenlun 的交互式 checklist 不同，这里不写状态，只呈现原稿。
 */
export function ChecklistBlock({ block }: { block: RawChecklistBlock }) {
  const tone =
    block.variant === "warning"
      ? "border-l-warning"
      : block.variant === "positive"
        ? "border-l-positive"
        : "border-l-accent";

  return (
    <section className={cn("rounded-card border border-line border-l bg-surface p-4", tone)}>
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}
      <ul className="mt-2 space-y-2.5">
        {block.items.map((item, index) => (
          <li key={item.id ?? index} className="flex gap-2.5">
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[3px] border text-2xs leading-none",
                item.checked === false
                  ? "border-line bg-surface text-transparent"
                  : "border-positive/50 bg-positive/10 text-positive",
              )}
            >
              ✓
            </span>
            <RichParagraph tokens={item.content} className="min-w-0" />
          </li>
        ))}
      </ul>
    </section>
  );
}
