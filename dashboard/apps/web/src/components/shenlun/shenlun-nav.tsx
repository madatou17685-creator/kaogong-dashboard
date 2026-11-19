import Link from "next/link";
import type { ShenlunBankProvince } from "@kg/tutorial";
import { buildProvinceHref } from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

export type ShenlunNavKey =
  | "home"
  | "method"
  | "bank"
  | "papers"
  | "essay"
  | "review";

const NAV_ITEMS: ReadonlyArray<{
  key: ShenlunNavKey;
  label: string;
  path: string;
}> = [
  { key: "home", label: "首页", path: "/shenlun" },
  { key: "method", label: "方法", path: "/shenlun/method" },
  { key: "bank", label: "题库", path: "/shenlun/bank" },
  { key: "papers", label: "整卷", path: "/shenlun/papers" },
  { key: "essay", label: "大作文", path: "/shenlun/essay/train" },
  { key: "review", label: "复盘", path: "/shenlun/review" },
];

/**
 * 申论一级导航（M64.1）
 *
 * 六个入口共用一条导航；全部链接经 buildProvinceHref 保留省份。
 * 窄屏 3×2，宽屏一行六格；active 用 mark，不做反色大块。
 */
export function ShenlunNav({
  active,
  province,
}: {
  active: ShenlunNavKey;
  province: ShenlunBankProvince;
}) {
  return (
    <nav
      aria-label="申论模块"
      className="grid grid-cols-3 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-6"
    >
      {NAV_ITEMS.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={buildProvinceHref(item.path, province)}
            prefetch={false}
            aria-current={current ? "page" : undefined}
            data-shenlun-nav={item.key}
            className={cn(
              "tap-control flex min-h-11 items-center justify-center bg-surface px-2 text-xs transition-colors",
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
