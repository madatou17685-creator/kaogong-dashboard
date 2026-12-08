import Link from "next/link";
import { cn } from "@/lib/cn";

export type ShenlunNavKey =
  | "home"
  | "xiaoti"
  | "essay"
  | "practice"
  | "method"
  | "review";

const NAV_ITEMS: ReadonlyArray<{
  key: ShenlunNavKey;
  label: string;
  path: string;
}> = [
  { key: "home", label: "今日台", path: "/shenlun" },
  { key: "xiaoti", label: "小题专项", path: "/shenlun/xiaoti" },
  { key: "essay", label: "大作文专项", path: "/shenlun/essay" },
  { key: "practice", label: "题库与整卷", path: "/shenlun/practice" },
  { key: "method", label: "方法手册", path: "/shenlun/method" },
  { key: "review", label: "复盘与积累", path: "/shenlun/review" },
];

/**
 * 申论 2.0 六格一级导航
 *
 * 遵循 DESIGN.md：active 用 mark 黄铜色，不做反色大块，无 URL 省份参数污染。
 */
export function ShenlunNav({ active }: { active: ShenlunNavKey }) {
  return (
    <nav
      aria-label="申论模块"
      className="riso-card grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-3 lg:grid-cols-6"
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
              "tap-control relative flex min-h-11 items-center justify-center px-3 text-xs transition-[background-color,color] duration-[160ms]",
              current
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-muted hover:bg-surface-2/80 hover:text-ink",
            )}
          >
            {item.label}
            {current ? (
              <span
                aria-hidden
                className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-mark"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
