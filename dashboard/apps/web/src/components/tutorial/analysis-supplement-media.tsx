"use client";

import { useRef, useState } from "react";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { ImageLightbox } from "@/components/tutorial/image-lightbox";

/**
 * 解析补充图（M35.3）
 *
 * 默认只显示缩略图，点击「查看解析图」的缩略图按钮打开 ImageLightbox；
 * 不再把整张解析图常驻在解析正文里。题干图/选项图沿用各自灯箱。
 */
export function AnalysisSupplementMedia({
  media,
  tutorialKey,
}: {
  media: RawMedia;
  tutorialKey?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const caption =
    typeof media.caption === "string" && media.caption.trim().length > 0
      ? media.caption
      : null;

  return (
    <figure className="min-w-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`放大查看：解析图 ${media.alt}`}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-card border border-line bg-media-paper p-1.5 text-left"
      >
        <img
          src={toAssetUrl(media.src, tutorialKey ?? "ziliaofenxi")}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          className="mx-auto block h-auto max-h-40 w-auto max-w-full object-contain"
        />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-control border border-line-strong bg-surface/95 px-2 py-0.5 text-2xs font-medium text-ink">
          查看解析图
        </span>
      </button>
      {caption ? (
        <figcaption className="mt-1.5 text-center text-2xs leading-5 text-muted">
          {caption}
        </figcaption>
      ) : null}

      {open ? (
        <ImageLightbox
          open
          media={media}
          tutorialKey={tutorialKey}
          onClose={() => setOpen(false)}
          triggerRef={triggerRef}
        />
      ) : null}
    </figure>
  );
}
