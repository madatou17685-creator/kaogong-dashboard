"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Eraser, Pencil, Trash2, Undo2, X } from "lucide-react";
import {
  useTutorialProgress,
  type TutorialStroke,
} from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/**
 * 每题批注画布（T9.11）
 *
 * - 坐标 0–1 归一化，随卡片宽度缩放
 * - Pointer Events + touch-action:none
 * - 只保存有笔画的题；退出后只读显示
 */
export function AnnotationCanvas({
  blockId,
  editing,
  onExit,
}: {
  blockId: string;
  editing: boolean;
  onExit: () => void;
}) {
  const { progress, setAnnotation } = useTutorialProgress();
  const saved = progress.annotations[blockId]?.strokes ?? [];
  const savedKey = JSON.stringify(saved);

  const [strokes, setStrokes] = useState<TutorialStroke[]>(saved);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [tool, setTool] = useState<"brush" | "eraser">("brush");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<TutorialStroke[]>(saved);
  const activeRef = useRef<{
    stroke: TutorialStroke | null;
    erasing: boolean;
    changed: boolean;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setSize({
          width: Math.max(1, Math.round(rect.width)),
          height: Math.max(1, Math.round(rect.height)),
        });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!editing) {
      setStrokes(saved);
      strokesRef.current = saved;
    }
    // savedKey 只在外部进度变化时触发；编辑中不覆盖本地笔画
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockId, savedKey, editing]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onExit();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editing, onExit]);

  const draw = useCallback(
    (list: TutorialStroke[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const width = size.width;
      const height = size.height;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.lineCap = "round";
      context.lineJoin = "round";

      for (const stroke of list) {
        if (stroke.points.length < 2) continue;
        context.beginPath();
        context.strokeStyle = stroke.color;
        context.lineWidth = Math.max(1.5, stroke.width * width);
        stroke.points.forEach(([x, y], index) => {
          const px = x * width;
          const py = y * height;
          if (index === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        });
        context.stroke();
      }
    },
    [size.height, size.width],
  );

  useEffect(() => {
    draw(strokes);
  }, [draw, strokes, size.height, size.width]);

  const save = (next: TutorialStroke[]) => {
    const cleaned = next.filter((stroke) => stroke.points.length >= 2);
    setStrokes(cleaned);
    strokesRef.current = cleaned;
    setAnnotation(blockId, cleaned);
  };

  const pointFromEvent = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return [
      Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    ];
  };

  const eraseAt = (point: [number, number]) => {
    const radius = 0.025;
    const next = strokesRef.current.filter(
      (stroke) =>
        !stroke.points.some(
          ([x, y]) =>
            Math.hypot(x - point[0], y - point[1]) <= radius,
        ),
    );
    if (next.length !== strokesRef.current.length) {
      setStrokes(next);
      strokesRef.current = next;
      if (activeRef.current) activeRef.current.changed = true;
      draw(next);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!editing) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件/触屏边界下可能不支持捕获，不影响绘制
    }
    const point = pointFromEvent(event);
    if (!point) return;

    if (tool === "eraser") {
      activeRef.current = { stroke: null, erasing: true, changed: false };
      eraseAt(point);
      return;
    }

    const stroke: TutorialStroke = {
      points: [point],
      color: "#2DD4BF",
      width: 0.004,
    };
    activeRef.current = { stroke, erasing: false, changed: false };
    draw([...strokesRef.current, stroke]);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const active = activeRef.current;
    if (!editing || !active) return;
    const point = pointFromEvent(event);
    if (!point) return;

    if (active.erasing) {
      eraseAt(point);
      return;
    }

    const stroke = active.stroke;
    if (!stroke) return;
    const last = stroke.points[stroke.points.length - 1];
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.002) {
      return;
    }
    stroke.points.push(point);
    draw([...strokesRef.current, stroke]);
  };

  const finishPointer = () => {
    const active = activeRef.current;
    activeRef.current = null;
    if (!active) return;

    if (active.erasing) {
      if (active.changed) save(strokesRef.current);
      return;
    }

    if (active.stroke && active.stroke.points.length >= 2) {
      save([...strokesRef.current, active.stroke]);
    } else {
      draw(strokesRef.current);
    }
  };

  return (
    <div
      ref={containerRef}
      data-annotation-editing={editing ? "true" : undefined}
      className={cn(
        "pointer-events-none absolute inset-0 z-10",
        editing ? "pointer-events-auto" : "",
      )}
    >
      <canvas
        ref={canvasRef}
        aria-label="题目批注画布"
        className={cn(
          "h-full w-full",
          editing ? "cursor-crosshair touch-none" : "pointer-events-none",
        )}
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onPointerLeave={(event) => {
          if (event.buttons === 0) finishPointer();
        }}
      />

      {editing ? (
        <div className="pointer-events-auto absolute bottom-2 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-card border border-line bg-canvas/95 p-1">
          <button
            type="button"
            onClick={() => setTool("brush")}
            aria-pressed={tool === "brush"}
            aria-label="画笔"
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-[4px]",
              tool === "brush"
                ? "bg-accent/15 text-accent"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setTool("eraser")}
            aria-pressed={tool === "eraser"}
            aria-label="橡皮"
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-[4px]",
              tool === "eraser"
                ? "bg-negative/15 text-negative"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Eraser className="size-3.5" aria-hidden />
          </button>
          <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
          <button
            type="button"
            onClick={() => save(strokesRef.current.slice(0, -1))}
            aria-label="撤销"
            className="inline-flex size-7 items-center justify-center rounded-[4px] text-muted hover:bg-surface-2 hover:text-ink"
          >
            <Undo2 className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => save([])}
            aria-label="清空"
            className="inline-flex size-7 items-center justify-center rounded-[4px] text-muted hover:bg-surface-2 hover:text-negative"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
          <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
          <button
            type="button"
            onClick={onExit}
            aria-label="退出批注"
            className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-surface-2 px-2 text-[11px] text-ink"
          >
            <X className="size-3" aria-hidden />
            退出
          </button>
        </div>
      ) : null}
    </div>
  );
}
