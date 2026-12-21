"use client";

import { cn } from "@/lib/cn";
import type { ShenlunTrackFilter } from "@/lib/shenlun2-types";

export interface ShenlunProvinceFilterCounts {
  all: number;
  "jiangsu-a": number;
  "zhejiang-a": number;
  guangdong: number;
  "guangdong-shishi"?: number;
  "guangdong-xianzhen"?: number;
}

export function persistShenlunProvinceFilter(next: ShenlunTrackFilter): void {
  void fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "setPref",
      key: "province",
      value: next,
    }),
  }).catch(() => {});
}

export function ShenlunProvinceFilter({
  value,
  onChange,
  counts,
  countUnit = "题",
  showGuokaoHint = false,
  className,
}: {
  value: ShenlunTrackFilter;
  onChange: (next: ShenlunTrackFilter) => void;
  counts?: Partial<ShenlunProvinceFilterCounts>;
  countUnit?: string;
  showGuokaoHint?: boolean;
  className?: string;
}) {
  const isGuangdongActive =
    value === "guangdong" ||
    value === "guangdong-shishi" ||
    value === "guangdong-xianzhen";

  const formatLabel = (
    label: string,
    key: keyof ShenlunProvinceFilterCounts,
  ): string => {
    const count = counts?.[key];
    return typeof count === "number" ? `${label}（${count} ${countUnit}）` : label;
  };

  const primaryOptions: Array<{ key: ShenlunTrackFilter; label: string; selected: boolean }> = [
    { key: "all", label: formatLabel("全部", "all"), selected: value === "all" },
    {
      key: "jiangsu-a",
      label: formatLabel("江苏 A", "jiangsu-a"),
      selected: value === "jiangsu-a",
    },
    {
      key: "zhejiang-a",
      label: formatLabel("浙江 A", "zhejiang-a"),
      selected: value === "zhejiang-a",
    },
    {
      key: "guangdong",
      label: formatLabel("广东", "guangdong"),
      selected: isGuangdongActive,
    },
  ];

  const guangdongOptions: Array<{ key: ShenlunTrackFilter; label: string }> = [
    { key: "guangdong", label: formatLabel("全部广东", "guangdong") },
    {
      key: "guangdong-shishi",
      label: formatLabel("省市卷", "guangdong-shishi"),
    },
    {
      key: "guangdong-xianzhen",
      label: formatLabel("县镇卷", "guangdong-xianzhen"),
    },
  ];

  return (
    <div className={cn("flex flex-col items-start gap-2 sm:items-end", className)}>
      <div
        role="group"
        aria-label="省份筛选"
        className="flex flex-wrap items-center gap-1.5"
      >
        {primaryOptions.map((opt) => (
          <button
            key={opt.key}
            type="button"
            aria-pressed={opt.selected}
            onClick={() => onChange(opt.key)}
            className={cn(
              "riso-pill tap-control min-h-9 px-3 text-xs transition-colors motion-reduce:transition-none",
              opt.selected
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {isGuangdongActive ? (
        <div
          role="group"
          aria-label="广东卷次筛选"
          className="flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-1"
        >
          <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            广东细分
          </span>
          {guangdongOptions.map((opt) => {
            const active = value === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(opt.key)}
                className={cn(
                  "tap-control rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors motion-reduce:transition-none",
                  active
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {showGuokaoHint ? (
        <p className="text-[11px] text-muted">
          通用全题型均衡模式：默认展示全部 61 道真题（含 150 / 180 分钟模考适配），可按需切换具体省份卷。
        </p>
      ) : null}
    </div>
  );
}
