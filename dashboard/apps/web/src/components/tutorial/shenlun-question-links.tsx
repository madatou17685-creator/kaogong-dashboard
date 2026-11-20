import Link from "next/link";
import type { RawShenlunQuestionLinksBlock } from "@kg/tutorial";

/**
 * 同题型迁移题链接（M63）
 *
 * 只放 questionKey；题干/材料/答案在作答页由题库投影。
 */
export function ShenlunQuestionLinksBlock({
  block,
}: {
  block: RawShenlunQuestionLinksBlock;
}) {
  return (
    <section
      data-shenlun-question-links
      className="rounded-card border border-line bg-surface p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            {block.title ?? "同题型迁移"}
          </h2>
          {block.description ? (
            <p className="mt-1 text-xs leading-5 text-muted">
              {block.description}
            </p>
          ) : null}
        </div>
        <span className="text-2xs text-subtle">{block.items.length} 道</span>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {block.items.map((item) => (
          <Link
            key={item.questionKey}
            href={`/shenlun/q/${item.questionKey}`}
            prefetch={false}
            className="group flex min-w-0 items-start justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 hover:border-accent/40 hover:bg-accent/5"
          >
            <span className="min-w-0">
              <span className="block text-xs font-medium text-ink group-hover:text-accent">
                {item.label}
              </span>
              <span className="mt-0.5 block text-2xs text-subtle">
                {item.note ? `${item.note} · ` : ""}
                {item.questionKey}
              </span>
            </span>
            <span aria-hidden className="text-subtle group-hover:text-accent">
              →
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
