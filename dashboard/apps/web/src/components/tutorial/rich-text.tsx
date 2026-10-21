import type { ReactNode } from "react";
import type {
  RawRichParagraph,
  RawRichParagraphs,
  RawRichToken,
} from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial";
import { cn } from "@/lib/cn";

/**
 * 富文本 token 渲染（T9.4）
 *
 * - 只读 RSC，不把整页 JSON 序列化到客户端
 * - hintTerms 本轮只渲染虚线下划线，联动高亮在 T9.6
 * - markerId 只属于 material-highlight，T9.7 处理
 * - 未知 style 按普通文本渲染
 */

const STYLE_CLASSES: Record<string, string> = {
  strong: "font-semibold text-ink",
  highlight: "rounded bg-accent/15 px-0.5 text-ink",
  "color-blue": "text-accent",
  "color-green": "text-positive",
  "color-rose": "text-negative",
  "color-orange": "text-warning",
  "underline-wavy":
    "underline decoration-accent decoration-wavy underline-offset-4",
  "number-badge":
    "inline-flex items-baseline rounded border border-line bg-surface-2 px-1 tabular-nums text-ink",
};

const CONCEPT_BASE =
  "inline-flex items-baseline rounded-[4px] border border-line border-l-2 bg-surface-2 px-1 text-ink";

const CONCEPT_TONES: Record<string, string> = {
  "concept-blue": "border-l-accent",
  "concept-cyan": "border-l-accent",
  "concept-teal": "border-l-accent",
  "concept-purple": "border-l-accent",
  "concept-green": "border-l-positive",
  "concept-lime": "border-l-positive",
  "concept-amber": "border-l-warning",
  "concept-orange": "border-l-warning",
  "concept-rose": "border-l-negative",
  "concept-red": "border-l-negative",
};

function hintClass(token: RawRichToken): string {
  if (token.hideHintUnderline || !token.hintTerms?.length) return "";
  return "underline decoration-dotted decoration-muted/70 underline-offset-2";
}

function TokenMedia({ token }: { token: RawRichToken }) {
  if (!token.media) return null;
  return (
    <span className="my-1 inline-block max-w-full rounded-xl border border-line bg-[#F8FAFC] p-1.5 align-middle">
      {/* 本地哈希图片；不做 next/image 二次优化（任务书 §8.6） */}
      <img
        src={toAssetUrl(token.media.src)}
        alt={token.media.alt}
        loading="lazy"
        decoding="async"
        className="mx-auto block h-auto max-w-full"
        style={token.media.maxWidth ? { maxWidth: token.media.maxWidth } : undefined}
      />
    </span>
  );
}

function Token({ token }: { token: RawRichToken }) {
  if (token.fraction) {
    return (
      <span className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.92em] leading-tight">
        <span className="px-1">
          <RichText tokens={token.fraction.numerator} />
        </span>
        <span className="w-full border-t border-ink/60 px-1 pt-px">
          <RichText tokens={token.fraction.denominator} />
        </span>
      </span>
    );
  }

  if (token.media) return <TokenMedia token={token} />;

  const conceptTone = token.style ? CONCEPT_TONES[token.style] : undefined;
  const className = cn(
    token.style ? STYLE_CLASSES[token.style] : undefined,
    conceptTone ? CONCEPT_BASE : undefined,
    conceptTone,
    hintClass(token),
  );

  if (!token.text) return null;

  if (className) {
    return (
      <span
        className={className}
        data-hint-terms={
          token.hintTerms?.length ? token.hintTerms.join("|") : undefined
        }
        title={token.hintTerms?.length ? `关联：${token.hintTerms.join("、")}` : undefined}
      >
        {token.text}
      </span>
    );
  }

  return <>{token.text}</>;
}

export function RichText({ tokens }: { tokens: RawRichToken[] }): ReactNode {
  return (
    <>
      {tokens.map((token, index) => (
        <Token key={index} token={token} />
      ))}
    </>
  );
}

export function RichParagraph({
  tokens,
  className,
}: {
  tokens: RawRichParagraph;
  className?: string;
}) {
  return (
    <p className={cn("text-[15px] leading-[1.9] text-ink", className)}>
      <RichText tokens={tokens} />
    </p>
  );
}

export function RichParagraphs({
  paragraphs,
  className,
  compact,
}: {
  paragraphs: RawRichParagraphs;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn(compact ? "space-y-1.5" : "space-y-2.5", className)}>
      {paragraphs.map((paragraph, index) => (
        <RichParagraph
          key={index}
          tokens={paragraph}
          className={compact ? "text-[13.5px] leading-[1.8]" : undefined}
        />
      ))}
    </div>
  );
}
