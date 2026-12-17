import Link from "next/link";
import { BookOpen, Compass, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

export type ShenlunNavKey =
  | "home"
  | "practice"
  | "arsenal"
  | "review"
  // 兼容旧引用，自动归并到 4 格主航道
  | "xiaoti"
  | "essay"
  | "method";

const NAV_ITEMS: ReadonlyArray<{
  key: "home" | "practice" | "arsenal" | "review";
  label: string;
  sublabel: string;
  path: string;
  icon: typeof Compass;
}> = [
  {
    key: "home",
    label: "路线与课表",
    sublabel: "白鹭 × 袁东",
    path: "/shenlun",
    icon: Compass,
  },
  {
    key: "practice",
    label: "真题工坊",
    sublabel: "单题 · 整卷",
    path: "/shenlun/practice",
    icon: BookOpen,
  },
  {
    key: "arsenal",
    label: "武器库",
    sublabel: "口诀 · 句库 · 闪卡",
    path: "/shenlun/arsenal",
    icon: Sparkles,
  },
  {
    key: "review",
    label: "精修复盘",
    sublabel: "红笔二稿 · 档案",
    path: "/shenlun/review",
    icon: RotateCcw,
  },
];

function resolveCanonicalNavKey(
  active: ShenlunNavKey,
): "home" | "practice" | "arsenal" | "review" {
  if (active === "method") return "home";
  if (active === "xiaoti" || active === "essay") return "practice";
  return active;
}

/**
 * 申论工坊 3.0 · 4 格清爽刊物式导航
 *
 * 遵循 DESIGN.md「外稳内静」原则：用细线纸面 `.riso-sheet` 降噪，仅在激活态用黄油专色与松烟绿指示线点睛。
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
              "tap-control relative flex min-h-11 items-center justify-center gap-2 rounded-control px-3 py-2 text-xs transition-[background-color,color] duration-[160ms] motion-reduce:transition-none focus-visible:z-10",
              current
                ? "bg-riso-butter font-bold text-riso-ink shadow-control border border-line-strong"
                : "text-muted hover:bg-surface-2 hover:text-ink border border-transparent",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            <span
              className={cn(
                "hidden text-2xs xl:inline",
                current ? "text-riso-ink/75 font-normal" : "text-subtle",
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
