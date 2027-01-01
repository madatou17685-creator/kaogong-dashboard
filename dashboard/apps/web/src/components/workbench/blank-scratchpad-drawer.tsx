"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  Eraser,
  Grid3X3,
  Maximize2,
  Minimize2,
  PenTool,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  INK_DEFAULT_COLOR,
  INK_MIN_POINT_DISTANCE,
  clampPressure,
  eraserWidth,
  inkSignature,
  isEraseStroke,
  strokeDotDiameter,
  strokePixels,
  type TutorialStroke,
} from "@/lib/annotation/ink";
import { adaptStrokeColorForTheme } from "@/lib/annotation/ink-colors";
import { inkStrokeWidth } from "@/lib/annotation/ink-settings";
import {
  clientToPixel,
  eraseAlong,
  extraPoint,
  paintAll,
  paintIncremental,
  parseInkColor,
  trimToLimit,
  type InkPixel,
} from "@/lib/annotation/ink-canvas";
import {
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
  type InkHistory,
} from "@/lib/annotation/history";
import { bindScrollBlock, lockPageScroll } from "@/lib/annotation/scroll-lock";
import {
  InkSettingsButton,
  useInkSettings,
} from "@/components/ink/ink-settings";
import { cn } from "@/lib/cn";

/** 模块级会话内缓存：抽屉按需懒加载/收起再展开后不丢同会话笔迹 */
const blankSheetsStore = new Map<string, TutorialStroke[]>();
const blankHistoryStore = new Map<string, InkHistory>();

type DrawerTool = "brush" | "eraser";
type PointerKind = "pen" | "touch" | "mouse";
type PaperPattern = "dot" | "blank";

interface ActiveGesture {
  pointerId: number;
  pointerType: PointerKind;
  tool: DrawerTool;
  rect: DOMRect;
  canvasWidth: number;
  live: InkPixel[];
  stroke: TutorialStroke;
  firstMove: boolean;
  moved: boolean;
  lastAt: number;
}

const INK_GESTURE_STALE_MS = 1200;

function prepareContext(
  canvas: HTMLCanvasElement,
): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return null;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

function DrawerToolButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "tap-control inline-flex size-10 shrink-0 items-center justify-center rounded-control border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40",
        pressed
          ? "border-line-strong bg-riso-butter text-riso-ink"
          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/**
 * 独立空白演草纸抽屉（复用原生 ink-engine，零第三方画布库）：
 * - 停靠视口底部，不遮挡上方数据表与选项；
 * - 按 `sheetKey`（题号）自动切换专属空白演草纸，并支持一键清屏、画笔/橡皮/撤销重做、点格/空白底纸切换、仅笔防误触。
 */
export function BlankScratchpadDrawer({
  open,
  onClose,
  sheetKey,
  sheetLabel,
}: {
  open: boolean;
  onClose: () => void;
  /** 按题隔离演草纸的键（如 `${sessionId}:${questionId}`） */
  sheetKey: string;
  /** 顶部展示的当前题目标签（如「第 3 题演草纸」） */
  sheetLabel?: string;
}) {
  const [sheetsByKey, setSheetsByKey] = useState<
    Record<string, TutorialStroke[]>
  >(() => Object.fromEntries(blankSheetsStore.entries()));
  const [historyByKey, setHistoryByKey] = useState<Record<string, InkHistory>>(
    () => Object.fromEntries(blankHistoryStore.entries()),
  );
  const [tool, setTool] = useState<DrawerTool>("brush");
  const [pattern, setPattern] = useState<PaperPattern>("dot");
  const [expanded, setExpanded] = useState(false);
  const [penOnly, setPenOnly] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const {
    settings: inkSettings,
    update: updateInkSettings,
    reset: resetInkSettings,
  } = useInkSettings();

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const pointerLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollUnlockRef = useRef<(() => void) | null>(null);
  const activeRef = useRef<ActiveGesture | null>(null);
  const sheetKeyRef = useRef(sheetKey);

  const currentStrokes = useMemo(
    () => sheetsByKey[sheetKey] ?? [],
    [sheetKey, sheetsByKey],
  );
  const currentHistory = useMemo(
    () => historyByKey[sheetKey] ?? createHistory(currentStrokes),
    [currentStrokes, historyByKey, sheetKey],
  );
  const strokesRef = useRef<TutorialStroke[]>(currentStrokes);
  const historyRef = useRef<InkHistory>(currentHistory);

  useEffect(() => {
    sheetKeyRef.current = sheetKey;
    strokesRef.current = currentStrokes;
    historyRef.current = currentHistory;
  });

  const replay = useCallback((list: readonly TutorialStroke[]) => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx || canvas.width <= 0 || canvas.height <= 0) return;

    const isDark =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark");

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of list) {
      if (isEraseStroke(stroke)) {
        const points = strokePixels(stroke, canvas.width);
        const radius = (stroke.width * canvas.width) / 2;
        const first = points[0];
        if (!first) continue;
        if (points.length === 1) {
          eraseAlong(ctx, first, undefined, radius);
          continue;
        }
        for (let index = 1; index < points.length; index += 1) {
          const current = points[index];
          if (!current) continue;
          eraseAlong(ctx, current, points[index - 1], radius);
        }
        continue;
      }
      paintAll(
        ctx,
        strokePixels(stroke, canvas.width),
        parseInkColor(adaptStrokeColorForTheme(stroke.color, isDark)),
        strokeDotDiameter(stroke, canvas.width),
      );
    }
  }, []);

  // 切题或打开时重放当前题目的演草纸
  useEffect(() => {
    if (!open) return;
    replay(currentStrokes);
  }, [currentStrokes, open, replay, sheetKey]);

  // 主题切换即时重放
  useEffect(() => {
    if (!open) return;
    if (
      typeof document === "undefined" ||
      typeof MutationObserver === "undefined"
    ) {
      return;
    }
    const observer = new MutationObserver(() => {
      replay(strokesRef.current);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [open, replay]);

  const unlockDrawingScroll = useCallback(() => {
    scrollUnlockRef.current?.();
    scrollUnlockRef.current = null;
  }, []);

  const lockDrawingScroll = useCallback(() => {
    if (scrollUnlockRef.current) return;
    scrollUnlockRef.current = lockPageScroll();
  }, []);

  useEffect(() => {
    const layer = pointerLayerRef.current;
    if (!open || !layer) return;
    return bindScrollBlock(layer);
  }, [open]);

  useEffect(() => unlockDrawingScroll, [unlockDrawingScroll]);

  // 展开/尺寸变化时同步量测书写面并 1:1 初始化 canvas
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    if (!surface) return;
    const measure = () => {
      const rect = surface.getBoundingClientRect();
      if (!(rect.width > 0) || !(rect.height > 0)) return;
      setSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };
    measure();
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, [expanded, open]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, Math.round(size.height));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    ctxRef.current = prepareContext(canvas);
    replay(strokesRef.current);
  }, [open, replay, size.height, size.width]);

  const commitForCurrentSheet = useCallback((next: TutorialStroke[]) => {
    const key = sheetKeyRef.current;
    const nextHist = push(historyRef.current, next);
    blankSheetsStore.set(key, next);
    blankHistoryStore.set(key, nextHist);
    strokesRef.current = next;
    historyRef.current = nextHist;
    setSheetsByKey((prev) => ({ ...prev, [key]: next }));
    setHistoryByKey((prev) => ({ ...prev, [key]: nextHist }));
  }, []);

  const discardActive = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    activeRef.current = null;
    unlockDrawingScroll();
    if (active.moved) replay(strokesRef.current);
  }, [replay, unlockDrawingScroll]);

  const finishPointer = useCallback(
    (pointerId?: number) => {
      const active = activeRef.current;
      if (!active) return;
      if (pointerId !== undefined && active.pointerId !== pointerId) return;
      activeRef.current = null;

      const ctx = ctxRef.current;
      if (active.moved && active.live.length > 0) {
        const last = active.live[active.live.length - 1];
        const previous = active.live[active.live.length - 2];
        if (active.tool === "eraser" && ctx && last) {
          const radius = (active.stroke.width * active.canvasWidth) / 2;
          eraseAlong(ctx, last, previous, radius);
        } else if (ctx) {
          paintIncremental(
            ctx,
            active.live,
            parseInkColor(active.stroke.color),
            strokeDotDiameter(active.stroke, active.canvasWidth),
          );
        }
      }

      unlockDrawingScroll();

      if (active.stroke.points.length < 2) {
        if (active.moved) replay(strokesRef.current);
        return;
      }

      const points = trimToLimit(active.stroke.points);
      const committed: TutorialStroke = { ...active.stroke, points };
      if (active.stroke.pressures) {
        committed.pressures = trimToLimit(active.stroke.pressures).slice(
          0,
          points.length,
        );
      }
      commitForCurrentSheet([...strokesRef.current, committed]);
    },
    [commitForCurrentSheet, replay, unlockDrawingScroll],
  );

  const stepHistory = useCallback(
    (direction: "undo" | "redo") => {
      finishPointer();
      const key = sheetKeyRef.current;
      const current = historyRef.current;
      const next = direction === "undo" ? undo(current) : redo(current);
      if (next === current) return;
      blankHistoryStore.set(key, next);
      blankSheetsStore.set(key, next.present);
      historyRef.current = next;
      strokesRef.current = next.present;
      setHistoryByKey((prev) => ({ ...prev, [key]: next }));
      setSheetsByKey((prev) => ({ ...prev, [key]: next.present }));
      replay(next.present);
    },
    [finishPointer, replay],
  );

  const handleClearCurrent = useCallback(() => {
    finishPointer();
    if (strokesRef.current.length === 0) return;
    commitForCurrentSheet([]);
    replay([]);
  }, [commitForCurrentSheet, finishPointer, replay]);

  // Esc 收起抽屉，Cmd/Ctrl+Z 撤销重做
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finishPointer();
        onClose();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.closest(
            'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
          )
        ) {
          return;
        }
        event.preventDefault();
        stepHistory(event.shiftKey ? "redo" : "undo");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finishPointer, onClose, open, stepHistory]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!open) return;
    const pointerType: PointerKind =
      event.pointerType === "pen"
        ? "pen"
        : event.pointerType === "touch"
          ? "touch"
          : "mouse";
    if (pointerType === "mouse" && event.button !== 0) return;
    if (penOnly && pointerType === "touch") return;

    const running = activeRef.current;
    if (running) {
      const stale = Date.now() - running.lastAt > INK_GESTURE_STALE_MS;
      const takeover = pointerType === "pen" && running.pointerType === "touch";
      if (running.pointerId === event.pointerId || stale || takeover) {
        discardActive();
      } else {
        return;
      }
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const canvas = canvasRef.current;
    if (!canvas || rect.width <= 0 || rect.height <= 0) return;
    const point = clientToPixel(
      event.clientX,
      event.clientY,
      rect,
      canvas.width,
    );
    if (!point) return;

    event.preventDefault();
    lockDrawingScroll();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 忽略边界环境捕获失败
    }

    const isPen = pointerType === "pen";
    const isErase = tool === "eraser";
    const isDark =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark");
    const stroke: TutorialStroke = {
      points: [[point.x / canvas.width, point.y / canvas.width]],
      color: adaptStrokeColorForTheme(INK_DEFAULT_COLOR, isDark),
      width: isErase
        ? eraserWidth(rect.width)
        : inkStrokeWidth(inkSettings, rect.width),
      version: 2,
      kind: isErase ? "erase" : "ink",
      simulated: !isPen,
    };
    if (isPen) stroke.pressures = [clampPressure(event.pressure)];

    activeRef.current = {
      pointerId: event.pointerId,
      pointerType,
      tool,
      rect,
      canvasWidth: canvas.width,
      live: [point],
      stroke,
      firstMove: true,
      moved: false,
      lastAt: Date.now(),
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    active.lastAt = Date.now();
    const ctx = ctxRef.current;
    if (!ctx) return;

    const native = event.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    const events: PointerEvent[] = [...coalesced, native];
    const isErase = active.tool === "eraser";
    const isPen = active.pointerType === "pen";
    const frameColor = parseInkColor(active.stroke.color);
    const dotDiameter = strokeDotDiameter(active.stroke, active.canvasWidth);
    const eraseRadius = (active.stroke.width * active.canvasWidth) / 2;
    const minDistance = INK_MIN_POINT_DISTANCE * active.canvasWidth;

    for (const sample of events) {
      const point = clientToPixel(
        sample.clientX,
        sample.clientY,
        active.rect,
        active.canvasWidth,
      );
      if (!point) continue;

      const previous = active.live[active.live.length - 1];
      if (
        previous &&
        Math.hypot(point.x - previous.x, point.y - previous.y) < minDistance
      ) {
        continue;
      }

      if (active.firstMove && previous) {
        const pre = extraPoint(previous, point);
        active.live.unshift(pre);
        active.stroke.points.unshift([
          pre.x / active.canvasWidth,
          pre.y / active.canvasWidth,
        ]);
        if (isPen && active.stroke.pressures) {
          active.stroke.pressures.unshift(clampPressure(pre.pressure));
        }
        active.firstMove = false;
      }

      active.live.push(point);
      active.stroke.points.push([
        point.x / active.canvasWidth,
        point.y / active.canvasWidth,
      ]);
      if (isPen) {
        if (!active.stroke.pressures) active.stroke.pressures = [];
        active.stroke.pressures.push(clampPressure(sample.pressure));
      }
      active.moved = true;

      if (isErase) {
        eraseAlong(ctx, point, active.live[active.live.length - 2], eraseRadius);
      } else {
        paintIncremental(ctx, active.live, frameColor, dotDiameter);
      }
    }

    event.preventDefault();
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.type === "pointercancel") {
      discardActive();
      return;
    }
    finishPointer(event.pointerId);
  };

  if (!open) return null;

  const inkCount = currentStrokes.filter((s) => !isEraseStroke(s)).length;

  return (
    <section
      aria-label={sheetLabel ?? "独立空白演草纸"}
      data-testid="blank-scratchpad-drawer"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line-strong bg-canvas"
    >
      <div className="mx-auto flex max-w-6xl flex-col px-3 py-2 sm:px-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
              <Pencil className="size-3" aria-hidden />
              {sheetLabel ?? "独立空白演草纸"}
            </span>
            <span className="hidden text-2xs text-muted sm:inline">
              按题自动隔离 · 不遮挡上方表格与选项（快捷键 P 收起）
            </span>
          </div>

          <div
            role="toolbar"
            aria-label="空白演草纸工具栏"
            className="flex flex-wrap items-center gap-1"
          >
            <DrawerToolButton
              label="画笔"
              pressed={tool === "brush"}
              onClick={() => {
                finishPointer();
                setTool("brush");
              }}
            >
              <Pencil className="size-4" aria-hidden />
            </DrawerToolButton>
            <DrawerToolButton
              label="橡皮"
              pressed={tool === "eraser"}
              onClick={() => {
                finishPointer();
                setTool("eraser");
              }}
            >
              <Eraser className="size-4" aria-hidden />
            </DrawerToolButton>
            <DrawerToolButton
              label="撤销（Cmd/Ctrl+Z）"
              disabled={!canUndo(currentHistory)}
              onClick={() => stepHistory("undo")}
            >
              <Undo2 className="size-4" aria-hidden />
            </DrawerToolButton>
            <DrawerToolButton
              label="重做（Shift+Cmd/Ctrl+Z）"
              disabled={!canRedo(currentHistory)}
              onClick={() => stepHistory("redo")}
            >
              <Redo2 className="size-4" aria-hidden />
            </DrawerToolButton>
            <DrawerToolButton
              label={pattern === "dot" ? "切换为纯白演算纸" : "切换为浅点格演算纸"}
              pressed={pattern === "dot"}
              onClick={() =>
                setPattern((p) => (p === "dot" ? "blank" : "dot"))
              }
            >
              <Grid3X3 className="size-4" aria-hidden />
            </DrawerToolButton>
            <DrawerToolButton
              label={penOnly ? "已开启仅笔防误触" : "开启仅笔防误触（忽略手掌）"}
              pressed={penOnly}
              onClick={() => setPenOnly((v) => !v)}
            >
              <PenTool className="size-4" aria-hidden />
            </DrawerToolButton>

            <InkSettingsButton
              settings={inkSettings}
              onChange={updateInkSettings}
              onReset={resetInkSettings}
              placement="up"
            />

            <button
              type="button"
              onClick={handleClearCurrent}
              disabled={currentStrokes.length === 0}
              aria-label="一键清屏当前演草纸"
              className="tap-control inline-flex min-h-10 items-center gap-1 rounded-control border border-line bg-surface px-2.5 text-xs font-medium text-muted hover:border-negative/60 hover:text-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="size-3.5" aria-hidden />
              清屏
            </button>

            <DrawerToolButton
              label={expanded ? "缩小演草纸高度" : "加高演草纸高度"}
              pressed={expanded}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <Minimize2 className="size-4" aria-hidden />
              ) : (
                <Maximize2 className="size-4" aria-hidden />
              )}
            </DrawerToolButton>

            <button
              type="button"
              onClick={() => {
                finishPointer();
                onClose();
              }}
              aria-label="收起演草纸抽屉"
              className="tap-control inline-flex min-h-10 items-center gap-1 rounded-control border border-line-strong bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <ChevronDown className="size-3.5 sm:hidden" aria-hidden />
              <X className="hidden size-3.5 sm:inline" aria-hidden />
              收起
            </button>
          </div>
        </div>

        <div
          ref={surfaceRef}
          data-blank-scratchpad-surface="true"
          data-blank-scratchpad-pattern={pattern}
          className={cn(
            "relative w-full overflow-hidden rounded-card border-2 border-line-sheet bg-surface transition-[height]",
            expanded ? "h-[46dvh] min-h-64" : "h-[30dvh] min-h-48 max-h-72",
          )}
          style={
            pattern === "dot"
              ? {
                  backgroundImage:
                    "radial-gradient(var(--line-sheet) 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }
              : undefined
          }
        >
          {inkCount === 0 ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="rounded-full border border-line bg-surface/90 px-3 py-1 text-2xs text-subtle">
                独立空白演算区：支持 Apple Pencil / 鼠标 / 触屏直接列竖式与估算
              </p>
            </div>
          ) : null}

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            data-ink-count={inkCount}
            data-ink-signature={inkSignature(currentStrokes)}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          <div
            ref={pointerLayerRef}
            role="application"
            aria-label="空白演草纸书写区"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            className="absolute inset-0 cursor-crosshair touch-none select-none"
          />
        </div>
      </div>
    </section>
  );
}
