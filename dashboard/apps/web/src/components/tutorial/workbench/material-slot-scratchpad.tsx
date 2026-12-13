"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight, Copy, Eraser, Table2 } from "lucide-react";
import type { MaterialGroupIR } from "@kg/tutorial/ir-types";
import { cn } from "@/lib/cn";

interface SlotDefinition {
  key: string;
  label: string;
}

interface StoredScratchpadState {
  common: Record<string, string>;
  perQuestion: Record<string, Record<string, string>>;
}

function buildSlots(materialGroup: MaterialGroupIR): SlotDefinition[] {
  if (
    materialGroup.layoutHint === "queue" ||
    (materialGroup.slots !== undefined && materialGroup.slots > 0)
  ) {
    const count = materialGroup.slots ?? 6;
    return Array.from({ length: count }, (_, idx) => ({
      key: `slot-${idx + 1}`,
      label: `位 ${idx + 1}`,
    }));
  }

  if (materialGroup.groupNames && materialGroup.groupNames.length > 0) {
    return materialGroup.groupNames.map((name, idx) => ({
      key: `group-${idx + 1}`,
      label: name,
    }));
  }

  return Array.from({ length: 4 }, (_, idx) => ({
    key: `bucket-${idx + 1}`,
    label: `栏位 ${idx + 1}`,
  }));
}

function loadStoredState(storageKey: string): StoredScratchpadState {
  if (typeof window === "undefined") {
    return { common: {}, perQuestion: {} };
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return { common: {}, perQuestion: {} };
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "common" in parsed &&
      "perQuestion" in parsed
    ) {
      const rec = parsed as Partial<StoredScratchpadState>;
      return {
        common:
          typeof rec.common === "object" && rec.common !== null
            ? (rec.common as Record<string, string>)
            : {},
        perQuestion:
          typeof rec.perQuestion === "object" && rec.perQuestion !== null
            ? (rec.perQuestion as Record<string, Record<string, string>>)
            : {},
      };
    }
  } catch {
    // 忽略损坏的 sessionStorage 草稿
  }
  return { common: {}, perQuestion: {} };
}

const EMPTY_SCRATCHPAD_STATE: StoredScratchpadState = {
  common: {},
  perQuestion: {},
};
const slotScratchpadListeners = new Set<() => void>();
const slotScratchpadCache = new Map<
  string,
  { raw: string | null; value: StoredScratchpadState }
>();

function readSlotScratchpadSnapshot(storageKey: string): StoredScratchpadState {
  if (typeof window === "undefined") return EMPTY_SCRATCHPAD_STATE;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const cached = slotScratchpadCache.get(storageKey);
    if (cached && cached.raw === raw) return cached.value;
    const value = loadStoredState(storageKey);
    slotScratchpadCache.set(storageKey, { raw, value });
    return value;
  } catch {
    return EMPTY_SCRATCHPAD_STATE;
  }
}

function getSlotScratchpadServerSnapshot(): StoredScratchpadState {
  return EMPTY_SCRATCHPAD_STATE;
}

function subscribeSlotScratchpad(listener: () => void): () => void {
  slotScratchpadListeners.add(listener);
  return () => {
    slotScratchpadListeners.delete(listener);
  };
}

function writeSlotScratchpadState(
  storageKey: string,
  next: StoredScratchpadState,
): void {
  const serialized = JSON.stringify(next);
  slotScratchpadCache.set(storageKey, { raw: serialized, value: next });
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(storageKey, serialized);
    } catch {
      // sessionStorage 满或禁用时静默跳过
    }
  }
  for (const listener of slotScratchpadListeners) listener();
}

/**
 * 一拖五双层结构化草稿槽（会话内持久化在 sessionStorage）：
 * - 第一层「公共草稿」：全套题 1~5 问共享（记录无附加条件的必然位置/分组骨架）；
 * - 第二层「本题附加」：按当前小问 ID 独立保存（验证当前小问附加假设用）。
 */
export function MaterialSlotScratchpad({
  materialGroup,
  activeQuestionId,
}: {
  materialGroup: MaterialGroupIR;
  activeQuestionId: string;
}) {
  const slots = useMemo(() => buildSlots(materialGroup), [materialGroup]);
  const storageKey = `ytw-mat-scratch:${materialGroup.id}`;
  const isQueue =
    materialGroup.layoutHint === "queue" ||
    (materialGroup.slots !== undefined && materialGroup.slots > 0);

  const [expanded, setExpanded] = useState(false);
  const state = useSyncExternalStore(
    subscribeSlotScratchpad,
    () => readSlotScratchpadSnapshot(storageKey),
    getSlotScratchpadServerSnapshot,
  );

  const currentQuestionValues = state.perQuestion[activeQuestionId] ?? {};

  const updateCommon = (slotKey: string, value: string) => {
    const prev = readSlotScratchpadSnapshot(storageKey);
    writeSlotScratchpadState(storageKey, {
      ...prev,
      common: {
        ...prev.common,
        [slotKey]: value,
      },
    });
  };

  const updateCurrentQuestion = (slotKey: string, value: string) => {
    const prev = readSlotScratchpadSnapshot(storageKey);
    writeSlotScratchpadState(storageKey, {
      ...prev,
      perQuestion: {
        ...prev.perQuestion,
        [activeQuestionId]: {
          ...(prev.perQuestion[activeQuestionId] ?? {}),
          [slotKey]: value,
        },
      },
    });
  };

  const clearCommon = () => {
    const prev = readSlotScratchpadSnapshot(storageKey);
    writeSlotScratchpadState(storageKey, {
      ...prev,
      common: {},
    });
  };

  const copyCommonToCurrent = () => {
    const prev = readSlotScratchpadSnapshot(storageKey);
    writeSlotScratchpadState(storageKey, {
      ...prev,
      perQuestion: {
        ...prev.perQuestion,
        [activeQuestionId]: { ...prev.common },
      },
    });
  };

  const clearCurrent = () => {
    const prev = readSlotScratchpadSnapshot(storageKey);
    const nextPerQ = { ...prev.perQuestion };
    delete nextPerQ[activeQuestionId];
    writeSlotScratchpadState(storageKey, {
      ...prev,
      perQuestion: nextPerQ,
    });
  };

  const hasCommonEntries = Object.values(state.common).some(
    (v) => v.trim().length > 0,
  );
  const hasQuestionEntries = Object.values(currentQuestionValues).some(
    (v) => v.trim().length > 0,
  );

  return (
    <div className="rounded-control border border-line bg-surface-2/50">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-2/80"
      >
        <span className="inline-flex items-center gap-1.5">
          {expanded ? (
            <ChevronDown className="size-3.5 text-muted" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 text-muted" aria-hidden />
          )}
          <Table2 className="size-3.5 text-accent" strokeWidth={1.5} aria-hidden />
          <span>结构化槽位草稿（公共骨架 + 当前问）</span>
        </span>
        <span className="font-mono text-2xs num text-subtle">
          {expanded
            ? "收起草稿"
            : hasCommonEntries || hasQuestionEntries
              ? "已填草稿 · 展开"
              : "点击展开"}
        </span>
      </button>

      {expanded ? (
        <div className="max-h-[260px] space-y-3 overflow-y-auto border-t border-line px-3 py-2.5 lg:max-h-none lg:overflow-visible">
          {/* Layer 1: 公共草稿（全套共享） */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-muted">
                公共草稿 · 全套共享（记录必真位置/固定搭配）
              </span>
              <button
                type="button"
                onClick={clearCommon}
                disabled={!hasCommonEntries}
                className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface px-2 py-0.5 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-40"
              >
                <Eraser className="size-3" strokeWidth={1.5} aria-hidden />
                清空公共草稿
              </button>
            </div>
            <div
              className={cn(
                "grid gap-1.5",
                isQueue
                  ? slots.length <= 6
                    ? "grid-cols-3 sm:grid-cols-6"
                    : "grid-cols-4"
                  : "grid-cols-2",
              )}
            >
              {slots.map((slot) => (
                <label
                  key={`common-${slot.key}`}
                  className="flex flex-col gap-1 rounded-[4px] border border-line bg-surface p-1.5"
                >
                  <span className="truncate font-mono text-[10px] num text-subtle">
                    {slot.label}
                  </span>
                  <input
                    type="text"
                    value={state.common[slot.key] ?? ""}
                    onChange={(e) => updateCommon(slot.key, e.target.value)}
                    placeholder="—"
                    aria-label={`公共草稿 ${slot.label}`}
                    className="w-full rounded-control bg-transparent text-xs text-ink placeholder:text-subtle/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Layer 2: 本题附加（当前问独立） */}
          <div className="space-y-1.5 border-t border-line/70 pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-accent">
                本题附加 · 仅当前问（代入假设验证）
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyCommonToCurrent}
                  disabled={!hasCommonEntries}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface px-2 py-0.5 text-[11px] text-ink transition-colors hover:border-line-strong disabled:opacity-40"
                >
                  <Copy className="size-3" strokeWidth={1.5} aria-hidden />
                  复制公共草稿
                </button>
                <button
                  type="button"
                  onClick={clearCurrent}
                  disabled={!hasQuestionEntries}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface px-2 py-0.5 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-40"
                >
                  <Eraser className="size-3" strokeWidth={1.5} aria-hidden />
                  清空本题
                </button>
              </div>
            </div>
            <div
              className={cn(
                "grid gap-1.5",
                isQueue
                  ? slots.length <= 6
                    ? "grid-cols-3 sm:grid-cols-6"
                    : "grid-cols-4"
                  : "grid-cols-2",
              )}
            >
              {slots.map((slot) => (
                <label
                  key={`q-${activeQuestionId}-${slot.key}`}
                  className="flex flex-col gap-1 rounded-[4px] border border-accent/25 bg-accent-soft/40 p-1.5"
                >
                  <span className="truncate font-mono text-[10px] num text-subtle">
                    {slot.label}
                  </span>
                  <input
                    type="text"
                    value={currentQuestionValues[slot.key] ?? ""}
                    onChange={(e) =>
                      updateCurrentQuestion(slot.key, e.target.value)
                    }
                    placeholder="—"
                    aria-label={`本题附加 ${slot.label}`}
                    className="w-full rounded-control bg-transparent text-xs text-ink placeholder:text-subtle/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
