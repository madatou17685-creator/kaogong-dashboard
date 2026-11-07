"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Pencil } from "lucide-react";
import {
  resolveShenlunAnnotationRange,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
  type ShenlunAnnotationParagraphMeta,
} from "@/lib/shenlun-annotation";
import { useShenlunAnnotationContext } from "@/components/shenlun/shenlun-annotation-context";

const COLOR_DOTS: Record<ShenlunAnnotationColor, string> = {
  accent: "bg-accent",
  warning: "bg-warning",
  negative: "bg-negative",
};

const COLOR_LABELS: Record<ShenlunAnnotationColor, string> = {
  accent: "重点",
  warning: "问题",
  negative: "风险",
};

interface AnnotationListItem {
  annotationId: string;
  quote: string;
  note: string;
  color: ShenlunAnnotationColor;
  paragraphId: string;
  meta: ShenlunAnnotationParagraphMeta | undefined;
  stale: boolean;
  sortMaterial: number;
  sortParagraph: number;
  sortStart: number;
}

function buildItems(
  annotations: readonly ShenlunAnnotation[],
  paragraphMeta: ReadonlyMap<string, ShenlunAnnotationParagraphMeta>,
): AnnotationListItem[] {
  return annotations
    .map((annotation) => {
      const meta = paragraphMeta.get(annotation.paragraphId);
      return {
        annotationId: annotation.annotationId,
        quote: annotation.quote,
        note: annotation.note,
        color: annotation.color,
        paragraphId: annotation.paragraphId,
        meta,
        stale:
          !meta ||
          resolveShenlunAnnotationRange(meta.text, annotation) === null,
        sortMaterial: meta?.materialOrdinal ?? Number.MAX_SAFE_INTEGER,
        sortParagraph: meta?.paragraphIndex ?? Number.MAX_SAFE_INTEGER,
        sortStart: annotation.start,
      };
    })
    .sort((left, right) => {
      if (left.sortMaterial !== right.sortMaterial) {
        return left.sortMaterial - right.sortMaterial;
      }
      if (left.sortParagraph !== right.sortParagraph) {
        return left.sortParagraph - right.sortParagraph;
      }
      if (left.sortStart !== right.sortStart) {
        return left.sortStart - right.sortStart;
      }
      return left.annotationId.localeCompare(right.annotationId);
    });
}

/**
 * 材料栏顶部的批注计数 / 列表。
 *
 * 列表按「资料 → 段 → 字符位置」排序；点主区域定位并闪烁原文，
 * 点「编辑」打开备注卡。失效批注保留在列表里，允许删除。
 */
export function ShenlunAnnotationHeader({
  paragraphMeta,
}: {
  paragraphMeta: ReadonlyMap<string, ShenlunAnnotationParagraphMeta>;
}) {
  const { annotations, storageError, locateAnnotation, openEditor } =
    useShenlunAnnotationContext();
  const [listOpen, setListOpen] = useState(false);
  const items = useMemo(
    () => buildItems(annotations, paragraphMeta),
    [annotations, paragraphMeta],
  );

  return (
    <div
      data-shenlun-annotation-ui
      data-shenlun-annotation-header
      className="rounded-lg border border-line bg-surface-2 px-2.5 py-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-2xs leading-4 text-subtle">
          选中原文可高亮 / 写批注
        </p>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={() => setListOpen((value) => !value)}
            aria-expanded={listOpen}
            data-shenlun-annotation-count
            className="inline-flex min-h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-2xs text-muted hover:text-ink"
          >
            本题批注
            <span className="num text-ink">{items.length}</span>
            {listOpen ? (
              <ChevronUp className="size-3" aria-hidden />
            ) : (
              <ChevronDown className="size-3" aria-hidden />
            )}
          </button>
        ) : null}
      </div>

      {storageError ? (
        <p
          data-shenlun-annotation-storage-error
          className="mt-1.5 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-2xs leading-4 text-warning"
        >
          {storageError}
        </p>
      ) : null}

      {listOpen && items.length > 0 ? (
        <ul
          data-shenlun-annotation-list
          aria-label="本题批注列表"
          className="mt-2 max-h-[45vh] space-y-1.5 overflow-y-auto border-t border-line pt-2"
        >
          {items.map((item) => {
            const label = item.meta
              ? `${item.meta.materialLabel} · 第 ${item.meta.paragraphIndex} 段${
                  item.stale ? " · 原文已更新" : ""
                }`
              : `${item.paragraphId} · 原文已更新`;
            return (
              <li
                key={item.annotationId}
                data-shenlun-annotation-item={item.annotationId}
                className="rounded-md border border-line bg-surface px-2 py-1.5"
              >
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className={`mt-1 size-2 shrink-0 rounded-full ${COLOR_DOTS[item.color]}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (locateAnnotation(item.annotationId)) {
                        setListOpen(false);
                      }
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block text-2xs text-subtle">
                      {label} · {COLOR_LABELS[item.color]}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-ink">
                      「{item.quote}」
                    </span>
                    {item.note ? (
                      <span className="mt-0.5 line-clamp-2 block text-2xs leading-4 text-muted">
                        {item.note}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openEditor(item.annotationId);
                      setListOpen(false);
                    }}
                    aria-label={`编辑批注：${item.quote.slice(0, 20)}`}
                    className="inline-flex min-h-7 shrink-0 items-center gap-0.5 rounded-md border border-line px-1.5 text-2xs text-muted hover:border-accent/40 hover:text-ink"
                  >
                    <Pencil className="size-3" aria-hidden />
                    编辑
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
