"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  INK_MIN_POINT_DISTANCE,
  INK_REFERENCE_WIDTH,
  INK_RULED_SPACING_PX,
  clampPressure,
  eraserWidth,
  inkSignature,
  isEraseStroke,
  prepareStrokes,
  resolveAspect,
  strokeDotDiameter,
  strokePixels,
  type TutorialStroke,
} from "@/lib/annotation/ink";
import {
  INK_COLOR_PRESETS,
  INK_COLOR_STORAGE_KEY,
  INK_DEFAULT_COLOR_ID,
  adaptStrokeColorForTheme,
  resolveInkPresetHex,
  sanitizeInkColorId,
  type InkColorId,
} from "@/lib/annotation/ink-colors";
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
import { hasSeenPen, markPenSeen } from "@/lib/annotation/pen-mode";
import {
  AnnotationToolbar,
  type AnnotationTool,
} from "@/components/tutorial/annotation-toolbar";
import {
  useOptionalTutorialProgress,
} from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/**
 * 每题批注（T9.11b，M21 改为 canvas 增量内核）
 *
 * - 渲染内核 `ink-canvas.ts`：每个 pointermove 只补画新到达的一段，
 *   已画部分永不重绘；无滤波、无抽稀 → 零延迟、抬笔不改形状
 * - 画布 1:1 CSS 像素（不乘 DPR）；高度 = 宽度 × viewAspect，
 *   viewAspect 取「保存时比例」与「当前比例」的较大值，题干变高不拉伸旧笔迹
 * - 橡皮是像素擦除，以 `kind:"erase"` 的笔画进历史栈
 * - 输入层：透明 div，Pointer Events；笔/鼠标书写，手机触屏兜底
 * - 坐标：x/宽、y/宽（v2）；旧数据按 aspect 迁移
 * - 只保存有笔画的题；localStorage key 不变
 */

type DrawingTool = "brush" | "eraser";

/** 读取根元素 CSS 变量值，用于按主题解析画笔墨色。 */
function readRootCssVar(name: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

interface ActiveGesture {
  pointerId: number;
  tool: DrawingTool;
  rect: DOMRect;
  /** 画布 backing store 宽度；归一化坐标 = 像素 / 它 */
  canvasWidth: number;
  /** 实时绘制队列：paintIncremental 会 shift，只留最后 3 个点 */
  live: InkPixel[];
  /** 完整笔迹（归一化），抬笔时落库 */
  stroke: TutorialStroke;
  firstMove: boolean;
  moved: boolean;
  /** 最近一次事件时间；用来判定「pointerup 丢失」的僵死手势 */
  lastAt: number;
}

/**
 * 手势僵死阈值：pointerup 丢失时 activeRef 会一直占着，
 * 之后所有 pointerdown 都被忽略，批注就再也写不进去了。
 */
const INK_GESTURE_STALE_MS = 1200;

/** 可能同时有多张题卡处于编辑态；全部退出后才恢复底栏。 */
const activeAnnotationEditors = new Set<string>();

const inkColorListeners = new Set<() => void>();

function readStoredInkColor(): InkColorId {
  if (typeof window === "undefined") return INK_DEFAULT_COLOR_ID;
  try {
    const saved = window.localStorage.getItem(INK_COLOR_STORAGE_KEY);
    return saved ? sanitizeInkColorId(saved) : INK_DEFAULT_COLOR_ID;
  } catch {
    return INK_DEFAULT_COLOR_ID;
  }
}

function subscribeInkColor(listener: () => void): () => void {
  inkColorListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      inkColorListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === INK_COLOR_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    inkColorListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeStoredInkColor(next: InkColorId): void {
  try {
    window.localStorage.setItem(INK_COLOR_STORAGE_KEY, next);
  } catch {
    // 隐私模式写失败只影响下次默认值
  }
  for (const listener of inkColorListeners) listener();
}

function aspectFromRect(rect: DOMRect): number | undefined {
  if (rect.width > 0 && rect.height > 0) return rect.height / rect.width;
  return undefined;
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

export interface ExternalAnnotationStorage {
  annotation?: {
    strokes: TutorialStroke[];
    aspect?: number;
    updatedAt?: number;
  };
  onSave: (strokes: TutorialStroke[], aspect?: number) => void;
}

export function AnnotationCanvas({
  blockId,
  editing,
  onExit,
  showRuledLines = true,
  externalStorage,
}: {
  blockId: string;
  editing: boolean;
  onExit: () => void;
  showRuledLines?: boolean;
  externalStorage?: ExternalAnnotationStorage;
}) {
  const ctxProgress = useOptionalTutorialProgress();
  if (!externalStorage && !ctxProgress) {
    throw new Error(
      "AnnotationCanvas 必须在 TutorialProgressProvider 内使用，或传入 externalStorage",
    );
  }
  const annotation = externalStorage
    ? externalStorage.annotation
    : ctxProgress!.progress.annotations[blockId];
  const savedStrokes = annotation?.strokes;
  const savedAspect = annotation?.aspect;
  const savedUpdatedAt = annotation?.updatedAt;

  const setAnnotation = useCallback(
    (id: string, nextStrokes: TutorialStroke[], aspect?: number) => {
      if (externalStorage) {
        externalStorage.onSave(nextStrokes, aspect);
        return;
      }
      ctxProgress!.setAnnotation(id, nextStrokes, aspect);
    },
    [ctxProgress, externalStorage],
  );

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [strokes, setStrokes] = useState<TutorialStroke[]>([]);
  const [history, setHistory] = useState<InkHistory>(() => createHistory([]));
  const [tool, setTool] = useState<AnnotationTool>("brush");
  const colorId = useSyncExternalStore(
    subscribeInkColor,
    readStoredInkColor,
    () => INK_DEFAULT_COLOR_ID,
  );
  const {
    settings: inkSettings,
    update: updateInkSettings,
    reset: resetInkSettings,
  } = useInkSettings();

  // 批注编辑时隐藏移动底栏与题卡 sticky 操作行（M35.4）。
  useEffect(() => {
    if (!editing) return;
    activeAnnotationEditors.add(blockId);
    // 与 editLayer 的 data-annotation-editing 区分，避免 E2E/DOM 选择器串台。
    document.documentElement.dataset.annotationActive = "true";
    return () => {
      activeAnnotationEditors.delete(blockId);
      if (activeAnnotationEditors.size === 0) {
        delete document.documentElement.dataset.annotationActive;
      }
    };
  }, [blockId, editing]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const editLayerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const scrollUnlockRef = useRef<(() => void) | null>(null);
  const strokesRef = useRef<TutorialStroke[]>([]);
  const historyRef = useRef<InkHistory>(history);
  const activeRef = useRef<ActiveGesture | null>(null);
  const wasEditingRef = useRef(false);
  const loadedBlockIdRef = useRef<string | null>(null);
  const finishRef = useRef<() => void>(() => {});
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    targetId: string;
    strokes: TutorialStroke[];
    aspect?: number;
    save: (id: string, nextStrokes: TutorialStroke[], aspect?: number) => void;
  } | null>(null);

  const clearSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const flushAnnotationSave = useCallback(() => {
    clearSaveTimer();
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    pending.save(pending.targetId, pending.strokes, pending.aspect);
  }, [clearSaveTimer]);

  const scheduleAnnotationSave = useCallback(
    (nextStrokes: TutorialStroke[], aspect?: number) => {
      pendingSaveRef.current = {
        targetId: blockId,
        strokes: nextStrokes,
        aspect,
        save: setAnnotation,
      };
      clearSaveTimer();
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        const pending = pendingSaveRef.current;
        if (!pending) return;
        pendingSaveRef.current = null;
        pending.save(pending.targetId, pending.strokes, pending.aspect);
      }, 400);
    },
    [blockId, clearSaveTimer, setAnnotation],
  );

  const commitAnnotationImmediate = useCallback(
    (nextStrokes: TutorialStroke[], aspect?: number) => {
      clearSaveTimer();
      pendingSaveRef.current = null;
      setAnnotation(blockId, nextStrokes, aspect);
    },
    [blockId, clearSaveTimer, setAnnotation],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushAnnotationSave();
    };
    const onPageHide = () => flushAnnotationSave();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flushAnnotationSave();
    };
  }, [flushAnnotationSave]);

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
  // 画布 CSS 像素高度；与 backing store 高度一致，保证 1:1
  const canvasHeight = size.width > 0 ? Math.round(size.width * viewAspect) : 0;
  // 淡横线：按 CSS px 间距换算到 viewBox
  const ruledUnit = size.width > 0 ? INK_REFERENCE_WIDTH / size.width : 0;
  const ruledCount =
    size.width > 0 && size.height > 0
      ? Math.floor(size.height / INK_RULED_SPACING_PX)
      : 0;
  const inkCount = strokes.filter((stroke) => !isEraseStroke(stroke)).length;

  const applyStrokes = useCallback((next: TutorialStroke[]) => {
    strokesRef.current = next;
    setStrokes(next);
  }, []);

  const applyHistory = useCallback((next: InkHistory) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  /** 整屏重放：undo / redo / 清空 / 改尺寸 / 切编辑态 / 切明暗主题都走这里 */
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

  // 监听明暗主题切换，立即重放笔迹以自适应高对比墨色
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return;
    }
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      replay(strokesRef.current);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [replay]);

  // 挂载时先同步量一次容器。
  // ResizeObserver 的首帧通知在后台标签页 / 被遮挡时不派发，只靠它会让画布
  // 停在 1×1；getBoundingClientRect 是同步的。
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (!(rect.width > 0) || !(rect.height > 0)) return;
    setSize((prev) =>
      prev.width === rect.width && prev.height === rect.height
        ? prev
        : { width: rect.width, height: rect.height },
    );
  }, []);

  // 画布尺寸 = 书写面 CSS 尺寸（1:1，不乘 DPR）；改尺寸会清空位图，必须重放。
  // 必须排在「读数据 → 重放」的 effect 之前，保证它们重放时画布已是新尺寸。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, canvasHeight);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    ctxRef.current = prepareContext(canvas);
    replay(strokesRef.current);
  }, [canvasHeight, replay, size.width]);

  const [prevSync, setPrevSync] = useState<{
    blockId: string;
    editing: boolean;
    savedStrokes: readonly TutorialStroke[] | undefined;
    savedUpdatedAt?: number;
    migrationAspect: number;
  }>({
    blockId,
    editing,
    savedStrokes,
    savedUpdatedAt,
    migrationAspect,
  });

  if (
    prevSync.blockId !== blockId ||
    prevSync.editing !== editing ||
    prevSync.savedStrokes !== savedStrokes ||
    prevSync.savedUpdatedAt !== savedUpdatedAt ||
    prevSync.migrationAspect !== migrationAspect
  ) {
    const blockChanged = prevSync.blockId !== blockId;
    const enteringEdit = !prevSync.editing && editing;
    setPrevSync({
      blockId,
      editing,
      savedStrokes,
      savedUpdatedAt,
      migrationAspect,
    });
    if (!editing || enteringEdit || blockChanged) {
      const next = prepareStrokes(savedStrokes, migrationAspect);
      setStrokes(next);
      setHistory(createHistory(next));
    }
  }

  // 非编辑态：同步 ref 并重绘已保存数据。
  useEffect(() => {
    if (editing) return;
    loadedBlockIdRef.current = blockId;
    const next = prepareStrokes(savedStrokes, migrationAspect);
    strokesRef.current = next;
    historyRef.current = createHistory(next);
    replay(next);
  }, [
    blockId,
    editing,
    migrationAspect,
    replay,
    savedStrokes,
    savedUpdatedAt,
  ]);

  // 进入编辑态或切换 blockId：历史栈与画布干净重置为当前 blockId 的已存笔画，
  // 杜绝编辑态跨材料切换时残留旧材料红线或误写入新材料。
  useEffect(() => {
    if (!editing) {
      wasEditingRef.current = false;
      return;
    }
    if (wasEditingRef.current && loadedBlockIdRef.current === blockId) return;
    wasEditingRef.current = true;
    loadedBlockIdRef.current = blockId;
    const next = prepareStrokes(savedStrokes, migrationAspect);
    strokesRef.current = next;
    historyRef.current = createHistory(next);
    replay(next);
  }, [
    blockId,
    editing,
    migrationAspect,
    replay,
    savedStrokes,
    savedUpdatedAt,
  ]);

  /**
   * 一笔期间锁住整页滚动：手掌落在书写层之外时也不会把页面带走。
   * 教程页很长，这一点比速算草稿更要紧。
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
    const layer = editLayerRef.current;
    if (!editing || !layer) return;
    return bindScrollBlock(layer);
  }, [editing]);

  // 退出编辑/卸载时兜底释放，避免页面永久滚不动
  useEffect(() => unlockDrawingScroll, [unlockDrawingScroll]);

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

      const saveAspect = aspectFromRect(active.rect) ?? aspectForSave;
      const points = trimToLimit(active.stroke.points);
      const committed: TutorialStroke = { ...active.stroke, points };
      if (active.stroke.pressures) {
        committed.pressures = trimToLimit(active.stroke.pressures).slice(
          0,
          points.length,
        );
      }

      const next = [...strokesRef.current, committed];
      applyStrokes(next);
      applyHistory(push(historyRef.current, next));
      scheduleAnnotationSave(next, saveAspect);
    },
    [
      applyHistory,
      applyStrokes,
      aspectForSave,
      replay,
      scheduleAnnotationSave,
      unlockDrawingScroll,
    ],
  );

  useEffect(() => {
    finishRef.current = () => finishPointer();
  }, [finishPointer]);

  // 切换 blockId 时先释放未完成手势并立即刷写旧 blockId 待存笔迹，
  // 确保防抖期间切材料不丢笔、不串写到新 blockId。
  useEffect(() => {
    return () => {
      if (activeRef.current) {
        activeRef.current = null;
        unlockDrawingScroll();
      }
      flushAnnotationSave();
    };
  }, [blockId, flushAnnotationSave, unlockDrawingScroll]);

  // 退出编辑/切题时结束当前笔并立即刷写待存笔画，避免“粘笔”或防抖丢笔
  useEffect(() => {
    if (editing) return;
    finishRef.current();
    flushAnnotationSave();
  }, [editing, flushAnnotationSave]);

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
      commitAnnotationImmediate(next.present, aspectForSave);
      replay(next.present);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [aspectForSave, commitAnnotationImmediate, editing, onExit, replay]);

  const eraseAlongPath = useCallback(
    (from: InkPixel | undefined, to: InkPixel, radius: number) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      eraseAlong(ctx, to, from, radius);
    },
    [],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    if (tool === "hand") return;
    const pointerType = event.pointerType || "mouse";
    if (pointerType === "pen") markPenSeen();
    if (pointerType === "touch" && hasSeenPen()) return;
    const running = activeRef.current;
    if (running) {
      const stale = Date.now() - running.lastAt > INK_GESTURE_STALE_MS;
      if (running.pointerId === event.pointerId || stale) {
        activeRef.current = null;
        unlockDrawingScroll();
        if (running.moved) replay(strokesRef.current);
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
    // 一笔期间整页禁滚：教程页很长，手掌落在画布外也不能把页面带走
    lockDrawingScroll();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件/触屏边界下可能不支持捕获，不影响绘制
    }

    const isPen = pointerType === "pen";
    const isErase = tool === "eraser";
    const stroke: TutorialStroke = {
      points: [[point.x / canvas.width, point.y / canvas.width]],
      color: resolveInkPresetHex(colorId, readRootCssVar),
      // 落笔时换算：之后调参数不影响这一笔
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
    if (!editing) return;
    if (event.pointerType === "pen") markPenSeen();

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
    const events: PointerEvent[] =
      coalesced.length > 0 ? coalesced : [native];
    const isErase = active.tool === "eraser";
    const isPen = event.pointerType === "pen";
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
        eraseAlongPath(
          active.live[active.live.length - 2],
          point,
          eraseRadius,
        );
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

  const handleUndo = useCallback(() => {
    finishRef.current();
    const current = historyRef.current;
    const next = undo(current);
    if (next === current) return;
    historyRef.current = next;
    setHistory(next);
    strokesRef.current = next.present;
    setStrokes(next.present);
    commitAnnotationImmediate(next.present, aspectForSave);
    replay(next.present);
  }, [aspectForSave, commitAnnotationImmediate, replay]);

  const handleRedo = useCallback(() => {
    finishRef.current();
    const current = historyRef.current;
    const next = redo(current);
    if (next === current) return;
    historyRef.current = next;
    setHistory(next);
    strokesRef.current = next.present;
    setStrokes(next.present);
    commitAnnotationImmediate(next.present, aspectForSave);
    replay(next.present);
  }, [aspectForSave, commitAnnotationImmediate, replay]);

  const handleClear = useCallback(() => {
    finishRef.current();
    const current = strokesRef.current;
    if (current.length === 0) return;
    const nextHistory = push(historyRef.current, []);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    strokesRef.current = [];
    setStrokes([]);
    commitAnnotationImmediate([]);
    replay([]);
  }, [commitAnnotationImmediate, replay]);

  const chooseTool = (next: AnnotationTool) => {
    if (next === tool) return;
    finishRef.current();
    setTool(next);
  };
  const chooseColor = (next: InkColorId) => {
    finishRef.current();
    writeStoredInkColor(next);
    if (tool !== "brush") {
      setTool("brush");
    }
  };
  const handleExit = () => {
    finishRef.current();
    flushAnnotationSave();
    onExit();
  };

  return (
    <>
      <div
        ref={containerRef}
        className="pointer-events-none absolute inset-0 z-10"
      >
        <div className="absolute inset-0 overflow-hidden rounded-card">
          {showRuledLines && ruledCount > 0 ? (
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
            aria-label={`题目批注，共 ${inkCount} 笔`}
            data-ink-canvas="annotation"
            data-ink-count={inkCount}
            data-ink-signature={inkSignature(strokes)}
            style={{ height: canvasHeight > 0 ? `${canvasHeight}px` : undefined }}
            className="pointer-events-none absolute inset-x-0 top-0 w-full"
          />
        </div>

        <div
          ref={editLayerRef}
          data-annotation-editing={editing ? "true" : undefined}
          aria-hidden="true"
          className={cn(
            "absolute inset-0",
            editing && tool !== "hand"
              ? "pointer-events-auto cursor-crosshair touch-none select-none [-webkit-touch-callout:none]"
              : "pointer-events-none",
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>

      {editing ? (
        <AnnotationToolbar
          tool={tool}
          canUndo={canUndo(history)}
          canRedo={canRedo(history)}
          onToolChange={chooseTool}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClear={handleClear}
          onExit={handleExit}
          colorId={colorId}
          colorPresets={INK_COLOR_PRESETS}
          onColorChange={chooseColor}
          settingsSlot={
            <InkSettingsButton
              settings={inkSettings}
              onChange={updateInkSettings}
              onReset={resetInkSettings}
            />
          }
        />
      ) : null}
    </>
  );
}
