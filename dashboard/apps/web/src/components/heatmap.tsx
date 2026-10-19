import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * 6 档（0 = 无记录 + 5 档颜色）。
 *
 * 为什么不是 5 档：任务书验收要求热力图有 98 个活跃色块，其中 56 天有作答、
 * 42 天只有未完成记录。若 0 档同时表示「无记录」与「有记录但 0 作答」，
 * 只剩 56 块；若把「仅记录」并进最浅色档，又会和 1-20 题混在一起。
 * 因此显式拆成 0（无记录）/ 1（仅记录，0 题）/ 2-5（题量四档）。
 */
export type HeatmapLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface HeatmapDay {
  date: string;
  value: number;
  level: HeatmapLevel;
  /** 为对齐星期补的空位，不渲染颜色 */
  placeholder?: boolean;
}

export interface HeatmapProps {
  days: readonly HeatmapDay[];
  unit?: string;
  legend?: ReactNode;
  /** 仅记录、0 题时的提示后缀 */
  recordOnlyNote?: string;
  className?: string;
}

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: "bg-surface-2",
  1: "bg-accent/10",
  2: "bg-accent/30",
  3: "bg-accent/55",
  4: "bg-accent/80",
  5: "bg-accent",
};

const LEVEL_TEXT: Record<HeatmapLevel, string> = {
  0: "无记录",
  1: "仅记录",
  2: "1-20 题",
  3: "21-50 题",
  4: "51-100 题",
  5: "100+ 题",
};

export function Heatmap({
  days,
  unit,
  legend,
  recordOnlyNote,
  className,
}: HeatmapProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
        <span>{legend ?? "学习活跃度"}</span>
        <span className="flex items-center gap-1">
          少
          {([0, 1, 2, 3, 4, 5] as const).map((level) => (
            <span
              key={level}
              title={LEVEL_TEXT[level]}
              className={cn(
                "size-[9px] rounded-[2px]",
                LEVEL_CLASS[level],
              )}
            />
          ))}
          多
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="grid w-max grid-flow-col grid-rows-7 gap-[3px]"
          role="img"
          aria-label={`学习热力图，共 ${days.filter((d) => !d.placeholder).length} 天`}
        >
          {days.map((day, index) =>
            day.placeholder ? (
              <div
                key={`${day.date}-${index}`}
                aria-hidden
                className="size-[11px]"
              />
            ) : (
              <div
                key={`${day.date}-${index}`}
                title={
                  day.level === 1
                    ? `${day.date}：有记录但未作答${recordOnlyNote ? `（${recordOnlyNote}）` : ""}`
                    : `${day.date}：${day.value}${unit ?? ""}`
                }
                className={cn(
                  "size-[11px] rounded-[2px]",
                  LEVEL_CLASS[day.level],
                )}
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
}
