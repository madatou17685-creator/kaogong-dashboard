"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import type { TutorialLearningCatalog } from "@/lib/tutorial-learning";
import { buildShenlunMethodProgress } from "@/lib/shenlun-method-progress";
import { SHENLUN_GUIDES } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import type { ShenlunBankProvince } from "@kg/tutorial";
import {
  buildShenlunGuidedCatalog,
  parseShenlunGuidedStore,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedCatalogView,
} from "@/lib/shenlun-guided-learning";

const READ_RULE =
  "已读：阅读至页内约 85% 并短暂停留后记录；自测用于方法记忆；带做与独立实战分别记录。";

const GUIDED_COVERAGE =
  "7 节带做：2025 Q1 ×3、2023 Q2 ×1、2025 Q3 ×1、2025 Q4 ×2；带做不生成正式作答。";

/**
 * /shenlun/method 目录（M22.4 / M23.2 / M24.3）
 *
 * 三轴并列但不混算：
 *  - 已读：kg:tutorial:v1:shenlun-fangfa（滚动至 85% + 1.5 秒）
 *  - 自测：19 道 example-reveal
 *  - 真题带做：kg:shenlun-method-guide:v1（本机，7 节全部已接入）
 *
 * 主 CTA 是「继续阅读」；带做是巩固项，不抢主行动。
 */
export function ShenlunMethodCatalog({
  catalog,
  province = "jiangsu-a",
}: {
  catalog: TutorialLearningCatalog;
  province?: ShenlunBankProvince;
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
  const { ready, progressByKey, statsByKey, review } =
    useTutorialLearning(methodCatalog);
  const tutorial = methodCatalog.tutorials[0] ?? null;
  const stats = tutorial
    ? (statsByKey[tutorial.tutorialKey] ?? null)
    : null;
  const progress =
    tutorial && ready ? (progressByKey[tutorial.tutorialKey] ?? null) : null;

  const [guided, setGuided] = useState<ShenlunGuidedCatalogView | null>(null);
  const [guidedStorage, setGuidedStorage] = useState(true);
  const [guidedVersion, setGuidedVersion] = useState(0);

  useEffect(() => {
    const bump = (): void => setGuidedVersion((value) => value + 1);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_GUIDED_STORAGE_KEY) {
        bump();
      }
    };
    window.addEventListener("focus", bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_GUIDED_STORAGE_KEY);
      setGuidedStorage(true);
    } catch {
      setGuidedStorage(false);
    }
    setGuided(buildShenlunGuidedCatalog(parseShenlunGuidedStore(raw), SHENLUN_GUIDES));
  }, [guidedVersion]);

  const methodProgress = useMemo(() => {
    if (!tutorial || !stats) return null;
    return buildShenlunMethodProgress({
      tutorial,
      stats,
      guided,
      review,
      readPageIds: progress ? Object.keys(progress.pages) : undefined,
    });
  }, [guided, progress, review, stats, tutorial]);

  const totalPages = tutorial?.totalPages ?? 17;
  const readDone = methodProgress?.read.done ?? 0;
  const allRead = readDone >= totalPages;
  const ctaPage = methodProgress?.continuePage ?? methodProgress?.nextUnread ?? null;
  const provinceSuffix =
    province === "jiangsu-a" ? "" : `?province=${province}`;
  const ctaHref = allRead
    ? `/shenlun/bank${provinceSuffix}`
    : ctaPage && tutorial
      ? `${tutorial.basePath}/${ctaPage.pageId}${provinceSuffix}`
      : null;
  const ctaLabel = !ready
    ? "正在读取进度…"
    : allRead
      ? "已读 17/17 节 · 去题库"
      : readDone > 0 && ctaPage
        ? `继续第 ${ctaPage.pageNumber} 节 · ${ctaPage.title}`
        : "从第 1 节开始";
  const guidedAllDone =
    guided !== null && guided.total > 0 && guided.completed >= guided.total;
  const methodReviewCounts = useMemo(() => {
    const isMethod = (tutorialKey: string): boolean =>
      tutorialKey === "shenlun-fangfa";
    return {
      pending: review.pending.filter((item) => isMethod(item.tutorialKey)).length,
      notes: review.notes.filter((item) => isMethod(item.tutorialKey)).length,
      favorites: review.favorites.filter((item) => isMethod(item.tutorialKey)).length,
      bookmarks: review.bookmarks.filter((item) => isMethod(item.tutorialKey)).length,
    };
  }, [review]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/shenlun"
          prefetch={false}
          className="inline-flex items-center gap-1 text-2xs text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3" aria-hidden />
          申论学习中心
        </Link>
        <PageHeader
          className="mt-3"
          eyebrow="学习 / 申论 / 方法论"
          title="申论方法论"
          description="4 章 17 节 · 小题与大作文 · 阅读、自测与真题带做分别记录。"
        />
        <p
          data-shenlun-method-provenance
          className="text-2xs leading-5 text-subtle"
        >
          方法内容为本地笔记改写；真题带做与第 16 节错题基线为 2025 江苏 A
          粉笔回忆版，非官方原卷。
        </p>
        <nav
          aria-label="申论省份"
          data-method-province-switch
          className="mt-2 flex flex-wrap items-center gap-2 text-2xs"
        >
          <span className="text-subtle">省份</span>
          <Link
            href="/shenlun/method"
            aria-current={province === "jiangsu-a" ? "page" : undefined}
            className={
              province === "jiangsu-a"
                ? "rounded-[2px] border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-accent"
                : "rounded-[2px] border border-line px-1.5 py-0.5 text-muted hover:text-ink"
            }
          >
            江苏 A
          </Link>
          <Link
            href="/shenlun/method?province=zhejiang-a"
            aria-current={province === "zhejiang-a" ? "page" : undefined}
            className={
              province === "zhejiang-a"
                ? "rounded-[2px] border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-accent"
                : "rounded-[2px] border border-line px-1.5 py-0.5 text-muted hover:text-ink"
            }
          >
            浙江 A
          </Link>
        </nav>
      </div>

      <section
        data-method-continue
        className="rounded-card border border-accent/30 bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-2xs tracking-wide text-accent">继续阅读</p>
            <p className="mt-1 text-sm font-medium text-ink">
              {ready ? ctaLabel : "正在读取本机进度…"}
            </p>
            <p className="mt-1 text-2xs text-muted">
              阅读是方法主线；自测与带做是巩固项，不阻塞已读进度。
            </p>
          </div>
          {ctaHref ? (
            <Link
              href={ctaHref}
              prefetch={false}
              data-method-cta
              className="inline-flex items-center gap-1 rounded-md border border-accent/50 bg-surface px-3 py-1.5 text-2xs text-accent hover:bg-accent/15"
            >
              {allRead ? "去题库" : "开始阅读"}
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          ) : (
            <span className="rounded-md border border-line px-3 py-1.5 text-2xs text-subtle">
              读取中
            </span>
          )}
        </div>
      </section>

      <div
        data-method-guided-progress={
          guided ? `${guided.completed}/${guided.total}` : undefined
        }
      >
        <StatRibbon label="方法论指标" columns={3}>
          <div data-method-axis="read">
            <Stat
              className="h-full"
              label="已读"
              value={ready ? `${readDone}` : "—"}
              unit={`/ ${totalPages} 节`}
              note="阅读至页内约 85% 并短暂停留后记录"
            />
          </div>
          <div data-method-axis="selftest">
            <Stat
              className="h-full"
              label="自测"
              value={ready ? `${methodProgress?.selfTest.answered ?? 0}` : "—"}
              unit={`/ ${tutorial?.exampleCount ?? 19} 道`}
              note={
                ready
                  ? `已答 ${methodProgress?.selfTest.answered ?? 0} · 最近答错 ${methodProgress?.selfTest.wrongLatest ?? 0}`
                  : "方法论自测，不作为能力比例"
              }
            />
          </div>
          <div data-method-axis="guided">
            <Stat
              className="h-full"
              label="真题带做"
              value={guided ? `${guided.completed}` : "—"}
              unit={`/ ${guided?.total ?? 7} 节`}
              note={
                guided
                  ? `可带做 ${guided.available} 节 · 进行中 ${guided.inProgress}`
                  : "本机带做进度"
              }
            />
          </div>
        </StatRibbon>
      </div>

      {guided && guided.next ? (
        <section
          data-method-guided-next
          className="rounded-card border border-line bg-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-2xs tracking-wide text-subtle">真题带做</p>
              <p className="mt-1 text-sm font-medium text-ink">
                {guided.next.label}：{guided.next.title}
              </p>
              <p className="mt-1 text-2xs text-muted">
                第 {guided.next.stepIndex + 1} / {guided.next.totalSteps} 步 ·
                可带做 {guided.available} 节 · 先读对应方法页再带做
              </p>
            </div>
            <Link
              href={`/shenlun/method/${guided.next.methodPageId}${provinceSuffix}#tutorial-block-${guided.next.blockId}`}
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-3 py-1.5 text-2xs text-muted hover:text-ink"
            >
              {guided.next.label}
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 border-t border-line pt-2 text-2xs leading-4 text-subtle">
            {GUIDED_COVERAGE}
          </p>
        </section>
      ) : guidedAllDone ? (
        <section
          data-method-guided-complete
          className="rounded-card border border-positive/30 bg-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-2xs tracking-wide text-positive">真题带做</p>
              <p className="mt-1 text-sm font-medium text-ink">
                7/7 完成 · 去独立实战
              </p>
              <p className="mt-1 text-2xs text-muted">
                带做不生成正式作答；下一步在题库里独立写一稿。
              </p>
            </div>
            <Link
              href="/shenlun/bank"
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-surface px-3 py-1.5 text-2xs text-accent hover:bg-accent/15"
            >
              去题库
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
        </section>
      ) : null}

      <section
        data-method-essay-entry
        className="rounded-card border border-accent/25 bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-2xs tracking-wide text-accent">大作文专项</p>
            <h2 className="mt-0.5 text-sm font-semibold text-ink">
              6 道江苏 A 真题 · 先列提纲，再成文
            </h2>
            <p className="mt-1 text-2xs leading-5 text-muted">
              方法读完 11–15 节后，用提纲训练检查审题、标题和分论点；句库只查表达。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shenlun/essay"
              prefetch={false}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-2xs font-medium text-accent hover:bg-accent/15"
            >
              练提纲
              <ArrowRight className="size-3" aria-hidden />
            </Link>
            <Link
              href="/shenlun/template"
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-line px-3 text-2xs text-muted hover:text-ink"
            >
              模板工坊
            </Link>
            <Link
              href="/shenlun/sentences"
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-line px-3 text-2xs text-muted hover:text-ink"
            >
              查句库
            </Link>
          </div>
        </div>
      </section>

      <HubMethodGrid
        tutorial={tutorial}
        progress={
          tutorial && ready
            ? (progressByKey[tutorial.tutorialKey] ?? null)
            : null
        }
        guidedByPageId={guided?.byPageId}
        provinceSuffix={provinceSuffix}
      />

      <section
        data-method-review-entry
        className="rounded-card border border-line bg-surface p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">复习入口</h2>
            <p className="mt-1 text-2xs leading-5 text-muted">
              待复习自测{" "}
              <span className="num text-ink">
                {methodReviewCounts.pending}
              </span>{" "}
              道 · 笔记{" "}
              <span className="num text-ink">
                {methodReviewCounts.notes}
              </span>{" "}
              · 收藏{" "}
              <span className="num text-ink">
                {methodReviewCounts.favorites}
              </span>{" "}
              · 书签{" "}
              <span className="num text-ink">
                {methodReviewCounts.bookmarks}
              </span>
            </p>
            <p className="mt-1 text-2xs text-subtle">
              自测错题、笔记与收藏只在复习中心汇总；不进入行测错题本。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/tutorials/review?tutorial=shenlun-fangfa"
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-accent/40 bg-surface px-3 text-2xs text-accent hover:bg-accent/10"
            >
              待复习自测
            </Link>
            <Link
              href="/tutorials/review?tutorial=shenlun-fangfa&tab=note"
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
            >
              我的笔记
            </Link>
            <Link
              href="/tutorials/review?tutorial=shenlun-fangfa&tab=favorite"
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
            >
              收藏
            </Link>
          </div>
        </div>
      </section>

      <footer className="space-y-1 border-t border-line pt-3 text-2xs leading-5 text-subtle">
        <p>{READ_RULE}</p>
        <p>{GUIDED_COVERAGE}</p>
        <p>阅读、自测与带做进度只存本机浏览器，不写数据库。</p>
        {guidedStorage ? null : (
          <p className="text-negative">本机存储不可用：带做进度只保留在当前页面。</p>
        )}
      </footer>
    </div>
  );
}
