"use client";

import { useRef, type RefObject } from "react";
import { GripVertical } from "lucide-react";

export function WorkspacePaneDivider({
  containerRef,
  splitPct,
  onChangeSplitPct,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  splitPct: number;
  onChangeSplitPct: (updater: (prev: number) => number) => void;
}) {
  const draggingRef = useRef(false);

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="调整左右栏宽度比例"
      aria-valuenow={splitPct}
      aria-valuemin={32}
      aria-valuemax={68}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          onChangeSplitPct((p) => Math.max(32, p - 2));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onChangeSplitPct((p) => Math.min(68, p + 2));
        } else if (e.key === "Home") {
          e.preventDefault();
          onChangeSplitPct(() => 32);
        } else if (e.key === "End") {
          e.preventDefault();
          onChangeSplitPct(() => 68);
        }
      }}
      onPointerDown={(e) => {
        draggingRef.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0) return;
        onChangeSplitPct(() =>
          Math.max(
            32,
            Math.min(68, Math.round(((e.clientX - rect.left) / rect.width) * 100)),
          ),
        );
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }}
      onPointerCancel={(e) => {
        draggingRef.current = false;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }}
      className="relative hidden w-2 touch-none select-none cursor-col-resize items-center justify-center bg-surface-2 hover:bg-riso-butter before:absolute before:inset-y-0 before:-inset-x-2.5 before:content-[''] lg:flex"
    >
      <GripVertical className="size-3 text-subtle" />
    </div>
  );
}
