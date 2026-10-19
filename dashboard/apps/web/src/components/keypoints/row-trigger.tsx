"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

/**
 * 考点行的「整行点击」状态。
 *
 * T4.3 只负责把行做成可聚焦、可点击的按钮并维护选中态；
 * T4.4 会挂上抽屉读取同一个 selectedId。这样点击反馈（行高亮）
 * 现在就有，不需要等抽屉，也不会出现「点了没反应」的死按钮。
 */
interface KeypointFocusValue {
  selectedId: number | null;
  select: (id: number | null) => void;
}

const KeypointFocusContext = createContext<KeypointFocusValue | null>(null);

export function KeypointFocusProvider({ children }: { children: ReactNode }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  return (
    <KeypointFocusContext.Provider
      value={{ selectedId, select: setSelectedId }}
    >
      {children}
    </KeypointFocusContext.Provider>
  );
}

/**
 * 铺满整行的按钮。
 *
 * 用 `after:absolute after:inset-0` 覆盖 `<tr>`（由 rowClassName="relative"
 * 提供定位上下文），避免给每个格子都包一层可点击元素。
 */
export function KeypointRowTrigger({
  keypointId,
  name,
  children,
}: {
  keypointId: number;
  name: string;
  children: ReactNode;
}) {
  const ctx = useContext(KeypointFocusContext);
  const active = ctx?.selectedId === keypointId;

  return (
    <button
      type="button"
      aria-label={`查看考点详情：${name}`}
      aria-pressed={active}
      onClick={() => ctx?.select(active ? null : keypointId)}
      className={cn(
        "relative -mx-1 block w-full rounded-[4px] px-1 py-0.5 text-left",
        "after:absolute after:inset-0 after:content-['']",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        active ? "bg-surface-2" : undefined,
      )}
    >
      {children}
    </button>
  );
}
