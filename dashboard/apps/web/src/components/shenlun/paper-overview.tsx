"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Play, RotateCcw } from "lucide-react";
import {
  SHENLUN_BANK_PROVINCE_META,
  resolveShenlunPaperProvenance,
} from "@kg/tutorial/shenlun-bank-meta";
import type { ShenlunBankManifest } from "@kg/tutorial/shenlun-bank";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunPaperProvenanceBadges,
  ShenlunProvenancePanel,
} from "@/components/shenlun/shenlun-provenance";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ShenlunQuestionList } from "@/components/shenlun/hub-question-list";
import { useShenlunPaperSessions } from "@/components/shenlun/use-shenlun-paper-session";
import { useShenlunTargetPaper } from "@/components/shenlun/use-shenlun-target-paper";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import {
  formatShenlunPaperElapsed,
  getShenlunPaperSessionCoverage,
} from "@/lib/shenlun-paper-session";
import {
  buildProvinceHref,
  sliceManifestForProvince,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

const ORDINALS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function missingQuestionLabel(questionId: string): string {
  const ordinal = Number(questionId.slice(1));
  return Number.isInteger(ordinal) && ordinal > 0
    ? `第${ordinalLabel(ordinal)}题`
    : questionId;
}

function questionIdOf(questionKey: string): string {
  return questionKey.split("/")[1] ?? "";
}

function formatCompletedAt(value: number): string {
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ShenlunPaperOverview({
  manifest,
  paperId,
  provinceOptions,
}: {
  manifest: ShenlunBankManifest;
  paperId: string;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
}) {
  const router = useRouter();
  const { progress } = useShenlunBankProgress();
  const paper = manifest.papers.find((item) => item.paperId === paperId);
  const province = paper?.province ?? "jiangsu-a";
  const provinceProvenance = manifest.provenance?.[province] ?? null;
  const paperProvenance = useMemo(
    () => resolveShenlunPaperProvenance(manifest, paperId, province),
    [manifest, paperId, province],
  );
  const paperProvenanceView =
    provinceProvenance && paperProvenance
      ? {
          ...provinceProvenance,
          sourceKind: paperProvenance.sourceKind ?? provinceProvenance.sourceKind,
          displayName:
            paperProvenance.displayName ?? provinceProvenance.displayName,
          notes: paperProvenance.notes ?? provinceProvenance.notes,
          files:
            paperProvenance.files.length > 0
              ? paperProvenance.files
              : provinceProvenance.files,
        }
      : provinceProvenance;
  const provinceManifest = useMemo(
    () => sliceManifestForProvince(manifest, province),
    [manifest, province],
  );
  const completePaperIds = useMemo(
    () =>
      provinceManifest.papers
        .filter((item) => item.complete)
        .map((item) => item.paperId),
    [provinceManifest],
  );
  const stats = useMemo(
    () => buildShenlunBankStats(provinceManifest, progress),
    [provinceManifest, progress],
  );
  const {
    ready: sessionReady,
    sessions,
    storageError: sessionError,
    start,
    complete,
    abandon,
  } = useShenlunPaperSessions();
  const {
    ready: targetReady,
    targetPaperId,
    storageError: targetError,
    setTarget,
  } = useShenlunTargetPaper({ province, completePaperIds });
  const [now, setNow] = useState(0);
  const [restartConfirm, setRestartConfirm] = useState(false);
  const [abandonConfirm, setAbandonConfirm] = useState(false);

  const questions = useMemo(
    () =>
      provinceManifest.questions
        .filter((question) => question.paperId === paperId)
        .sort((left, right) => left.ordinal - right.ordinal),
    [paperId, provinceManifest.questions],
  );
  const activeSession = sessions.active[paperId] ?? null;
  const completedSession = sessions.completed[paperId] ?? null;
  const coverage = useMemo(
    () =>
      getShenlunPaperSessionCoverage({
        sessions,
        paperId,
        questions: questions.map((question) => ({
          questionKey: question.questionKey,
          questionHash: question.questionHash,
          rubricVersion: question.rubricVersion,
        })),
        progress,
      }),
    [paperId, progress, questions, sessions],
  );

  useEffect(() => {
    if (!activeSession) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeSession?.sessionId]);

  if (!paper) {
    return (
      <EmptyState
        title="没有这套卷"
        description="题库里没有这个 paperId。"
        action={
          <Link href="/shenlun/papers" className="text-sm text-accent hover:underline">
            返回整卷列表
          </Link>
        }
      />
    );
  }

  const paperStats = stats.byPaper[paper.paperId];
  const total = questions.length;
  const answered = paperStats?.answered ?? 0;
  const reviewed = paperStats?.reviewed ?? 0;
  const completePaperCount = provinceManifest.papers.filter(
    (item) => item.complete,
  ).length;
  const effectiveTarget =
    targetPaperId ?? SHENLUN_BANK_PROVINCE_META[province].defaultPaperId;
  const isTarget =
    targetReady && paper.complete && effectiveTarget === paper.paperId;
  const canComplete =
    activeSession !== null && coverage.total > 0 && coverage.covered >= coverage.total;
  const nextQuestionId =
    coverage.nextQuestionId ??
    (activeSession?.lastQuestionId &&
    questions.some(
      (question) => questionIdOf(question.questionKey) === activeSession.lastQuestionId,
    )
      ? activeSession.lastQuestionId
      : questions[0]
        ? questionIdOf(questions[0].questionKey)
        : null);
  const nextQuestion = questions.find(
    (question) => questionIdOf(question.questionKey) === nextQuestionId,
  );
  const firstQuestionId = questions[0]
    ? questionIdOf(questions[0].questionKey)
    : null;

  const openQuestion = (questionId: string): void => {
    router.push(`/shenlun/q/${paper.paperId}/${questionId}?from=paper`);
  };

  const handleStart = (): void => {
    if (!firstQuestionId) return;
    start(paper.paperId);
    setRestartConfirm(false);
    openQuestion(firstQuestionId);
  };

  const handleComplete = (): void => {
    if (!canComplete) return;
    complete(paper.paperId);
  };

  return (
    <ShenlunPage
      active="papers"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论 / 整卷"
      title={
        <span className="flex flex-wrap items-baseline gap-3">
          {paper.title}
          <Badge tone={paper.complete ? "accent" : "neutral"}>
            {paper.complete ? "完整卷" : "部分卷"}
          </Badge>
          <ShenlunPaperProvenanceBadges
            sourceKind={paperProvenance?.sourceKind ?? null}
            answerSourceKind={paperProvenance?.answerSourceKind ?? null}
          />
        </span>
      }
      description={`收录 ${total} 题${
        paper.complete
          ? ` · ${total} 题齐全`
          : ` · 缺 ${paper.missingQuestionIds
              .map(missingQuestionLabel)
              .join("、")}`
      } · 材料 ${paper.materialCount} 份`}
      actions={
        paper.complete ? (
          <button
            type="button"
            data-shenlun-set-target
            disabled={!targetReady || isTarget}
            onClick={() => setTarget(paper.paperId)}
            className={cn(
              "inline-flex h-9 items-center rounded-lg border px-3 text-xs transition-colors",
              isTarget
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              !targetReady ? "opacity-60" : "",
            )}
          >
            {isTarget
              ? targetPaperId
                ? "已设为目标卷"
                : "默认目标卷"
              : "设为目标卷"}
          </button>
        ) : undefined
      }
    >
      {paperProvenance?.notes || paperProvenanceView || targetError ? (
        <div className="space-y-2">
          {paperProvenance?.notes ? (
            <p className="text-2xs leading-5 text-subtle">
              {paperProvenance.notes}
            </p>
          ) : null}
          {paperProvenanceView ? (
            <ShenlunProvenancePanel
              provenance={paperProvenanceView}
              compact
            />
          ) : null}
          {targetError ? (
            <p className="text-2xs text-negative">{targetError}</p>
          ) : null}
        </div>
      ) : null}

      <StatRibbon label="本卷指标" columns={3}>
        <Stat
          label="本卷题目覆盖"
          value={`${answered}`}
          unit={`/ ${total} 题`}
          note="当前版本有 attempt；整卷题也计入题型覆盖"
        />
        <Stat
          label="本次会话覆盖"
          value={activeSession ? `${coverage.covered}` : "—"}
          unit={activeSession ? `/ ${coverage.total} 题` : ""}
          note={
            activeSession
              ? "只算会话开始后提交的当前版本"
              : completedSession
                ? "本卷已完成一次整卷会话"
                : "尚未开始整卷会话"
          }
        />
        <Stat
          label="待改进"
          value={`${questions.reduce(
            (sum, question) =>
              sum +
              (stats.questionStates[question.questionKey]?.weakPointIds.length ??
                0),
            0,
          )}`}
          unit="条"
          note="本题卷最新一稿的 partial + missed"
        />
      </StatRibbon>

      <section
        data-shenlun-paper-session
        className="rounded-card border border-accent/30 bg-accent/5 p-4"
      >
        {!paper.complete ? (
          <div data-shenlun-paper-partial className="space-y-2">
            <p className="text-2xs text-accent">部分卷，按题练习</p>
            <p className="text-sm text-ink">
              这套卷缺题，不开放整卷会话，也不计入「整卷完成 x/
              {completePaperCount}」。
            </p>
            <p className="text-2xs text-muted">
              按题目顺序逐题练习；旧 attempt 与复盘记录仍然保留。
            </p>
            {firstQuestionId ? (
              <Link
                href={`/shenlun/q/${paper.paperId}/${firstQuestionId}`}
                prefetch={false}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
              >
                从第一题开始
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
        ) : !sessionReady ? (
          <p className="text-2xs text-subtle">正在读取整卷会话…</p>
        ) : activeSession ? (
          <div data-shenlun-paper-active className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-2xs text-accent">整卷会话进行中</p>
                <p className="mt-0.5 text-sm font-medium text-ink">
                  已用时{" "}
                  <span
                    data-shenlun-paper-elapsed
                    className="num"
                  >
                    {formatShenlunPaperElapsed(
                      activeSession.startedAt,
                      now > 0 ? now : activeSession.startedAt,
                    )}
                  </span>
                </p>
              </div>
              <p
                data-shenlun-paper-coverage
                className="text-2xs num text-muted"
              >
                本次会话覆盖 {coverage.covered}/{coverage.total}
              </p>
            </div>
            <p className="text-2xs text-muted">
              只算本次会话开始后提交、且 questionHash / rubricVersion 与当前一致的作答；旧稿不计入。
            </p>
            <p
              data-shenlun-paper-completion-summary
              className="text-2xs text-muted"
            >
              已提交{" "}
              <span className="num text-ink">
                {paperStats?.answered ?? 0}/{total}
              </span>
              {" · "}已复盘{" "}
              <span className="num text-ink">
                {paperStats?.reviewed ?? 0}/{total}
              </span>
              {" · "}待改进{" "}
              <span className="num text-ink">{paperStats?.weak ?? 0}</span> 条
              {" · "}待自评{" "}
              <span className="num text-ink">{paperStats?.pending ?? 0}</span> 条
              {" · "}
              完成只看提交，不要求复盘
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {canComplete ? (
                <button
                  type="button"
                  data-shenlun-paper-complete
                  onClick={handleComplete}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-canvas hover:opacity-90"
                >
                  完成整卷
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : nextQuestionId ? (
                <button
                  type="button"
                  data-shenlun-paper-continue
                  onClick={() => openQuestion(nextQuestionId)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-canvas hover:opacity-90"
                >
                  继续第 {nextQuestion ? ordinalLabel(nextQuestion.ordinal) : ""} 题
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : null}
              <button
                type="button"
                data-shenlun-paper-restart
                onClick={() => setRestartConfirm(true)}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                重新开始
              </button>
              <button
                type="button"
                data-shenlun-paper-abandon
                onClick={() => setAbandonConfirm(true)}
                className="inline-flex min-h-9 items-center rounded-lg border border-line bg-surface px-3 text-2xs text-muted hover:border-negative/40 hover:text-negative"
              >
                放弃本次会话
              </button>
            </div>
            {!canComplete ? (
              <p className="text-2xs text-subtle">
                完成 {coverage.total} 题本次会话后可点「完成整卷」。
              </p>
            ) : null}
            {restartConfirm ? (
              <div
                data-shenlun-paper-restart-confirm
                className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2"
              >
                <p className="text-2xs text-warning">
                  已有进行中的会话。重新开始会把计时清零，并从第 1 题开始；已完成记录不受影响。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="inline-flex min-h-8 items-center rounded-md bg-warning px-3 text-2xs font-medium text-canvas"
                  >
                    确认重新开始
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestartConfirm(false)}
                    className="inline-flex min-h-8 items-center rounded-md border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : null}
            {abandonConfirm ? (
              <div
                data-shenlun-paper-abandon-confirm
                className="rounded-lg border border-negative/40 bg-negative/10 px-3 py-2"
              >
                <p className="text-2xs text-negative">
                  放弃只清掉本次计时与「进行中」状态；已提交的作答、复盘与完成记录都会保留。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      abandon(paperId);
                      setAbandonConfirm(false);
                    }}
                    className="inline-flex min-h-8 items-center rounded-md border border-negative/40 bg-negative-soft px-3 text-2xs font-medium text-negative"
                  >
                    确认放弃
                  </button>
                  <button
                    type="button"
                    onClick={() => setAbandonConfirm(false)}
                    className="inline-flex min-h-8 items-center rounded-md border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : completedSession ? (
          <div data-shenlun-paper-completed className="space-y-2">
            <p className="text-2xs text-positive">整卷完成</p>
            <p className="text-sm font-medium text-ink">
              已完成 · {formatCompletedAt(completedSession.completedAt)}
            </p>
            <p className="text-2xs text-muted">
              完成记录只保存在本机；不计分、不自动评分。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="#shenlun-paper-review"
                data-shenlun-paper-review-link
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-accent/40 bg-surface px-3 text-2xs font-medium text-accent hover:bg-accent/10"
              >
                查看题目顺序与进度
                <ArrowRight className="size-3" aria-hidden />
              </a>
              <button
                type="button"
                data-shenlun-paper-restart
                onClick={handleStart}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-2xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                再开一次整卷
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-2xs text-accent">整卷会话</p>
            <p className="text-sm font-medium text-ink">
              从第 1 题开始，按 Q1 → Q{total} 连续练习。
            </p>
            <p className="text-2xs text-muted">
              开始后计时；刷新或离开后可继续。只有本次会话 {coverage.total} 题都提交过当前版本，才能点「完成整卷」。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-shenlun-paper-start
                onClick={handleStart}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-canvas hover:opacity-90"
              >
                <Play className="size-4" aria-hidden />
                开始整卷
              </button>
              {nextQuestionId ? (
                <Link
                  href={`/shenlun/q/${paper.paperId}/${nextQuestionId}`}
                  prefetch={false}
                  className="text-2xs text-muted underline decoration-line underline-offset-4 hover:text-ink"
                >
                  先只做第 {nextQuestion ? ordinalLabel(nextQuestion.ordinal) : ""} 题
                </Link>
              ) : null}
            </div>
          </div>
        )}
        {sessionError ? (
          <p className="mt-2 text-2xs text-negative">{sessionError}</p>
        ) : null}
      </section>

      <Panel
        title={completedSession ? "整卷进度 · 题目顺序" : "题目顺序"}
        description="按卷内题序；部分卷不会补造缺失题"
        bodyClassName="px-4 py-1"
      >
        <div id="shenlun-paper-review" data-shenlun-paper-review>
          <ShenlunQuestionList
            questions={questions}
            states={stats.questionStates}
            linkSuffix={activeSession ? "?from=paper" : ""}
          />
        </div>
      </Panel>
    </ShenlunPage>
  );
}
