"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { RawShenlunReviewBlock } from "@kg/tutorial";
import { tutorialBasePath } from "@kg/tutorial/asset-url";
import {
  buildShenlunQuestionState,
  buildShenlunStats,
  compareShenlunAttempts,
  listShenlunOrphanAttempts,
  shenlunQuestionKey,
  type ShenlunPaperMeta,
  type ShenlunPointStatus,
} from "@/lib/shenlun-learning";
import { useShenlunProgressSnapshot } from "@/components/tutorial/use-shenlun-progress";
import { formatTutorialTime } from "@/lib/tutorial-learning";

/**
 * 申论全卷复盘（M18.2）
 *
 * 只聚合每题**当前版本最新** attempt：
 *  - 待自评 = 尚未评点的内容点与篇章维度，不混入待改进
 *  - 待改进 = 当前稿 partial / missed / 待改进，不累计历次
 *  - 人工判断覆盖只显示 covered / 已评条目；没有已评条目显示「—」
 *  - 不显示正确率、AI 分、预测分
 *  - 内容更新后仍留在本机的旧 attempt 显式列出，不静默删除
 */

const STATUS_LABELS: Record<ShenlunPointStatus, string> = {
  covered: "已覆盖",
  partial: "部分",
  missed: "遗漏",
};

const CAUSE_LABELS: Record<string, string> = {
  "material-reading": "材料没读到位",
  method: "方法 / 思路",
  "missing-point": "漏点",
  structure: "结构",
  expression: "表达",
  time: "时间",
  other: "其他",
};

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 秒";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes === 0) return `${rest} 秒`;
  if (rest === 0) return `${minutes} 分`;
  return `${minutes} 分 ${rest} 秒`;
}

export function ShenlunPaperReview({
  block,
  tutorialKey,
}: {
  block: RawShenlunReviewBlock;
  tutorialKey: string;
}) {
  const basePath = tutorialBasePath(tutorialKey);
  const snapshot = useShenlunProgressSnapshot();

  const meta = useMemo<ShenlunPaperMeta>(
    () => ({
      paperId: block.paperId,
      questions: block.questions.map((question) => ({
        questionId: question.questionId,
        questionHash: question.questionHash,
        rubricVersion: question.rubricVersion,
        pointIds: question.points.map((point) => point.pointId),
        criterionIds: question.essayCriteria.map(
          (criterion) => criterion.criterionId,
        ),
        referenceCount: question.referenceCount,
      })),
      referenceGroups: block.referenceGroups,
    }),
    [block.paperId, block.questions, block.referenceGroups],
  );

  const stats = useMemo(
    () => buildShenlunStats(meta, snapshot.progress),
    [meta, snapshot.progress],
  );
  const orphans = useMemo(
    () => listShenlunOrphanAttempts(snapshot.progress, meta),
    [meta, snapshot.progress],
  );

  const rows = block.questions.map((question) => {
    const key = shenlunQuestionKey(block.paperId, question.questionId);
    const attempts = snapshot.progress.attempts[key] ?? [];
    const state = buildShenlunQuestionState(
      meta,
      meta.questions.find((item) => item.questionId === question.questionId)!,
      snapshot.progress,
    );
    const latest = state.latest;
    const currentLatest = state.isCurrentVersion ? latest : null;
    const pointIds = question.points.map((point) => point.pointId);
    const criterionIds = question.essayCriteria.map(
      (criterion) => criterion.criterionId,
    );
    const previous = attempts.at(-2);
    const last = attempts.at(-1);
    const comparison =
      previous && last && state.isCurrentVersion
        ? compareShenlunAttempts(previous, last, pointIds)
        : null;
    const labels = new Map<string, string>([
      ...question.points.map(
        (point) => [point.pointId, point.label] as const,
      ),
      ...question.essayCriteria.map(
        (criterion) => [criterion.criterionId, criterion.label] as const,
      ),
    ]);
    return {
      question,
      key,
      attempts,
      latest,
      currentLatest,
      state,
      comparison,
      labels,
      unreviewedPointIds: state.unreviewedPointIds,
      pendingPointIds: state.weakPointIds,
      selfCoverage:
        state.reviewedPointCount > 0
          ? state.coveredPointCount / state.reviewedPointCount
          : null,
    };
  });

  const causeCounts = new Map<string, number>();
  for (const row of rows) {
    for (const point of row.question.points) {
      const cause = row.currentLatest?.reviews[point.pointId]?.cause;
      if (cause) causeCounts.set(cause, (causeCounts.get(cause) ?? 0) + 1);
    }
    for (const criterion of row.question.essayCriteria) {
      const cause =
        row.currentLatest?.essayReviews?.[criterion.criterionId]?.cause;
      if (cause) causeCounts.set(cause, (causeCounts.get(cause) ?? 0) + 1);
    }
  }
  const topCauses = [...causeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4);

  return (
    <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
      <header className="border-b border-line pb-3">
        <p className="text-[11px] tracking-wide text-subtle">
          全卷复盘 · {block.paperId}
        </p>
        <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
          {block.paperTitle}
        </h2>
        <p className="mt-1 text-[11px] leading-5 text-subtle">
          只聚合每题最新一次作答；人工逐点复盘，不计算正确率、AI 分或预测分。
        </p>
      </header>

      {!snapshot.ready ? (
        <p className="mt-4 text-[11px] text-muted">正在读取本机学习记录…</p>
      ) : (
        <>
          {snapshot.error ? (
            <p
              role="alert"
              className="mt-4 rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-2 text-[11px] leading-5 text-negative"
            >
              {snapshot.error}
            </p>
          ) : null}

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">已作答</dt>
              <dd
                className="mt-1 text-sm font-semibold tabular-nums text-ink"
                data-shenlun-stat="answered"
              >
                {stats.answeredQuestions}/{stats.totalQuestions}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">至少提交一次</p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">完成复盘</dt>
              <dd
                className="mt-1 text-sm font-semibold tabular-nums text-ink"
                data-shenlun-stat="reviewed"
              >
                {stats.reviewedQuestions}/{stats.totalQuestions}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">最新一次全部评点</p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">待自评项</dt>
              <dd
                className="mt-1 text-sm font-semibold tabular-nums text-ink"
                data-shenlun-stat="unreviewed"
              >
                {stats.unreviewedPointCount}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">
                当前版本最新稿尚未评点
              </p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">待改进项</dt>
              <dd
                className="mt-1 text-sm font-semibold tabular-nums text-ink"
                data-shenlun-stat="pending"
              >
                {stats.pendingReviewPoints}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">
                最新稿 partial / missed / 待改进
              </p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">人工判断覆盖</dt>
              <dd
                className="mt-1 text-sm font-semibold tabular-nums text-ink"
                data-shenlun-stat="coverage"
              >
                {stats.selfCoverage === null
                  ? "—"
                  : `${stats.coveredPointCount}/${stats.reviewedPointCount}`}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">
                覆盖 / 已评 · 不是正确率或得分
              </p>
            </div>
          </dl>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
              <caption className="sr-only">
                申论全卷每题最新作答、逐项复盘与相邻稿版本状态
              </caption>
              <thead>
                <tr className="border-b border-line text-[11px] text-subtle">
                  <th scope="col" className="px-2 py-2 font-medium">
                    题
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    最新作答
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    字数 / 格数
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    用时
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    已评 / 总
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    待自评
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    待改进
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    覆盖 / 已评
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    最近两稿
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const practiceHref = `${basePath}/c2-p${row.question.ordinal}`;
                  const firstPending = row.pendingPointIds[0];
                  return (
                    <tr
                      key={row.question.questionId}
                      data-shenlun-question={row.question.questionId}
                      data-shenlun-question-stage={row.state.stage}
                      className="border-b border-line/60 last:border-0 align-top"
                    >
                      <td className="px-2 py-2">
                        <p className="tabular-nums text-muted">
                          {row.question.ordinal}
                        </p>
                        <p className="mt-0.5 text-ink">{row.question.title}</p>
                        <p className="mt-0.5 text-[10px] text-subtle">
                          rubric {row.question.rubricVersion} · 内容点{" "}
                          {row.question.points.length} · 篇章维度{" "}
                          {row.question.essayCriteria.length} · 答案{" "}
                          {row.question.referenceCount}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-muted">
                        {row.latest ? (
                          <>
                            <span className="tabular-nums">
                              {formatTutorialTime(row.latest.submittedAt)}
                            </span>
                            <p className="mt-0.5 text-[10px] text-subtle">
                              共 {row.attempts.length} 稿 ·{" "}
                              {row.currentLatest ? "当前版本" : "历史版本"}
                            </p>
                          </>
                        ) : (
                          <span className="text-subtle">未作答</span>
                        )}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-muted">
                        {row.latest
                          ? `${row.latest.logicalCharacterCount} 字 / ${row.latest.usedCellCount} 格`
                          : "—"}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-muted">
                        {row.latest
                          ? formatDuration(row.latest.durationSeconds)
                          : "—"}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-muted">
                        {row.currentLatest
                          ? `${row.state.reviewedPointCount}/${
                              row.question.points.length +
                              row.question.essayCriteria.length
                            }`
                          : "—"}
                      </td>
                      <td className="px-2 py-2">
                        {row.currentLatest ? (
                          row.unreviewedPointIds.length > 0 ? (
                            <Link
                              href={`${practiceHref}${
                                row.unreviewedPointIds[0]
                                  ? `#shenlun-point-${row.unreviewedPointIds[0]}`
                                  : ""
                              }`}
                              prefetch={false}
                              className="text-accent hover:underline"
                            >
                              {row.unreviewedPointIds.length} 项
                            </Link>
                          ) : (
                            <span className="text-muted">0</span>
                          )
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {row.currentLatest ? (
                          row.pendingPointIds.length > 0 ? (
                            <Link
                              href={`${practiceHref}${
                                firstPending
                                  ? `#shenlun-point-${firstPending}`
                                  : ""
                              }`}
                              prefetch={false}
                              className="text-negative hover:underline"
                            >
                              {row.pendingPointIds.length} 项
                            </Link>
                          ) : (
                            <span className="text-muted">0</span>
                          )
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {row.currentLatest ? (
                          row.state.reviewedPointCount > 0 ? (
                            <span className="tabular-nums text-muted">
                              {row.state.coveredPointCount}/
                              {row.state.reviewedPointCount}
                            </span>
                          ) : (
                            <span className="text-subtle">—</span>
                          )
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-[11px]">
                        {row.comparison ? (
                          row.comparison.comparable ? (
                            <span className="text-accent">
                              可比较 ·{" "}
                              {row.comparison.points.filter(
                                (point) => point.changed,
                              ).length}{" "}
                              点变化
                            </span>
                          ) : (
                            <span className="text-subtle">
                              版本不同，仅保留历史快照
                            </span>
                          )
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <Link
                          href={practiceHref}
                          prefetch={false}
                          className="text-accent hover:underline"
                        >
                          {row.currentLatest
                            ? "去复盘"
                            : row.latest
                              ? "按当前版本重做"
                              : "去作答"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {rows.some((row) => row.unreviewedPointIds.length > 0) ? (
            <div className="mt-3 rounded-[6px] border border-accent/30 bg-accent/5 p-3">
              <h3 className="text-[11px] font-medium text-ink">
                先完成自评（每题当前版本）
              </h3>
              <ul className="mt-2 space-y-1.5">
                {rows.flatMap((row) =>
                  row.unreviewedPointIds.map((pointId) => (
                    <li key={`${row.question.questionId}-unreviewed-${pointId}`}>
                      <Link
                        href={`${basePath}/c2-p${row.question.ordinal}#shenlun-point-${pointId}`}
                        prefetch={false}
                        className="text-[11px] text-muted hover:text-accent"
                      >
                        第 {row.question.ordinal} 题 ·{" "}
                        {row.labels.get(pointId) ?? pointId} · 未评
                      </Link>
                    </li>
                  )),
                )}
              </ul>
            </div>
          ) : null}

          {rows.some((row) => row.pendingPointIds.length > 0) ? (
            <div className="mt-3 rounded-[6px] border border-line bg-surface-2 p-3">
              <h3 className="text-[11px] font-medium text-ink">
                待改进条目（每题当前版本最新稿）
              </h3>
              <ul className="mt-2 space-y-1.5">
                {rows.flatMap((row) =>
                  row.pendingPointIds.map((pointId) => {
                    const status = row.currentLatest?.reviews[pointId]?.status;
                    const rating =
                      row.currentLatest?.essayReviews?.[pointId]?.rating;
                    return (
                      <li key={`${row.question.questionId}-${pointId}`}>
                        <Link
                          href={`${basePath}/c2-p${row.question.ordinal}#shenlun-point-${pointId}`}
                          prefetch={false}
                          className="text-[11px] text-muted hover:text-accent"
                        >
                          第 {row.question.ordinal} 题 ·{" "}
                          {row.labels.get(pointId) ?? pointId} ·{" "}
                          {status
                            ? STATUS_LABELS[status]
                            : rating === "needs-work"
                              ? "待改进"
                              : "尚未评点"}
                        </Link>
                      </li>
                    );
                  }),
                )}
              </ul>
            </div>
          ) : null}

          {topCauses.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-[6px] border border-line bg-surface-2 px-3 py-2 text-[10px] text-muted">
              <span className="font-medium text-ink">当前版本高频错因</span>
              {topCauses.map(([cause, count]) => (
                <span key={cause} className="tabular-nums">
                  {CAUSE_LABELS[cause] ?? cause} × {count}
                </span>
              ))}
              <span className="text-subtle">
                · 只统计人工选择，不代表错误率
              </span>
            </div>
          ) : null}

          {orphans.length > 0 ? (
            <div
              data-shenlun-orphans
              className="mt-3 rounded-[6px] border border-accent/30 bg-accent/5 p-3"
            >
              <h3 className="text-[11px] font-medium text-ink">
                本机还有 {orphans.length} 组旧作答不属于当前卷
              </h3>
              <p className="mt-1 text-[10px] leading-4 text-muted">
                内容更新或换题后，这些记录仍按原 questionKey 保留在本机；
                不删除、不并入上方统计，也不参与相邻稿比较。
              </p>
              <ul className="mt-2 space-y-1">
                {orphans.map((orphan) => (
                  <li
                    key={orphan.questionKey}
                    className="text-[10px] tabular-nums text-muted"
                  >
                    <code className="break-all">{orphan.questionKey}</code> ·{" "}
                    {orphan.attemptCount} 稿 · 最近{" "}
                    {formatTutorialTime(orphan.latestSubmittedAt)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}

      <footer className="mt-4 border-t border-line pt-3 text-[11px] leading-5 text-subtle">
        本题卷共 {block.materialCount} 份材料 / {block.questionCount} 道题 /{" "}
        {block.referenceCount} 份参考答案（同源组 {block.referenceGroups.length}）/{" "}
        {block.rubricPointCount} 个内容点 /{" "}
        {block.questions.reduce(
          (sum, question) => sum + question.essayCriteria.length,
          0,
        )}{" "}
        个篇章维度。参考答案非官方标准答案；同源组内不构成独立机构共识。
      </footer>
    </section>
  );
}
