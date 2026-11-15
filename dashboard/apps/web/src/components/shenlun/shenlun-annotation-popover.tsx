"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { X } from "lucide-react";
import {
  SHENLUN_ANNOTATION_COLORS,
  SHENLUN_ANNOTATION_MAX_NOTE,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
} from "@/lib/shenlun-annotation";
import type {
  PendingShenlunAnnotationSelection,
  ShenlunAnnotationPresentation,
} from "@/components/shenlun/shenlun-annotation-context";

const COLOR_LABELS: Record<ShenlunAnnotationColor, string> = {
  accent: "重点",
  warning: "问题",
  negative: "风险",
};

const COLOR_DOTS: Record<ShenlunAnnotationColor, string> = {
  accent: "bg-accent",
  warning: "bg-warning",
  negative: "bg-negative",
};

export interface ShenlunAnnotationPopoverProps {
  mode: "create" | "edit";
  presentation: Exclude<ShenlunAnnotationPresentation, "auto">;
  pending: PendingShenlunAnnotationSelection | null;
  annotation: ShenlunAnnotation | null;
  /** 原文已更新，当前 quote 无法在段内定位 */
  stale: boolean;
  anchor: DOMRect | null;
  storageError: string | null;
  onClose: () => void;
  onCreate: (input: {
    color: ShenlunAnnotationColor;
    note: string;
  }) => void;
  onUpdate: (patch: {
    color: ShenlunAnnotationColor;
    note: string;
  }) => void;
  onDelete: () => void;
}

/**
 * 批注浮层（M28）
 *
 * - 桌面 aside：锚定在选区/高亮附近，自动夹在视口内；
 * - 抽屉/窄屏：固定在底部，避开原生选区菜单；
 * - 新建时点颜色立即高亮；点「写批注」才展开备注并显式保存。
 */
export function ShenlunAnnotationPopover({
  mode,
  presentation,
  pending,
  annotation,
  stale,
  anchor,
  storageError,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: ShenlunAnnotationPopoverProps) {
  const noteInputId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [color, setColor] = useState<ShenlunAnnotationColor>(
    annotation?.color ?? "accent",
  );
  const [note, setNote] = useState(annotation?.note ?? "");
  const [noteMode, setNoteMode] = useState(mode === "edit");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({
    visibility: "hidden",
  });

  const quote = mode === "edit" ? (annotation?.quote ?? "") : (pending?.quote ?? "");
  const noteVisible = mode === "edit" || noteMode;
  const title =
    mode === "edit" ? "编辑批注" : noteMode ? "写批注" : "标记这句";

  useEffect(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    return () => {
      const target = returnFocusRef.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!noteVisible) return;
    const element = textareaRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
  }, [noteVisible]);

  useLayoutEffect(() => {
    const element = panelRef.current;
    if (!element) return;
    const margin = 8;
    const height = element.getBoundingClientRect().height || 220;
    if (presentation === "bottom") {
      setPosition({
        left: margin,
        right: margin,
        bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
        width: "auto",
        maxWidth: 520,
        marginLeft: "auto",
        marginRight: "auto",
        maxHeight: "min(60dvh, 520px)",
        overflowY: "auto",
        visibility: "visible",
      });
      return;
    }
    const width = Math.min(380, window.innerWidth - margin * 2);
    const preferredTop = anchor
      ? anchor.top - height - margin
      : (window.innerHeight - height) / 2;
    let top = preferredTop;
    if (top < margin) {
      top = anchor ? anchor.bottom + margin : margin;
    }
    top = Math.max(
      margin,
      Math.min(top, Math.max(margin, window.innerHeight - height - margin)),
    );
    let left = anchor ? anchor.left : (window.innerWidth - width) / 2;
    left = Math.max(
      margin,
      Math.min(left, Math.max(margin, window.innerWidth - width - margin)),
    );
    const availableHeight = Math.max(160, window.innerHeight - top - margin);
    setPosition({
      top,
      left,
      width,
      maxHeight: Math.min(520, availableHeight),
      overflowY: "auto",
      visibility: "visible",
    });
  }, [anchor, presentation, mode, noteMode, stale, storageError]);

  const submit = (): void => {
    if (mode === "edit") {
      onUpdate({ color, note: note.trim() });
      return;
    }
    if (!note.trim()) return;
    onCreate({ color, note: note.trim() });
  };

  const onTextareaKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ): void => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={mode === "edit" ? "编辑批注" : "添加批注"}
      data-shenlun-annotation-ui
      data-shenlun-annotation-popover={mode}
      className="fixed z-[70] rounded-card border border-line-strong bg-surface p-3"
      style={position}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-ink">{title}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭批注"
          data-shenlun-annotation-close
          className="-mr-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      {quote ? (
        <p className="mt-1.5 line-clamp-2 text-2xs leading-4 text-subtle">
          「{quote}」
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="高亮颜色">
        {SHENLUN_ANNOTATION_COLORS.map((id) => {
          const selected = color === id;
          return (
            <button
              key={id}
              type="button"
              data-shenlun-annotation-color={id}
              aria-pressed={noteVisible ? selected : undefined}
              aria-label={
                noteVisible ? COLOR_LABELS[id] : `用${COLOR_LABELS[id]}高亮`
              }
              onClick={() => {
                if (mode === "create" && !noteMode) {
                  onCreate({ color: id, note: "" });
                  return;
                }
                setColor(id);
              }}
              className={[
                "inline-flex min-h-8 items-center gap-1 rounded-md border px-2 text-xs",
                selected
                  ? "border-accent/50 bg-surface-2 text-ink"
                  : "border-line text-muted hover:bg-surface-2 hover:text-ink",
              ].join(" ")}
            >
              <span
                aria-hidden
                className={`size-2 rounded-full ${COLOR_DOTS[id]}`}
              />
              {COLOR_LABELS[id]}
            </button>
          );
        })}
      </div>

      {noteVisible ? (
        <div className="mt-2">
          <label htmlFor={noteInputId} className="text-2xs text-subtle">
            备注（可选）
          </label>
          <textarea
            ref={textareaRef}
            id={noteInputId}
            data-shenlun-annotation-note-input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={onTextareaKeyDown}
            maxLength={SHENLUN_ANNOTATION_MAX_NOTE}
            rows={3}
            placeholder="写你的判断、提炼方向或易错点…"
            className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas px-2.5 py-2 text-[12px] leading-5 text-ink placeholder:text-subtle"
          />
          <p className="mt-1 text-right text-2xs num text-subtle">
            {note.length}/{SHENLUN_ANNOTATION_MAX_NOTE}
          </p>
        </div>
      ) : null}

      {stale ? (
        <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-2xs leading-4 text-warning">
          原文已更新，找不到原句；备注仍保留，可编辑或删除。
        </p>
      ) : null}

      {storageError ? (
        <p
          data-shenlun-annotation-storage-error
          className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-2xs leading-4 text-warning"
        >
          {storageError}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {mode === "edit" ? (
          <>
            <button
              type="button"
              onClick={submit}
              data-shenlun-annotation-save
              className="inline-flex min-h-8 items-center rounded-md border border-accent/50 bg-accent/15 px-2.5 text-xs text-accent hover:bg-accent/20"
            >
              保存
            </button>
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={onDelete}
                  data-shenlun-annotation-delete-confirm
                  className="inline-flex min-h-8 items-center rounded-md border border-negative/50 bg-negative/10 px-2.5 text-xs text-negative"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-xs text-muted hover:text-ink"
                >
                  返回
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                data-shenlun-annotation-delete
                className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-xs text-muted hover:border-negative/40 hover:text-negative"
              >
                删除
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
          </>
        ) : noteMode ? (
          <>
            <button
              type="button"
              onClick={submit}
              disabled={note.trim().length === 0}
              data-shenlun-annotation-save
              className="inline-flex min-h-8 items-center rounded-md border border-accent/50 bg-accent/15 px-2.5 text-xs text-accent hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              保存批注
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setNoteMode(true)}
              data-shenlun-annotation-note-open
              className="inline-flex min-h-8 items-center rounded-md border border-accent/50 bg-accent/15 px-2.5 text-xs text-accent hover:bg-accent/20"
            >
              写批注
            </button>
            <span className="text-2xs text-subtle">
              点颜色直接高亮
            </span>
          </>
        )}
      </div>
    </div>
  );
}
