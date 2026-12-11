"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Minus, X } from "lucide-react";
import type {
  GongwenGenreSpec,
  MethodGongwenMatrixBlock,
} from "@kg/tutorial/shenlun-method";
import { cn } from "@/lib/cn";

function formatBadge(status: "required" | "optional" | "none") {
  if (status === "required") {
    return {
      label: "必写",
      icon: Check,
      cls: "border-positive/40 bg-positive/10 text-positive",
    };
  }
  if (status === "optional") {
    return {
      label: "视题干",
      icon: Minus,
      cls: "border-mark/40 bg-mark/10 text-mark",
    };
  }
  return {
    label: "不写",
    icon: X,
    cls: "border-line bg-surface-2 text-subtle",
  };
}

export function GongwenFormatMatrix({
  block,
}: {
  block: MethodGongwenMatrixBlock;
}) {
  const [activeId, setActiveId] = useState<string>(block.genres[0]?.id ?? "");
  const active: GongwenGenreSpec | undefined =
    block.genres.find((g) => g.id === activeId) ?? block.genres[0];

  if (!active) return null;

  const titleBadge = formatBadge(active.format.title);
  const salutationBadge = formatBadge(active.format.salutation);
  const signatureBadge = formatBadge(active.format.signature);
  const dateBadge = formatBadge(active.format.date);

  return (
    <section
      data-method-block="gongwen-matrix"
      className="rounded-card border border-line bg-surface"
    >
      <div className="border-b border-line px-4 py-3">
        <p className="font-mono text-2xs uppercase tracking-wider text-accent">
          交互式公文版式速查器
        </p>
        <h3 className="mt-0.5 text-sm font-semibold text-ink">{block.title}</h3>
        {block.subtitle && (
          <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
        )}
      </div>

      <div className="grid divide-y divide-line md:grid-cols-[220px_minmax(0,1fr)] md:divide-x md:divide-y-0">
        {/* 左侧文种切换 */}
        <div className="flex flex-row gap-1 overflow-x-auto p-2 md:flex-col">
          {block.genres.map((genre) => {
            const selected = genre.id === active.id;
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => setActiveId(genre.id)}
                className={cn(
                  "flex shrink-0 flex-col items-start rounded-control border px-3 py-2 text-left transition-colors md:w-full",
                  selected
                    ? "border-mark/50 bg-mark/10 text-ink"
                    : "border-transparent text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                <span className="text-xs font-semibold">{genre.name}</span>
                <span className="mt-0.5 text-[11px] text-subtle">
                  {genre.category}
                </span>
              </button>
            );
          })}
        </div>

        {/* 右侧版式线框 + 骨架 */}
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-ink">{active.name}</h4>
              <p className="text-2xs text-subtle">{active.frequencyNote}</p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-2xs">
              {(
                [
                  ["标题", titleBadge],
                  ["称谓", salutationBadge],
                  ["落款", signatureBadge],
                  ["日期", dateBadge],
                ] as const
              ).map(([label, b]) => {
                const Icon = b.icon;
                return (
                  <span
                    key={label}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-control border px-1.5 py-0.5 font-medium",
                      b.cls,
                    )}
                  >
                    <Icon className="size-3" />
                    {label}·{b.label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* 公文版式线框 */}
          <div className="space-y-2 rounded-card border border-dashed border-line bg-surface-2 p-3.5 text-xs">
            <div
              className={cn(
                "rounded-control border px-3 py-1.5 text-center font-medium",
                active.format.title === "required"
                  ? "border-positive/40 bg-positive/10 text-ink"
                  : active.format.title === "optional"
                    ? "border-dashed border-mark/50 bg-mark/10 text-ink"
                    : "border-line bg-surface text-subtle line-through",
              )}
            >
              居中标题（
              {active.format.title === "required"
                ? "必写"
                : active.format.title === "optional"
                  ? "视题干免除格式而定，通常保留"
                  : "不写"}
              ）
            </div>

            {active.format.salutation !== "none" && (
              <div
                className={cn(
                  "w-fit rounded-control border px-2.5 py-1",
                  active.format.salutation === "required"
                    ? "border-positive/40 bg-positive/10 text-ink"
                    : "border-dashed border-mark/50 bg-mark/10 text-muted",
                )}
              >
                顶格称谓：各位…… / XX部门：
                {active.format.salutation === "optional" ? "（视题干写明再加）" : ""}
              </div>
            )}

            <ol className="space-y-1.5 rounded-control border border-line bg-surface px-3 py-2.5 text-xs leading-5 text-ink">
              {active.structure.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-2xs text-accent">
                    0{i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>

            {(active.format.signature !== "none" ||
              active.format.date !== "none") && (
              <div
                className={cn(
                  "ml-auto w-fit rounded-control border px-3 py-1 text-right",
                  active.format.signature === "required" ||
                    active.format.date === "required"
                    ? "border-positive/40 bg-positive/10 text-ink"
                    : "border-dashed border-mark/50 bg-mark/10 text-muted",
                )}
              >
                {active.format.signature !== "none" && (
                  <div>
                    右下角发文单位（落款）
                    {active.format.signature === "optional" ? "（可选）" : ""}
                  </div>
                )}
                {active.format.date !== "none" && (
                  <div className="text-2xs opacity-80">
                    XXXX年XX月XX日
                    {active.format.date === "optional" ? "（可选）" : ""}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
              <p className="text-2xs font-semibold text-ink">语言与语气</p>
              <p className="mt-1 leading-5 text-muted">{active.tone}</p>
            </div>
            <div className="rounded-control border border-negative/30 bg-negative/5 p-2.5">
              <p className="text-2xs font-semibold text-negative">高频避坑</p>
              <p className="mt-1 leading-5 text-muted">{active.pitfall}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
            <span className="text-muted">代表真题：{active.exampleTitle}</span>
            {active.exampleQuestionKey && (
              <Link
                href={`/shenlun/q/${active.exampleQuestionKey}`}
                prefetch={false}
                className="inline-flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
              >
                直达这道公文真题
                <ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
