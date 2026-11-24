"use client";

import { useRef, useState } from "react";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { ImageLightbox } from "@/components/tutorial/image-lightbox";
import { clampMaxWidth } from "@/lib/media";

/**
 * 可放大图片（M14.1 / M15.2）
 *
 * - 点击图片打开全屏 overlay；Esc / 关闭按钮 / 点背景关闭
 * - role=dialog + aria-modal，关闭后焦点回到触发按钮
 * - 题干图与选项图共用 ImageLightbox，但触发按钮仍由各自负责，避免嵌套 button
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

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`放大查看：${media.alt}`}
        className="block w-full cursor-zoom-in rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <img
          src={src}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          className="mx-auto block h-auto max-w-full"
          style={{ maxWidth: clampMaxWidth(media.maxWidth) }}
        />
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
