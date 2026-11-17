import type {
  RawRichParagraph,
  RawSourceCompareBlock,
} from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraphs, RichText } from "@/components/tutorial/rich-text";

function QuoteText({ value }: { value: string | RawRichParagraph }) {
  if (typeof value === "string") return <>{value}</>;
  return <RichText tokens={value} />;
}

function quoteLocator(quote: {
  page?: number;
  locator?: string;
}): string {
  if (quote.locator && quote.locator.trim().length > 0) return quote.locator;
  if (quote.page !== undefined) return `原稿 p.${quote.page}`;
  return "原稿";
}

/**
 * 来源对照（M41）
 *
 * 左：原稿短摘录 + 页码；右：本站精讲；下方：差异/补充。
 * 短摘录只做“原话锚点”，完整上下文仍看同页 pdf-page 原稿块。
 */
export function SourceCompareBlock({
  block,
}: {
  block: RawSourceCompareBlock;
}) {
  const firstPage = block.quotes[0]?.page;
  const sourceHref = block.sourceBlockId
    ? `#tutorial-block-${block.sourceBlockId}`
    : null;

  return (
    <section className="space-y-3" data-source-compare>
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 rounded-card border border-line bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">
              {block.leftTitle ?? "原稿怎么说"}
            </h3>
            <span className="catalog-no text-2xs text-mark">来源对照</span>
          </div>

          <div className="mt-3 space-y-3">
            {block.quotes.map((quote, index) => (
              <blockquote
                key={`${quote.sourceName}-${quoteLocator(quote)}-${index}`}
                className="border-l-2 border-mark/40 bg-mark-soft/30 px-3 py-2"
              >
                <p className="text-[13.5px] leading-[1.9] text-ink">
                  <QuoteText value={quote.text} />
                </p>
                {quote.note ? (
                  <p className="mt-1.5 text-2xs leading-5 text-muted">
                    <QuoteText value={quote.note} />
                  </p>
                ) : null}
                <p className="mt-1.5 catalog-no text-2xs text-subtle">
                  {quote.sourceName}
                  {quote.sourceKind === "secondary" ? " · 对照来源" : ""}
                  {" · "}
                  {quoteLocator(quote)}
                </p>
              </blockquote>
            ))}
          </div>
        </div>

        <div className="min-w-0 rounded-card border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">
            {block.rightTitle ?? "本站怎么讲"}
          </h3>
          <div className="mt-2">
            <RichParagraphs paragraphs={block.ourReading} compact />
          </div>

          {block.difference && block.difference.length > 0 ? (
            <div className="mt-3 border-t border-line pt-3">
              <p className="catalog-no text-2xs text-mark">差异 / 补充</p>
              <div className="mt-1.5">
                <RichParagraphs paragraphs={block.difference} compact />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {sourceHref ? (
        <a
          href={sourceHref}
          className="inline-flex items-center gap-1 text-xs text-accent underline-offset-4 hover:underline"
        >
          查看原稿{firstPage ? ` p.${firstPage}` : ""}
          <span aria-hidden>→</span>
        </a>
      ) : null}
    </section>
  );
}
