"use client";

import {
  Check,
  Eraser,
  Hand,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";
import type { InkColorId, InkColorPreset } from "@/lib/annotation/ink-colors";
import { cn } from "@/lib/cn";

/**
 * 批注工具栏（T9.11c，M20.8 加笔触设置槽位）
 *
 * - 仅编辑态渲染；固定视口底部，避开 Home Indicator
 * - 每个按钮 ≥ 44×44；aria-label 固定，E2E 依赖
 * - 画笔 / 橡皮 / 手形用 aria-pressed
 */

export type AnnotationTool = "brush" | "eraser" | "hand";

const BASE_BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-control transition-colors";
const ACTIVE_BUTTON = "bg-accent/15 text-accent";
const INACTIVE_BUTTON = "text-muted hover:bg-surface-2 hover:text-ink";

export interface AnnotationToolbarProps {
  tool: AnnotationTool;
  canUndo: boolean;
  canRedo: boolean;
  onToolChange: (tool: AnnotationTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onExit: () => void;
  /** 笔触设置按钮（M20.8）；不传则不渲染 */
  settingsSlot?: ReactNode;
  /** 当前画笔颜色 ID（可选） */
  colorId?: InkColorId;
  /** 可选画笔颜色预设 */
  colorPresets?: readonly InkColorPreset[];
  /** 切换画笔颜色 */
  onColorChange?: (colorId: InkColorId) => void;
}

export function AnnotationToolbar({
  tool,
  canUndo,
  canRedo,
  onToolChange,
  onUndo,
  onRedo,
  onClear,
  onExit,
  settingsSlot,
  colorId,
  colorPresets,
  onColorChange,
}: AnnotationToolbarProps) {
  const activePreset =
    colorPresets && colorId
      ? colorPresets.find((preset) => preset.id === colorId)
      : undefined;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-1.5 px-2"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      {colorPresets && colorId && onColorChange ? (
        <div
          role="radiogroup"
          aria-label="画笔颜色"
          className="flex max-w-[calc(100vw-1rem)] flex-wrap items-center justify-center gap-1 rounded-card border border-line bg-canvas/95 px-1.5 py-1"
        >
          {colorPresets.map((preset) => {
            const active = colorId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`画笔颜色：${preset.label}`}
                title={preset.label}
                onClick={() => onColorChange(preset.id)}
                className={cn(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-control border transition-colors",
                  active
                    ? "border-mark bg-mark-soft"
                    : "border-transparent hover:border-line hover:bg-surface-2",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-4 rounded-full border border-line-strong",
                    active && "ring-2 ring-mark ring-offset-1 ring-offset-canvas",
                  )}
                  style={{ backgroundColor: preset.swatch }}
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        role="toolbar"
        aria-label="批注工具"
        className="flex max-w-[calc(100vw-1rem)] flex-wrap items-center justify-center gap-1 rounded-card border border-line bg-canvas/95 p-1"
      >
        <span className="sr-only">
          用触控笔在题目上书写；工具栏可撤销、擦除、退出
        </span>

        <button
          type="button"
          onClick={() => onToolChange("brush")}
          aria-pressed={tool === "brush"}
          aria-label="画笔"
          className={cn(
            BASE_BUTTON,
            "relative",
            tool === "brush" ? ACTIVE_BUTTON : INACTIVE_BUTTON,
          )}
        >
          <Pencil className="size-5" aria-hidden />
          {activePreset ? (
            <span
              aria-hidden
              className="absolute right-1.5 bottom-1.5 size-2 rounded-full border border-canvas"
              style={{ backgroundColor: activePreset.swatch }}
            />
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => onToolChange("eraser")}
          aria-pressed={tool === "eraser"}
          aria-label="橡皮"
          className={cn(
            BASE_BUTTON,
            tool === "eraser" ? ACTIVE_BUTTON : INACTIVE_BUTTON,
          )}
        >
          <Eraser className="size-5" aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => onToolChange("hand")}
          aria-pressed={tool === "hand"}
          aria-label="手形"
          className={cn(
            BASE_BUTTON,
            tool === "hand" ? ACTIVE_BUTTON : INACTIVE_BUTTON,
          )}
        >
          <Hand className="size-5" aria-hidden />
        </button>

        <span className="mx-0.5 h-6 w-px bg-line" aria-hidden />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="撤销"
          className={cn(
            BASE_BUTTON,
            INACTIVE_BUTTON,
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          <Undo2 className="size-5" aria-hidden />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="重做"
          className={cn(
            BASE_BUTTON,
            INACTIVE_BUTTON,
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          <Redo2 className="size-5" aria-hidden />
        </button>

        <button
          type="button"
          onClick={onClear}
          aria-label="清空"
          className={cn(BASE_BUTTON, INACTIVE_BUTTON, "hover:text-negative")}
        >
          <Trash2 className="size-5" aria-hidden />
        </button>

        <span className="mx-0.5 h-6 w-px bg-line" aria-hidden />

        {settingsSlot}

        <button
          type="button"
          onClick={onExit}
          aria-label="退出批注"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control bg-surface-2 px-3 text-[13px] text-ink transition-colors hover:bg-accent/10 hover:text-accent"
        >
          <Check className="size-4" aria-hidden />
          完成
        </button>
      </div>
    </div>
  );
}
