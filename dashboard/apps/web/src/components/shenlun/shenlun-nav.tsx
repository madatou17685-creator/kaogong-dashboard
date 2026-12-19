import Link from "next/link";
import { BookOpen, Compass, Flame, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

export type ShenlunNavKey =
  | "home"
  | "drills"
  | "practice"
  | "arsenal"
  | "review"
  // 兼容旧引用，自动归并到 5 格主航道
  | "xiaoti"
  | "essay"
  | "method";

const NAV_ITEMS: ReadonlyArray<{
  key: "home" | "drills" | "practice" | "arsenal" | "review";
  label: string;
  sublabel: string;
  path: string;
  icon: typeof Compass;
}> = [
  {
    key: "home",
    label: "题型教程",
    sublabel: "7 篇 · 23 讲",
    path: "/shenlun",
    icon: Compass,
  },
  {
    key: "drills",
    label: "专项微训",
    sublabel: "审题 · 找点 · 压字",
    path: "/shenlun/drills",
    icon: Flame,
  },
  {
    key: "practice",
    label: "真题模考",
    sublabel: "单题 · 整卷",
    path: "/shenlun/practice",
    icon: BookOpen,
  },
  {
    key: "arsenal",
    label: "素材武器库",
    sublabel: "口诀 · 句库 · 闪卡",
    path: "/shenlun/arsenal",
    icon: Sparkles,
  },
  {
    key: "review",
    label: "精修复盘",
    sublabel: "红笔二稿 · 错因",
    path: "/shenlun/review",
    icon: RotateCcw,
  },
];

function resolveCanonicalNavKey(
  active: ShenlunNavKey,
): "home" | "drills" | "practice" | "arsenal" | "review" {
  if (active === "method") return "home";
  if (active === "xiaoti" || active === "essay") return "practice";
  return active;
}

/**
 * 申论工坊 · 5 格清爽刊物式主航道
 * 题型教程 | 专项微训 | 真题模考 | 素材武器库 | 精修复盘
 */
export function ShenlunNav({ active }: { active: ShenlunNavKey }) {
  const canonical = resolveCanonicalNavKey(active);
  return (
    <nav
      aria-label="申论工坊导航"
      className="riso-sheet grid grid-cols-2 gap-1.5 p-1.5 sm:grid-cols-3 lg:grid-cols-5"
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
                "hidden text-2xs 2xl:inline",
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
