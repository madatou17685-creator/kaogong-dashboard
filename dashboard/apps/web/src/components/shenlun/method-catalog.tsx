"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { KpiCard } from "@/components/kpi-card";
import type { TutorialLearningCatalog } from "@/lib/tutorial-learning";
import { SHENLUN_GUIDES } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  buildShenlunGuidedCatalog,
  parseShenlunGuidedStore,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedCatalogView,
} from "@/lib/shenlun-guided-learning";

const READ_RULE =
  "已读：阅读至页内约 85% 并短暂停留后记录；自测用于方法记忆；带做与独立实战分别记录。";

/**
 * /shenlun/method 目录（M22.4 / M23.2）
 *
 * 三套状态并列但不混算：
 *  - 已读：kg:tutorial:v1:shenlun-fangfa（滚动至 85% + 1.5 秒）
 *  - 自测：16 道 example-reveal
 *  - 真题带做：kg:shenlun-method-guide:v1（本机，7 节中 5 节已接入）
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

  const [guided, setGuided] = useState<ShenlunGuidedCatalogView | null>(null);
  const [guidedStorage, setGuidedStorage] = useState(true);

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_GUIDED_STORAGE_KEY);
    } catch {
      setGuidedStorage(false);
    }
    setGuided(buildShenlunGuidedCatalog(parseShenlunGuidedStore(raw), SHENLUN_GUIDES));
  }, []);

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
              4 章 17 节 · 小题与大作文 · 阅读、自测与真题带做分别记录。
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
            <span className="rounded-[4px] border border-line px-2 py-1">
              带做{" "}
              <span className="tabular-nums text-ink">
                {guided ? guided.completed : "—"}
              </span>
              /{guided?.total ?? 7}
            </span>
          </div>
        </div>
      </header>

      <div
        className="grid gap-3 sm:grid-cols-3"
        data-method-guided-progress={
          guided ? `${guided.completed}/${guided.total}` : undefined
        }
      >
        <KpiCard
          title="已读"
          value={ready ? `${stats?.readPages ?? 0}` : "—"}
          unit={`/ ${tutorial?.totalPages ?? 17} 节`}
          caption="阅读至页内约 85% 并短暂停留后记录"
        />
        <KpiCard
          title="自测互动"
          value={`${tutorial?.exampleCount ?? 0}`}
          unit="处"
          caption="方法论自测，不作为能力比例"
        />
        <KpiCard
          title="真题带做"
          value={guided ? `${guided.completed}` : "—"}
          unit={`/ ${guided?.total ?? 7} 节`}
          caption={
            guided
              ? `已接入 ${guided.available} 节 · 本机 ${SHENLUN_GUIDED_STORAGE_KEY}`
              : "本机带做进度"
          }
        />
      </div>

      {guided?.next ? (
        <section
          data-method-guided-next
          className="rounded-card border border-accent/30 bg-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] tracking-wide text-accent">真题带做</p>
              <p className="mt-1 text-sm font-medium text-ink">
                {guided.next.label}：{guided.next.title}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                第 {guided.next.stepIndex + 1} / {guided.next.totalSteps} 步 ·
                带做不计入 16 道自测，也不生成正式作答
              </p>
            </div>
            <Link
              href={`/shenlun/method/${guided.next.methodPageId}#tutorial-block-${guided.next.blockId}`}
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-[5px] border border-accent/50 bg-accent/15 px-3 py-1.5 text-[11px] text-accent hover:bg-accent/20"
            >
              {guided.next.label}
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 border-t border-line pt-2 text-[10px] leading-4 text-subtle">
            本期接入 {guided.available} 节（slm-03 / slm-04 / slm-06 共用 2025
            江苏 A Q1）；其余 {guided.total - guided.available} 节待后续会话接入，不显示为已完成。
          </p>
        </section>
      ) : null}

      <HubMethodGrid
        tutorial={tutorial}
        progress={
          tutorial && ready
            ? (progressByKey[tutorial.tutorialKey] ?? null)
            : null
        }
        guidedByPageId={guided?.byPageId}
      />

      <p className="text-[11px] leading-5 text-subtle">
        {READ_RULE}
        {guidedStorage
          ? ""
          : " 本机存储不可用：带做进度只保留在当前页面。"}
        旧入口{" "}
        <code className="text-muted">/tutorials/shenlun-fangfa/slm-01</code>{" "}
        仍可访问，阅读进度与本页共用。
      </p>
    </div>
  );
}
