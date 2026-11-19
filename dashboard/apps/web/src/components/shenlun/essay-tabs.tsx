import Link from "next/link";
import type { ShenlunBankProvince } from "@kg/tutorial";
import { buildProvinceHref } from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

export type ShenlunEssayTabKey = "train" | "outline" | "template" | "sentences";

const TABS: ReadonlyArray<{
  key: ShenlunEssayTabKey;
  label: string;
  path: string;
}> = [
  { key: "train", label: "方法训练", path: "/shenlun/essay/train" },
  { key: "outline", label: "提纲", path: "/shenlun/essay" },
  { key: "template", label: "模板", path: "/shenlun/template" },
  { key: "sentences", label: "句库", path: "/shenlun/sentences" },
];

/**
 * 大作文二级工具标签（M64.3）
 *
 * 四页共用一条工具导航，取代 essay/train/template 三套顺序不同的
 * 学习路径条；?province= 与 ?question= 都保留。
 */
export function ShenlunEssayTabs({
  active,
  province,
  question = null,
}: {
  active: ShenlunEssayTabKey;
  province: ShenlunBankProvince;
  question?: string | null;
}) {
  return (
    <nav
      aria-label="大作文工具"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-4"
    >
      {TABS.map((tab) => {
        const current = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={buildProvinceHref(tab.path, province, { question })}
            prefetch={false}
            aria-current={current ? "page" : undefined}
            data-shenlun-essay-tab={tab.key}
            className={cn(
              "tap-control flex min-h-10 items-center justify-center bg-surface px-2 text-xs transition-colors",
              current
                ? "bg-mark/10 font-medium text-mark"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
