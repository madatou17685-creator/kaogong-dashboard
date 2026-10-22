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
 * 原稿全屏查看器（T10.2）
 *
 * - 适应宽度 / 100 / 150 / 200
 * - Esc 关闭、←/→ 切换本页原稿、Tab 焦点锁、body 滚动锁
 * - 带 role="dialog" aria-modal="true"，阅读器工具栏检测到后不再抢翻页键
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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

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

  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (event.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, step]);

  if (!current) return null;

  const widthStyle =
    scale === "fit"
      ? "100%"
      : `${Math.round(((Number(scale) || 100) / 100) * 100)}%`;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black/90">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`原稿第 ${current.pageNumber} 页`}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 text-white">
          <div className="flex items-center gap-2 text-xs">
            <span className="tabular-nums">
              原稿 p.{current.pageNumber}
              {pages.length > 1 ? ` · ${index + 1}/${pages.length}` : ""}
            </span>
            {pages.length > 1 ? (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="上一张原稿"
                  className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-white/10"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="下一张原稿"
                  className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-white/10"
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
                  "rounded-[4px] border px-2 py-1 text-[11px]",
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
                className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-white/10"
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
                className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-white/10"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="关闭原稿查看器"
              className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-white/10"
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
              className="block h-auto w-full bg-white"
              style={
                current.width && current.height
                  ? { aspectRatio: `${current.width} / ${current.height}` }
                  : undefined
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
