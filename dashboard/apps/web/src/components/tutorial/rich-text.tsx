import { Fragment, type ReactNode } from "react";
import type {
  RawRichParagraph,
  RawRichParagraphs,
  RawRichToken,
} from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";
import { normalizeTokens, tokenClass } from "@/components/tutorial/rich-text-styles";

/**
 * 富文本 token 渲染（服务端）
 *
 * - 普通正文保持 RSC；题目内部的联动高亮用 hint-highlight-context 的客户端版本
 * - fraction 用上下两行 + 横线
 * - 未知 style 按普通文本渲染
 */

function TokenMedia({
  token,
  courseKey,
}: {
  token: RawRichToken;
  courseKey?: string;
}) {
  if (!token.media) return null;
  // 显式传入 courseKey 时一律解析为 /tutorials/{key}/assets/...，避免嵌套路由或首页相对路径 404
  const src = courseKey
    ? toAssetUrl(token.media.src, courseKey)
    : token.media.src.startsWith("assets/")
      ? token.media.src
      : toAssetUrl(token.media.src);
  return (
    <span className="my-1 inline-block max-w-full rounded-card border border-line bg-media-paper p-1.5 align-middle">
      {/* 本地哈希图片；不做 next/image 二次优化（任务书 §8.6） */}
      <img
        src={src}
        alt={token.media.alt}
        loading="lazy"
        decoding="async"
        className="mx-auto block h-auto max-w-full"
        style={{ maxWidth: clampMaxWidth(token.media.maxWidth) }}
      />
    </span>
  );
}

function textWithBreaks(text: string): ReactNode {
  if (!text.includes("\n")) return text;
  return text.split("\n").map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? <br /> : null}
      {part}
    </Fragment>
  ));
}

function Token({
  token,
  courseKey,
}: {
  token: RawRichToken;
  courseKey?: string;
}) {
  if (token.fraction) {
    return (
      <span className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.92em] leading-tight">
        <span className="px-1">
          <RichText tokens={token.fraction.numerator} courseKey={courseKey} />
        </span>
        <span className="w-full border-t border-ink/60 px-1 pt-px">
          <RichText tokens={token.fraction.denominator} courseKey={courseKey} />
        </span>
      </span>
    );
  }

  if (token.media) return <TokenMedia token={token} courseKey={courseKey} />;
  if (!token.text) return null;

  const className = tokenClass(token);

  if (className) {
    return (
      <span
        className={className}
        data-hint-terms={
          token.hintTerms?.length ? token.hintTerms.join("|") : undefined
        }
        title={
          token.hintTerms?.length ? `关联：${token.hintTerms.join("、")}` : undefined
        }
      >
        {textWithBreaks(token.text)}
      </span>
    );
  }

  return <>{textWithBreaks(token.text)}</>;
}

export function RichText({
  tokens,
  courseKey,
}: {
  tokens: RawRichToken[];
  courseKey?: string;
}): ReactNode {
  return (
    <>
      {normalizeTokens(tokens).map((token, index) => (
        <Token key={index} token={token} courseKey={courseKey} />
      ))}
    </>
  );
}

export function RichParagraph({
  tokens,
  className,
  courseKey,
}: {
  tokens: RawRichParagraph;
  className?: string;
  courseKey?: string;
}) {
  return (
    <p
      className={cn(
        "text-[length:calc(15px*var(--wb-scale,1))] leading-[1.9] text-ink",
        className,
      )}
    >
      <RichText tokens={tokens} courseKey={courseKey} />
    </p>
  );
}

export function RichParagraphs({
  paragraphs,
  className,
  compact,
  courseKey,
}: {
  paragraphs: RawRichParagraphs;
  className?: string;
  compact?: boolean;
  courseKey?: string;
}) {
  return (
    <div className={cn(compact ? "space-y-1.5" : "space-y-2.5", className)}>
      {paragraphs.map((paragraph, index) => (
        <RichParagraph
          key={index}
          tokens={paragraph}
          courseKey={courseKey}
          className={
            compact
              ? "text-[length:calc(13.5px*var(--wb-scale,1))] leading-[1.8]"
              : undefined
          }
        />
      ))}
    </div>
  );
}
