"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  INK_SETTING_RANGES,
  INK_SETTINGS_DEFAULT,
  INK_SETTINGS_STORAGE_KEY,
  sanitizeInkSettings,
  type InkSettingKey,
  type InkSettings,
} from "@/lib/annotation/ink-settings";
import { cn } from "@/lib/cn";

/**
 * 笔触参数（M21）
 *
 * - 只有「笔触大小」一项：粉笔内核的墨点直径恒定，没有变细/平滑/流畅
 * - 参数只影响之后写的笔：落笔时换算进 stroke.width
 * - localStorage 全局共享；隐私模式下读失败回落默认值
 */

const BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-control transition-colors text-muted hover:bg-surface hover:text-ink";

const SETTING_KEYS: InkSettingKey[] = ["sizePx"];

const inkSettingsListeners = new Set<() => void>();
let cachedInkSettingsRaw: string | null | undefined;
let cachedInkSettingsValue: InkSettings = INK_SETTINGS_DEFAULT;

/** 读取失败/未授权（隐私模式）一律用默认值，不抛错，且保持快照引用稳定 */
function readInkSettingsSnapshot(): InkSettings {
  if (typeof window === "undefined") return INK_SETTINGS_DEFAULT;
  try {
    const raw = window.localStorage.getItem(INK_SETTINGS_STORAGE_KEY);
    if (raw === cachedInkSettingsRaw) return cachedInkSettingsValue;
    cachedInkSettingsRaw = raw;
    cachedInkSettingsValue = raw
      ? sanitizeInkSettings(JSON.parse(raw) as unknown)
      : INK_SETTINGS_DEFAULT;
    return cachedInkSettingsValue;
  } catch {
    return INK_SETTINGS_DEFAULT;
  }
}

function getInkSettingsServerSnapshot(): InkSettings {
  return INK_SETTINGS_DEFAULT;
}

function subscribeInkSettings(listener: () => void): () => void {
  inkSettingsListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      inkSettingsListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === INK_SETTINGS_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    inkSettingsListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeInkSettings(settings: InkSettings): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(settings);
  cachedInkSettingsRaw = serialized;
  cachedInkSettingsValue = settings;
  try {
    window.localStorage.setItem(INK_SETTINGS_STORAGE_KEY, serialized);
  } catch {
    // 隐私模式/配额满：只影响下次默认值，不影响本次书写
  }
  for (const listener of inkSettingsListeners) listener();
}

export interface UseInkSettings {
  settings: InkSettings;
  update: (patch: Partial<InkSettings>) => void;
  reset: () => void;
}

/** 首帧用默认值，客户端通过 useSyncExternalStore 订阅 localStorage，避免 SSR/CSR 不一致 */
export function useInkSettings(): UseInkSettings {
  const settings = useSyncExternalStore(
    subscribeInkSettings,
    readInkSettingsSnapshot,
    getInkSettingsServerSnapshot,
  );

  const update = useCallback((patch: Partial<InkSettings>) => {
    const next = sanitizeInkSettings({ ...readInkSettingsSnapshot(), ...patch });
    writeInkSettings(next);
  }, []);

  const reset = useCallback(() => {
    writeInkSettings({ ...INK_SETTINGS_DEFAULT });
  }, []);

  return { settings, update, reset };
}

function formatValue(key: InkSettingKey, value: number): string {
  const range = INK_SETTING_RANGES[key];
  if (key === "sizePx") return `${value.toFixed(range.digits)}${range.unit ?? ""}`;
  return value.toFixed(range.digits);
}

export interface InkSettingsPanelProps {
  settings: InkSettings;
  onChange: (patch: Partial<InkSettings>) => void;
  onReset: () => void;
}

export function InkSettingsPanel({
  settings,
  onChange,
  onReset,
}: InkSettingsPanelProps) {
  return (
    <div
      data-ink-settings="true"
      role="group"
      aria-label="笔触设置"
      className="w-60 rounded-card border border-line bg-surface p-3"
    >
      {SETTING_KEYS.map((key) => {
        const range = INK_SETTING_RANGES[key];
        const value = settings[key];
        return (
          <label key={key} className="mb-3 block last:mb-0">
            <span className="flex items-center justify-between text-xs text-muted">
              <span>{range.label}</span>
              <span className="font-mono num text-ink">
                {formatValue(key, value)}
              </span>
            </span>
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={range.step}
              value={value}
              aria-label={range.label}
              onChange={(event) =>
                onChange({ [key]: Number(event.target.value) })
              }
              className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-accent"
            />
          </label>
        );
      })}

      <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
        <span className="text-2xs leading-relaxed text-subtle">
          只影响之后写的笔
        </span>
        <button
          type="button"
          onClick={onReset}
          aria-label="恢复默认笔触"
          className="inline-flex min-h-9 items-center gap-1 rounded-control border border-line bg-surface-2 px-2 text-xs text-muted hover:text-ink"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          恢复默认
        </button>
      </div>
    </div>
  );
}

export interface InkSettingsButtonProps extends InkSettingsPanelProps {
  /** 面板相对触发按钮的方向；固定底栏用 up */
  placement?: "up" | "down";
  className?: string;
}

export function InkSettingsButton({
  settings,
  onChange,
  onReset,
  placement = "up",
  className,
}: InkSettingsButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="笔触设置"
        aria-expanded={open}
        title="笔触设置"
        className={cn(BUTTON, open && "bg-accent/15 text-accent")}
      >
        <SlidersHorizontal className="size-5" aria-hidden />
      </button>

      {open ? (
        <div
          className={cn(
            "absolute right-0 z-50 max-w-[calc(100vw-1rem)]",
            placement === "up" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          <InkSettingsPanel
            settings={settings}
            onChange={onChange}
            onReset={onReset}
          />
        </div>
      ) : null}
    </div>
  );
}
