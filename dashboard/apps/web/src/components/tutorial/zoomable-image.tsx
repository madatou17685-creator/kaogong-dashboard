"use client";

import { useRef, useState } from "react";
import { ZoomIn } from "lucide-react";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { ImageLightbox } from "@/components/tutorial/image-lightbox";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";

const BITMAP_EXT_RE = /\.(?:png|jpe?g|webp)(?:[?#].*)?$/iu;

function isBlendableBitmap(media: RawMedia, resolvedSrc: string): boolean {
  if (media.mediaType === "image/svg+xml") return false;
  if (/\.svg(?:[?#].*)?$/iu.test(resolvedSrc)) return false;
  if (
    media.mediaType === "image/png" ||
    media.mediaType === "image/jpeg" ||
    media.mediaType === "image/webp"
  ) {
    return true;
  }
  return BITMAP_EXT_RE.test(resolvedSrc);
}

/**
 * 可放大图片（M14.1 / M15.2 / B5）
 *
 * - 点击图片打开全屏 overlay；Esc / 关闭按钮 / 点背景关闭
 * - role=dialog + aria-modal，关闭后焦点回到触发按钮
 * - 仅对兼容白底位图启用 `.media-bitmap-blend` 融底，绝不对 SVG 误加或使用 invert
 */
export function ZoomableImage({
  media,
  tutorialKey = "ziliaofenxi",
}: {
  media: RawMedia;
  tutorialKey?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const src = toAssetUrl(media.src, tutorialKey);
  const blendBitmap = isBlendableBitmap(media, src);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`放大查看：${media.alt}`}
        className="group relative block w-full cursor-zoom-in rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <img
          src={src}
          alt={media.alt}
          loading={media.mediaType === "image/svg+xml" || src.endsWith(".svg") ? "eager" : "lazy"}
          decoding="async"
          className={cn(
            "mx-auto block h-auto max-w-full",
            blendBitmap && "media-bitmap-blend",
          )}
          style={{ maxWidth: clampMaxWidth(media.maxWidth) }}
        />
        <span
          aria-hidden
          className="mt-1.5 flex justify-end"
        >
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted transition-colors group-hover:border-accent/50 group-hover:text-accent">
            <ZoomIn className="size-3" />
            <span className="sm:hidden">放大</span>
            <span className="hidden sm:inline">点击放大</span>
          </span>
        </span>
      </button>

      <ImageLightbox
        open={open}
        media={media}
        tutorialKey={tutorialKey}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
      />
    </>
  );
}
