"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Maximize2 } from "lucide-react";
import type { RawPdfPageBlock } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { scrollIntoViewSafe } from "@/lib/motion";
import {
  PdfPageViewer,
  type PdfPageEntry,
} from "@/components/tutorial/pdf-page-viewer";

/**
 * 原稿页块（T10.2）
 *
 * - 默认折叠，避免长文段被原稿缩略图打断
 * - 展开后显示整页扫描（含手写批注），可全屏查看
 * - src 一律经 toAssetUrl(src, tutorialKey)；不接受 rich-text / option.media 图片
 * - width/height 写在 img 上，避免加载抖动
 */
export function PdfPageBlock({
  block,
  tutorialKey,
  group = [],
}: {
  block: RawPdfPageBlock;
  tutorialKey: string;
  group?: PdfPageEntry[];
}) {
  const [open, setOpen] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ pageNumber?: number }>).detail;
      if (!detail || detail.pageNumber !== block.pageNumber) return;
      if (detailsRef.current) {
        detailsRef.current.open = true;
        scrollIntoViewSafe(detailsRef.current, { block: "start" });
      }
      setOpen(true);
    };
    document.addEventListener("kg:open-pdf-page", handler);
    return () => document.removeEventListener("kg:open-pdf-page", handler);
  }, [block.pageNumber]);

  const entries: PdfPageEntry[] =
    group.length > 0
      ? group
      : [
          {
            id: block.id,
            src: block.src,
            alt: block.alt,
            pageNumber: block.pageNumber,
            width: block.width,
            height: block.height,
          },
        ];
  const initialIndex = Math.max(
    0,
    entries.findIndex((entry) => entry.id === block.id),
  );

  const caption =
    typeof block.caption === "string" ? (
      <span>{block.caption}</span>
    ) : Array.isArray(block.caption) ? (
      <RichParagraph tokens={block.caption} />
    ) : null;

  const title = `${block.title ?? "原稿对照"} · p.${block.pageNumber}${
    block.sourceLabel ? ` · ${block.sourceLabel}` : ""
  }`;

  return (
    <figure
      data-pdf-page={block.id}
      data-pdf-page-number={block.pageNumber}
      className="rounded-card border border-line bg-surface"
    >
      <figcaption className="sr-only">{title}</figcaption>

      <details ref={detailsRef} className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs text-subtle hover:text-ink">
          <span className="min-w-0">
            {title}
            <span className="ml-2 text-2xs text-subtle">
              默认折叠 · 点击展开
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-2xs text-muted">
            展开
            <ChevronDown
              className="size-3 transition-transform motion-reduce:transition-none group-open:rotate-180"
              aria-hidden
            />
          </span>
        </summary>

        <div className="border-t border-line p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-subtle">
              原稿 p.{block.pageNumber}（含手写批注）
            </p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              <Maximize2 className="size-3" aria-hidden />
              全屏查看
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`打开原稿第 ${block.pageNumber} 页全屏`}
            className="block w-full overflow-hidden rounded-lg border border-line bg-media-paper text-left"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={toAssetUrl(block.src, tutorialKey)}
              alt={block.alt}
              width={block.width}
              height={block.height}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
              style={
                block.width && block.height
                  ? { aspectRatio: `${block.width} / ${block.height}` }
                  : undefined
              }
            />
          </button>

          {caption ? (
            <div className="mt-2 text-xs leading-5 text-muted">{caption}</div>
          ) : null}
        </div>
      </details>

      {open ? (
        <PdfPageViewer
          pages={entries}
          initialIndex={initialIndex}
          tutorialKey={tutorialKey}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </figure>
  );
}
