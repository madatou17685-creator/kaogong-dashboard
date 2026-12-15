"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { X } from "lucide-react";

/**
 * 图片灯箱（M15.2）
 *
 * 只负责遮罩层；触发按钮由调用方提供，避免把“放大”嵌套进“选择”按钮。
 * 打开时锁定 body 滚动、Esc 关闭、Tab 焦点锁；关闭后焦点回到触发按钮。
 */
export function ImageLightbox({
  open,
  media,
  tutorialKey = "ziliaofenxi",
  onClose,
  triggerRef,
}: {
  open: boolean;
  media: RawMedia;
  tutorialKey?: string;
  onClose: () => void;
  triggerRef?: { current: HTMLElement | null };
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const [rendered, setRendered] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const resetKey = `${open ? "1" : "0"}:${media.src}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setRendered(null);
  }

  const updateRenderedSize = () => {
    const image = imageRef.current;
    if (!image) return;
    const naturalWidth = image.naturalWidth;
    const naturalHeight = image.naturalHeight;
    if (naturalWidth <= 0 || naturalHeight <= 0) return;

    // 视口内留出 p-4 的 16px 边距；小图最多放大 4 倍，避免过度像素化。
    // 大图由 fit 自动缩到视口内；宽高按原比例计算，不裁切、不拉伸。
    const availableWidth = Math.max(1, window.innerWidth - 32);
    const availableHeight = Math.max(1, window.innerHeight - 32);
    const fitScale = Math.min(
      availableWidth / naturalWidth,
      availableHeight / naturalHeight,
    );
    if (!Number.isFinite(fitScale) || fitScale <= 0) return;
    const scale = fitScale >= 1.5 ? Math.min(fitScale, 4) : fitScale;

    setRendered({
      width: Math.max(1, Math.round(naturalWidth * scale)),
      height: Math.max(1, Math.round(naturalHeight * scale)),
    });
  };

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => updateRenderedSize());
    const onResize = () => updateRenderedSize();
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [open, media.src]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();

    const focusables = (): HTMLElement[] => {
      const dialog = dialogRef.current;
      if (!dialog) return [];
      return Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("aria-hidden"));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (
        event.shiftKey &&
        (active === first || !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    const triggerEl = triggerRef?.current ?? null;
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = triggerEl ?? previousFocus;
      target?.focus();
    };
  }, [open, triggerRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={media.alt}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="关闭放大图"
        className="riso-pill tap-control absolute right-4 top-4 inline-flex size-11 items-center justify-center bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <X className="size-5" aria-hidden />
      </button>
      <div
        className="overflow-hidden rounded-card border-2 border-line-strong bg-media-paper shadow-card"
        style={
          rendered
            ? { width: rendered.width, height: rendered.height }
            : { maxWidth: "95vw", maxHeight: "90dvh" }
        }
      >
        <img
          ref={imageRef}
          src={toAssetUrl(media.src, tutorialKey)}
          alt={media.alt}
          onLoad={updateRenderedSize}
          className="block h-full w-full object-contain"
        />
      </div>
    </div>,
    document.body,
  );
}
