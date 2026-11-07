"use client";

import { createContext, Fragment, useContext, useMemo } from "react";
import {
  buildShenlunAnnotationSegments,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
} from "@/lib/shenlun-annotation";

const EMPTY_ANNOTATIONS: readonly ShenlunAnnotation[] = Object.freeze([]);

/** auto：由 surface 按视口断点决定；anchored 用于桌面 aside；bottom 用于抽屉/窄屏。 */
export type ShenlunAnnotationPresentation = "anchored" | "bottom" | "auto";

export interface PendingShenlunAnnotationSelection {
  materialId: string;
  paragraphId: string;
  start: number;
  end: number;
  quote: string;
  rect: DOMRect | null;
}

export interface ShenlunAnnotationContextValue {
  ready: boolean;
  storageError: string | null;
  annotations: readonly ShenlunAnnotation[];
  byParagraph: ReadonlyMap<string, readonly ShenlunAnnotation[]>;
  openEditor: (annotationId: string) => void;
  /** 返回是否找到了当前 DOM 中的段落 */
  locateAnnotation: (annotationId: string) => boolean;
}

const ShenlunAnnotationContext =
  createContext<ShenlunAnnotationContextValue | null>(null);

export function useShenlunAnnotationContext(): ShenlunAnnotationContextValue {
  const value = useContext(ShenlunAnnotationContext);
  if (!value) {
    throw new Error("ShenlunAnnotatedText 必须在 ShenlunAnnotationSurface 内使用");
  }
  return value;
}

export function ShenlunAnnotationProvider({
  value,
  children,
}: {
  value: ShenlunAnnotationContextValue;
  children: React.ReactNode;
}) {
  return (
    <ShenlunAnnotationContext.Provider value={value}>
      {children}
    </ShenlunAnnotationContext.Provider>
  );
}

const COLOR_CLASSES: Record<ShenlunAnnotationColor, string> = {
  accent:
    "bg-accent/15 text-ink underline decoration-accent/70 decoration-2 underline-offset-2",
  warning:
    "bg-warning/15 text-ink underline decoration-warning/70 decoration-2 decoration-dashed underline-offset-2",
  negative:
    "bg-negative/15 text-ink underline decoration-negative/70 decoration-2 decoration-dotted underline-offset-2",
};

const NOTE_DOT_CLASS =
  "after:ml-0.5 after:inline-block after:size-1 after:rounded-full after:bg-current after:align-super after:no-underline after:content-['']";

/**
 * 段落内批注渲染。
 *
 * 只替换段落里的文字节点，不增加任何可见文字；备注用小圆点（CSS ::after）
 * 标记在主批注末尾，避免破坏 `Range.toString()` 的 offset。
 */
export function ShenlunAnnotatedText({
  paragraphId,
  text,
}: {
  paragraphId: string;
  text: string;
}) {
  const { ready, byParagraph, openEditor } = useShenlunAnnotationContext();
  const annotations = byParagraph.get(paragraphId) ?? EMPTY_ANNOTATIONS;
  const segments = useMemo(
    () => buildShenlunAnnotationSegments(text, annotations),
    [text, annotations],
  );

  if (!ready || annotations.length === 0) return <>{text}</>;
  if (segments.every((segment) => segment.primaryId === null)) {
    return <>{text}</>;
  }

  return (
    <>
      {segments.map((segment) => {
        const key = `${segment.start}-${segment.end}`;
        if (segment.primaryId === null || segment.primaryColor === null) {
          return <Fragment key={key}>{segment.text}</Fragment>;
        }
        const primaryId = segment.primaryId;
        return (
          <mark
            key={key}
            data-shenlun-annotation={primaryId}
            data-shenlun-annotation-ids={segment.annotationIds.join(",")}
            data-shenlun-annotation-note={
              segment.noteAtEnd ? "true" : undefined
            }
            data-shenlun-annotation-overlap={
              segment.annotationIds.length > 1 ? "true" : undefined
            }
            title={
              segment.primaryHasNote
                ? "点击查看 / 编辑批注"
                : "点击编辑高亮"
            }
            onClick={(event) => {
              event.stopPropagation();
              const selection = window.getSelection();
              if (selection && !selection.isCollapsed) return;
              openEditor(primaryId);
            }}
            className={[
              "cursor-pointer rounded-[2px]",
              COLOR_CLASSES[segment.primaryColor],
              segment.noteAtEnd ? NOTE_DOT_CLASS : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {segment.text}
          </mark>
        );
      })}
    </>
  );
}
