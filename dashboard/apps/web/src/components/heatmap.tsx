import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapDay {
  date: string;
  value: number;
  level: HeatmapLevel;
}

export interface HeatmapProps {
  days: readonly HeatmapDay[];
  unit?: string;
  legend?: ReactNode;
  className?: string;
}

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: "bg-surface-2",
  1: "bg-accent/20",
  2: "bg-accent/40",
  3: "bg-accent/70",
  4: "bg-accent",
};

export function Heatmap({ days, unit, legend, className }: HeatmapProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
        <span>{legend ?? "学习活跃度"}</span>
        <span className="flex items-center gap-1">
          少
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className={cn(
                "size-[9px] rounded-[2px]",
                LEVEL_CLASS[level as HeatmapLevel],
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
          aria-label={`学习热力图，共 ${days.length} 天`}
        >
          {days.map((day, index) => (
            <div
              key={`${day.date}-${index}`}
              title={`${day.date}：${day.value}${unit ?? ""}`}
              className={cn(
                "size-[11px] rounded-[2px]",
                LEVEL_CLASS[day.level],
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
