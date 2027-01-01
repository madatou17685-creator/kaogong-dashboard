"use client";

import { Delete, Keyboard, CornerDownLeft, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface TouchNumpadProps {
  /** 是否允许输入小数点 `.`（默认 true） */
  allowDecimal?: boolean;
  /** 是否允许输入分数斜杠 `/`（如百化分题型，默认 false） */
  allowSlash?: boolean;
  /** 是否允许切换正负号 `±`（默认 true） */
  allowSign?: boolean;
  /** 双输入字段（前期 A / 变化量 X）时的当前目标切换条 */
  fieldTabs?: {
    activeField: "a" | "x";
    onSelectField: (field: "a" | "x") => void;
    aLabel?: string;
    xLabel?: string;
  };
  /** 确认按钮文案（默认「确认提交」，双字段在 A 且 X 为空时可传「下一栏 X」） */
  submitLabel?: string;
  disabled?: boolean;
  onDigit: (char: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onToggleSign: () => void;
  onSubmit: () => void;
  onClose?: () => void;
}

const KEY_BASE =
  "tap-control flex min-h-12 select-none touch-manipulation items-center justify-center rounded-control border border-line bg-surface font-mono text-lg font-semibold num text-ink transition-colors hover:border-line-strong active:bg-riso-butter active:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

/**
 * 速算紧凑触屏数字小键盘（全键 ≥ 48px 粗指针友好）：
 * - 避免移动/平板系统软键盘反复弹出遮挡题目与手写草稿；
 * - 按键 `onPointerDown` 阻止抢焦点，与实体蓝牙/笔记本键盘无缝共存。
 */
export function TouchNumpad({
  allowDecimal = true,
  allowSlash = false,
  allowSign = true,
  fieldTabs,
  submitLabel = "确认提交",
  disabled = false,
  onDigit,
  onBackspace,
  onClear,
  onToggleSign,
  onSubmit,
  onClose,
}: TouchNumpadProps) {
  const preventFocusSteal = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  return (
    <section
      aria-label="触屏数字小键盘"
      data-testid="suansuan-touch-numpad"
      className="riso-sheet mt-3 space-y-2 bg-surface-2/60 p-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-2xs font-semibold text-muted">
            <Keyboard className="size-3.5" aria-hidden />
            内置数字键盘
          </span>
          {fieldTabs ? (
            <div
              role="tablist"
              aria-label="选择输入栏"
              className="inline-flex rounded-control border border-line bg-surface p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={fieldTabs.activeField === "a"}
                onPointerDown={preventFocusSteal}
                onClick={() => fieldTabs.onSelectField("a")}
                className={cn(
                  "tap-compact min-h-8 rounded-[4px] px-2.5 text-2xs font-semibold transition-colors",
                  fieldTabs.activeField === "a"
                    ? "bg-riso-butter text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                {fieldTabs.aLabel ?? "前期 A"}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fieldTabs.activeField === "x"}
                onPointerDown={preventFocusSteal}
                onClick={() => fieldTabs.onSelectField("x")}
                className={cn(
                  "tap-compact min-h-8 rounded-[4px] px-2.5 text-2xs font-semibold transition-colors",
                  fieldTabs.activeField === "x"
                    ? "bg-riso-butter text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                {fieldTabs.xLabel ?? "变化量 X"}
              </button>
            </div>
          ) : null}
        </div>

        {onClose ? (
          <button
            type="button"
            onPointerDown={preventFocusSteal}
            onClick={onClose}
            aria-label="收起内置数字键盘"
            className="tap-control inline-flex min-h-8 items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ChevronDown className="size-3.5" aria-hidden />
            收起键盘
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {(["7", "8", "9"] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onPointerDown={preventFocusSteal}
            onClick={() => onDigit(digit)}
            className={KEY_BASE}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="退格"
          title="退格"
          onPointerDown={preventFocusSteal}
          onClick={onBackspace}
          className={cn(KEY_BASE, "bg-surface-2 text-sm text-ink")}
        >
          <Delete className="size-5" aria-hidden />
        </button>

        {(["4", "5", "6"] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onPointerDown={preventFocusSteal}
            onClick={() => onDigit(digit)}
            className={KEY_BASE}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="清空输入"
          onPointerDown={preventFocusSteal}
          onClick={onClear}
          className={cn(KEY_BASE, "bg-surface-2 text-sm font-sans text-muted hover:text-negative")}
        >
          清空
        </button>

        {(["1", "2", "3"] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onPointerDown={preventFocusSteal}
            onClick={() => onDigit(digit)}
            className={KEY_BASE}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || !allowSign}
          aria-label="切换正负号"
          title="切换正负号（±）"
          onPointerDown={preventFocusSteal}
          onClick={onToggleSign}
          className={cn(KEY_BASE, "bg-surface-2 text-base")}
        >
          ±
        </button>

        <button
          type="button"
          disabled={disabled || (!allowDecimal && !allowSlash)}
          aria-label={allowSlash ? "输入分数斜杠 /" : "输入小数点 ."}
          onPointerDown={preventFocusSteal}
          onClick={() => onDigit(allowSlash ? "/" : ".")}
          className={cn(KEY_BASE, "bg-surface-2 text-xl")}
        >
          {allowSlash ? "/" : "."}
        </button>
        <button
          type="button"
          disabled={disabled}
          onPointerDown={preventFocusSteal}
          onClick={() => onDigit("0")}
          className={KEY_BASE}
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled}
          onPointerDown={preventFocusSteal}
          onClick={onSubmit}
          className="tap-control col-span-2 flex min-h-12 select-none touch-manipulation items-center justify-center gap-1.5 rounded-control border-2 border-line-strong bg-accent px-3 font-sans text-sm font-bold text-accent-ink transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CornerDownLeft className="size-4" aria-hidden />
          {submitLabel}
        </button>
      </div>
    </section>
  );
}
