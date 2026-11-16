"use client";

import Link from "next/link";
import { ArrowRight, MapPinned } from "lucide-react";
import type { ShenlunProvinceGuide } from "@kg/tutorial/shenlun-province-guide";
import { buildProvinceHref } from "@/lib/shenlun-province";

/**
 * 省级考情卡（M32）
 *
 * 只渲染 guide 中的事实字段；数字由 guide 单测对照 manifest，
 * 组件不另写死年份 / 题量 / 分值。复习顺序明确标为建议。
 */
export function ShenlunProvinceGuideCard({
  guide,
}: {
  guide: ShenlunProvinceGuide;
}) {
  const bankAll = buildProvinceHref("/shenlun/bank", guide.province);
  const papers = buildProvinceHref("/shenlun/papers", guide.province);
  const essay = buildProvinceHref("/shenlun/essay", guide.province);
  const writingBank = buildProvinceHref("/shenlun/bank", guide.province, {
    type: "公文写作",
  });

  return (
    <section
      data-shenlun-province-guide={guide.province}
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1 catalog-no text-accent">
            <MapPinned className="size-3.5" aria-hidden />
            考情卡
          </p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            {guide.label} 考情
          </h2>
          <p className="mt-1 text-2xs leading-5 text-subtle">{guide.dataNote}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-2xs">
          <span className="rounded-[2px] border border-line bg-surface-2 px-2 py-1 text-muted">
            <b className="num text-ink">{guide.papers}</b> 卷
          </span>
          <span className="rounded-[2px] border border-line bg-surface-2 px-2 py-1 text-muted">
            <b className="num text-ink">{guide.questions}</b> 题
          </span>
          <span className="rounded-[2px] border border-line bg-surface-2 px-2 py-1 text-muted">
            每卷 <b className="num text-ink">{guide.questionsPerPaper}</b> 题 · 总分{" "}
            <b className="num text-ink">{guide.totalScore}</b>
          </span>
        </div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="space-y-2 text-xs leading-5 text-muted">
          <p>
            <span className="text-subtle">年份：</span>
            <span className="num text-ink">{guide.years.join("、")}</span>
            <span className="ml-2 text-2xs text-subtle">
              {guide.missingYearNote}
            </span>
          </p>
          <p>
            <span className="text-subtle">分值结构：</span>
            <span className="num text-ink">
              {guide.scoreSplit.join(" / ")}
            </span>
            <span className="text-2xs text-subtle">（每卷合计 100）</span>
          </p>
          <p>
            <span className="text-subtle">材料：</span>
            {guide.materialRange.note}
          </p>
          <p>
            <span className="text-subtle">大作文：</span>
            {guide.essay.questionId.toUpperCase()} ·{" "}
            <span className="num text-ink">{guide.essay.score} 分</span> ·{" "}
            {guide.essay.wordLimitLabel}
            <span className="ml-2 text-2xs text-subtle">
              {guide.essay.wordLimitNote}
            </span>
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="text-subtle">题型：</span>
            {guide.questionTypes.map((item) => (
              <span
                key={item.type}
                className="rounded-[2px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted"
              >
                {item.type} <b className="num text-ink">{item.count}</b>
              </span>
            ))}
          </div>
          <p className="text-2xs leading-5 text-subtle">
            {guide.shortReview.note}：短评 / 微评论{" "}
            <b className="num text-ink">{guide.shortReview.count}</b> 题。
          </p>
          <ul className="space-y-1 text-2xs leading-5 text-muted">
            {guide.comparison.map((item) => (
              <li key={item} className="flex gap-1.5">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-3 rounded-control border border-line bg-surface-2/50 px-3 py-2">
        <p className="text-2xs text-subtle">
          复习建议（非官方备考要求）
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-2xs text-muted">
          {guide.reviewSteps.map((step, index) => (
            <span key={step} className="inline-flex items-center gap-1.5">
              <span className="rounded-[2px] border border-line bg-surface px-1.5 py-0.5">
                {step}
              </span>
              {index < guide.reviewSteps.length - 1 ? (
                <span className="text-subtle" aria-hidden>
                  →
                </span>
              ) : null}
            </span>
          ))}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-2xs">
        <Link
          href={writingBank}
          prefetch={false}
          className="tap-control inline-flex min-h-9 items-center gap-1 rounded-[2px] border border-accent/40 bg-accent/10 px-2.5 text-accent hover:bg-accent/15"
        >
          公文 / 短评题库
          <ArrowRight className="size-3" aria-hidden />
        </Link>
        <Link
          href={papers}
          prefetch={false}
          className="tap-control inline-flex min-h-9 items-center gap-1 rounded-[2px] border border-line px-2.5 text-muted hover:text-ink"
        >
          整卷作答
        </Link>
        <Link
          href={essay}
          prefetch={false}
          className="tap-control inline-flex min-h-9 items-center gap-1 rounded-[2px] border border-line px-2.5 text-muted hover:text-ink"
        >
          {guide.essay.questionId.toUpperCase()} 大作文专项
        </Link>
        <Link
          href={bankAll}
          prefetch={false}
          className="ml-auto inline-flex min-h-9 items-center text-subtle hover:text-ink"
        >
          全部 {guide.questions} 题
        </Link>
      </div>
    </section>
  );
}
