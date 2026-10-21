import type { RawAnalysisSupplement, RawRichParagraph } from "@kg/tutorial";
import { Figure } from "@/components/tutorial/figure";
import { HighlightedParagraph, HighlightedRichText } from "@/components/tutorial/hint-highlight-context";

/**
 * 解析补充块（T9.6）
 *
 * 站方实际字段：title / lines / embeddedMedia / insertAfterLine；
 * 任务书还要求兼容 layout: media-left | media-right。
 * 本轮统一渲染在解析末尾（insertAfterLine 先不拆行，避免打乱解析顺序）。
 */

function isParagraphs(
  content: NonNullable<RawAnalysisSupplement["content"]>,
): content is RawRichParagraph[] {
  return Array.isArray(content[0]);
}

function SupplementBody({ supplement }: { supplement: RawAnalysisSupplement }) {
  const media = supplement.embeddedMedia ?? supplement.media;
  const title =
    typeof supplement.title === "string" ? (
      <p className="text-xs font-medium text-ink">{supplement.title}</p>
    ) : supplement.title ? (
      <p className="text-xs font-medium text-ink">
        <HighlightedRichText tokens={supplement.title} />
      </p>
    ) : null;

  const lines = (
    <div className="space-y-1.5">
      {supplement.lines?.map((line, index) => (
        <HighlightedParagraph key={index} tokens={line} />
      ))}
      {supplement.content
        ? isParagraphs(supplement.content)
          ? supplement.content.map((paragraph, index) => (
              <HighlightedParagraph key={index} tokens={paragraph} />
            ))
          : (
              <HighlightedParagraph tokens={supplement.content} />
            )
        : null}
    </div>
  );

  if (supplement.layout === "media-left" || supplement.layout === "media-right") {
    const mediaFirst = supplement.layout === "media-left";
    return (
      <div className="grid gap-3 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <div className={mediaFirst ? "" : "md:order-2"}>
          {media ? <Figure media={media} /> : null}
        </div>
        <div className={mediaFirst ? "" : "md:order-1"}>
          {title}
          <div className="mt-1">{lines}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {title}
      {lines}
      {media ? <Figure media={media} className="mt-2" /> : null}
    </div>
  );
}

export function AnalysisSupplements({
  supplements,
}: {
  supplements?: RawAnalysisSupplement[];
}) {
  if (!supplements || supplements.length === 0) return null;

  return (
    <div className="space-y-3">
      {supplements.map((supplement, index) => (
        <div
          key={supplement.id ?? index}
          className="rounded-[6px] border border-line bg-surface-2 px-3 py-2.5"
        >
          <SupplementBody supplement={supplement} />
        </div>
      ))}
    </div>
  );
}
