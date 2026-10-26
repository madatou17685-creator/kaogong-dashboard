"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Eraser, Pencil, Redo2, Trash2, Undo2, X } from "lucide-react";
import {
  INK_DEFAULT_COLOR,
  INK_DEFAULT_WIDTH,
  INK_MIN_POINT_DISTANCE,
  INK_REFERENCE_WIDTH,
  buildInkPath,
  clampPressure,
  decimateStroke,
  prepareStrokes,
  resolveAspect,
  smoothPressure,
  type TutorialStroke,
} from "@/lib/annotation/ink";
import {
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
  type InkHistory,
} from "@/lib/annotation/history";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/**
 * 每题批注（T9.11b）
 *
 * - 已保存笔画：每条一个 memo 化 <path>，d 由 buildInkPath 计算
 * - 当前笔画：一个 <path>，rAF 里只改 d
 * - 输入层：透明 div，Pointer Events；笔/鼠标书写，手机触屏兜底
 * - 坐标：x/宽、y/宽（v2）；旧数据按 aspect 迁移
 * - 只保存有笔画的题；localStorage key 不变
 */

type AnnotationTool = "brush" | "eraser";

type Point = [number, number];

interface ActiveStroke {
  pointerId: number;
  tool: AnnotationTool;
  rect: DOMRect;
  stroke: TutorialStroke | null;
  lastPressure: number;
  raf: number | null;
  changed: boolean;
}

const InkStrokePath = memo(function InkStrokePath({
  stroke,
}: {
  stroke: TutorialStroke;
}) {
  const d = useMemo(() => buildInkPath(stroke), [stroke]);
  return <path data-ink-stroke fill={stroke.color} d={d} />;
});
InkStrokePath.displayName = "InkStrokePath";

function pointFromClient(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): Point | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = (clientX - rect.left) / rect.width;
  const maxY = rect.height / rect.width;
  const y = (clientY - rect.top) / rect.width;
  return [
    Math.min(1, Math.max(0, x)),
    Math.min(maxY, Math.max(0, y)),
  ];
}

function aspectFromRect(rect: DOMRect): number | undefined {
  if (rect.width > 0 && rect.height > 0) return rect.height / rect.width;
  return undefined;
}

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
  const annotation = progress.annotations[blockId];
  const savedStrokes = annotation?.strokes;
  const savedAspect = annotation?.aspect;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [strokes, setStrokes] = useState<TutorialStroke[]>([]);
  const [history, setHistory] = useState<InkHistory>(() => createHistory([]));
  const [tool, setTool] = useState<AnnotationTool>("brush");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const livePathRef = useRef<SVGPathElement | null>(null);
  const strokesRef = useRef<TutorialStroke[]>([]);
  const historyRef = useRef<InkHistory>(history);
  const activeRef = useRef<ActiveStroke | null>(null);
  const penSeenRef = useRef(false);
  const wasEditingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});

  const currentAspect =
    size.width > 0 && size.height > 0 ? size.height / size.width : 0;
  const savedAspectValue =
    savedAspect !== undefined && Number.isFinite(savedAspect) && savedAspect > 0
      ? savedAspect
      : undefined;
  const migrationAspect = resolveAspect(
    savedAspectValue,
    size.width,
    size.height,
  );
  const viewAspect = Math.max(
    savedAspectValue ?? 1,
    currentAspect > 0 ? currentAspect : 1,
  );
  const aspectForSave =
    size.width > 0 && currentAspect > 0 ? currentAspect : undefined;
  const svgHeight = size.width > 0 ? size.width * viewAspect : 0;

  const applyStrokes = useCallback((next: TutorialStroke[]) => {
    strokesRef.current = next;
    setStrokes(next);
  }, []);

  const applyHistory = useCallback((next: InkHistory) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // 非编辑态：始终从 provider 的已保存数据渲染（引用稳定，不做 JSON.stringify）
  useEffect(() => {
    if (editing) return;
    const next = prepareStrokes(savedStrokes, migrationAspect);
    applyStrokes(next);
    applyHistory(createHistory(next));
  }, [
    applyHistory,
    applyStrokes,
    editing,
    migrationAspect,
    savedStrokes,
  ]);

  // 进入编辑态：历史栈只包含本题已保存的笔画，不带上一题/上一状态
  useEffect(() => {
    if (!editing) {
      wasEditingRef.current = false;
      return;
    }
    if (wasEditingRef.current) return;
    wasEditingRef.current = true;
    const next = prepareStrokes(savedStrokes, migrationAspect);
    applyStrokes(next);
    applyHistory(createHistory(next));
  }, [
    applyHistory,
    applyStrokes,
    editing,
    migrationAspect,
    savedStrokes,
  ]);

  const clearLivePath = useCallback(() => {
    livePathRef.current?.setAttribute("d", "");
  }, []);

  const scheduleLive = useCallback((active: ActiveStroke) => {
    if (active.raf !== null) return;
    active.raf = window.requestAnimationFrame(() => {
      active.raf = null;
      if (activeRef.current !== active) return;
      const stroke = active.stroke;
      const path = livePathRef.current;
      if (!stroke || !path) return;
      path.setAttribute("d", buildInkPath(stroke, { last: false }));
    });
  }, []);

  const appendPoints = useCallback(
    (active: ActiveStroke, events: PointerEvent[]) => {
      const stroke = active.stroke;
      if (!stroke) return;
      const isPen = stroke.simulated === false;

      for (const event of events) {
        const point = pointFromClient(
          event.clientX,
          event.clientY,
          active.rect,
        );
        if (!point) continue;
        const last = stroke.points[stroke.points.length - 1];
        if (
          last &&
          Math.hypot(point[0] - last[0], point[1] - last[1]) <
            INK_MIN_POINT_DISTANCE
        ) {
          continue;
        }
        stroke.points.push(point);
        if (isPen) {
          active.lastPressure = smoothPressure(
            active.lastPressure,
            event.pressure,
          );
          if (!stroke.pressures) stroke.pressures = [];
          stroke.pressures.push(active.lastPressure);
        }
      }
    },
    [],
  );

  const eraseAt = useCallback(
    (point: Point, rect: DOMRect, active: ActiveStroke) => {
      if (rect.width <= 0) return;
      const radius = 16 / rect.width;
      const current = strokesRef.current;
      const next = current.filter(
        (stroke) =>
          !stroke.points.some(
            ([x, y]) => Math.hypot(x - point[0], y - point[1]) <= radius,
          ),
      );
      if (next.length === current.length) return;
      applyStrokes(next);
      active.changed = true;
    },
    [applyStrokes],
  );

  const finishPointer = useCallback(
    (pointerId?: number) => {
      const active = activeRef.current;
      if (!active) return;
      if (pointerId !== undefined && active.pointerId !== pointerId) return;
      activeRef.current = null;
      if (active.raf !== null) {
        window.cancelAnimationFrame(active.raf);
        active.raf = null;
      }

      const saveAspect = aspectFromRect(active.rect) ?? aspectForSave;

      if (active.tool === "eraser") {
        if (active.changed) {
          const next = strokesRef.current;
          applyHistory(push(historyRef.current, next));
          setAnnotation(blockId, next, saveAspect);
        }
        return;
      }

      const stroke = active.stroke;
      if (!stroke || stroke.points.length === 0) {
        clearLivePath();
        return;
      }

      const committed = decimateStroke(stroke);
      const next = [...strokesRef.current, committed];
      applyStrokes(next);
      applyHistory(push(historyRef.current, next));
      setAnnotation(blockId, next, saveAspect);
      clearLivePath();
    },
    [
      applyHistory,
      applyStrokes,
      aspectForSave,
      blockId,
      clearLivePath,
      setAnnotation,
    ],
  );

  useEffect(() => {
    finishRef.current = () => finishPointer();
  }, [finishPointer]);

  // 退出编辑/切题时结束当前笔，避免“粘笔”
  useEffect(() => {
    if (editing) return;
    finishRef.current();
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onBlur = () => finishRef.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") finishRef.current();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (event.key === "Escape") {
        event.preventDefault();
        finishRef.current();
        onExit();
        return;
      }

      const modified = event.metaKey || event.ctrlKey;
      if (!modified || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      finishRef.current();
      const current = historyRef.current;
      const next = event.shiftKey ? redo(current) : undo(current);
      if (next === current) return;
      historyRef.current = next;
      setHistory(next);
      strokesRef.current = next.present;
      setStrokes(next.present);
      setAnnotation(blockId, next.present, aspectForSave);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [aspectForSave, blockId, editing, onExit, setAnnotation]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    const pointerType = event.pointerType || "mouse";
    if (pointerType === "pen") penSeenRef.current = true;
    if (pointerType === "touch" && penSeenRef.current) return;
    if (activeRef.current) return;

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = pointFromClient(event.clientX, event.clientY, rect);
    if (!point) return;

    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件/触屏边界下可能不支持捕获，不影响绘制
    }

    const isPen = pointerType === "pen";
    const active: ActiveStroke = {
      pointerId: event.pointerId,
      tool,
      rect,
      stroke: null,
      lastPressure: isPen ? clampPressure(event.pressure) : 0.5,
      raf: null,
      changed: false,
    };

    if (tool === "eraser") {
      activeRef.current = active;
      eraseAt(point, rect, active);
      return;
    }

    const stroke: TutorialStroke = {
      points: [point],
      color: INK_DEFAULT_COLOR,
      width: INK_DEFAULT_WIDTH,
      version: 2,
      simulated: !isPen,
    };
    if (isPen) stroke.pressures = [active.lastPressure];
    active.stroke = stroke;
    activeRef.current = active;
    scheduleLive(active);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    if (event.pointerType === "pen") penSeenRef.current = true;

    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const native = event.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    const events = coalesced.length > 0 ? coalesced : [native];

    if (active.tool === "eraser") {
      for (const item of events) {
        const point = pointFromClient(
          item.clientX,
          item.clientY,
          active.rect,
        );
        if (point) eraseAt(point, active.rect, active);
      }
      return;
    }

    appendPoints(active, events);
    scheduleLive(active);
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishPointer(event.pointerId);
  };

  const handleUndo = useCallback(() => {
    finishRef.current();
    const current = historyRef.current;
    const next = undo(current);
    if (next === current) return;
    historyRef.current = next;
    setHistory(next);
    strokesRef.current = next.present;
    setStrokes(next.present);
    setAnnotation(blockId, next.present, aspectForSave);
  }, [aspectForSave, blockId, setAnnotation]);

  const handleRedo = useCallback(() => {
    finishRef.current();
    const current = historyRef.current;
    const next = redo(current);
    if (next === current) return;
    historyRef.current = next;
    setHistory(next);
    strokesRef.current = next.present;
    setStrokes(next.present);
    setAnnotation(blockId, next.present, aspectForSave);
  }, [aspectForSave, blockId, setAnnotation]);

  const handleClear = useCallback(() => {
    finishRef.current();
    const current = strokesRef.current;
    if (current.length === 0) return;
    const nextHistory = push(historyRef.current, []);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    strokesRef.current = [];
    setStrokes([]);
    setAnnotation(blockId, []);
  }, [blockId, setAnnotation]);

  const chooseTool = (next: AnnotationTool) => {
    if (next === tool) return;
    finishRef.current();
    setTool(next);
  };

  const handleExit = () => {
    finishRef.current();
    onExit();
  };

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-10"
    >
      <div className="absolute inset-0 overflow-hidden">
        <svg
          role="img"
          aria-label={`题目批注，共 ${strokes.length} 笔`}
          viewBox={`0 0 ${INK_REFERENCE_WIDTH} ${viewAspect * INK_REFERENCE_WIDTH}`}
          width="100%"
          height={svgHeight}
          preserveAspectRatio="none"
          className="pointer-events-none block"
        >
          <title>{`题目批注，共 ${strokes.length} 笔`}</title>
          {strokes.map((stroke, index) => (
            <InkStrokePath key={index} stroke={stroke} />
          ))}
          <path ref={livePathRef} data-ink-live fill={INK_DEFAULT_COLOR} d="" />
        </svg>
      </div>

      <div
        data-annotation-editing={editing ? "true" : undefined}
        aria-hidden="true"
        className={cn(
          "absolute inset-0",
          editing
            ? "pointer-events-auto cursor-crosshair touch-none select-none"
            : "pointer-events-none",
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
        onContextMenu={(event) => event.preventDefault()}
      />

      {editing ? (
        <div
          role="toolbar"
          aria-label="批注工具"
          className="pointer-events-auto absolute bottom-2 left-1/2 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-card border border-line bg-canvas/95 p-1"
        >
          <span className="sr-only">
            用触控笔在题目上书写；工具栏可撤销、擦除、退出
          </span>
          <button
            type="button"
            onClick={() => chooseTool("brush")}
            aria-pressed={tool === "brush"}
            aria-label="画笔"
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-[6px]",
              tool === "brush"
                ? "bg-accent/15 text-accent"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Pencil className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => chooseTool("eraser")}
            aria-pressed={tool === "eraser"}
            aria-label="橡皮"
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-[6px]",
              tool === "eraser"
                ? "bg-accent/15 text-accent"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Eraser className="size-4" aria-hidden />
          </button>
          <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo(history)}
            aria-label="撤销"
            className="inline-flex size-9 items-center justify-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo(history)}
            aria-label="重做"
            className="inline-flex size-9 items-center justify-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={handleClear}
            aria-label="清空"
            className="inline-flex size-9 items-center justify-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-negative"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
          <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
          <button
            type="button"
            onClick={handleExit}
            aria-label="退出批注"
            className="inline-flex h-9 items-center gap-1 rounded-[6px] bg-surface-2 px-2.5 text-[12px] text-ink"
          >
            <X className="size-3.5" aria-hidden />
            退出
          </button>
        </div>
      ) : null}
    </div>
  );
}
