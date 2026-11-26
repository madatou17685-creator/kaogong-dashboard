import type { ReactNode } from "react";
import { ScrollToEnd } from "@/components/scroll-to-end";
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
  /** 顶部显示月份刻度（全期视图用） */
  showMonthLabels?: boolean;
  className?: string;
}

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: "bg-surface-2 border border-line-strong/20",
  1: "bg-riso-butter/50 border border-line-strong/40",
  2: "bg-riso-mint/55 border border-line-strong/50",
  3: "bg-riso-mint border border-line-strong/65",
  4: "bg-riso-coral/75 border border-line-strong/75",
  5: "bg-riso-coral border border-line-strong",
};

const LEVEL_TEXT: Record<HeatmapLevel, string> = {
  0: "无记录",
  1: "仅记录",
  2: "1-20 题",
  3: "21-50 题",
  4: "51-100 题",
  5: "100+ 题",
};

const CELL = 11;
const GAP = 3;
const PITCH = CELL + GAP;

/**
 * 月份刻度：在每列「该月第一次出现」的位置打标签。
 * 列索引 = floor(index / 7)，index 是展平后的天序。
 */
function monthTicks(days: readonly HeatmapDay[]): Array<{ label: string; left: number }> {
  const ticks: Array<{ label: string; left: number }> = [];
  const seen = new Set<string>();
  days.forEach((day, index) => {
    const month = day.date.slice(0, 7);
    if (seen.has(month)) return;
    seen.add(month);
    // 只标 1 月与 7 月，避免 20 个月标签重叠
    const monthNum = Number(month.slice(5, 7));
    if (monthNum !== 1 && monthNum !== 7) return;
    ticks.push({
      label: `${month.slice(2, 4)}/${month.slice(5, 7)}`,
      left: Math.floor(index / 7) * PITCH,
    });
  });
  return ticks;
}

export function Heatmap({
  days,
  unit,
  legend,
  recordOnlyNote,
  showMonthLabels,
  className,
}: HeatmapProps) {
  const weeks = Math.ceil(days.length / 7);
  const ticks = showMonthLabels ? monthTicks(days) : [];

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="font-medium">{legend ?? "学习活跃度"}</span>
        <span className="flex items-center gap-1 font-mono text-2xs">
          少
          {([0, 1, 2, 3, 4, 5] as const).map((level) => (
            <span
              key={level}
              title={LEVEL_TEXT[level]}
              className={cn(
                "size-[10px] rounded-[3px]",
                LEVEL_CLASS[level],
              )}
            />
          ))}
          多
        </span>
      </div>

      <ScrollToEnd label="学习热力图，可横向滚动">
        <div className="w-max">
          {ticks.length > 0 ? (
            <div
              className="relative mb-1 h-3"
              style={{ width: weeks * PITCH }}
              aria-hidden
            >
              {ticks.map((tick) => (
                <span
                  key={`${tick.label}-${tick.left}`}
                  className="absolute top-0 font-mono text-2xs num text-subtle"
                  style={{ left: tick.left }}
                >
                  {tick.label}
                </span>
              ))}
            </div>
          ) : null}

          <div
            className="grid grid-flow-col gap-[3px]"
            style={{
              gridTemplateRows: `repeat(7, ${CELL}px)`,
              gridAutoColumns: `${CELL}px`,
            }}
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
                    "size-[11px] rounded-[3px]",
                    LEVEL_CLASS[day.level],
                  )}
                />
              ),
            )}
          </div>
        </div>
      </ScrollToEnd>
    </div>
  );
}
