"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  ChevronUp,
  Eraser,
  Hand,
  PenTool,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  INK_DEFAULT_COLOR,
  INK_MIN_POINT_DISTANCE,
  INK_REFERENCE_WIDTH,
  INK_RULED_SPACING_PX,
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
import { bindScrollBlock, lockPageScroll } from "@/lib/annotation/scroll-lock";
import {
  InkSettingsButton,
  useInkSettings,
} from "@/components/ink/ink-settings";
import {
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
  type InkHistory,
} from "@/lib/annotation/history";
import { cn } from "@/lib/cn";

/**
 * 速算手写草稿（M20.5，M21 改为 canvas 增量内核）
 *
 * 渲染内核是 `ink-canvas.ts`（粉笔 `draftDirective` 的移植）：
 * - 每个 pointermove 只补画新到达的一段，已画部分永不重绘；
 * - 无位置滤波、无抽稀 → 笔尖零延迟、抬笔不改形状；
 * - 画布 backing store 与 CSS 尺寸 1:1（不乘 DPR），柔边来自浏览器放大；
 * - 橡皮是像素擦除，并以 `kind:"erase"` 的笔画进历史栈，undo/redo 可重放。
 *
 * 坐标口径 x/宽、y/宽；书写面随题干框尺寸变化，落笔时按画布宽度换算成像素。
 * 笔迹只在本组内存：换题由 drill 清空，暂停由 drill 提升状态保留。
 * 不写 localStorage；不改题库、判分、计时与键盘提交。
 */

export type ScratchStroke = TutorialStroke;
type ScratchTool = "brush" | "eraser" | "hand";
type PointerKind = "pen" | "touch" | "mouse";

interface ActiveGesture {
  pointerId: number;
  pointerType: PointerKind;
  tool: "brush" | "eraser";
  rect: DOMRect;
  /** 画布 backing store 宽度；归一化坐标 = 像素 / 它 */
  canvasWidth: number;
  /** 实时绘制队列：paintIncremental 会 shift，只留最后 3 个点 */
  live: InkPixel[];
  /** 完整笔迹（归一化），抬笔时入库 */
  stroke: TutorialStroke;
  firstMove: boolean;
  moved: boolean;
  /** 最近一次事件时间；用来判定「pointerup 丢失」的僵死手势 */
  lastAt: number;
}

/**
 * 手势僵死阈值：pointerup 丢失（合成事件、捕获失败、浏览器吞事件）时
 * activeRef 会一直占着，之后所有 pointerdown 都被当成「第二根手指」忽略，
 * 草稿板就再也写不进去了。超过这个时长没有任何事件就判定为僵死并重置。
 * 粉笔没这个超时，它靠「换 pointerId 即重置」自愈；两边都防一手。
 */
const INK_GESTURE_STALE_MS = 1200;

/** drill 透传给题干框的草稿状态（暂停/恢复靠它保留笔迹） */
export interface QuestionScratchProps {
  open: boolean;
  strokes: readonly ScratchStroke[];
  onStrokesChange: (next: ScratchStroke[]) => void;
  onClose: () => void;
}

export interface ScratchPadProps extends QuestionScratchProps {
  /** 题干 aria-label；书写层与题干框同域 */
  label: string;
  children: ReactNode;
}

const TOOL_BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-control transition-colors";
const ACTIVE_BUTTON = "bg-accent/15 text-accent";
const INACTIVE_BUTTON = "text-muted hover:bg-surface hover:text-ink";

function ToolbarButton({
  label,
  pressed,
  onClick,
  disabled,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  disabled?: boolean;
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
        TOOL_BUTTON,
        pressed === true ? ACTIVE_BUTTON : INACTIVE_BUTTON,
        "disabled:cursor-not-allowed disabled:opacity-40",
      )}
    >
      {children}
    </button>
  );
}

/** 画布上下文初始化；改 canvas.width 会重置这些状态，所以每次取 ctx 都要设 */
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

export function ScratchPad({
  open,
  strokes: savedStrokes,
  onStrokesChange,
  onClose,
  label,
  children,
}: ScratchPadProps) {
  const [strokes, setStrokes] = useState<ScratchStroke[]>(() => [
    ...savedStrokes,
  ]);
  const [history, setHistory] = useState<InkHistory>(() =>
    createHistory([...savedStrokes]),
  );
  const [tool, setTool] = useState<ScratchTool>("brush");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const {
    settings: inkSettings,
    update: updateInkSettings,
    reset: resetInkSettings,
  } = useInkSettings();

  const panelRef = useRef<HTMLElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const pointerLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollUnlockRef = useRef<(() => void) | null>(null);
  const strokesRef = useRef<ScratchStroke[]>(strokes);
  const historyRef = useRef<InkHistory>(history);
  const activeRef = useRef<ActiveGesture | null>(null);
  const finishRef = useRef<() => void>(() => {});
  const wasOpenRef = useRef(open);

  // 坐标口径是 y/宽，viewBox 必须跟随当前 height/width；
  // 冻结旧比例会在 iPad 旋转后把笔迹纵向拉伸。
  const viewAspect =
    size.width > 0 && size.height > 0 ? size.height / size.width : 1;
  // 淡横线：按 CSS px 间距换算到 viewBox，随卡宽缩放
  const ruledUnit = size.width > 0 ? INK_REFERENCE_WIDTH / size.width : 0;
  const ruledCount =
    size.width > 0 && size.height > 0
      ? Math.floor(size.height / INK_RULED_SPACING_PX)
      : 0;
  const inkCount = strokes.filter((stroke) => !isEraseStroke(stroke)).length;

  const applyStrokes = useCallback((next: ScratchStroke[]) => {
    strokesRef.current = next;
    setStrokes(next);
  }, []);

  const applyHistory = useCallback((next: InkHistory) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  /** 整屏重放：undo / redo / 清空 / 改尺寸 / 重新展开都走这里 */
  const replay = useCallback((list: readonly ScratchStroke[]) => {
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

  // 明暗主题切换时即时重放草稿，保持高对比朱砂墨色
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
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
  }, [replay]);

  const commit = useCallback(
    (next: ScratchStroke[]) => {
      applyStrokes(next);
      applyHistory(push(historyRef.current, next));
      onStrokesChange(next);
    },
    [applyHistory, applyStrokes, onStrokesChange],
  );

  /**
   * 一笔期间锁住整页滚动：手掌落在书写层之外（输入框、工具条、页边）
   * 时也不会把页面带走。可重复调用，抬笔统一解。
   */
  const lockDrawingScroll = useCallback(() => {
    if (scrollUnlockRef.current) return;
    scrollUnlockRef.current = lockPageScroll();
  }, []);

  const unlockDrawingScroll = useCallback(() => {
    scrollUnlockRef.current?.();
    scrollUnlockRef.current = null;
  }, []);

  // 书写层常驻挡滚动（上岸啦同款）：从画布开始的触摸不滚页面
  useEffect(() => {
    const layer = pointerLayerRef.current;
    if (!open || !layer) return;
    return bindScrollBlock(layer);
  }, [open]);

  // 卸载/收起时兜底释放，避免页面永久滚不动
  useEffect(() => unlockDrawingScroll, [unlockDrawingScroll]);

  // 展开时先同步量一次书写面。
  // ResizeObserver 的首帧通知在后台标签页 / 被遮挡时不派发，只靠它会让画布
  // 停在 1×1；getBoundingClientRect 是同步的，量完再让画布按真实尺寸重放。
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    if (!surface) return;
    const rect = surface.getBoundingClientRect();
    if (!(rect.width > 0) || !(rect.height > 0)) return;
    setSize((prev) =>
      prev.width === rect.width && prev.height === rect.height
        ? prev
        : { width: rect.width, height: rect.height },
    );
  }, [open]);

  // 画布尺寸 = 书写面 CSS 尺寸（1:1，不乘 DPR）；改尺寸会清空位图，必须重放
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, Math.round(size.height));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    // 改 width/height 会重置 ctx 状态，必须重新取一次
    ctxRef.current = prepareContext(canvas);
    replay(strokesRef.current);
  }, [open, replay, size.width, size.height]);

  /** 丢弃未提交的手势（笔接管掌迹 / 取消）：已画像素靠重放抹掉 */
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

      // 与粉笔一致：少于 2 个点的「点一下」不留墨
      if (active.stroke.points.length < 2) {
        if (active.moved) replay(strokesRef.current);
        return;
      }

      const points = trimToLimit(active.stroke.points);
      const committed: ScratchStroke = { ...active.stroke, points };
      if (active.stroke.pressures) {
        committed.pressures = trimToLimit(active.stroke.pressures).slice(
          0,
          points.length,
        );
      }
      commit([...strokesRef.current, committed]);
    },
    [commit, replay, unlockDrawingScroll],
  );

  useEffect(() => {
    finishRef.current = () => finishPointer();
  }, [finishPointer]);

  // 切后台/失焦时结束当前笔，避免“粘笔”
  useEffect(() => {
    if (!open) return;
    const onBlur = (): void => finishRef.current();
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") finishRef.current();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [open]);

  // 书写面尺寸（展开时跟随题干框）
  useEffect(() => {
    if (!open) return;
    const surface = surfaceRef.current;
    if (!surface) return;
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
  }, [open]);

  // 只从“收起”切到“展开”时把题干框带回视口；暂停恢复不抢滚动
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = true;
    if (wasOpen) return;
    const frame = requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const step = useCallback(
    (direction: "undo" | "redo") => {
      finishRef.current();
      const current = historyRef.current;
      const next = direction === "undo" ? undo(current) : redo(current);
      if (next === current) return;
      applyHistory(next);
      applyStrokes(next.present);
      onStrokesChange(next.present);
      replay(next.present);
    },
    [applyHistory, applyStrokes, onStrokesChange, replay],
  );

  const handleUndo = useCallback(() => step("undo"), [step]);
  const handleRedo = useCallback(() => step("redo"), [step]);

  const handleClear = useCallback(() => {
    finishRef.current();
    if (strokesRef.current.length === 0) return;
    const next: ScratchStroke[] = [];
    applyHistory(push(historyRef.current, next));
    applyStrokes(next);
    onStrokesChange(next);
    replay(next);
  }, [applyHistory, applyStrokes, onStrokesChange, replay]);

  const chooseTool = (next: ScratchTool): void => {
    if (next === tool) return;
    finishRef.current();
    setTool(next);
  };

  // Cmd/Ctrl+Z 撤销、Shift+Cmd/Ctrl+Z 重做；只在书写层展开时生效
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== "z") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']") !==
          null
      ) {
        return;
      }
      event.preventDefault();
      step(event.shiftKey ? "redo" : "undo");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, step]);

  const [penOnly, setPenOnly] = useState(false);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!open || tool === "hand") return;
    const pointerType: PointerKind =
      event.pointerType === "pen"
        ? "pen"
        : event.pointerType === "touch"
          ? "touch"
          : "mouse";
    if (pointerType === "mouse" && event.button !== 0) return;
    // 开启「仅笔书写」防手掌误触：忽略手指/手掌触摸落笔，保留 Apple Pencil 与鼠标
    if (penOnly && pointerType === "touch") return;

    const running = activeRef.current;
    if (running) {
      const stale = Date.now() - running.lastAt > INK_GESTURE_STALE_MS;
      const takeover = pointerType === "pen" && running.pointerType === "touch";
      // 同一个 pointerId 又 down 一次、或手势已僵死：重置后重新落笔
      if (running.pointerId === event.pointerId || stale || takeover) {
        discardActive();
      } else {
        // 其余第二指针（掌、第二根手指、鼠标）一律忽略，不抢当前笔画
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
    // 一笔期间整页禁滚：手掌落在书写层外也不会把页面带走
    lockDrawingScroll();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件/触屏边界下可能不支持捕获，不影响绘制
    }

    const isPen = pointerType === "pen";
    const isErase = tool === "eraser";
    const isDark =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark");
    const stroke: ScratchStroke = {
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
      tool: isErase ? "eraser" : "brush",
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
    // 规范里 coalesced 不含当前事件；部分实现又会包含。
    // 重复点由 0.5px 最小距离过滤掉，不会重复成段。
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

      // 起笔补一个「前置点」：让样条从落笔点精确起步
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
      const active = activeRef.current;
      if (active && active.pointerId === event.pointerId) {
        activeRef.current = null;
        unlockDrawingScroll();
        if (active.moved) replay(strokesRef.current);
      }
      return;
    }
    finishPointer(event.pointerId);
  };

  return (
    <section
      ref={panelRef}
      id="suansuan-scratch-panel"
      data-suansuan-scratch={open ? "true" : undefined}
      data-suansuan-scratch-open={open ? "true" : undefined}
      aria-label={open ? "手写草稿" : undefined}
    >
      {open ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2 px-2 py-1">
          <div
            role="toolbar"
            aria-label="草稿工具"
            className="flex flex-wrap items-center gap-1"
          >
            <ToolbarButton
              label="画笔"
              pressed={tool === "brush"}
              onClick={() => chooseTool("brush")}
            >
              <Pencil className="size-5" aria-hidden />
            </ToolbarButton>
            <ToolbarButton
              label="橡皮"
              pressed={tool === "eraser"}
              onClick={() => chooseTool("eraser")}
            >
              <Eraser className="size-5" aria-hidden />
            </ToolbarButton>
            <ToolbarButton
              label="手形"
              pressed={tool === "hand"}
              onClick={() => chooseTool("hand")}
            >
              <Hand className="size-5" aria-hidden />
            </ToolbarButton>

            <span className="mx-0.5 h-6 w-px bg-line" aria-hidden />

            <ToolbarButton
              label="撤销"
              onClick={handleUndo}
              disabled={!canUndo(history)}
            >
              <Undo2 className="size-5" aria-hidden />
            </ToolbarButton>
            <ToolbarButton
              label="重做"
              onClick={handleRedo}
              disabled={!canRedo(history)}
            >
              <Redo2 className="size-5" aria-hidden />
            </ToolbarButton>
            <ToolbarButton
              label="清空"
              onClick={handleClear}
              disabled={strokes.length === 0}
            >
              <Trash2 className="size-5" aria-hidden />
            </ToolbarButton>

            <span className="mx-0.5 h-6 w-px bg-line" aria-hidden />

            <ToolbarButton
              label={penOnly ? "已开启仅笔书写（防手掌误触）" : "开启仅笔书写（防手掌误触）"}
              pressed={penOnly}
              onClick={() => setPenOnly((v) => !v)}
            >
              <PenTool className="size-4" aria-hidden />
            </ToolbarButton>

            <InkSettingsButton
              settings={inkSettings}
              onChange={updateInkSettings}
              onReset={resetInkSettings}
              placement="down"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="收起草稿"
            className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink"
          >
            <ChevronUp className="size-4" aria-hidden />
            收起
          </button>
        </div>
      ) : null}

      <div className="relative" data-suansuan-question-frame="true">
        <div
          role="img"
          aria-label={label}
          className={cn(
            "rounded-card border border-line bg-surface-2 px-4 py-4 text-center text-2xl font-medium num text-ink",
            open && "min-h-72 sm:min-h-80",
          )}
        >
          {children}
        </div>

        {open ? (
          <div
            ref={surfaceRef}
            data-suansuan-scratch-surface="true"
            data-suansuan-scratch-tool={tool}
            className="absolute inset-0 overflow-hidden rounded-card"
          >
            {ruledCount > 0 ? (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full text-line"
                viewBox={`0 0 ${INK_REFERENCE_WIDTH} ${viewAspect * INK_REFERENCE_WIDTH}`}
                preserveAspectRatio="none"
              >
                <g opacity={0.55}>
                  {Array.from({ length: ruledCount }, (_, index) => {
                    const y = (index + 1) * INK_RULED_SPACING_PX * ruledUnit;
                    return (
                      <line
                        key={index}
                        x1={0}
                        x2={INK_REFERENCE_WIDTH}
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </g>
              </svg>
            ) : null}

            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`手写草稿，共 ${inkCount} 笔`}
              data-ink-canvas="scratch"
              data-ink-count={inkCount}
              data-ink-signature={inkSignature(strokes)}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            <div
              ref={pointerLayerRef}
              aria-hidden="true"
              className={cn(
                "absolute inset-0",
                tool === "hand"
                  ? "pointer-events-none"
                  : "pointer-events-auto cursor-crosshair touch-none select-none [-webkit-touch-callout:none]",
              )}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
              onLostPointerCapture={onPointerEnd}
              onContextMenu={(event) => event.preventDefault()}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
