"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  ChevronUp,
  Eraser,
  Hand,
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
  buildInkPath,
  clampPressure,
  decimateStroke,
  eraserRadius,
  hitTestStroke,
  type TutorialStroke,
} from "@/lib/annotation/ink";
import {
  inkOptionsFromSettings,
  inkStrokeWidth,
} from "@/lib/annotation/ink-settings";
import {
  bindScrollBlock,
  lockPageScroll,
} from "@/lib/annotation/scroll-lock";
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
 * 速算手写草稿（M20.5，M20.6 移到题干卡片内）
 *
 * - 复用批注内核的纯函数（perfect-freehand / RDP / 压感），不依赖教程 provider
 * - 坐标口径 x/宽、y/宽；书写面随题干框尺寸变化，viewBox 按 aspect 拉伸
 * - 展开时题干框增高、透明书写层覆盖题干，题目与笔迹同屏
 * - 笔迹只在本组内存：换题由 drill 清空，暂停由 drill 提升状态保留
 * - 不写 localStorage；不改题库、判分、计时与键盘提交
 */

export type ScratchStroke = TutorialStroke;
type ScratchTool = "brush" | "eraser" | "hand";
type Point = [number, number];
type PointerKind = "pen" | "touch" | "mouse";

interface ActiveStroke {
  pointerId: number;
  pointerType: PointerKind;
  tool: "brush" | "eraser";
  rect: DOMRect;
  stroke: ScratchStroke | null;
  /** 橡皮按下时的笔画快照；掌迹被笔接管时用来还原 */
  snapshot: ScratchStroke[] | null;
  raf: number | null;
  changed: boolean;
}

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
  "inline-flex size-11 shrink-0 items-center justify-center rounded-[8px] transition-colors";
const ACTIVE_BUTTON = "bg-accent/15 text-accent";
const INACTIVE_BUTTON = "text-muted hover:bg-surface hover:text-ink";

const InkStrokePath = memo(function InkStrokePath({
  stroke,
}: {
  stroke: ScratchStroke;
}) {
  const d = useMemo(() => buildInkPath(stroke), [stroke]);
  return <path data-ink-stroke fill="currentColor" d={d} />;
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
  return [Math.min(1, Math.max(0, x)), Math.min(maxY, Math.max(0, y))];
}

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
  const pointerLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollUnlockRef = useRef<(() => void) | null>(null);
  const livePathRef = useRef<SVGPathElement | null>(null);
  const strokesRef = useRef<ScratchStroke[]>(strokes);
  const historyRef = useRef<InkHistory>(history);
  const activeRef = useRef<ActiveStroke | null>(null);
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

  const applyStrokes = useCallback((next: ScratchStroke[]) => {
    strokesRef.current = next;
    setStrokes(next);
  }, []);

  const applyHistory = useCallback((next: InkHistory) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  const commit = useCallback(
    (next: ScratchStroke[]) => {
      applyStrokes(next);
      applyHistory(push(historyRef.current, next));
      onStrokesChange(next);
    },
    [applyHistory, applyStrokes, onStrokesChange],
  );

  const clearLivePath = useCallback(() => {
    livePathRef.current?.setAttribute("d", "");
  }, []);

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

  const scheduleLive = useCallback((active: ActiveStroke) => {
    if (active.raf !== null) return;
    active.raf = window.requestAnimationFrame(() => {
      active.raf = null;
      if (activeRef.current !== active) return;
      const stroke = active.stroke;
      const path = livePathRef.current;
      if (!stroke || !path) return;
      // last 默认 true：实时笔迹与提交后的形状一致，抬笔不再跳变
      path.setAttribute("d", buildInkPath(stroke));
    });
  }, []);

  /**
   * 丢弃未提交的笔画（手掌先落屏时被笔接管）。
   * 橡皮已经改动了 strokes，必须用按下时的快照还原，避免脏数据和脏历史。
   */
  const discardActive = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    activeRef.current = null;
    if (active.raf !== null) {
      window.cancelAnimationFrame(active.raf);
      active.raf = null;
    }
    if (active.snapshot) applyStrokes(active.snapshot);
    clearLivePath();
    unlockDrawingScroll();
  }, [applyStrokes, clearLivePath, unlockDrawingScroll]);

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
          // 压感直通，不做 EMA/预热：上岸啦同样原样喂给 perfect-freehand
          if (!stroke.pressures) stroke.pressures = [];
          stroke.pressures.push(clampPressure(event.pressure));
        }
      }
    },
    [],
  );

  const eraseAt = useCallback(
    (point: Point, rect: DOMRect, active: ActiveStroke) => {
      if (rect.width <= 0) return;
      // 整笔删除，命中按折线（线段距离）算，半径 = (橡皮 + 笔触) / 2
      const radius = eraserRadius(rect.width, inkSettings.sizePx);
      const current = strokesRef.current;
      const next = current.filter(
        (stroke) => !hitTestStroke(point, stroke, radius),
      );
      if (next.length === current.length) return;
      applyStrokes(next);
      active.changed = true;
    },
    [applyStrokes, inkSettings.sizePx],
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

      if (active.tool === "eraser") {
        if (active.changed) commit(strokesRef.current);
        clearLivePath();
        unlockDrawingScroll();
        return;
      }

      const stroke = active.stroke;
      if (!stroke || stroke.points.length === 0) {
        clearLivePath();
        unlockDrawingScroll();
        return;
      }

      commit([...strokesRef.current, decimateStroke(stroke)]);
      clearLivePath();
      unlockDrawingScroll();
    },
    [clearLivePath, commit, unlockDrawingScroll],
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
    },
    [applyHistory, applyStrokes, onStrokesChange],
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
  }, [applyHistory, applyStrokes, onStrokesChange]);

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

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!open || tool === "hand") return;
    const pointerType: PointerKind =
      event.pointerType === "pen"
        ? "pen"
        : event.pointerType === "touch"
          ? "touch"
          : "mouse";
    if (pointerType === "mouse" && event.button !== 0) return;

    const running = activeRef.current;
    if (running) {
      // 笔优先：笔落下时接管并丢弃正在进行的掌/指笔画；
      // 其余第二指针（掌、第二根手指、鼠标）一律忽略。
      if (pointerType !== "pen" || running.pointerType !== "touch") return;
      discardActive();
    }

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = pointFromClient(event.clientX, event.clientY, rect);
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
    const active: ActiveStroke = {
      pointerId: event.pointerId,
      pointerType,
      tool: tool === "eraser" ? "eraser" : "brush",
      rect,
      stroke: null,
      snapshot: tool === "eraser" ? strokesRef.current : null,
      raf: null,
      changed: false,
    };

    if (tool === "eraser") {
      activeRef.current = active;
      eraseAt(point, rect, active);
      return;
    }

    const stroke: ScratchStroke = {
      points: [point],
      color: INK_DEFAULT_COLOR,
      // 落笔时把当前笔触参数快照进这一笔，之后调参数不影响它
      width: inkStrokeWidth(inkSettings, rect.width),
      version: 2,
      simulated: !isPen,
      options: inkOptionsFromSettings(inkSettings),
    };
    if (isPen) stroke.pressures = [clampPressure(event.pressure)];
    active.stroke = stroke;
    activeRef.current = active;
    scheduleLive(active);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const native = event.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    // 规范里 coalesced 不含当前事件；部分实现又会包含。
    // 统一补上 native，重复点由 appendPoints 的最小距离过滤掉。
    const events = [...coalesced, native];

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

  return (
    <section
      ref={panelRef}
      id="suansuan-scratch-panel"
      data-suansuan-scratch={open ? "true" : undefined}
      data-suansuan-scratch-open={open ? "true" : undefined}
      aria-label={open ? "手写草稿" : undefined}
    >
      {open ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-line bg-surface-2 px-2 py-1">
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

            <InkSettingsButton
              settings={inkSettings}
              onChange={updateInkSettings}
              onReset={resetInkSettings}
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="收起草稿"
            className="inline-flex min-h-11 items-center gap-1 rounded-[8px] border border-line bg-surface px-3 text-xs text-muted hover:text-ink"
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
            "rounded-[6px] border border-line bg-surface-2 px-4 py-4 text-center text-2xl font-medium tabular-nums text-ink",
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
            className="absolute inset-0 overflow-hidden rounded-[6px]"
          >
            <svg
              role="img"
              aria-label={`手写草稿，共 ${strokes.length} 笔`}
              viewBox={`0 0 ${INK_REFERENCE_WIDTH} ${viewAspect * INK_REFERENCE_WIDTH}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full text-accent"
            >
              <title>{`手写草稿，共 ${strokes.length} 笔`}</title>
              {ruledCount > 0 ? (
                <g className="text-line" opacity={0.55} aria-hidden>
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
              ) : null}
              {strokes.map((stroke, index) => (
                <InkStrokePath key={index} stroke={stroke} />
              ))}
              <path ref={livePathRef} data-ink-live fill="currentColor" d="" />
            </svg>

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
