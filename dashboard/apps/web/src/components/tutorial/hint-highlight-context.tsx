"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { RawRichParagraph, RawRichToken } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";
import { isMarkerActive, splitHighlight } from "@/lib/hint-highlight";
import { normalizeTokens, tokenClass } from "@/components/tutorial/rich-text-styles";

/**
 * hintTerms 联动高亮（T9.6）
 *
 * 作用域由调用方决定：QuestionCard 把整道题包进 Provider，
 * 题干 / 题干表 / 选项 / 解析里的 HighlightedRichText 共享 activeTerms。
 * 普通正文不经过这里，仍是 RSC。
 */

interface HintHighlightValue {
  activeTerms: string[];
  setActiveTerms: (terms: string[]) => void;
  clear: () => void;
}

const EMPTY_VALUE: HintHighlightValue = {
  activeTerms: [],
  setActiveTerms: () => undefined,
  clear: () => undefined,
};

const HintHighlightContext = createContext<HintHighlightValue>(EMPTY_VALUE);

export function HintHighlightProvider({ children }: { children: ReactNode }) {
  const [activeTerms, setActiveTerms] = useState<string[]>([]);

  const value = useMemo<HintHighlightValue>(
    () => ({
      activeTerms,
      setActiveTerms,
      clear: () => setActiveTerms([]),
    }),
    [activeTerms],
  );

  return (
    <HintHighlightContext.Provider value={value}>
      {children}
    </HintHighlightContext.Provider>
  );
}

export function useHintHighlight(): HintHighlightValue {
  return useContext(HintHighlightContext);
}

const MARKER_TONES: Record<string, string> = {
  rose: "border-negative/50 bg-negative/15 text-negative",
  red: "border-negative/50 bg-negative/15 text-negative",
  green: "border-positive/50 bg-positive/15 text-positive",
  lime: "border-positive/50 bg-positive/15 text-positive",
  blue: "border-accent/50 bg-accent/15 text-accent",
  cyan: "border-accent/50 bg-accent/15 text-accent",
  teal: "border-accent/50 bg-accent/15 text-accent",
  purple: "border-warning/50 bg-warning/15 text-warning",
  amber: "border-warning/50 bg-warning/15 text-warning",
  orange: "border-warning/50 bg-warning/15 text-warning",
};

export interface MarkerOptions {
  activeMarkerId?: string | null;
  onMarkerClick?: (markerId: string) => void;
}

function markerLabel(markerId: string): string {
  return /\d+/.exec(markerId)?.[0] ?? "•";
}

function TokenMedia({
  token,
  tutorialKey,
}: {
  token: RawRichToken;
  tutorialKey?: string;
}) {
  if (!token.media) return null;
  return (
    <span className="my-1 inline-block max-w-full rounded-card border border-line bg-media-paper p-1.5 align-middle">
      <img
        src={toAssetUrl(token.media.src, tutorialKey)}
        alt={token.media.alt}
        loading="lazy"
        decoding="async"
        className="mx-auto block h-auto max-w-full"
        style={{ maxWidth: clampMaxWidth(token.media.maxWidth) }}
      />
    </span>
  );
}

function HighlightedSegments({
  text,
  terms,
}: {
  text: string;
  terms: string[];
}) {
  return (
    <>
      {splitHighlight(text, terms).map((segment, index) =>
        segment.hit ? (
          <mark
            key={index}
            className="rounded bg-accent/25 px-0.5 text-ink"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function MarkerBadge({
  token,
  marker,
}: {
  token: RawRichToken;
  marker: MarkerOptions;
}) {
  if (!token.markerId) return null;
  const markerId = token.markerId;
  const tone = MARKER_TONES[token.markerTone ?? ""] ?? "border-accent/50 bg-accent/15 text-accent";
  const active = marker.activeMarkerId === markerId;

  return (
    <sup className="ml-0.5 align-super">
      <button
        type="button"
        data-inline-trigger
        onClick={() => marker.onMarkerClick?.(markerId)}
        data-marker-id={markerId}
        aria-label={`定位标记 ${markerId}`}
        className={cn(
          "inline-flex h-4 min-w-[1.15rem] cursor-pointer items-center justify-center rounded-[4px] border px-1 text-[11px] font-semibold leading-none num",
          tone,
          active ? "ring-2 ring-accent/50" : "",
        )}
      >
        {markerLabel(markerId)}
      </button>
    </sup>
  );
}

function Token({
  token,
  marker,
  tutorialKey,
}: {
  token: RawRichToken;
  marker: MarkerOptions;
  tutorialKey?: string;
}) {
  const { activeTerms, setActiveTerms, clear } = useHintHighlight();

  if (token.fraction) {
    return (
      <span className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.92em] leading-tight">
        <span className="px-1">
          <HighlightedRichText
            tokens={token.fraction.numerator}
            marker={marker}
            tutorialKey={tutorialKey}
          />
        </span>
        <span className="w-full border-t border-ink/60 px-1 pt-px">
          <HighlightedRichText
            tokens={token.fraction.denominator}
            marker={marker}
            tutorialKey={tutorialKey}
          />
        </span>
      </span>
    );
  }

  if (token.media) return <TokenMedia token={token} tutorialKey={tutorialKey} />;
  if (!token.text) return null;

  const active = isMarkerActive(marker.activeMarkerId, token.markerId);
  const className = cn(tokenClass(token), active ? "rounded bg-accent/10" : "");

  if (token.hintTerms && token.hintTerms.length > 0) {
    return (
      <span className={className}>
        <button
          type="button"
          data-inline-trigger
          data-hint-terms={token.hintTerms.join("|")}
          className="inline cursor-help border-0 bg-transparent p-0 [font:inherit]"
          onMouseEnter={() => setActiveTerms(token.hintTerms ?? [])}
          onMouseLeave={clear}
          onFocus={() => setActiveTerms(token.hintTerms ?? [])}
          onBlur={clear}
          onClick={() => setActiveTerms(token.hintTerms ?? [])}
        >
          <HighlightedSegments text={token.text} terms={activeTerms} />
        </button>
        <MarkerBadge token={token} marker={marker} />
      </span>
    );
  }

  return (
    <span className={className}>
      <HighlightedSegments text={token.text} terms={activeTerms} />
      <MarkerBadge token={token} marker={marker} />
    </span>
  );
}

export function HighlightedRichText({
  tokens,
  marker = {},
  tutorialKey,
}: {
  tokens: RawRichToken[] | string;
  marker?: MarkerOptions;
  tutorialKey?: string;
}): ReactNode {
  return (
    <>
      {normalizeTokens(tokens).map((token, index) => (
        <Token
          key={index}
          token={token}
          marker={marker}
          tutorialKey={tutorialKey}
        />
      ))}
    </>
  );
}

export function HighlightedParagraph({
  tokens,
  className,
  marker,
  tutorialKey,
}: {
  tokens: RawRichParagraph;
  className?: string;
  marker?: MarkerOptions;
  tutorialKey?: string;
}) {
  return (
    <p
      className={cn(
        "text-[length:calc(13.5px*var(--wb-scale,1))] leading-[1.8] text-ink",
        className,
      )}
    >
      <HighlightedRichText
        tokens={tokens}
        marker={marker}
        tutorialKey={tutorialKey}
      />
    </p>
  );
}
