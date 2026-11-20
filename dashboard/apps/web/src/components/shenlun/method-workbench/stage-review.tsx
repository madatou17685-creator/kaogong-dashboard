"use client";

import Link from "next/link";
import { scrollIntoViewSafe } from "@/lib/motion";
import { SHENLUN_ERROR_CATEGORIES } from "@kg/tutorial/shenlun-fangfa/checklists";
import { useShenlunHubErrors } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { summarizeShenlunWorkbenchErrorSync } from "@/lib/shenlun-error-sync";
import { SHENLUN_HUB_ERROR_SEVERITY_LABELS } from "@/lib/shenlun-hub-storage";
import {
  predictShenlunWorkbenchPoint,
  resolveShenlunWorkbenchAnswerForm,
  shenlunWorkbenchCauseLabel,
  suggestShenlunWorkbenchNextActions,
  type ShenlunWorkbenchPredictedStatus,
} from "@/lib/shenlun-workbench-coaching";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import {
  shenlunLabelMaterialSupport,
  shenlunWorkbenchCoverageCounts,
  type ShenlunWorkbenchReviewStatus,
  type ShenlunWorkbenchState,
} from "@/lib/shenlun-method-workbench-learning";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";
import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchSectionTitle,
} from "@/components/shenlun/method-workbench/workbench-ui";

function predictionTone(status: ShenlunWorkbenchPredictedStatus) {
  if (status === "likely-covered") return "positive" as const;
  if (status === "likely-partial") return "warning" as const;
  if (status === "likely-missed") return "negative" as const;
  return "line" as const;
}

const STATUS_OPTIONS: Array<{
  value: Exclude<ShenlunWorkbenchReviewStatus, "unverified">;
  label: string;
  tone: "positive" | "warning" | "negative";
}> = [
  { value: "covered", label: "覆盖", tone: "positive" },
  { value: "partial", label: "部分", tone: "warning" },
  { value: "missed", label: "遗漏", tone: "negative" },
];

function statusTone(status: ShenlunWorkbenchReviewStatus) {
  if (status === "covered") return "positive" as const;
  if (status === "partial") return "warning" as const;
  if (status === "missed") return "negative" as const;
  return "line" as const;
}

function statusLabel(status: ShenlunWorkbenchReviewStatus) {
  if (status === "covered") return "覆盖";
  if (status === "partial") return "部分";
  if (status === "missed") return "遗漏";
  return "未判定";
}

export function StageReview({
  projection,
  state,
  progress,
}: {
  projection: ShenlunWorkbenchProjection;
  state: ShenlunWorkbenchState;
  progress: ShenlunWorkbenchProgress;
}) {
  const points = projection.question.points;
  const review = state.review;
  const counts = shenlunWorkbenchCoverageCounts(state, points.length);
  const hubErrors = useShenlunHubErrors(projection.question.paperId);
  const errorSync = summarizeShenlunWorkbenchErrorSync({
    state,
    pointIds: points.map((point) => point.pointId),
    paperId: projection.question.paperId,
    questionId: projection.question.questionId,
    errors: hubErrors.value,
  });
  const formResolution = resolveShenlunWorkbenchAnswerForm({
    userForm: state.audit.fields.form,
    expected: projection.model.audit.expected.answerForm,
  });
  const isSingle =
    projection.model.shapes.length === 1 &&
    projection.model.shapes[0]?.version === "single";
  const referenceColumns = isSingle
    ? [
        {
          key: "single",
          label: "参考答案（单版本）",
          reference: projection.question.references[0] ?? null,
        },
      ]
    : [
        {
          key: "xiaoma",
          label: "小马哥版",
          reference:
            projection.question.references.find(
              (reference) => reference.label === "小马哥版",
            ) ?? null,
        },
        {
          key: "bailu",
          label: "白鹭版",
          reference:
            projection.question.references.find(
              (reference) => reference.label === "白鹭版",
            ) ?? null,
        },
      ];
  const allJudged = points.every(
    (point) => (review.statuses[point.pointId] ?? "unverified") !== "unverified",
  );
  const missingCauses = points.filter((point) => {
    const status = review.statuses[point.pointId] ?? "unverified";
    return (
      (status === "partial" || status === "missed") &&
      !review.causes[point.pointId]
    );
  });
  const nextActions = suggestShenlunWorkbenchNextActions(
    points
      .map((point) => review.causes[point.pointId])
      .filter((code): code is string => Boolean(code)),
  );

  const anchorFor = (pointId: string, referenceId: string | undefined) => {
    if (!referenceId) return null;
    return (
      projection.model.referenceAnchors.find(
        (anchor) =>
          anchor.pointId === pointId && anchor.referenceId === referenceId,
      ) ?? null
    );
  };

  const bucketForPoint = (pointId: string, pointLabel: string) => {
    const pointCandidateIds = new Set(
      projection.model.candidates
        .filter((candidate) => candidate.pointId === pointId)
        .map((candidate) => candidate.candidateId),
    );
    let best: ShenlunWorkbenchState["group"]["buckets"][number] | null = null;
    let bestScore = 0;
    for (const bucket of state.group.buckets) {
      const score = bucket.candidateIds.filter((candidateId) =>
        pointCandidateIds.has(candidateId),
      ).length;
      if (score > bestScore) {
        bestScore = score;
        best = bucket;
      }
    }
    if (best) return best;
    // 只有自选要点的组没有模型候选 id，按组名与本点概括词的覆盖度兜底。
    let labelBest: ShenlunWorkbenchState["group"]["buckets"][number] | null =
      null;
    let labelScore = 0;
    for (const bucket of state.group.buckets) {
      if (bucket.label.trim().length === 0) continue;
      const support = shenlunLabelMaterialSupport(bucket.label, [pointLabel]);
      if (!support.supported) continue;
      const score =
        support.total === 0 ? 0 : support.matched / support.total;
      if (score > labelScore) {
        labelScore = score;
        labelBest = bucket;
      }
    }
    return labelBest;
  };

  const setStatus = (
    pointId: string,
    status: Exclude<ShenlunWorkbenchReviewStatus, "unverified">,
  ): void => {
    progress.update((current) => ({
      ...current,
      review: {
        ...current.review,
        statuses: {
          ...current.review.statuses,
          [pointId]:
            current.review.statuses[pointId] === status ? "unverified" : status,
        },
      },
    }));
  };

  const setCause = (pointId: string, cause: string): void => {
    progress.update((current) => ({
      ...current,
      review: {
        ...current.review,
        causes: { ...current.review.causes, [pointId]: cause },
      },
    }));
  };

  const submit = (): void => {
    progress.update((current) => ({
      ...current,
      review: { ...current.review, submitted: true },
    }));
  };

  const syncErrors = (): void => {
    for (const code of errorSync.missingCodes) {
      hubErrors.record(projection.question.questionId, code);
    }
  };

  const markRecurrence = (code: string): void => {
    if ((review.recurrenceMarks?.[code] ?? 0) > 0) return;
    hubErrors.confirm(projection.question.questionId, code);
    progress.update((current) => ({
      ...current,
      review: {
        ...current.review,
        recurrenceMarks: {
          ...(current.review.recurrenceMarks ?? {}),
          [code]: Date.now(),
        },
      },
    }));
  };

  const locate = (paragraphId: string): void => {
    scrollIntoViewSafe(
      document.getElementById(`shenlun-paragraph-${paragraphId}`),
      { block: "center" },
    );
  };

  return (
    <WorkbenchCard data-workbench-card="review">
      <WorkbenchSectionTitle
        eyebrow="第 5 步 · 复盘"
        title={
          isSingle
            ? "逐点核对：我写了什么，参考怎么写"
            : "逐点核对：我写了什么，两版参考怎么写"
        }
        description={
          isSingle
            ? "本题只有一版参考答案：只做单版本对照，不伪造第二版；只判断覆盖/部分/遗漏，不给分数。"
            : "只判断覆盖/部分/遗漏，不给分数、不算正确率。参考句是方法对照稿，不是官方评分标准。"
        }
        aside={
          <WorkbenchBadge tone={review.submitted ? "positive" : "line"}>
            {review.submitted ? "已提交复盘" : "待复盘"}
          </WorkbenchBadge>
        }
      />

      <WorkbenchInner className="mt-3">
        <p className="text-xs font-medium text-ink">覆盖点数</p>
        <p className="mt-1 text-xs leading-5 text-muted">
          完整覆盖 <span className="num text-positive">{counts.covered}</span> 点 ·
          部分覆盖 <span className="num text-warning">{counts.partial}</span> 点 ·
          遗漏 <span className="num text-negative">{counts.missed}</span> 点 ·
          未判定 <span className="num text-subtle">{counts.pending}</span> 点 ·
          共 <span className="num text-ink">{points.length}</span> 点
        </p>
        <p className="mt-1 text-2xs text-subtle">
          覆盖点数只记录你逐点核对的结果，不是得分，也不折算正确率。
        </p>
      </WorkbenchInner>

      <p className="mt-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-2xs leading-4 text-subtle">
        判据：覆盖 = 关键词与逻辑都到位；部分 = 关键词到但要素/逻辑缺一项；遗漏 = 关键词没出现。拿不准就看材料证据和参考锚点。
      </p>

      {isSingle ? (
        <p className="mt-2 rounded-md border border-line bg-surface px-2.5 py-2 text-2xs leading-4 text-subtle">
          题库本题只有一版参考答案：只做单版本对照，不伪造小马哥 / 白鹭第二版。
        </p>
      ) : null}

      <div className="mt-3 space-y-2">
        {points.map((point, index) => {
          const status = review.statuses[point.pointId] ?? "unverified";
          const cause = review.causes[point.pointId] ?? "";
          const bucket = bucketForPoint(point.pointId, point.label);
          const pointHasCandidates = projection.model.candidates.some(
            (candidate) => candidate.pointId === point.pointId,
          );
          const userSentence = pointHasCandidates
            ? bucket
              ? state.write.sentences[bucket.bucketId] ?? ""
              : ""
            : state.write.assembled.trim().split("\n")[0] ?? "";
          const anchorByColumn = referenceColumns.map((column) => ({
            column,
            anchor: column.reference
              ? anchorFor(point.pointId, column.reference.referenceId)
              : null,
          }));
          const pointCandidateIds = projection.model.candidates
            .filter((candidate) => candidate.pointId === point.pointId)
            .map((candidate) => candidate.candidateId);
          const prediction = predictShenlunWorkbenchPoint({
            pointLabel: point.label,
            pointHasCandidates,
            pointCandidateIds,
            picks: state.find.picks,
            bucket,
            sentence: userSentence,
            anchors: anchorByColumn.flatMap(({ anchor }) =>
              anchor?.quote ? [anchor.quote] : [],
            ),
            maxSentenceChars: projection.model.checks.maxSentenceChars,
            summarySentence: projection.model.checks.summarySentence,
            waterWords: projection.model.checks.waterWords,
            formConflict: formResolution.conflict,
          });
          return (
            <div
              key={point.pointId}
              className="rounded-lg border border-line bg-surface-2 px-3 py-2.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                <p className="text-xs font-medium text-ink">
                  {index + 1}. {point.label}
                </p>
                <WorkbenchBadge tone={statusTone(status)}>
                  {statusLabel(status)}
                </WorkbenchBadge>
              </div>
              {point.note ? (
                <p className="mt-0.5 text-2xs leading-4 text-subtle">
                  {point.note}
                </p>
              ) : null}

              <div className="mt-1.5 rounded-md border border-line bg-surface px-2 py-1.5">
                <p className="text-2xs text-subtle">材料证据</p>
                {point.evidence.length > 0 ? (
                  <ul className="mt-0.5 space-y-1">
                    {point.evidence.map((evidence) => (
                      <li
                        key={`${evidence.paragraphId}-${evidence.quote}`}
                        className="text-2xs leading-4 text-muted"
                      >
                        <button
                          type="button"
                          onClick={() => locate(evidence.paragraphId)}
                          className="text-left underline decoration-line underline-offset-2 hover:text-accent"
                        >
                          {evidence.materialLabel} 第{evidence.paragraphIndex}段：
                          {evidence.quote}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-2xs text-subtle">本题暂无证据。</p>
                )}
              </div>

              <div
                className={`mt-2 grid gap-2 ${
                  isSingle ? "sm:grid-cols-2" : "sm:grid-cols-3"
                }`}
              >
                <div className="rounded-md border border-line bg-surface px-2 py-1.5">
                  <p className="text-2xs text-subtle">我的答案</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-2xs leading-5 text-ink">
                    {userSentence.trim() ||
                      (pointHasCandidates
                        ? "这一组还没写句子。"
                        : "格式点以组装答案为准。")}
                  </p>
                  {!pointHasCandidates ? (
                    <p className="mt-1 text-2xs leading-4 text-subtle">
                      格式点用成句阶段的「公文格式自检」判断。
                    </p>
                  ) : null}
                </div>
                {anchorByColumn.map(({ column, anchor }) => (
                  <div
                    key={column.key}
                    className="rounded-md border border-line bg-surface px-2 py-1.5"
                  >
                    <p className="text-2xs text-subtle">{column.label}</p>
                    <p className="mt-0.5 text-2xs leading-5 text-muted">
                      {anchor?.quote ??
                        (column.reference
                          ? "本点未单列参考句。"
                          : "本题暂无此版本。")}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-2 rounded-md border border-line bg-surface px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <WorkbenchBadge tone={predictionTone(prediction.status)}>
                    预判：{prediction.statusLabel}
                  </WorkbenchBadge>
                  {status !== "covered"
                    ? prediction.suggestedCauses.map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setCause(point.pointId, code)}
                          data-workbench-suggested-cause={code}
                          className="inline-flex min-h-7 items-center rounded-md border border-line px-1.5 text-2xs text-muted hover:border-accent/40 hover:text-ink"
                        >
                          建议 {code} {shenlunWorkbenchCauseLabel(code)}
                        </button>
                      ))
                    : null}
                </div>
                <p className="mt-1 text-2xs leading-4 text-subtle">
                  {prediction.reasons.join("；")}
                </p>
                <p className="mt-0.5 text-2xs leading-4 text-subtle">
                  预判是启发式提示，不替代你的判断。
                </p>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-2xs text-subtle">我的判断：</span>
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setStatus(point.pointId, option.value)}
                    aria-pressed={status === option.value}
                    className="inline-flex min-h-8 items-center rounded-md border border-line px-2 text-2xs text-muted hover:text-ink aria-pressed:border-accent/40 aria-pressed:bg-accent/5 aria-pressed:text-accent"
                  >
                    {option.label}
                  </button>
                ))}
                {status === "partial" || status === "missed" ? (
                  <select
                    aria-label="错因"
                    value={cause}
                    onChange={(event) =>
                      setCause(point.pointId, event.target.value)
                    }
                    className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                  >
                    <option value="">选一个错因</option>
                    {SHENLUN_ERROR_CATEGORIES.map((category) => (
                      <optgroup
                        key={category.code}
                        label={`${category.code} ${category.title}`}
                      >
                        {category.items.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.code} {item.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <WorkbenchButton
          variant="primary"
          onClick={submit}
          disabled={!allJudged}
          data-workbench-action="submit-review"
        >
          {review.submitted ? "更新复盘" : "提交复盘"}
        </WorkbenchButton>
        {!allJudged ? (
          <span className="text-2xs text-subtle">
            还有 {counts.pending} 点未判定；逐点标完再提交。
          </span>
        ) : missingCauses.length > 0 ? (
          <span className="text-2xs text-warning">
            有 {missingCauses.length} 个部分/遗漏点还没选错因；不选也可以提交，但建议补上。
          </span>
        ) : null}
      </div>

      <div data-workbench-error-sync className="mt-3">
        <WorkbenchInner>
          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
            <p className="text-xs font-medium text-ink">复盘错因 → 错题本</p>
            <WorkbenchBadge
              tone={
                errorSync.uniqueCodes.length === 0
                  ? "line"
                  : errorSync.missingCodes.length > 0
                    ? "warning"
                    : "positive"
              }
            >
              {errorSync.uniqueCodes.length === 0
                ? "暂无错因"
                : errorSync.missingCodes.length > 0
                  ? `待同步 ${errorSync.missingCodes.length}`
                  : "已全部收录"}
            </WorkbenchBadge>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">
            薄弱点{" "}
            <span className="num text-ink">{errorSync.weakPoints}</span> · 错因{" "}
            <span className="num text-ink">{errorSync.uniqueCodes.length}</span> ·
            已收录{" "}
            <span className="num text-positive">
              {errorSync.recordedCodes.length}
            </span>{" "}
            · 待同步{" "}
            <span className="num text-warning">
              {errorSync.missingCodes.length}
            </span>
          </p>
          {errorSync.uniqueCodes.length > 0 ? (
            <p className="mt-1 text-2xs leading-4 text-subtle">
              错因：
              {errorSync.uniqueCodes
                .map(
                  (code) =>
                    `${code}×${errorSync.perCodePointCount[code] ?? 1}`,
                )
                .join("、")}
            </p>
          ) : (
            <p className="mt-1 text-2xs leading-4 text-subtle">
              把部分/遗漏点标上 A–H 错因后，这里才会出现同步项。
            </p>
          )}
          {errorSync.existing.length > 0 ? (
            <div className="mt-2 space-y-1" data-workbench-error-existing>
              {errorSync.existing.map((entry) => {
                const marked =
                  (review.recurrenceMarks?.[entry.code] ?? 0) > 0;
                return (
                  <div
                    key={entry.code}
                    className="flex flex-wrap items-center gap-1.5 text-2xs"
                  >
                    <span className="text-muted">
                      {entry.code} {shenlunWorkbenchCauseLabel(entry.code)}
                    </span>
                    <WorkbenchBadge
                      tone={
                        entry.severity === "stubborn"
                          ? "negative"
                          : entry.severity === "recurring"
                            ? "warning"
                            : "line"
                      }
                    >
                      {SHENLUN_HUB_ERROR_SEVERITY_LABELS[entry.severity]} ·
                      已出现 {entry.occurrences} 次
                    </WorkbenchBadge>
                    <WorkbenchButton
                      variant="ghost"
                      onClick={() => markRecurrence(entry.code)}
                      disabled={marked || !review.submitted}
                      className="min-h-7 px-2 text-2xs"
                      data-workbench-action={`recurrence-${entry.code}`}
                    >
                      {marked ? "已标记复发" : "再次出现 +1"}
                    </WorkbenchButton>
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <WorkbenchButton
              variant="secondary"
              onClick={syncErrors}
              disabled={
                !review.submitted ||
                !hubErrors.ready ||
                errorSync.missingCodes.length === 0
              }
              data-workbench-action="sync-errors"
            >
              同步未收录错因到错题本（{errorSync.missingCodes.length} 条）
            </WorkbenchButton>
            <span className="text-2xs text-subtle">
              只新增未收录项；复发要你点「再次出现 +1」才会累加，不自动加，不覆盖已有归因/备注。
            </span>
          </div>
          {!review.submitted ? (
            <p className="mt-1 text-2xs text-subtle">先提交复盘，再同步。</p>
          ) : !hubErrors.ready ? (
            <p className="mt-1 text-2xs text-subtle">错题本读取中…</p>
          ) : null}
        </WorkbenchInner>
      </div>

      <div className="mt-3 space-y-2">
        <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
            {isSingle ? "参考结构（单版本）" : "小马哥 vs 白鹭：结构差异对照"}
          </summary>
          <div
            className={`mt-2 grid gap-2 ${
              isSingle ? "grid-cols-1" : "sm:grid-cols-2"
            }`}
          >
            {projection.model.shapes.map((shape) => (
              <div
                key={shape.version}
                className="rounded-md border border-line bg-surface px-2.5 py-2"
              >
                <p className="text-xs font-medium text-ink">{shape.label}</p>
                <p className="mt-1 text-2xs leading-4 text-muted">
                  结构：{shape.structure}
                </p>
                <p className="mt-1 text-2xs leading-4 text-muted">
                  句式：{shape.sentencePattern}
                </p>
                <p className="mt-1 text-2xs leading-4 text-subtle num">
                  参考字数：{shape.wordCount}
                </p>
                <p className="mt-1 text-2xs leading-4 text-warning">
                  风险：{shape.risk}
                </p>
                <p className="mt-1 text-2xs leading-4 text-positive">
                  适合：{shape.bestFor}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-2xs leading-4 text-subtle">
            {isSingle
              ? "本题只有一版参考答案，只展示参考结构；不伪造第二版本，也不强行制造差异。"
              : "这是按方法整理的结构对照，不是两位老师原答案，也不是独立机构共识；两版一致处不强行制造差异。"}
          </p>
        </details>

        <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
            看完整参考答案（{projection.question.references.length} 份）
          </summary>
          <div className="mt-2 space-y-2">
            {projection.question.references.map((reference) => (
              <div
                key={reference.referenceId}
                className="rounded-md border border-line bg-surface px-2.5 py-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <p className="text-xs font-medium text-ink">
                    {reference.label}
                  </p>
                  <span className="text-2xs text-subtle num">
                    {reference.wordCount} 字
                  </span>
                </div>
                <p className="mt-1 text-2xs leading-5 text-muted">
                  {reference.organization} · {reference.sourceName}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-6 text-ink">
                  {reference.answerText}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-2xs leading-4 text-subtle">
            参考答案与采分点据粉笔题库整理；仅个人本地学习，不是官方评分标准。
          </p>
        </details>
      </div>

      {review.submitted ? (
        <div
          className="mt-3 rounded-lg border border-positive/40 bg-positive/5 px-3 py-2.5"
          data-workbench-review-complete
        >
          <p className="text-sm font-semibold text-ink">本次方法工作台完成</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            覆盖 {counts.covered} / {points.length} 点 · 部分 {counts.partial} 点 ·
            遗漏 {counts.missed} 点。覆盖点数不是得分；下一步是去作答页独立写一遍。
          </p>
          {nextActions.length > 0 ? (
            <div
              className="mt-2 rounded-md border border-line bg-surface px-2.5 py-2"
              data-workbench-next-actions
            >
              <p className="text-2xs text-subtle">按你的错因，下一步建议</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5 text-muted">
                {nextActions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Link
              href={`/shenlun/q/${projection.question.paperId}/${projection.question.questionId}`}
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-md border border-accent/50 bg-accent px-3 text-xs text-mark-ink hover:bg-accent/90"
            >
              去作答页独立写
            </Link>
            <WorkbenchButton
              variant="ghost"
              onClick={() => progress.setStage("audit")}
              data-workbench-action="restart-stages"
            >
              从审题再走一遍
            </WorkbenchButton>
          </div>
          {projection.nextQuestionLinks.length > 0 ? (
            <div className="mt-2">
              <p className="text-2xs text-subtle">同类题迁移：</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {projection.nextQuestionLinks.map((link) => (
                  <Link
                    key={link.questionKey}
                    href={link.href}
                    prefetch={false}
                    data-workbench-next-question={link.questionKey}
                    className="inline-flex min-h-8 items-center rounded-md border border-line px-2 text-2xs text-muted hover:border-accent/40 hover:text-ink"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </WorkbenchCard>
  );
}
