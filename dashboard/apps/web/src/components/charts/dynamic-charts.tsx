"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { CumulativeChart as CumulativeChartImpl } from "@/components/charts/cumulative-chart";
import type { DailyAreaChart as DailyAreaChartImpl } from "@/components/charts/daily-area-chart";
import type { MonthlyBarChart as MonthlyBarChartImpl } from "@/components/charts/monthly-bar-chart";
import type { SessionScoreChart as SessionScoreChartImpl } from "@/components/charts/session-score-chart";
import type { SpeedScatterChart as SpeedScatterChartImpl } from "@/components/charts/speed-scatter-chart";
import type { TimeOfDayChart as TimeOfDayChartImpl } from "@/components/charts/time-of-day-chart";
import type { VolumeAccuracyChart as VolumeAccuracyChartImpl } from "@/components/charts/volume-accuracy-chart";
import type { WeekdayRadarChart as WeekdayRadarChartImpl } from "@/components/charts/weekday-radar-chart";

function ChartSkeleton({
  height,
  label,
}: {
  height: number;
  label: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label={label}
      className="flex w-full items-center justify-center rounded-card border border-line bg-surface-2/40 text-xs text-subtle"
      style={{ height }}
    >
      {label}
    </div>
  );
}

const LazyVolumeAccuracyChart = dynamic(
  () =>
    import("@/components/charts/volume-accuracy-chart").then(
      (mod) => mod.VolumeAccuracyChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={240} label="正在加载题量与正确率图表…" />,
  },
);

const LazySpeedScatterChart = dynamic(
  () =>
    import("@/components/charts/speed-scatter-chart").then(
      (mod) => mod.SpeedScatterChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={340} label="正在加载速度与得分率散点图…" />,
  },
);

const LazyTimeOfDayChart = dynamic(
  () =>
    import("@/components/charts/time-of-day-chart").then(
      (mod) => mod.TimeOfDayChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={220} label="正在加载时段分布图…" />,
  },
);

const LazyWeekdayRadarChart = dynamic(
  () =>
    import("@/components/charts/weekday-radar-chart").then(
      (mod) => mod.WeekdayRadarChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={260} label="正在加载每周节奏雷达图…" />,
  },
);

const LazyDailyAreaChart = dynamic(
  () =>
    import("@/components/charts/daily-area-chart").then(
      (mod) => mod.DailyAreaChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={260} label="正在加载日题量与正确率图…" />,
  },
);

const LazyMonthlyBarChart = dynamic(
  () =>
    import("@/components/charts/monthly-bar-chart").then(
      (mod) => mod.MonthlyBarChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={220} label="正在加载月度题量柱状图…" />,
  },
);

const LazyCumulativeChart = dynamic(
  () =>
    import("@/components/charts/cumulative-chart").then(
      (mod) => mod.CumulativeChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={200} label="正在加载累计作答曲线…" />,
  },
);

const LazySessionScoreChart = dynamic(
  () =>
    import("@/components/charts/session-score-chart").then(
      (mod) => mod.SessionScoreChart,
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton height={220} label="正在加载套卷得分走势图…" />,
  },
);

export function VolumeAccuracyChart(
  props: ComponentProps<typeof VolumeAccuracyChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 240 }}>
      <LazyVolumeAccuracyChart {...props} />
    </div>
  );
}

export function SpeedScatterChart(
  props: ComponentProps<typeof SpeedScatterChartImpl>,
) {
  return (
    <div className="min-h-[340px]">
      <LazySpeedScatterChart {...props} />
    </div>
  );
}

export function TimeOfDayChart(
  props: ComponentProps<typeof TimeOfDayChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 220 }}>
      <LazyTimeOfDayChart {...props} />
    </div>
  );
}

export function WeekdayRadarChart(
  props: ComponentProps<typeof WeekdayRadarChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 260 }}>
      <LazyWeekdayRadarChart {...props} />
    </div>
  );
}

export function DailyAreaChart(
  props: ComponentProps<typeof DailyAreaChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 260 }}>
      <LazyDailyAreaChart {...props} />
    </div>
  );
}

export function MonthlyBarChart(
  props: ComponentProps<typeof MonthlyBarChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 220 }}>
      <LazyMonthlyBarChart {...props} />
    </div>
  );
}

export function CumulativeChart(
  props: ComponentProps<typeof CumulativeChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 200 }}>
      <LazyCumulativeChart {...props} />
    </div>
  );
}

export function SessionScoreChart(
  props: ComponentProps<typeof SessionScoreChartImpl>,
) {
  return (
    <div style={{ minHeight: props.height ?? 220 }}>
      <LazySessionScoreChart {...props} />
    </div>
  );
}
