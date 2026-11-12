"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpenText,
  ClipboardCheck,
  FileText,
  Layers3,
  Search,
} from "lucide-react";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunBankProvince } from "@kg/tutorial/shenlun-bank";
import { PageHeader } from "@/components/ui/page-header";
import { EssayTrainDrillPanel } from "@/components/shenlun/essay-train-drill-panel";
import { EssayTrainPhrasePanel } from "@/components/shenlun/essay-train-phrase-panel";
import { EssayTrainStats } from "@/components/shenlun/essay-train-stats";
import { EssayTrainTemplatePanel } from "@/components/shenlun/essay-train-template-panel";
import { EssayTrainWritePanel } from "@/components/shenlun/essay-train-write-panel";
import { useShenlunEssayTrain } from "@/components/shenlun/use-shenlun-essay-train";
import { buildShenlunEssayTrainStats } from "@/lib/shenlun-essay-train";
import type { ShenlunEssayTrainQuestionView } from "@/lib/shenlun-essay-view";
import {
  buildProvinceHref,
  shenlunProvinceLabel,
} from "@/lib/shenlun-province";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { cn } from "@/lib/cn";

const TABS = [
  { id: "drill", label: "真题拆题站", icon: Layers3 },
  { id: "phrases", label: "句库", icon: Search },
  { id: "template", label: "填模板", icon: ClipboardCheck },
  { id: "write", label: "上手写", icon: FileText },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function EssayTrainPage({
  province,
  questions,
  drills,
  initialQuestionKey,
}: {
  province: ShenlunBankProvince;
  questions: readonly ShenlunEssayTrainQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  initialQuestionKey: string | null;
}) {
  const label = shenlunProvinceLabel(province);
  const train = useShenlunEssayTrain();
  const [tab, setTab] = useState<TabId>("drill");
  const [questionKey, setQuestionKey] = useState(
    initialQuestionKey ?? questions[0]?.questionKey ?? "",
  );

  const question = useMemo(
    () => questions.find((item) => item.questionKey === questionKey) ?? null,
    [questionKey, questions],
  );
  const drill = useMemo(
    () => drills.find((item) => item.questionKey === questionKey) ?? null,
    [drills, questionKey],
  );
  const entry = questionKey ? train.store.entries[questionKey] ?? null : null;
  const stats = useMemo(
    () => buildShenlunEssayTrainStats(train.store, drills),
    [drills, train.store],
  );

  const selectQuestion = (nextQuestionKey: string): void => {
    setQuestionKey(nextQuestionKey);
  };
  const jumpToDrill = (nextQuestionKey: string): void => {
    setQuestionKey(nextQuestionKey);
    setTab("drill");
  };
  const jumpToWrite = (nextQuestionKey: string): void => {
    setQuestionKey(nextQuestionKey);
    setTab("write");
  };

  return (
    <div data-shenlun-essay-train-page className="space-y-6">
      <div>
        <Link
          href={buildProvinceHref("/shenlun/essay", province)}
          prefetch={false}
          className="inline-flex items-center gap-1 text-2xs text-muted transition-colors hover:text-ink"
        >
          <ArrowRight className="size-3 rotate-180" aria-hidden />
          大作文专项
        </Link>
        <PageHeader
          className="mt-3"
          eyebrow="学习 / 申论 / 大作文 / 方法训练"
          title="大作文方法训练"
          description={`${drills.length} 道${label} 真题：判主题类型 → 圈题干 → 定骨架 → 填模板 → 上手写；只练方法，不评分。`}
          meta={
            <>
              <span>{drills.length} 道真题 · 4 个骨架 · 72 句</span>
              <span>训练进度只存本机</span>
              <span>不进题库 attempt / 正确率 / 预测分</span>
            </>
          }
        />
      </div>

      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="text-subtle">学习路径</span>
          <Link
            href="/shenlun/method/slm-11"
            prefetch={false}
            className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
          >
            方法 11–15
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <span className="rounded-md border border-accent/40 bg-accent/10 px-2 py-1 text-accent">
            方法训练
          </span>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <Link
            href={buildProvinceHref("/shenlun/template", province, {
              question: questionKey || null,
            })}
            prefetch={false}
            className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
          >
            模板工坊
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          {question ? (
            <Link
              href={buildProvinceHref(
                `/shenlun/q/${question.paperId}/${question.questionId}`,
                province,
              )}
              prefetch={false}
              className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
            >
              正式作答
            </Link>
          ) : null}
          <Link
            href="/shenlun/sentences"
            prefetch={false}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-accent hover:bg-accent/15"
          >
            <Search className="size-3" aria-hidden />
            完整句库
          </Link>
        </div>
      </section>

      <nav
        aria-label="大作文方法训练模块"
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {TABS.map((item, index) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`essay-train-tab-${item.id}`}
              aria-selected={active}
              aria-controls={`essay-train-panel-${item.id}`}
              onClick={() => setTab(item.id)}
              data-shenlun-essay-train-tab={item.id}
              className={cn(
                "flex min-h-12 items-center gap-2 rounded-card border px-3 py-2 text-left transition-colors",
                active
                  ? "border-accent/40 bg-accent/10"
                  : "border-line bg-surface hover:border-accent/25",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-2xs num",
                  active
                    ? "bg-accent/15 text-ink"
                    : "bg-surface-2 text-subtle",
                )}
              >
                {index + 1}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "flex items-center gap-1 text-xs font-medium",
                    active ? "text-accent" : "text-ink",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {item.label}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-2xs",
                    active ? "text-muted" : "text-subtle",
                  )}
                >
                  {item.id === "drill"
                    ? "三步拆题 + 总结"
                    : item.id === "phrases"
                      ? "72 句 · 本题相关"
                      : item.id === "template"
                        ? "7 槽位 + 实时检查"
                        : "门禁 + 对照自评"}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {train.storageError ? (
        <p
          role="alert"
          className="rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-2xs text-negative"
        >
          {train.storageError}
        </p>
      ) : null}

      <EssayTrainStats
        stats={stats}
        onJump={jumpToDrill}
        onJumpWrite={jumpToWrite}
      />

      {!question || !drill ? (
        <section className="rounded-card border border-line bg-surface p-5 text-sm text-muted">
          {label} 还没有可训练的大作文题；先确认题库已构建（
          <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
            {SHENLUN_BANK_BUILD_COMMAND}
          </code>
          ）。{" "}
          <Link
            href={buildProvinceHref("/shenlun/essay", province)}
            className="text-accent hover:text-ink"
          >
            回大作文专项
          </Link>
        </section>
      ) : (
        <div
          role="tabpanel"
          id={`essay-train-panel-${tab}`}
          aria-labelledby={`essay-train-tab-${tab}`}
        >
          {tab === "drill" ? (
            <EssayTrainDrillPanel
              key={questionKey}
              questions={questions}
              drills={drills}
              question={question}
              drill={drill}
              questionKey={questionKey}
              store={train.store}
              entry={entry}
              onSelect={selectQuestion}
              onRecordStep={train.recordStep}
              onGoTemplate={() => setTab("template")}
              onGoWrite={() => setTab("write")}
            />
          ) : null}
          {tab === "phrases" ? (
            <div className="space-y-3">
              <EssayTrainPhrasePanel drills={drills} drill={drill} />
              <section className="rounded-card border border-line bg-surface p-4 text-2xs leading-5 text-subtle">
                <div className="flex items-center gap-1.5 text-muted">
                  <BookOpenText className="size-3.5" aria-hidden />
                  <span>口径</span>
                </div>
                <p className="mt-1.5">
                  句库是表达参考，不是评分标准；同一篇不超过 3 句。关联真题由{" "}
                  {drills.length} 道训练题的本题句反查，跨省例题不计入。
                </p>
              </section>
            </div>
          ) : null}
          {tab === "template" ? (
            <EssayTrainTemplatePanel
              key={questionKey}
              questions={questions}
              drills={drills}
              question={question}
              drill={drill}
              questionKey={questionKey}
              store={train.store}
              onSelect={selectQuestion}
              onGoWrite={() => setTab("write")}
            />
          ) : null}
          {tab === "write" ? (
            <EssayTrainWritePanel
              key={questionKey}
              questions={questions}
              drills={drills}
              question={question}
              drill={drill}
              questionKey={questionKey}
              store={train.store}
              entry={entry}
              ready={train.ready}
              onSelect={selectQuestion}
              onSaveDraft={train.saveDraft}
              onSubmit={(key, text) => {
                train.submit(key, text);
              }}
              onEvaluate={train.evaluate}
              onClearDraft={train.clearDraft}
              onGoDrill={() => setTab("drill")}
              onGoTemplate={() => setTab("template")}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
