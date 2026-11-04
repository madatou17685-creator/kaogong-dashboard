"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { KpiCard } from "@/components/kpi-card";
import type { TutorialLearningCatalog } from "@/lib/tutorial-learning";

/**
 * /shenlun/method 目录（M22.4）
 *
 * 复用 HubMethodGrid（4 章 17 节 / 已读标记），进度 key 仍是
 * kg:tutorial:v1:shenlun-fangfa，与 basePath 无关。
 */
export function ShenlunMethodCatalog({
  catalog,
}: {
  catalog: TutorialLearningCatalog;
}) {
  const methodCatalog = useMemo(
    () => ({
      ...catalog,
      tutorials: catalog.tutorials.filter(
        (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
      ),
    }),
    [catalog],
  );
  const { ready, progressByKey, statsByKey } =
    useTutorialLearning(methodCatalog);
  const tutorial = methodCatalog.tutorials[0] ?? null;
  const stats = tutorial
    ? (statsByKey[tutorial.tutorialKey] ?? null)
    : null;

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <Link
          href="/shenlun"
          prefetch={false}
          className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3" aria-hidden />
          申论学习中心
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              申论方法论
            </h1>
            <p className="mt-1 text-sm text-muted">
              4 章 17 节 · 小题与大作文 · 阅读进度只存本机。
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-muted">
            <span className="rounded-[4px] border border-line px-2 py-1">
              方法{" "}
              <span className="tabular-nums text-ink">
                {tutorial?.totalPages ?? 17}
              </span>{" "}
              节
            </span>
            <span className="rounded-[4px] border border-line px-2 py-1">
              已读{" "}
              <span className="tabular-nums text-ink">
                {ready ? (stats?.readPages ?? 0) : "—"}
              </span>
              /{tutorial?.totalPages ?? 17}
            </span>
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard
          title="已读"
          value={ready ? `${stats?.readPages ?? 0}` : "—"}
          unit={`/ ${tutorial?.totalPages ?? 17} 节`}
          caption="本机 kg:tutorial:v1:shenlun-fangfa · 打开过即算已读"
        />
        <KpiCard
          title="自测互动"
          value={`${tutorial?.exampleCount ?? 0}`}
          unit="处"
          caption="方法论自测，不作为能力比例"
        />
        <KpiCard
          title="阅读记录"
          value={
            stats?.lastPageNumber !== null &&
            stats?.lastPageNumber !== undefined
              ? `第 ${stats.lastPageNumber} 节`
              : "—"
          }
          caption={
            stats?.lastPageTitle ??
            "还没有阅读记录；从第 1 节开始即可"
          }
        />
      </div>

      <HubMethodGrid
        tutorial={tutorial}
        progress={
          tutorial && ready
            ? (progressByKey[tutorial.tutorialKey] ?? null)
            : null
        }
      />

      <p className="text-[11px] leading-5 text-subtle">
        已读只代表本机打开过该页；自测答题用于方法记忆，不包装成能力指标。
        旧入口 <code className="text-muted">/tutorials/shenlun-fangfa/slm-01</code>{" "}
        仍可访问，进度与本页共用。
      </p>
    </div>
  );
}
