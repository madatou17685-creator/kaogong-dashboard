import Link from "next/link";
import { BookOpen, Compass, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

export type ShenlunNavKey =
  | "home"
  | "practice"
  | "review"
  | "arsenal"
  // 兼容旧引用，自动归并到 4 格主航道
  | "drills"
  | "xiaoti"
  | "essay"
  | "method";

const NAV_ITEMS: ReadonlyArray<{
  key: "home" | "practice" | "review" | "arsenal";
  label: string;
  sublabel: string;
  path: string;
  icon: typeof Compass;
}> = [
  {
    key: "home",
    label: "题型精学",
    sublabel: "6 篇 · 15 讲",
    path: "/shenlun",
    icon: Compass,
  },
  {
    key: "practice",
    label: "真题考场",
    sublabel: "整卷 · 单题 · 立意",
    path: "/shenlun/practice",
    icon: BookOpen,
  },
  {
    key: "review",
    label: "精修复盘",
    sublabel: "快评 · 二稿 · 错因",
    path: "/shenlun/review",
    icon: RotateCcw,
  },
  {
    key: "arsenal",
    label: "素材与速查",
    sublabel: "公文格纸 · 默写",
    path: "/shenlun/arsenal",
    icon: Sparkles,
  },
];

function resolveCanonicalNavKey(
  active: ShenlunNavKey,
): "home" | "practice" | "review" | "arsenal" {
  if (active === "method" || active === "drills") return "home";
  if (active === "xiaoti" || active === "essay") return "practice";
  return active;
}

/**
 * 申论工坊 · 4 格主航道（v5 精简闭环版）
 * 题型精学 | 真题考场 | 精修复盘 | 素材与速查
 */
export function ShenlunNav({ active }: { active: ShenlunNavKey }) {
  const canonical = resolveCanonicalNavKey(active);
  return (
    <nav
      aria-label="申论工坊导航"
      className="riso-sheet grid grid-cols-2 gap-1.5 p-1.5 sm:grid-cols-4"
    >
      {NAV_ITEMS.map((item) => {
        const current = item.key === canonical;
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.path}
            prefetch={false}
            aria-current={current ? "page" : undefined}
            data-shenlun-nav={item.key}
            className={cn(
              "tap-control relative flex min-h-11 items-center justify-center gap-1.5 rounded-control px-2.5 py-2 text-xs transition-[background-color,color] duration-[160ms] motion-reduce:transition-none focus-visible:z-10",
              current
                ? "border border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                : "border border-transparent text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            <span
              className={cn(
                "hidden text-2xs xl:inline",
                current ? "font-normal text-riso-ink/75" : "text-subtle",
              )}
            >
              {item.sublabel}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
