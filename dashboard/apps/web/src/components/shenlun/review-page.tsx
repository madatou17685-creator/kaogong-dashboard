"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  ShenlunBankManifest,
  ShenlunBankProvince,
} from "@kg/tutorial";
import {
  SHENLUN_ERROR_CATEGORIES,
  SHENLUN_ERROR_PAPER_ID,
} from "@kg/tutorial/shenlun-fangfa/checklists";
import { EmptyState } from "@/components/states";
import { Panel } from "@/components/panel";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { Tabs, TabLink } from "@/components/ui/tabs";
import { HubErrorBook } from "@/components/shenlun-hub/hub-error-book";
import { HubPlanSummary } from "@/components/shenlun-hub/hub-plan-summary";
import {
  useShenlunHubErrors,
  useShenlunHubPlan,
  type ShenlunHubErrorsController,
} from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { buildShenlunBankStats, type ShenlunBankStats } from "@/lib/shenlun-bank-stats";
import {
  buildProvinceHref,
  shenlunProvinceDefaultPaperId,
  shenlunProvinceLabel,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";
import {
  buildShenlunReviewView,
  type ShenlunReviewItem,
} from "@/lib/shenlun-review-view";
import { filterShenlunHubErrorsByPaper } from "@/lib/shenlun-hub-storage";
import type { ShenlunCatalogQuestionMeta } from "@/lib/tutorial-learning";
import type { ShenlunHubPlanV1 } from "@/lib/shenlun-hub-storage";
import {
  buildHubPlanView,
  type HubPlanWeekView,
} from "@/lib/shenlun-hub-view";
import { SHENLUN_PLAN_WEEKS } from "@kg/tutorial/shenlun-fangfa/checklists";
import { formatShenlunHubDateTime } from "@/components/shenlun-hub/storage-controls";

export type ShenlunReviewTab = "weak" | "pending" | "errors" | "plan";

const REVIEW_TABS: ReadonlyArray<{
  key: ShenlunReviewTab;
  label: string;
}> = [
  { key: "weak", label: "待改进" },
  { key: "pending", label: "待自评" },
  { key: "errors", label: "错题本" },
  { key: "plan", label: "4 周计划" },
];

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function questionMeta(
  question: ShenlunBankManifest["questions"][number],
): ShenlunCatalogQuestionMeta {
  return {
    questionId: question.questionKey.split("/")[1] ?? "",
    ordinal: question.ordinal,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    pointIds: question.pointIds,
    criterionIds: question.criterionIds,
    referenceCount: question.referenceCount,
  };
}

function questionHref(question: ShenlunBankManifest["questions"][number]): string {
  const questionId = question.questionKey.split("/")[1] ?? "";
  return `/shenlun/q/${question.paperId}/${questionId}`;
}

function reviewTabHref(
  province: ShenlunBankProvince,
  tab: ShenlunReviewTab,
): string {
  const base = buildProvinceHref("/shenlun/review", province);
  return `${base}${base.includes("?") ? "&" : "?"}tab=${tab}`;
}

const ERROR_CODE_GROUPS = SHENLUN_ERROR_CATEGORIES.map((category) => ({
  code: category.code,
  title: category.title,
  items: category.items,
}));

function ReviewErrorRecorder({
  item,
  errors,
  errorPaperId,
  paperYear,
  province,
}: {
  item: ShenlunReviewItem;
  errors: ShenlunHubErrorsController;
  errorPaperId: string;
  paperYear: number;
  province: ShenlunBankProvince;
}) {
  const questionId = item.question.questionKey.split("/")[1] ?? "";
  const canRecord =
    province === "jiangsu-a" &&
    item.question.paperId === errorPaperId;
  const recorded = Object.entries(errors.value.entries)
    .filter(([key]) => key.startsWith(`${item.question.questionKey}/`))
    .map(([, entry]) => entry.errorCode);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (!canRecord) return null;

  return (
    <details
      data-shenlun-review-recorder
      className="w-full shrink-0 rounded-md border border-line bg-surface-2/30 px-2.5 py-1.5 text-2xs sm:w-64"
    >
      <summary className="cursor-pointer select-none text-subtle hover:text-ink">
        记入错题本
        {recorded.length > 0 ? ` · 已记 ${recorded.join(" / ")}` : ""}
      </summary>
      <div className="mt-2 space-y-1.5">
        <select
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setMessage(null);
          }}
          aria-label="选择 A–H 错因"
          className="min-h-8 w-full rounded-md border border-line bg-surface px-1.5 text-2xs text-ink"
        >
          <option value="">选择 A–H 错因</option>
          {ERROR_CODE_GROUPS.map((group) => (
            <optgroup
              key={group.code}
              label={`${group.code} ${group.title}`}
            >
              {group.items.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.code} {entry.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          disabled={!code || !errors.ready}
          data-shenlun-review-record
          onClick={() => {
            if (!code) return;
            errors.record(questionId, code, { note: "复盘页记入" });
            setMessage(`已记入 ${code}`);
            setCode("");
          }}
          className="inline-flex min-h-8 items-center rounded-md border border-accent/40 bg-accent/10 px-2.5 text-2xs text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          记入
        </button>
        {message ? (
          <p role="status" className="text-positive">
            {message}
          </p>
        ) : null}
        <p className="leading-4 text-subtle">
          只记本机，不进入行测错题本；当前只覆盖 {paperYear} 卷。
        </p>
      </div>
    </details>
  );
}

function ReviewQueue({
  items,
  field,
  emptyTitle,
  emptyDescription,
  errors,
  errorPaperId,
  errorPaperYear,
  province,
}: {
  items: readonly ShenlunReviewItem[];
  field: "weak" | "pending";
  emptyTitle: string;
  emptyDescription: string;
  errors?: ShenlunHubErrorsController;
  errorPaperId?: string;
  errorPaperYear?: number;
  province?: ShenlunBankProvince;
}) {
  if (items.length === 0) {
    return (
      <Panel title={field === "weak" ? "待改进" : "待自评"}>
        <EmptyState
          compact
          title={emptyTitle}
          description={emptyDescription}
        />
      </Panel>
    );
  }
  return (
    <Panel
      title={field === "weak" ? "待改进" : "待自评"}
      description={
        field === "weak"
          ? "按最新一稿 partial / missed 要点数排序；可把本卷错因记入 A–H 错题本。"
          : "最新一稿里还有未逐点自评的题。"
      }
      bodyClassName="p-0"
    >
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li
            key={item.question.questionKey}
            className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <Link
              href={questionHref(item.question)}
              prefetch={false}
              data-shenlun-review-item={field}
              className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-4 text-xs text-muted transition-colors hover:text-ink"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">
                  {item.question.title}
                </span>
                <span className="mt-0.5 block text-2xs text-subtle">
                  {item.question.year} · 第
                  {ordinalLabel(item.question.ordinal)}题 ·{" "}
                  {item.question.questionType}
                  {item.lastReviewedAt
                    ? ` · 上次复盘 ${formatShenlunHubDateTime(item.lastReviewedAt)}`
                    : ""}
                </span>
              </span>
              <span className="shrink-0 rounded-[2px] border border-negative/40 bg-negative/10 px-2 py-1 text-2xs text-negative">
                {field === "weak"
                  ? `待改进 ${item.weak} 条`
                  : `待自评 ${item.pending} 点`}
              </span>
            </Link>
            {field === "weak" &&
            errors &&
            errorPaperId &&
            errorPaperYear &&
            province ? (
              <ReviewErrorRecorder
                item={item}
                errors={errors}
                errorPaperId={errorPaperId}
                paperYear={errorPaperYear}
                province={province}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function planViewOf(plan: {
  ready: boolean;
  value: ShenlunHubPlanV1;
}): { current: HubPlanWeekView | null; view: ReturnType<typeof buildHubPlanView> | null } {
  if (!plan.ready) return { current: null, view: null };
  const view = buildHubPlanView(SHENLUN_PLAN_WEEKS, plan.value);
  const current =
    view.weeks.find((week) => week.completed < week.total) ??
    view.weeks.at(-1) ??
    null;
  return { current, view };
}

export function ShenlunReviewPage({
  manifest,
  error,
  province,
  provinceOptions,
  methodAvailable,
  initialTab,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
  methodAvailable: boolean;
  initialTab: ShenlunReviewTab;
}) {
  const { ready, progress } = useShenlunBankProgress();
  const stats: ShenlunBankStats | null = manifest
    ? buildShenlunBankStats(manifest, progress)
    : null;
  const review = manifest && stats ? buildShenlunReviewView(manifest, stats) : null;

  const errorPaperId =
    province === "jiangsu-a"
      ? SHENLUN_ERROR_PAPER_ID
      : shenlunProvinceDefaultPaperId(province);
  const errors = useShenlunHubErrors(errorPaperId);
  const provinceErrors = filterShenlunHubErrorsByPaper(
    errors.value,
    errorPaperId,
  );
  const errorCount = Object.keys(provinceErrors.entries).length;
  const errorPaper =
    manifest?.papers.find((paper) => paper.paperId === errorPaperId) ?? null;
  const errorQuestions =
    manifest?.questions
      .filter((question) => question.paperId === errorPaperId)
      .map(questionMeta) ?? [];

  const plan = useShenlunHubPlan();
  const { current: currentPlanWeek } = planViewOf(plan);
  const methodProvinceSuffix =
    province === "jiangsu-a" ? "" : `?province=${province}`;

  if (manifest === null || stats === null) {
    return (
      <ShenlunPage
        active="review"
        province={province}
        provinceOptions={provinceOptions}
        eyebrow="学习 / 申论 / 复盘"
        title="复盘"
        description="题库未就绪，暂不能汇总待改进与待自评。"
      >
        <Panel title="题库未就绪">
          <EmptyState
            compact
            title="还没有可复盘的申论题"
            description={error ?? "题库未构建。"}
          />
        </Panel>
      </ShenlunPage>
    );
  }

  const activeTab = REVIEW_TABS.some((tab) => tab.key === initialTab)
    ? initialTab
    : "weak";

  return (
    <ShenlunPage
      active="review"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论 / 复盘"
      title="复盘"
      description="只处理最新一稿的 partial / missed；错题本是本机人工记录，不进入待改进统计。"
      catalog={
        <>
          <span>{shenlunProvinceLabel(province)}</span>
          <span>最新一稿口径</span>
          <span>A–H 错题本单独记录</span>
        </>
      }
    >
      {!ready ? (
        <p className="text-2xs text-subtle">正在读取本机作答记录…</p>
      ) : null}

      <StatRibbon label="复盘指标" columns={4}>
        <Stat
          label="待改进题"
          value={review?.weakCount ?? 0}
          unit=" 题"
          note={`共 ${stats.pendingReviewPoints} 条要点`}
        />
        <Stat
          label="待自评题"
          value={review?.pendingCount ?? 0}
          unit=" 题"
          note={`共 ${stats.unreviewedPointCount} 条要点`}
        />
        <Stat
          label="错题记录"
          value={errorCount}
          unit=" 条"
          note="本机 A–H，单独记录"
        />
        <Stat
          label="本周计划"
          value={
            currentPlanWeek
              ? `${currentPlanWeek.completed}/${currentPlanWeek.total}`
              : "—"
          }
          unit={currentPlanWeek ? " 项" : undefined}
          note={
            province === "jiangsu-a"
              ? currentPlanWeek
                ? `第 ${currentPlanWeek.week} 周 · ${currentPlanWeek.title}`
                : "计划尚未导入"
              : "浙江 4 周计划待补"
          }
        />
      </StatRibbon>

      <Tabs label="复盘分类">
        {REVIEW_TABS.map((tab) => (
          <TabLink
            key={tab.key}
            href={reviewTabHref(province, tab.key)}
            active={activeTab === tab.key}
          >
            {tab.label}
          </TabLink>
        ))}
      </Tabs>

      {activeTab === "weak" ? (
        <ReviewQueue
          items={review?.weak ?? []}
          field="weak"
          emptyTitle="暂无待改进"
          emptyDescription="完成一次逐项自评后，最新一稿的 partial / missed 会出现在这里。"
          errors={errors}
          errorPaperId={errorPaperId}
          errorPaperYear={errorPaper?.year ?? 2025}
          province={province}
        />
      ) : null}

      {activeTab === "pending" ? (
        <ReviewQueue
          items={review?.pending ?? []}
          field="pending"
          emptyTitle="暂无待自评"
          emptyDescription="提交作答后，尚未逐点自评的题会出现在这里。"
        />
      ) : null}

      {activeTab === "errors" ? (
        <HubErrorBook
          errors={provinceErrors}
          questions={errorQuestions}
          methodAvailable={methodAvailable}
          limit={50}
          paperYear={errorPaper?.year ?? 2025}
          paperLabel={shenlunProvinceLabel(province)}
          totalQuestions={errorPaper?.questionKeys.length ?? 0}
          errorCodeRange={province === "jiangsu-a" ? "A–H" : null}
          entryAvailable={province === "jiangsu-a"}
        />
      ) : null}

      {activeTab === "plan" ? (
        province === "jiangsu-a" ? (
          <HubPlanSummary
            basePath="/shenlun/method"
            provinceSuffix={methodProvinceSuffix}
          />
        ) : (
          <div data-hub-plan-pending>
            <Panel title="4 周计划">
              <p className="text-xs text-muted">浙江 4 周计划待补。</p>
              <p className="mt-1 text-2xs leading-5 text-subtle">
                当前不渲染江苏计划；方法论阅读与带做进度仍与江苏共用。
              </p>
            </Panel>
          </div>
        )
      ) : null}
    </ShenlunPage>
  );
}
