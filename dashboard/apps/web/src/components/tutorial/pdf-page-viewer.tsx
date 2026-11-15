"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { cn } from "@/lib/cn";

export interface PdfPageEntry {
  id: string;
  src: string;
  alt: string;
  pageNumber: number;
  width?: number;
  height?: number;
}

type ScaleMode = "fit" | "100" | "150" | "200";

const SCALE_MODES: Array<{ value: ScaleMode; label: string }> = [
  { value: "fit", label: "适应宽度" },
  { value: "100", label: "100%" },
  { value: "150", label: "150%" },
  { value: "200", label: "200%" },
];

/**
 * 原稿全屏查看器（T10.2 / M38.4）
 *
 * 原生 <dialog> + showModal()：浏览器负责 inert、焦点包含、top layer、
 * Esc（cancel）与关闭后焦点回到触发元素；不再手写 role/aria-modal/焦点陷阱。
 *
 * - 适应宽度 / 100 / 150 / 200
 * - Esc 关闭、←/→ 切换本页原稿
 * - closedby="any" 支持点遮罩关闭，不支持时保留 onClick fallback
 */
export function PdfPageViewer({
  pages,
  initialIndex,
  tutorialKey,
  onClose,
}: {
  pages: PdfPageEntry[];
  initialIndex: number;
  tutorialKey: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState<ScaleMode>("fit");
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(false);

  const current = pages[index] ?? pages[0];

  const step = useCallback(
    (direction: 1 | -1) => {
      setIndex((value) => {
        if (pages.length === 0) return value;
        return (value + direction + pages.length) % pages.length;
      });
    },
    [pages.length],
  );

  const stepRef = useRef(step);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepRef.current(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepRef.current(1);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      closingRef.current = true;
      if (dialog.open) dialog.close();
      const trigger = triggerRef.current;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  if (!current) return null;

  const widthStyle =
    scale === "fit"
      ? "100%"
      : `${Math.round(((Number(scale) || 100) / 100) * 100)}%`;

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-label={`原稿第 ${current.pageNumber} 页`}
      data-pdf-viewer
      onCancel={(event) => {
        event.preventDefault();
        onCloseRef.current();
      }}
      onClose={() => {
        if (closingRef.current) return;
        onCloseRef.current();
      }}
      onClick={(event) => {
        // closedby 不支持时的兜底：点 dialog 自身（遮罩区）关闭。
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
      className="m-0 h-dvh max-h-none w-[100vw] max-w-none border-0 bg-black/90 p-0 text-white backdrop:bg-black/80"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 text-white">
          <div className="flex items-center gap-2 text-xs">
            <span className="num">
              原稿 p.{current.pageNumber}
              {pages.length > 1 ? ` · ${index + 1}/${pages.length}` : ""}
            </span>
            {pages.length > 1 ? (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="上一张原稿"
                  className="inline-flex size-7 items-center justify-center rounded-md hover:bg-white/10"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="下一张原稿"
                  className="inline-flex size-7 items-center justify-center rounded-md hover:bg-white/10"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {SCALE_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => setScale(mode.value)}
                aria-pressed={scale === mode.value}
                className={cn(
                  "rounded-md border px-2 py-1 text-xs",
                  scale === mode.value
                    ? "border-white/40 bg-white/15 text-white"
                    : "border-white/15 text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                {mode.label}
              </button>
            ))}
            <span className="mx-1 flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  setScale((value) =>
                    value === "200" ? "150" : value === "150" ? "100" : "fit",
                  )
                }
                aria-label="缩小"
                className="inline-flex size-7 items-center justify-center rounded-md hover:bg-white/10"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() =>
                  setScale((value) =>
                    value === "fit" ? "100" : value === "100" ? "150" : "200",
                  )
                }
                aria-label="放大"
                className="inline-flex size-7 items-center justify-center rounded-md hover:bg-white/10"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="关闭原稿查看器"
              className="inline-flex size-7 items-center justify-center rounded-md hover:bg-white/10"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-3">
          <div
            className="mx-auto"
            style={{ width: widthStyle, maxWidth: scale === "fit" ? "1100px" : "none" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={toAssetUrl(current.src, tutorialKey)}
              alt={current.alt}
              width={current.width}
              height={current.height}
              className="block h-auto w-full bg-media-paper"
              style={
                current.width && current.height
                  ? { aspectRatio: `${current.width} / ${current.height}` }
                  : undefined
              }
            />
          </div>
        </div>
      </div>
    </dialog>
  );
}
