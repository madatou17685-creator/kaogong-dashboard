import Link from "next/link";
import { cn } from "@/lib/cn";

export type ShenlunNavKey = "home" | "practice" | "essay" | "method" | "review";

const NAV_ITEMS: ReadonlyArray<{
  key: ShenlunNavKey;
  label: string;
  path: string;
}> = [
  { key: "home", label: "今日台", path: "/shenlun" },
  { key: "practice", label: "题库与整卷", path: "/shenlun/practice" },
  { key: "essay", label: "大作文专项", path: "/shenlun/essay" },
  { key: "method", label: "方法手册", path: "/shenlun/method" },
  { key: "review", label: "复盘与积累", path: "/shenlun/review" },
];

/**
 * 申论 2.0 五格一级导航
 *
 * 遵循 DESIGN.md：active 用 mark 黄铜色，不做反色大块，无 URL 省份参数污染。
 */
export function ShenlunNav({ active }: { active: ShenlunNavKey }) {
  return (
    <nav
      aria-label="申论模块"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-5"
    >
      {NAV_ITEMS.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.path}
            prefetch={false}
            aria-current={current ? "page" : undefined}
            data-shenlun-nav={item.key}
            className={cn(
              "tap-control flex min-h-11 items-center justify-center bg-surface px-3 text-xs transition-colors",
              current
                ? "bg-mark/10 font-medium text-mark"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
