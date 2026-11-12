"use client";

import Link from "next/link";
import type { ShenlunBankProvince } from "@kg/tutorial";
import type { ShenlunProvinceSwitchOption } from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

/**
 * 申论省份切换（M31）
 *
 * 只渲染服务端算好的 href / 真实题量；江苏链接省略 province，浙江显式带上。
 * 不用客户端状态记住省份，刷新后以 URL 为准。
 */
export function ShenlunProvinceSwitch({
  province,
  options,
}: {
  province: ShenlunBankProvince;
  options: readonly ShenlunProvinceSwitchOption[];
}) {
  if (options.length === 0) return null;
  return (
    <nav
      data-province-switch
      data-province-current={province}
      aria-label="申论省份"
      className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-3 py-2"
    >
      <span className="mr-1 text-2xs text-subtle">省份</span>
      {options.map((option) => (
        <Link
          key={option.province}
          href={option.href}
          prefetch={false}
          aria-current={option.active ? "page" : undefined}
          data-province-option={option.province}
          className={cn(
            "inline-flex min-h-10 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors",
            option.active
              ? "border-accent/40 bg-accent/10 text-accent"
              : "border-line text-muted hover:bg-surface-2 hover:text-ink",
          )}
        >
          <span className="font-medium">{option.label}</span>
          <span className="num text-2xs opacity-80">
            {option.questions} 题 · {option.completePapers} 套完整
          </span>
        </Link>
      ))}
      <span className="ml-auto text-2xs text-subtle">
        两省题目 / 进度 / 目标卷分开统计，不混算
      </span>
    </nav>
  );
}
