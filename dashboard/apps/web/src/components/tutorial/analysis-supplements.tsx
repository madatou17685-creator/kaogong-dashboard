import type { RawAnalysisSupplement, RawRichParagraph } from "@kg/tutorial";
import { AnalysisSupplementMedia } from "@/components/tutorial/analysis-supplement-media";
import { HighlightedParagraph, HighlightedRichText } from "@/components/tutorial/hint-highlight-context";

/**
 * 解析补充块（T9.6 / M14.1）
 *
 * 站方实际字段：title / lines / embeddedMedia / insertAfterLine；
 * 兼容 layout: media-left | media-right | float-right。
 * 只有 layout 为 float-right 时图片右浮动、文字环绕；其他 layout 保持原渲染。
 */

function isParagraphs(
  content: NonNullable<RawAnalysisSupplement["content"]>,
): content is RawRichParagraph[] {
  return Array.isArray(content[0]);
}

function SupplementBody({
  supplement,
  tutorialKey,
}: {
  supplement: RawAnalysisSupplement;
  tutorialKey?: string;
}) {
  const media = supplement.embeddedMedia ?? supplement.media;
  const title =
    typeof supplement.title === "string" ? (
      <p className="text-xs font-medium text-ink">{supplement.title}</p>
    ) : supplement.title ? (
      <p className="text-xs font-medium text-ink">
        <HighlightedRichText tokens={supplement.title} tutorialKey={tutorialKey} />
      </p>
    ) : null;

  const lines = (
    <div className="space-y-1.5">
      {supplement.lines?.map((line, index) => (
        <HighlightedParagraph key={index} tokens={line} tutorialKey={tutorialKey} />
      ))}
      {supplement.content
        ? isParagraphs(supplement.content)
          ? supplement.content.map((paragraph, index) => (
              <HighlightedParagraph key={index} tokens={paragraph} tutorialKey={tutorialKey} />
            ))
          : (
              <HighlightedParagraph tokens={supplement.content} tutorialKey={tutorialKey} />
            )
        : null}
    </div>
  );

  if (supplement.layout === "float-right" && media) {
    return (
      <div className="space-y-2 overflow-hidden">
        {title}
        <div className="float-right mb-2 ml-3 w-[45%] max-w-[260px]">
          <AnalysisSupplementMedia media={media} tutorialKey={tutorialKey} />
        </div>
        {lines}
        <div className="clear-both" />
      </div>
    );
  }

  if (supplement.layout === "media-left" || supplement.layout === "media-right") {
    const mediaFirst = supplement.layout === "media-left";
    return (
      <div className="grid gap-3 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <div className={mediaFirst ? "" : "md:order-2"}>
          {media ? (
            <AnalysisSupplementMedia media={media} tutorialKey={tutorialKey} />
          ) : null}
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
      {media ? (
        <div className="mt-2">
          <AnalysisSupplementMedia media={media} tutorialKey={tutorialKey} />
        </div>
      ) : null}
    </div>
  );
}

export function AnalysisSupplements({
  supplements,
  tutorialKey,
}: {
  supplements?: RawAnalysisSupplement[];
  tutorialKey?: string;
}) {
  if (!supplements || supplements.length === 0) return null;

  return (
    <div className="space-y-3">
      {supplements.map((supplement, index) => (
        <div
          key={supplement.id ?? index}
          className="riso-sheet-2 px-3 py-2.5"
        >
          <SupplementBody supplement={supplement} tutorialKey={tutorialKey} />
        </div>
      ))}
    </div>
  );
}
