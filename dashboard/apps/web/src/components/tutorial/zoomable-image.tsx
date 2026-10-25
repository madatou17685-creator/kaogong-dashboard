"use client";

import { useEffect, useRef, useState } from "react";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { X } from "lucide-react";
import { clampMaxWidth } from "@/lib/media";

/**
 * 可放大图片（M14.1）
 *
 * - 点击图片打开全屏 overlay；Esc / 关闭按钮 / 点背景关闭
 * - role=dialog + aria-modal，关闭后焦点回到触发按钮
 * - 只用于题干图；选项图不放大，避免与选中冲突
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const src = toAssetUrl(media.src, tutorialKey);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`放大查看：${media.alt}`}
        className="block w-full cursor-zoom-in rounded-[4px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={media.alt}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <button
            type="button"
            onClick={close}
            aria-label="关闭放大图"
            className="absolute right-4 top-4 inline-flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden />
          </button>
          <img
            src={src}
            alt={media.alt}
            className="max-h-[90vh] max-w-[95vw] rounded-lg border border-white/10 bg-[#F8FAFC] object-contain p-2"
          />
        </div>
      ) : null}
    </>
  );
}
