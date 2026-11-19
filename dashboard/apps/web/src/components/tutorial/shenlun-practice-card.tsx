"use client";

import Link from "next/link";
import { scrollIntoViewSafe } from "@/lib/motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type {
  RawShenlunEssayCriterion,
  RawShenlunPracticeBlock,
  RawShenlunReference,
  RawShenlunRubricPoint,
  ShenlunBankAnswerOrigin,
} from "@kg/tutorial";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";
import type { BlockLayoutResult } from "@kg/tutorial/shenlun-layout";
import { tutorialBasePath } from "@kg/tutorial/asset-url";
import {
  compareShenlunAttempts,
  isShenlunReviewComplete,
  latestShenlunAttempt,
  shenlunQuestionKey,
  SHENLUN_ATTEMPT_LIMIT,
  SHENLUN_ERROR_CAUSES,
  SHENLUN_ESSAY_RATINGS,
  type ShenlunAttempt,
  type ShenlunAttemptMode,
  type ShenlunErrorCause,
  type ShenlunEssayRating,
  type ShenlunEssayReview,
  type ShenlunPointChangeKind,
  type ShenlunPointReview,
  type ShenlunPointStatus,
} from "@/lib/shenlun-learning";
import {
  resolveShenlunPointEvidence,
  splitShenlunAnswerSentences,
} from "@/lib/shenlun-evidence";
import {
  clearShenlunDraftHandoff,
  readShenlunDraftHandoff,
} from "@/lib/shenlun-draft-handoff";
import { formatTutorialTime } from "@/lib/tutorial-learning";
import {
  resolveShenlunAnswerLayout,
  type ShenlunMaterialLocateResult,
} from "@/lib/shenlun-answer-layout";
import {
  canRevealShenlunSelfTestAnalysis,
  projectShenlunReview,
  type ShenlunStageChange,
  type ShenlunWritingStage,
} from "@/lib/shenlun-review-layout";
import {
  resolveShenlunReferenceDisplayName,
  resolveShenlunReferenceLabel,
  resolveShenlunReferenceSourceLabel,
} from "@/lib/shenlun-reference-label";
import {
  useShenlunProgress,
  type ShenlunSaveState,
} from "@/components/tutorial/use-shenlun-progress";
import { EssayOutlinePanel } from "@/components/shenlun/essay-outline-panel";

/**
 * 申论作答页（M18.2）
 *
 * - 原生 textarea：中文 IME 不拦截、不改写输入
 * - 实时方格预览：只做篇幅参考，不做格内编辑或 caret 映射
 * - 500ms 自动保存草稿；页面隐藏 / 卸载前 flush；写失败保留文本并可复制
 * - 首次非空提交后生成不可变 attempt，才展开参考答案与评分点
 * - 独立书写 / 对照自评分开；改写与闭卷重做另起一稿并收起反馈
 * - 内容点人工三态 + 大作文篇章维度人工三档；不计算分数或正确率
 * - 只有 questionHash 与 rubricVersion 都相同时才逐内容点比较
 */

const STATUS_LABELS: Record<ShenlunPointStatus, string> = {
  covered: "已覆盖",
  partial: "部分",
  missed: "遗漏",
};

const CAUSE_LABELS: Record<ShenlunErrorCause, string> = {
  "material-reading": "材料没读到位",
  method: "方法 / 思路",
  "missing-point": "漏点",
  structure: "结构",
  expression: "表达",
  time: "时间",
  other: "其他",
};

const ESSAY_RATING_LABELS: Record<ShenlunEssayRating, string> = {
  "needs-work": "待改进",
  adequate: "基本达成",
  strong: "表现较好",
};

const ATTEMPT_MODE_LABELS: Record<ShenlunAttemptMode, string> = {
  initial: "初稿",
  revision: "看反馈后改写",
  retest: "闭卷重做",
};

/** 只描述状态先后，不含分数；tone 用于文字 + 颜色双编码 */
const CHANGE_KIND_LABELS: Record<
  ShenlunPointChangeKind,
  { label: string; tone: string }
> = {
  improved: { label: "提升", tone: "text-positive" },
  regressed: { label: "退步", tone: "text-negative" },
  kept: { label: "保持", tone: "text-muted" },
  "newly-reviewed": { label: "新评", tone: "text-accent" },
  unreviewed: { label: "未评", tone: "text-subtle" },
};

function suggestedWordCount(label: string | null): number | null {
  if (!label) return null;
  const match = label.match(/(\d+)\s*字/u);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function formatClock(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 秒";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes === 0) return `${rest} 秒`;
  if (rest === 0) return `${minutes} 分`;
  return `${minutes} 分 ${rest} 秒`;
}

/**
 * 容器宽度（M24.1）
 *
 * ref 回调在 commit 阶段先量一次 getBoundingClientRect，再交给 ResizeObserver；
 * 不做 `width=0` 起步，避免首帧闪成单列后再跳双列。
 */
function useElementWidth<T extends HTMLElement>(): [
  (node: T | null) => void,
  number,
] {
  const [width, setWidth] = useState(0);
  const observerRef = useRef<ResizeObserver | null>(null);

  const setRef = useCallback((node: T | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node) return;

    const measure = (): void => {
      const next = node.getBoundingClientRect().width;
      if (!Number.isFinite(next) || next <= 0) return;
      setWidth((previous) =>
        Math.abs(previous - next) < 0.5 ? previous : Math.round(next),
      );
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      observerRef.current = new ResizeObserver(measure);
      observerRef.current.observe(node);
    }
  }, []);

  return [setRef, width];
}

function SaveStatus({
  state,
  savedAt,
  hasDraft,
}: {
  state: ShenlunSaveState;
  savedAt: number | null;
  hasDraft: boolean;
}) {
  const label =
    state === "saving"
      ? "保存中…"
      : state === "saved"
        ? `已保存 ${formatClock(savedAt)}`
        : state === "error"
          ? "保存失败"
          : hasDraft
            ? "已恢复草稿"
            : "未保存";
  const tone =
    state === "error"
      ? "border-negative/40 bg-negative/10 text-negative"
      : state === "saved"
        ? "border-positive/30 bg-positive/10 text-positive"
        : "border-line bg-surface-2 text-muted";
  return (
    <span
      data-shenlun-save-state={state}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-2xs ${tone}`}
      aria-live="polite"
    >
      {label}
    </span>
  );
}

function GridPreview({
  layout,
  columns,
  capacity,
  overflowIsHardLimit,
}: {
  layout: BlockLayoutResult;
  columns: number;
  capacity: number;
  overflowIsHardLimit: boolean;
}) {
  const overflow = layout.overflowCells;

  return (
    <div data-shenlun-grid>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-2xs text-subtle">
        <span>
          方格预览 · {columns} 格/行 · 已用{" "}
          <span className="num text-muted">{layout.occupiedCellCount}</span>{" "}
          格
        </span>
        {capacity > 0 ? (
          <span className="num">
            参考容量 {capacity} 格
            {overflow > 0 ? (
              <span
                className={
                  overflowIsHardLimit ? "ml-1 text-negative" : "ml-1 text-muted"
                }
              >
                · 超出 {overflow} 格
                {overflowIsHardLimit ? "（不截断，只提醒）" : "（仅提醒）"}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      <div
        role="img"
        aria-label={`方格预览：${layout.occupiedCellCount} 格已用，每行 ${columns} 格`}
        className="max-h-[380px] overflow-y-auto rounded-lg border border-line bg-surface-2 p-1.5"
      >
        {layout.rows.map((row) => (
          <div
            key={row.index}
            className="grid gap-px"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {row.cells.map((cell) => (
              <span
                key={`${row.index}-${cell.column}`}
                aria-hidden="true"
                className={`flex aspect-square items-center justify-center overflow-hidden border text-2xs leading-none ${
                  cell.empty
                    ? "border-line/60 text-transparent"
                    : cell.overflow
                      ? "border-negative/40 bg-negative/10 text-ink"
                      : "border-line bg-surface text-ink"
                }`}
              >
                {cell.empty ? "·" : cell.display}
              </span>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-1 text-2xs leading-4 text-subtle">
        方格用于篇幅练习；规则包含常见书写约定，不代表当年官方答题纸或阅卷计字标准。
      </p>
    </div>
  );
}

function ReferenceCard({
  reference,
  label,
}: {
  reference: RawShenlunReference;
  label?: string;
}) {
  return (
    <article className="rounded-lg border border-line bg-surface-2 p-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-medium text-ink">
          {label ?? reference.organization}
        </h4>
        <span className="text-2xs text-subtle">
          {reference.sourceKind === "official"
            ? "官方"
            : reference.sourceKind === "institution"
              ? "机构"
              : reference.sourceKind === "teacher"
                ? "教师"
                : reference.sourceKind === "user"
                  ? "用户"
                  : "来源未判定"}{" "}
          · {reference.referenceId}
        </span>
      </header>
      <p className="mt-1 text-2xs text-subtle">
        来源：{resolveShenlunReferenceDisplayName(reference.sourceName)}
        {reference.sourceUrl ? (
          <>
            {" "}
            ·{" "}
            <a
              href={reference.sourceUrl}
              className="text-accent underline decoration-line underline-offset-2"
              target="_blank"
              rel="noreferrer"
            >
              原文链接
            </a>
          </>
        ) : null}
      </p>
      {reference.notes ? (
        <p className="mt-1 text-2xs leading-4 text-muted">{reference.notes}</p>
      ) : null}
      <p className="mt-2 whitespace-pre-wrap text-[13px] leading-6 text-ink">
        {reference.answerText}
      </p>
      <p className="mt-1 text-2xs num text-subtle">
        正文 {reference.answerText.replace(/\s+/gu, "").length} 字
      </p>
    </article>
  );
}

function RubricReview({
  block,
  attempt,
  answerText,
  pointIds,
  criterionIds,
  basePath,
  materialMode,
  readOnly,
  onReview,
  onEssayReview,
  onLocateMaterial,
  referenceLabel,
}: {
  block: RawShenlunPracticeBlock;
  attempt: ShenlunAttempt;
  /** 复盘投影里的唯一一份全文；要点行只用它切句，不各自携带 answerText */
  answerText: string;
  pointIds: string[];
  criterionIds: string[];
  basePath: string;
  materialMode: "link" | "inline";
  readOnly: boolean;
  referenceLabel?: (organization: string) => string;
  onReview: (
    pointId: string,
    patch: {
      status?: ShenlunPointStatus;
      cause?: ShenlunErrorCause | null;
      note?: string;
      userQuote?: string | null;
    },
  ) => void;
  onEssayReview: (
    criterionId: string,
    patch: {
      rating?: ShenlunEssayRating;
      cause?: ShenlunErrorCause | null;
      note?: string;
    },
  ) => void;
  onLocateMaterial?: (paragraphId: string) => void;
}) {
  const referenceById = useMemo(
    () => new Map(block.references.map((reference) => [reference.referenceId, reference])),
    [block.references],
  );
  const materialRefById = useMemo(
    () => new Map(block.materialIndex.map((ref) => [ref.materialId, ref])),
    [block.materialIndex],
  );
  const reviewedPointCount = pointIds.filter(
    (pointId) => pointId in attempt.reviews,
  ).length;
  const reviewedCriterionCount = criterionIds.filter(
    (criterionId) => criterionId in (attempt.essayReviews ?? {}),
  ).length;
  const reviewedCount = reviewedPointCount + reviewedCriterionCount;
  const totalCount = pointIds.length + criterionIds.length;
  const complete = isShenlunReviewComplete(attempt, pointIds, criterionIds);

  return (
    <section
      data-shenlun-rubric
      className="rounded-lg border border-line bg-surface-2 p-3"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h3 className="text-sm font-semibold text-ink">逐项复盘</h3>
        <span className="text-2xs num text-muted" data-shenlun-review-progress>
          已评 {reviewedCount}/{totalCount} 项 ·{" "}
          {complete ? (
            <span className="text-positive">
              完成复盘 {formatTutorialTime(attempt.reviewCompletedAt)}
            </span>
          ) : (
            <span className="text-muted">
              还有 {totalCount - reviewedCount} 项未评，不能标记完成
            </span>
          )}
        </span>
      </header>

      <p className="mt-2 text-2xs leading-4 text-subtle">
        先在自己的作答里找对应表达，再判断状态；全文见上方「我的答案」。
        材料证据与相关参考答案按需展开。
      </p>

      {block.rubric.points.length > 0 ? (
        <div className="mt-3">
          <h4 className="text-xs font-medium text-ink">内容要点</h4>
          <p className="mt-0.5 text-2xs leading-4 text-subtle">
            参考要点（据参考答案拆条，非官方评分标准）。这些是参考内容线索，先找自己的相关表达，再对照证据和答案。
          </p>
          <ol className="mt-2 space-y-4">
            {block.rubric.points.map((point, index) => (
              <RubricPointRow
                key={point.pointId}
                point={point}
                index={index}
                attempt={attempt}
                answerText={answerText}
                basePath={basePath}
                materialMode={materialMode}
                returnTo={`${basePath}/c2-p${block.ordinal}`}
                referenceById={referenceById}
                materialRefById={materialRefById}
                readOnly={readOnly}
                onReview={onReview}
                onLocateMaterial={onLocateMaterial}
                referenceLabel={referenceLabel}
              />
            ))}
          </ol>
        </div>
      ) : null}

      {block.rubric.essayCriteria.length > 0 ? (
        <div className="mt-4 border-t border-line pt-3">
          <h4 className="text-xs font-medium text-ink">篇章维度</h4>
          <p className="mt-0.5 text-2xs leading-4 text-subtle">
            参考要点（据参考答案拆条，非官方评分标准）。大作文还检查审题、结构和论证；这里做人工判断，不折算分值。
          </p>
          <ol className="mt-2 space-y-3">
            {block.rubric.essayCriteria.map((criterion, index) => (
              <EssayCriterionRow
                key={criterion.criterionId}
                criterion={criterion}
                index={index}
                attempt={attempt}
                referenceById={referenceById}
                readOnly={readOnly}
                onReview={onEssayReview}
                referenceLabel={referenceLabel}
              />
            ))}
          </ol>
        </div>
      ) : null}

      {readOnly ? (
        <p className="mt-3 rounded-md border border-accent/30 bg-accent/5 px-2 py-1.5 text-2xs leading-4 text-muted">
          内容已更新（questionHash 或 rubricVersion 变化），旧作答的逐项复盘只读；
          请按当前版本提交新稿后再复盘，不用新规则重写历史。
        </p>
      ) : null}
      <p className="mt-3 border-t border-line pt-2 text-2xs leading-4 text-subtle">
        全部内容点与篇章维度都有状态后才算完成复盘；只统计人工判断，不计算分数、正确率、AI 分或预测分。
      </p>
    </section>
  );
}

/**
 * 原句证据绑定（SLE-1）
 *
 * 只从本稿答案里选句，不提供自由输入：按钮文案就是答案原文切片，
 * 因此绑定的原句一定能通过逐字校验；校验失败只可能来自旧数据或手改存储。
 */
function PointQuotePicker({
  pointLabel,
  answerText,
  review,
  readOnly,
  onBind,
}: {
  pointLabel: string;
  answerText: string;
  review: ShenlunPointReview | undefined;
  readOnly: boolean;
  onBind: (quote: string | null) => void;
}) {
  const evidence = resolveShenlunPointEvidence(review, answerText);
  const sentences = useMemo(
    () => splitShenlunAnswerSentences(answerText),
    [answerText],
  );

  return (
    <div data-shenlun-quote-picker>
      {evidence.state === "invalid" ? (
        <p className="rounded-md border border-negative/40 bg-negative/10 px-2 py-1 text-2xs leading-4 text-negative">
          这条原句不在本稿中，请重新绑定或取消。
        </p>
      ) : null}
      <details className="mt-1 rounded-md border border-line bg-surface-2 px-2 py-1.5">
        <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
          原句证据{" "}
          {evidence.state === "bound"
            ? "· 已绑定"
            : evidence.state === "invalid"
              ? "· 校验失败"
              : "· 未绑定（可选）"}
        </summary>
        {evidence.quote ? (
          <div className="mt-1.5 rounded-md border border-accent/30 bg-accent/5 px-2 py-1.5">
            <p className="whitespace-pre-wrap text-xs leading-5 text-ink">
              「{evidence.quote}」
            </p>
            {readOnly ? null : (
              <button
                type="button"
                onClick={() => onBind(null)}
                className="tap-control mt-1 min-h-10 text-2xs text-accent hover:underline"
              >
                取消绑定
              </button>
            )}
          </div>
        ) : null}
        {readOnly ? null : sentences.length > 0 ? (
          <ul
            aria-label={`${pointLabel} 的候选原句`}
            className="mt-1.5 max-h-48 space-y-1 overflow-auto pr-1"
          >
            {sentences.map((sentence, index) => {
              const active = sentence === evidence.quote;
              return (
                <li key={`${pointLabel}-quote-${index}`}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onBind(active ? null : sentence)}
                    className={`tap-control flex min-h-10 w-full items-start gap-1.5 rounded-md border px-2 py-1 text-left text-2xs leading-4 ${
                      active
                        ? "border-accent/50 bg-accent/15 text-ink"
                        : "border-line bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    <span className="num shrink-0 text-subtle">
                      {index + 1}.
                    </span>
                    <span className="min-w-0 flex-1">{sentence}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1.5 text-2xs leading-4 text-subtle">
            本稿没有可选句子（未写完整句或单句少于 4 字）。
          </p>
        )}
        <p className="mt-1.5 border-t border-line pt-1 text-2xs leading-4 text-subtle">
          原句只存本机，用于证明「你哪句话覆盖了这个点」；不绑定不会改变覆盖计数。
        </p>
      </details>
    </div>
  );
}

function RubricPointRow({
  point,
  index,
  attempt,
  answerText,
  basePath,
  materialMode,
  returnTo,
  referenceById,
  materialRefById,
  readOnly,
  onReview,
  onLocateMaterial,
  referenceLabel,
}: {
  point: RawShenlunRubricPoint;
  index: number;
  attempt: ShenlunAttempt;
  /** 由 RubricReview 传入的复盘投影全文，仅用于切出候选原句 */
  answerText: string;
  basePath: string;
  materialMode: "link" | "inline";
  returnTo: string;
  referenceById: Map<string, RawShenlunReference>;
  materialRefById: Map<string, { materialId: string; label: string; pageId: string }>;
  readOnly: boolean;
  referenceLabel?: (organization: string) => string;
  onReview: (
    pointId: string,
    patch: {
      status?: ShenlunPointStatus;
      cause?: ShenlunErrorCause | null;
      note?: string;
      userQuote?: string | null;
    },
  ) => void;
  onLocateMaterial?: (paragraphId: string) => void;
}) {
  const review = attempt.reviews[point.pointId];
  const evidence = resolveShenlunPointEvidence(review, answerText);
  const needsQuote = review?.status === "covered" || review?.status === "partial";
  const relatedReferences = point.referenceIds.flatMap((referenceId) => {
    const reference = referenceById.get(referenceId);
    return reference ? [reference] : [];
  });
  const evidenceLabels = [
    ...new Set(
      point.materialEvidence.map(
        (evidence) =>
          materialRefById.get(evidence.materialId)?.label ?? evidence.materialId,
      ),
    ),
  ];

  return (
    <li
      id={`shenlun-point-${point.pointId}`}
      data-shenlun-point={point.pointId}
      data-shenlun-point-status={review?.status ?? "unreviewed"}
      className="rounded-lg border border-line bg-surface p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-medium text-ink">
          {index + 1}. {point.label}
        </h4>
        <div className="flex shrink-0 items-center gap-1.5">
          {needsQuote && evidence.state !== "bound" ? (
            <span
              data-shenlun-unverified
              title="已选覆盖/部分覆盖，但还没绑定本稿原句；不计入覆盖失败"
              className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-subtle"
            >
              未验证
            </span>
          ) : null}
          <span className="text-2xs text-subtle">{point.pointId}</span>
        </div>
      </div>

      <div className="mt-2 space-y-2">
        {point.note ? (
          <p className="rounded-md border border-accent/20 bg-accent/5 px-2 py-1.5 text-2xs leading-4 text-muted">
            对照说明：{point.note}
          </p>
        ) : null}
        <details className="rounded-md border border-line bg-surface-2 px-2 py-1.5">
          <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
            材料证据 {point.materialEvidence.length} 条
            {evidenceLabels.length > 0
              ? ` · ${evidenceLabels.join(" / ")}`
              : ""}{" "}
            · 展开引文
          </summary>
          <ul className="mt-1.5 space-y-1.5">
            {point.materialEvidence.map((evidence, evidenceIndex) => {
              const material = materialRefById.get(evidence.materialId);
              const href =
                materialMode === "inline"
                  ? onLocateMaterial
                    ? null
                    : `#shenlun-paragraph-${evidence.paragraphId}`
                  : material && material.pageId.length > 0
                    ? `${basePath}/${material.pageId}?returnTo=${encodeURIComponent(
                        returnTo,
                      )}#shenlun-paragraph-${evidence.paragraphId}`
                    : null;
              return (
                <li
                  key={`${point.pointId}-evidence-${evidenceIndex}`}
                  className="rounded-md border border-line bg-surface px-2 py-1.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-2xs text-muted">
                      {material?.label ?? evidence.materialId} · 段落{" "}
                      {evidence.paragraphId}
                      {evidence.occurrence !== null
                        ? ` · 第 ${evidence.occurrence} 次出现`
                        : ""}
                    </span>
                    {materialMode === "inline" && onLocateMaterial ? (
                      <button
                        type="button"
                        onClick={() => onLocateMaterial(evidence.paragraphId)}
                        className="text-2xs text-accent hover:underline"
                      >
                        定位材料
                      </button>
                    ) : href ? (
                      <Link
                        href={href}
                        prefetch={false}
                        className="text-2xs text-accent hover:underline"
                      >
                        跳到原文
                      </Link>
                    ) : null}
                  </div>
                  <blockquote className="mt-1 border-l border-accent/40 pl-2 text-xs leading-5 text-ink">
                    {evidence.quote}
                  </blockquote>
                </li>
              );
            })}
          </ul>
        </details>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["covered", "partial", "missed"] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={review?.status === status}
              disabled={readOnly}
              onClick={() => onReview(point.pointId, { status })}
              className={`rounded-md border px-2 py-1 text-2xs disabled:cursor-not-allowed disabled:opacity-50 ${
                review?.status === status
                  ? status === "covered"
                    ? "border-positive/50 bg-positive/15 text-positive"
                    : status === "partial"
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-negative/50 bg-negative/15 text-negative"
                  : "border-line bg-surface-2 text-muted hover:text-ink"
              }`}
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>

        {needsQuote ? (
          <PointQuotePicker
            pointLabel={point.label}
            answerText={answerText}
            review={review}
            readOnly={readOnly}
            onBind={(userQuote) => onReview(point.pointId, { userQuote })}
          />
        ) : null}

        <details className="mt-2 rounded-md border border-line bg-surface-2 px-2 py-1.5">
          <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
            错因与备注
          </summary>
          <label className="mt-2 flex items-center gap-2 text-2xs text-subtle">
            错因
            <select
              aria-label={`${point.label} 的错因`}
              value={review?.cause ?? ""}
              disabled={!review || readOnly}
              onChange={(event) =>
                onReview(point.pointId, {
                  cause: (event.target.value || null) as ShenlunErrorCause | null,
                })
              }
              className="rounded-md border border-line bg-surface px-1.5 py-1 text-2xs text-ink disabled:opacity-50"
            >
              <option value="">未填</option>
              {SHENLUN_ERROR_CAUSES.map((cause) => (
                <option key={cause} value={cause}>
                  {CAUSE_LABELS[cause]}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-2 block text-2xs text-subtle">
            备注
            <textarea
              aria-label={`${point.label} 的复盘备注`}
              value={review?.note ?? ""}
              disabled={!review || readOnly}
              rows={2}
              onChange={(event) => onReview(point.pointId, { note: event.target.value })}
              className="mt-1 w-full resize-y rounded-md border border-line bg-surface px-2 py-1 text-xs leading-5 text-ink disabled:opacity-50"
              placeholder={review ? "可选：写下这次为什么覆盖/漏掉" : "先选一个状态再写备注"}
            />
          </label>
        </details>

        <details className="rounded-md border border-line bg-surface-2 px-2 py-1.5">
          <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
            相关参考答案 {relatedReferences.length} 份
          </summary>
          <div className="mt-2 space-y-2">
            {relatedReferences.map((reference) => (
              <div key={reference.referenceId}>
                <p className="text-2xs text-subtle">
                  {referenceLabel?.(reference.organization) ??
                    reference.organization}{" "}
                  · {reference.referenceId}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">
                  {reference.answerText}
                </p>
              </div>
            ))}
          </div>
        </details>
      </div>
    </li>
  );
}

function EssayCriterionRow({
  criterion,
  index,
  attempt,
  referenceById,
  readOnly,
  onReview,
  referenceLabel,
}: {
  criterion: RawShenlunEssayCriterion;
  index: number;
  attempt: ShenlunAttempt;
  referenceById: Map<string, RawShenlunReference>;
  readOnly: boolean;
  referenceLabel?: (organization: string) => string;
  onReview: (
    criterionId: string,
    patch: {
      rating?: ShenlunEssayRating;
      cause?: ShenlunErrorCause | null;
      note?: string;
    },
  ) => void;
}) {
  const review = attempt.essayReviews?.[criterion.criterionId];
  const relatedReferences = criterion.referenceIds.flatMap((referenceId) => {
    const reference = referenceById.get(referenceId);
    return reference ? [reference] : [];
  });

  return (
    <li
      id={`shenlun-point-${criterion.criterionId}`}
      data-shenlun-essay-criterion={criterion.criterionId}
      data-shenlun-essay-rating={review?.rating ?? "unreviewed"}
      className="rounded-lg border border-line bg-surface p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-medium text-ink">
          {index + 1}. {criterion.label}
        </h4>
        <span className="text-2xs text-subtle">
          {criterion.criterionId} · 人工维度
        </span>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted">
        {criterion.description}
      </p>

      <ul className="mt-2 space-y-1 rounded-md border border-line bg-surface-2 px-2 py-1.5 text-2xs leading-4 text-muted">
        {criterion.prompts.map((prompt, promptIndex) => (
          <li key={`${criterion.criterionId}-prompt-${promptIndex}`}>
            自检 {promptIndex + 1}：{prompt}
          </li>
        ))}
      </ul>

      <p className="mt-2 rounded-md border border-line bg-surface-2 px-2 py-1.5 text-2xs leading-4 text-subtle">
        对照全文见上方「我的答案」，本行只记录维度判断。
      </p>

      <details className="mt-2 rounded-md border border-line bg-surface-2 px-2 py-1.5">
        <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
          相关范文 {relatedReferences.length} 份
        </summary>
        <div className="mt-2 space-y-2">
          {relatedReferences.map((reference) => (
            <p
              key={reference.referenceId}
              className="whitespace-pre-wrap text-xs leading-5 text-muted"
            >
              <span className="text-2xs text-subtle">
                {referenceLabel?.(reference.organization) ?? reference.organization}{" "}
                · {reference.referenceId}
              </span>
              <br />
              {reference.answerText}
            </p>
          ))}
        </div>
      </details>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {SHENLUN_ESSAY_RATINGS.map((rating) => (
          <button
            key={rating}
            type="button"
            aria-pressed={review?.rating === rating}
            disabled={readOnly}
            onClick={() => onReview(criterion.criterionId, { rating })}
            className={`rounded-md border px-2 py-1 text-2xs disabled:cursor-not-allowed disabled:opacity-50 ${
              review?.rating === rating
                ? rating === "strong"
                  ? "border-positive/50 bg-positive/15 text-positive"
                  : rating === "adequate"
                    ? "border-accent/50 bg-accent/15 text-accent"
                    : "border-negative/50 bg-negative/15 text-negative"
                : "border-line bg-surface-2 text-muted hover:text-ink"
            }`}
          >
            {ESSAY_RATING_LABELS[rating]}
          </button>
        ))}
        <label className="ml-1 inline-flex items-center gap-1 text-2xs text-subtle">
          主要问题
          <select
            aria-label={`${criterion.label} 的错因`}
            value={review?.cause ?? ""}
            disabled={!review || readOnly}
            onChange={(event) =>
              onReview(criterion.criterionId, {
                cause: (event.target.value || null) as ShenlunErrorCause | null,
              })
            }
            className="rounded-md border border-line bg-surface px-1.5 py-1 text-2xs text-ink disabled:opacity-50"
          >
            <option value="">未填</option>
            {SHENLUN_ERROR_CAUSES.map((cause) => (
              <option key={cause} value={cause}>
                {CAUSE_LABELS[cause]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-2 block text-2xs text-subtle">
        下一稿的具体改法
        <textarea
          aria-label={`${criterion.label} 的复盘备注`}
          value={review?.note ?? ""}
          disabled={!review || readOnly}
          rows={2}
          onChange={(event) =>
            onReview(criterion.criterionId, { note: event.target.value })
          }
          className="mt-1 w-full resize-y rounded-md border border-line bg-surface px-2 py-1 text-xs leading-5 text-ink disabled:opacity-50"
          placeholder="例如：把第二段改为「观点—解释—材料例证—回扣总论点」"
        />
      </label>
    </li>
  );
}

function AttemptComparison({
  block,
  attempts,
  pointIds,
}: {
  block: RawShenlunPracticeBlock;
  attempts: ShenlunAttempt[];
  pointIds: string[];
}) {
  if (attempts.length < 2) return null;
  const previous = attempts[attempts.length - 2];
  const latest = attempts[attempts.length - 1];
  if (!previous || !latest) return null;
  const comparison = compareShenlunAttempts(previous, latest, pointIds);
  const labelById = new Map<string, string>([
    ...block.rubric.points.map(
      (point) => [point.pointId, point.label] as const,
    ),
    ...block.rubric.essayCriteria.map(
      (criterion) => [criterion.criterionId, criterion.label] as const,
    ),
  ]);
  const notedRows = comparison.comparable
    ? comparison.points.filter((change) => change.beforeNote.trim().length > 0)
    : [];

  return (
    <section
      data-shenlun-comparison
      className="rounded-lg border border-line bg-surface-2 p-3"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h3 className="text-sm font-semibold text-ink">相邻两稿对比</h3>
        <span className="text-2xs text-subtle">
          第 {attempts.length - 1} 稿（
          {ATTEMPT_MODE_LABELS[previous.mode ?? "initial"]}）→ 第{" "}
          {attempts.length} 稿（
          {ATTEMPT_MODE_LABELS[latest.mode ?? "initial"]}）
        </span>
      </header>

      {comparison.comparable ? (
        <>
          <p className="mt-2 text-2xs text-muted">
            同一 questionHash 与 rubricVersion，可比较人工点状态（不计算提分）。
            这里只比较内容点；篇章维度见逐项复盘。原句为自评时手动绑定，
            未绑定不代表未覆盖。
          </p>
          <div
            data-shenlun-comparison-summary
            className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-surface px-2 py-1.5 text-2xs"
          >
            {(
              [
                ["improved", comparison.summary.improved],
                ["kept", comparison.summary.kept],
                ["regressed", comparison.summary.regressed],
                ["newly-reviewed", comparison.summary.newlyReviewed],
                ["unreviewed", comparison.summary.unreviewed],
              ] as const
            ).map(([kind, count]) => (
              <span key={kind} className="num">
                <span className={CHANGE_KIND_LABELS[kind].tone}>
                  {CHANGE_KIND_LABELS[kind].label}
                </span>{" "}
                {count}
              </span>
            ))}
            <span className="ml-auto text-subtle">共 {comparison.summary.total} 点</span>
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <caption className="sr-only">相邻两稿内容点状态变化</caption>
              <thead>
                <tr className="border-b border-line text-2xs text-subtle">
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    内容点
                  </th>
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    前稿
                  </th>
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    后稿
                  </th>
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    后稿原句
                  </th>
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    变化
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.points.map((change) => (
                  <tr key={change.pointId} className="border-b border-line/60 last:border-0">
                    <td className="px-2 py-1.5 text-ink">
                      {labelById.get(change.pointId) ?? change.pointId}
                    </td>
                    <td className="px-2 py-1.5 text-muted">
                      {change.before ? STATUS_LABELS[change.before] : "未评"}
                    </td>
                    <td className="px-2 py-1.5 text-muted">
                      {change.after ? STATUS_LABELS[change.after] : "未评"}
                    </td>
                    <td className="max-w-[240px] px-2 py-1.5 text-muted">
                      {change.afterQuote ? (
                        <span
                          className="block truncate"
                          title={change.afterQuote}
                        >
                          「{change.afterQuote}」
                        </span>
                      ) : change.after === "covered" ||
                        change.after === "partial" ? (
                        <span className="text-subtle">未验证</span>
                      ) : (
                        <span aria-hidden className="text-subtle">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={CHANGE_KIND_LABELS[change.kind].tone}>
                        {CHANGE_KIND_LABELS[change.kind].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {notedRows.length > 0 ? (
            <details
              data-shenlun-comparison-notes
              className="mt-2 rounded-md border border-line bg-surface px-2 py-1.5"
            >
              <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
                上一稿写下的改法 {notedRows.length} 条（自查有没有落实）
              </summary>
              <ul className="mt-1.5 space-y-1.5">
                {notedRows.map((change) => (
                  <li
                    key={`note-${change.pointId}`}
                    className="rounded-md border border-line bg-surface-2 px-2 py-1.5"
                  >
                    <p className="text-2xs text-ink">
                      {labelById.get(change.pointId) ?? change.pointId}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap text-2xs leading-4 text-muted">
                      {change.beforeNote}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {[previous, latest].map((attempt, index) => (
              <details
                key={attempt.attemptId}
                className="rounded-md border border-line bg-surface px-2 py-1.5"
              >
                <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
                  {index === 0 ? "前稿" : "后稿"}全文 ·{" "}
                  {formatTutorialTime(attempt.submittedAt)}
                </summary>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">
                  {attempt.answerText}
                </p>
              </details>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-2 rounded-md border border-accent/30 bg-accent/5 px-2 py-2 text-xs leading-5 text-muted">
          {comparison.reason ?? "版本不同，仅保留历史快照"}
          。两稿的 questionHash 或 rubricVersion 不一致，不做逐点比较，也不重写历史。
        </div>
      )}
    </section>
  );
}

function AttemptHistory({
  attempts,
}: {
  attempts: ShenlunAttempt[];
}) {
  if (attempts.length === 0) return null;
  return (
    <details
      data-shenlun-history
      className="rounded-lg border border-line bg-surface-2 p-3"
    >
      <summary className="flex cursor-pointer select-none flex-wrap items-baseline justify-between gap-2 text-xs text-muted hover:text-ink">
        <span className="text-sm font-semibold text-ink">作答历史</span>
        <span className="text-2xs text-subtle">
          共 {attempts.length} 稿；改写 / 重做分开标注（展开）
        </span>
      </summary>
      <ol className="mt-2 space-y-2">
        {[...attempts].reverse().map((attempt, reverseIndex) => {
          const number = attempts.length - reverseIndex;
          return (
            <li
              key={attempt.attemptId}
              className="rounded-md border border-line bg-surface px-2 py-1.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-2xs">
                <span className="text-ink">
                  第 {number} 稿 ·{" "}
                  {attempt.mode
                    ? ATTEMPT_MODE_LABELS[attempt.mode]
                    : "旧记录（模式未标）"}
                  {number === attempts.length ? (
                    <span className="ml-1 text-accent">· 最新</span>
                  ) : null}
                </span>
                <span className="num text-subtle">
                  {formatTutorialTime(attempt.submittedAt)} ·{" "}
                  {attempt.logicalCharacterCount} 字 · {attempt.usedCellCount} 格 ·{" "}
                  {formatDuration(attempt.durationSeconds)} ·{" "}
                  {attempt.reviewCompletedAt !== null ? "已复盘" : "未完成复盘"}
                </span>
              </div>
              <details className="mt-1">
                <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
                  查看全文
                </summary>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">
                  {attempt.answerText}
                </p>
              </details>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 border-t border-line pt-2 text-2xs leading-4 text-subtle">
        每题最多保留 {SHENLUN_ATTEMPT_LIMIT} 份作答
        {attempts.length >= SHENLUN_ATTEMPT_LIMIT
          ? "（已达上限，仅保留最新 20 份）"
          : ""}
        ；这是存储上限，不是学习指标。
      </p>
    </details>
  );
}

function QuestionPanel({
  block,
  basePath,
  materialMode,
  onLocateMaterial,
}: {
  block: RawShenlunPracticeBlock;
  basePath: string;
  materialMode: "link" | "inline";
  onLocateMaterial?: (paragraphId: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-medium tracking-wide text-subtle">题目</h3>
        <p className="mt-1 whitespace-pre-wrap text-[15px] leading-[1.9] text-ink">
          {block.prompt}
        </p>
      </div>

      <div>
        <h3 className="text-xs font-medium tracking-wide text-subtle">要求</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-6 text-muted">
          {block.requirements.map((requirement, index) => (
            <li key={`${block.id}-requirement-${index}`}>{requirement}</li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-xs font-medium tracking-wide text-subtle">
          关联材料
        </h3>
        <ul className="mt-1 space-y-2">
          {block.materials.map((material) => {
            const firstParagraphId =
              material.paragraphs[0]?.paragraphId ?? "";
            return (
              <li
                key={material.materialId}
                className="rounded-lg border border-line bg-surface-2 px-3 py-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink">
                    {material.label}
                    {material.title ? ` · ${material.title}` : ""}
                  </span>
                  {materialMode === "inline" ? (
                    onLocateMaterial ? (
                      <button
                        type="button"
                        data-shenlun-locate-material={firstParagraphId}
                        onClick={() => onLocateMaterial(firstParagraphId)}
                        className="text-xs text-accent hover:underline"
                      >
                        定位材料栏
                      </button>
                    ) : (
                      <a
                        href={`#shenlun-paragraph-${firstParagraphId}`}
                        className="text-xs text-accent hover:underline"
                      >
                        定位材料栏
                      </a>
                    )
                  ) : material.pageId.length > 0 ? (
                    <Link
                      href={`${basePath}/${material.pageId}?returnTo=${encodeURIComponent(
                        `${basePath}/c2-p${block.ordinal}`,
                      )}`}
                      prefetch={false}
                      className="text-xs text-accent hover:underline"
                    >
                      打开材料页
                    </Link>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-subtle">
                  {material.paragraphs.length} 个自然段 ·{" "}
                  {material.paragraphs[0]?.paragraphId ?? "—"} …{" "}
                  {material.paragraphs.at(-1)?.paragraphId ?? "—"}
                </p>
                {materialMode === "link" ? (
                  <details className="mt-2 border-t border-line pt-2">
                    <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
                      在本页展开材料
                    </summary>
                    <div className="mt-2 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                      {material.paragraphs.map((paragraph) => (
                        <p
                          key={paragraph.paragraphId}
                          id={`shenlun-paragraph-${paragraph.paragraphId}`}
                          className="scroll-mt-32 text-[12px] leading-6 text-muted"
                        >
                          <span className="mr-1 select-all text-2xs num text-subtle">
                            {paragraph.paragraphId}
                          </span>
                          {paragraph.text}
                        </p>
                      ))}
                    </div>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function ShenlunPracticeCard({
  block,
  tutorialKey,
  basePath: basePathOverride,
  materialMode = "link",
  focusEnabled = false,
  focusMode = false,
  onToggleFocusMode,
  onStageChange,
  onLocateMaterial,
  onSubmitted,
  referenceYear,
  answerOrigin,
}: {
  block: RawShenlunPracticeBlock;
  tutorialKey: string;
  /** 可选：覆盖 tutorialBasePath(tutorialKey)，题库单题页传入 /shenlun/q/... */
  basePath?: string;
  /** inline：材料同屏，不渲染跳往材料页的路由链接；默认保持旧 21 页行为 */
  materialMode?: "link" | "inline";
  /** 只有 HubAnswerWorkspace 显式开启专注模式；legacy 页面默认 false */
  focusEnabled?: boolean;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  /** ready 后按已有 latest/draft 初始化，并随后续状态变化上报 */
  onStageChange?: (change: ShenlunStageChange) => void;
  /** inline 材料定位：桌面滚动、移动打开抽屉；不传时保留旧锚点链接 */
  onLocateMaterial?: (paragraphId: string) => ShenlunMaterialLocateResult | void;
  /** 提交成功后通知外层（整卷会话更新 lastQuestionId）；不改提交状态机。 */
  onSubmitted?: (attempt: ShenlunAttempt) => void;
  /** 2026 公开解析显示映射；题库单题页传入，legacy 页面不传时保持原组织名。 */
  referenceYear?: number;
  answerOrigin?: ShenlunBankAnswerOrigin;
}) {
  const basePath = basePathOverride ?? tutorialBasePath(tutorialKey);
  const questionKey = shenlunQuestionKey(block.paperId, block.questionId);
  const {
    ready,
    progress,
    saveState,
    savedAt,
    storageError,
    blocked,
    rawBackup,
    setDraft,
    submit,
    reviewPoint,
    reviewEssay,
    flush,
    retrySave,
    resetStorage,
  } = useShenlunProgress(questionKey);

  const [text, setText] = useState("");
  const [now, setNow] = useState(0);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [rawCopyState, setRawCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [resetConfirm, setResetConfirm] = useState(false);
  const [activeReferenceId, setActiveReferenceId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [writingStage, setWritingStage] = useState<ShenlunWritingStage>("write");
  const [attemptMode, setAttemptMode] =
    useState<ShenlunAttemptMode>("initial");
  const [targetPointIds, setTargetPointIds] = useState<string[]>([]);
  const [basedOnAttemptId, setBasedOnAttemptId] = useState<string | null>(null);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [handoffNotice, setHandoffNotice] = useState<
    "applied" | "existing-draft" | null
  >(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const startedAtRef = useRef(0);
  const initializedRef = useRef<string | null>(null);
  const myAnswerRef = useRef<HTMLHeadingElement | null>(null);
  const justSubmittedRef = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const [cardRef, containerWidth] = useElementWidth<HTMLDivElement>();

  const isEssay =
    block.rubric.reviewMode === "essay" || (block.maxScore ?? 0) >= 40;
  const effectiveFocus = focusEnabled && focusMode;
  const isMethodSelfTest = tutorialKey === "shenlun-fangfa";

  const pointIds = useMemo(
    () => block.rubric.points.map((point) => point.pointId),
    [block.rubric.points],
  );
  const criterionIds = useMemo(
    () => block.rubric.essayCriteria.map((criterion) => criterion.criterionId),
    [block.rubric.essayCriteria],
  );
  const suggested = suggestedWordCount(block.wordLimit?.label ?? null);
  const capacity = block.wordLimit?.max ?? suggested ?? 0;
  const overflowIsHardLimit = block.wordLimit !== null && block.wordLimit.max !== null;
  const layoutProfile = useMemo(() => createDefaultProfile(), []);

  const layout = useMemo(
    () =>
      layoutBlock(
        {
          blockId: block.id,
          blockTitle: block.title,
          text,
          capacity,
        },
        layoutProfile,
      ),
    [block.id, block.title, capacity, layoutProfile, text],
  );

  const attempts = progress.attempts[questionKey] ?? [];
  const latest = latestShenlunAttempt(progress, questionKey);
  const draft = progress.drafts[questionKey];
  const answered = attempts.length > 0;
  const hashMatchesLatest = latest ? latest.questionHash === block.questionHash : true;
  const rubricMatchesLatest = latest
    ? latest.rubricVersion === block.rubric.rubricVersion
    : true;

  // ready 后第一帧就用已有 draft/latest 推导阶段，避免「刷新已提交题先显示写作」。
  const initialStage: ShenlunWritingStage = draft
    ? "write"
    : latest
      ? "review"
      : "write";
  const stageInitialized = initializedRef.current === questionKey;
  const stage: ShenlunWritingStage =
    ready && !stageInitialized ? initialStage : writingStage;
  const answerLayout = resolveShenlunAnswerLayout({
    containerWidth,
    isEssay,
    focusMode: effectiveFocus,
  });
  const reviewProjection = useMemo(
    () =>
      latest
        ? projectShenlunReview({
            attempt: latest,
            points: block.rubric.points,
            criteria: block.rubric.essayCriteria,
          })
        : null,
    [latest, block.rubric.points, block.rubric.essayCriteria],
  );

  const referenceGroups = [
    ...new Set(
      block.references
        .map((reference) => reference.referenceGroup)
        .filter((group): group is string => typeof group === "string"),
    ),
  ];
  const allSameSource = block.references.every(
    (reference) => reference.independence === "same-source",
  );
  const fenbiOnly = block.references.every((reference) =>
    reference.organization.includes("粉笔"),
  );
  const sourceLabel = resolveShenlunReferenceSourceLabel({
    answerOrigin,
    referenceGroupCount: referenceGroups.length,
    fallback: allSameSource
      ? `${fenbiOnly ? "粉笔系" : ""}同源 · 同源组 ${referenceGroups.length}`
      : `来源独立性未判定 · 同源组 ${referenceGroups.length}`,
  });
  const referenceLabel = (organization: string): string =>
    resolveShenlunReferenceLabel({
      organization,
      year: referenceYear ?? 0,
      answerOrigin,
    });

  useEffect(() => {
    if (!ready || initializedRef.current === questionKey) return;
    initializedRef.current = questionKey;
    const restoredDraft = progress.drafts[questionKey];
    const restoredLatest = latestShenlunAttempt(progress, questionKey);
    const handoff = blocked ? null : readShenlunDraftHandoff(questionKey);
    if (restoredDraft) {
      if (handoff) {
        // 用户已有草稿：绝不覆盖；消费掉 handoff，只提示。
        clearShenlunDraftHandoff();
        setHandoffNotice("existing-draft");
      } else {
        setHandoffNotice(null);
      }
      setText(restoredDraft.text);
      setAttemptMode(restoredDraft.mode ?? "initial");
      setTargetPointIds(restoredDraft.targetPointIds ?? []);
      setBasedOnAttemptId(restoredDraft.basedOnAttemptId ?? null);
      startedAtRef.current = restoredDraft.startedAt ?? 0;
      setWritingStage("write");
    } else if (handoff) {
      clearShenlunDraftHandoff();
      const startedAt = Date.now();
      setText(handoff.text);
      setAttemptMode("initial");
      setTargetPointIds([]);
      setBasedOnAttemptId(null);
      startedAtRef.current = startedAt;
      setWritingStage("write");
      setDraft(handoff.text, {
        startedAt,
        mode: "initial",
        targetPointIds: [],
        basedOnAttemptId: null,
      });
      setHandoffNotice("applied");
    } else {
      setHandoffNotice(null);
      setText("");
      setAttemptMode("initial");
      setTargetPointIds([]);
      setBasedOnAttemptId(null);
      startedAtRef.current = 0;
      setWritingStage(restoredLatest ? "review" : "write");
    }
    setActiveReferenceId(block.references[0]?.referenceId ?? null);
    setNow(Date.now());
  }, [block.references, blocked, progress, questionKey, ready, setDraft]);

  useEffect(() => {
    if (!ready) return;
    onStageChange?.({ stage, answered });
  }, [ready, stage, answered, onStageChange]);

  useEffect(() => {
    if (stage !== "review" || !justSubmittedRef.current) return;
    justSubmittedRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      const heading = myAnswerRef.current;
      if (!heading) return;
      scrollIntoViewSafe(heading, { block: "start" });
      heading.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [stage]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const logicalChars = layout.logicalCharCount;
  const usedCells = layout.occupiedCellCount;
  const elapsedSeconds =
    startedAtRef.current > 0 ? Math.max(0, (now - startedAtRef.current) / 1000) : 0;

  const wordNotice = useMemo(() => {
    if (logicalChars === 0 || !block.wordLimit) return null;
    if (block.wordLimit.max !== null && logicalChars > block.wordLimit.max) {
      return `已超出「${block.wordLimit.label}」${logicalChars - block.wordLimit.max} 字：只提醒，不截断答案。`;
    }
    if (block.wordLimit.max === null && suggested !== null) {
      if (logicalChars > Math.ceil(suggested * 1.2)) {
        return `已超出「${block.wordLimit.label}」建议字数 ${logicalChars - suggested} 字（仅提醒）。`;
      }
      if (logicalChars < Math.floor(suggested * 0.8)) {
        return `距离「${block.wordLimit.label}」还差约 ${suggested - logicalChars} 字（仅提醒）。`;
      }
    }
    return null;
  }, [block.wordLimit, logicalChars, suggested]);

  const canSubmit = ready && text.trim().length > 0;

  const handleTextChange = (value: string): void => {
    const startedAt =
      startedAtRef.current > 0 ? startedAtRef.current : Date.now();
    startedAtRef.current = startedAt;
    setNow(Date.now());
    setText(value);
    setDraft(value, {
      startedAt,
      mode: attemptMode,
      targetPointIds,
      basedOnAttemptId,
    });
    setCopyState("idle");
  };

  const beginWriting = (mode: ShenlunAttemptMode): void => {
    const startedAt = Date.now();
    const targets =
      mode === "revision" && latest
        ? [
            ...pointIds.filter((pointId) => {
              const status = latest.reviews[pointId]?.status;
              return status === "partial" || status === "missed";
            }),
            ...criterionIds.filter(
              (criterionId) =>
                latest.essayReviews?.[criterionId]?.rating === "needs-work",
            ),
          ]
        : [];
    const nextText = mode === "revision" ? (latest?.answerText ?? "") : "";
    startedAtRef.current = startedAt;
    setNow(startedAt);
    setAttemptMode(mode);
    setTargetPointIds(targets);
    setBasedOnAttemptId(latest?.attemptId ?? null);
    setText(nextText);
    setWritingStage("write");
    setDraft(nextText, {
      startedAt,
      mode,
      targetPointIds: targets,
      basedOnAttemptId: latest?.attemptId ?? null,
    });
  };

  const resumeDraft = (): void => {
    if (!draft) return;
    setWritingStage("write");
    setText(draft.text);
    setAttemptMode(draft.mode ?? "initial");
    setTargetPointIds(draft.targetPointIds ?? []);
    setBasedOnAttemptId(draft.basedOnAttemptId ?? null);
    startedAtRef.current = draft.startedAt ?? 0;
  };

  const discardDraft = (): void => {
    flush();
    setDraft("");
    startedAtRef.current = 0;
    setText("");
    setAttemptMode("initial");
    setTargetPointIds([]);
    setBasedOnAttemptId(null);
    setDiscardConfirm(false);
    setWritingStage("review");
  };

  const handleSubmit = (): void => {
    if (!canSubmit) return;
    const submittedAt = Date.now();
    const startedAt = startedAtRef.current > 0 ? startedAtRef.current : submittedAt;
    const attempt: ShenlunAttempt = {
      attemptId: `${block.questionId}-${submittedAt}-${attempts.length + 1}`,
      questionKey,
      questionHash: block.questionHash,
      rubricVersion: block.rubric.rubricVersion,
      answerText: text,
      logicalCharacterCount: logicalChars,
      usedCellCount: usedCells,
      startedAt,
      submittedAt,
      durationSeconds: Math.max(0, Math.round((submittedAt - startedAt) / 1000)),
      reviews: {},
      reviewCompletedAt: null,
      mode: attemptMode,
      targetPointIds,
      basedOnAttemptId,
      essayReviews: {},
    };
    submit(attempt);
    onSubmitted?.(attempt);
    startedAtRef.current = 0;
    setNow(submittedAt);
    justSubmittedRef.current = true;
    setAnnouncement("已提交，进入复盘");
    setWritingStage("review");
    setTargetPointIds([]);
    setBasedOnAttemptId(null);
    setAttemptMode("initial");
    setActiveReferenceId(block.references[0]?.referenceId ?? null);
  };

  const handleReview = (
    pointId: string,
    patch: {
      status?: ShenlunPointStatus;
      cause?: ShenlunErrorCause | null;
      note?: string;
      userQuote?: string | null;
    },
  ): void => {
    if (!latest || !hashMatchesLatest || !rubricMatchesLatest) return;
    const current = latest.reviews[pointId];
    const status = patch.status ?? current?.status;
    if (!status) return;
    // 「未覆盖」下原句没有意义，切到 missed 时一并清掉，避免二稿对比误读
    const userQuote =
      status === "missed"
        ? undefined
        : patch.userQuote !== undefined
          ? (patch.userQuote ?? undefined)
          : current?.userQuote;
    reviewPoint(
      latest.attemptId,
      pointId,
      {
        status,
        cause: patch.cause !== undefined ? patch.cause : (current?.cause ?? null),
        note: patch.note !== undefined ? patch.note : (current?.note ?? ""),
        ...(userQuote ? { userQuote } : {}),
        updatedAt: Date.now(),
      },
      pointIds,
      criterionIds,
    );
  };

  const handleEssayReview = (
    criterionId: string,
    patch: {
      rating?: ShenlunEssayRating;
      cause?: ShenlunErrorCause | null;
      note?: string;
    },
  ): void => {
    if (!latest || !hashMatchesLatest || !rubricMatchesLatest) return;
    const current = latest.essayReviews?.[criterionId];
    const rating = patch.rating ?? current?.rating;
    if (!rating) return;
    const review: ShenlunEssayReview = {
      rating,
      cause: patch.cause !== undefined ? patch.cause : (current?.cause ?? null),
      note: patch.note !== undefined ? patch.note : (current?.note ?? ""),
      updatedAt: Date.now(),
    };
    reviewEssay(latest.attemptId, criterionId, review, pointIds, criterionIds);
  };

  const copyAnswer = async (): Promise<void> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "true");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (!ok) throw new Error("execCommand copy failed");
      }
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const copyRawBackup = async (): Promise<void> => {
    if (!rawBackup) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(rawBackup);
      } else {
        const helper = document.createElement("textarea");
        helper.value = rawBackup;
        helper.setAttribute("readonly", "true");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (!ok) throw new Error("execCommand copy failed");
      }
      setRawCopyState("copied");
    } catch {
      setRawCopyState("failed");
    }
  };

  return (
    <section
      data-shenlun-card
      data-shenlun-ready={ready ? "true" : "false"}
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <header className="border-b border-line pb-3">
        <p className="text-xs tracking-wide text-subtle">
          第 {block.ordinal} 题 · {block.questionType} · 原卷题型：
          {block.sourceQuestionType}
        </p>
        <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
          {block.title}
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>字数：{block.wordLimit?.label ?? "原卷未注明"}</span>
          <span>
            分值：{block.maxScore === null ? "原卷未注明" : `${block.maxScore} 分`}
          </span>
          {stage === "write" ? (
            <span data-shenlun-rubric-locked>
              评分细则 · 提交后展开（人工自评，不计分）
            </span>
          ) : (
            <>
              <span className="num" data-shenlun-reference-count>
                参考答案 {block.references.length} 份 · {sourceLabel}
              </span>
              <span className="num">
                内容点 {block.rubric.points.length} 个
                {block.rubric.essayCriteria.length > 0
                  ? ` · 篇章维度 ${block.rubric.essayCriteria.length} 个`
                  : ""}{" "}
                · rubric {block.rubric.rubricVersion}
              </span>
            </>
          )}
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
        <span>
          <span className="font-medium text-ink">
            {stage === "write"
              ? attemptMode === "initial"
                ? "第 1 阶段 · 独立初稿"
                : attemptMode === "revision"
                  ? "第 3 阶段 · 针对薄弱点改写"
                  : "第 3 阶段 · 闭卷重做"
              : "第 2 阶段 · 对照与自评"}
          </span>
          {stage === "write"
            ? "。先完成本轮作答，提交后再展开参考答案。"
            : "。逐项对照自己的表达、材料证据与参考答案，点下状态并写下可执行修改。"}
        </span>
        {stage === "write" && answered ? (
          <button
            type="button"
            onClick={() => {
              flush();
              setWritingStage("review");
            }}
            className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:bg-surface hover:text-ink"
          >
            返回复盘（保留草稿）
          </button>
        ) : null}
        {focusEnabled ? (
          <button
            type="button"
            data-shenlun-focus-toggle
            aria-pressed={effectiveFocus}
            onClick={onToggleFocusMode}
            className={`rounded-md border px-2 py-1 text-2xs ${
              effectiveFocus
                ? "border-accent/50 bg-surface text-accent"
                : "border-line text-muted hover:bg-surface hover:text-ink"
            }`}
          >
            {effectiveFocus ? "退出专注" : "专注写作"}
          </button>
        ) : null}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {stage === "write" &&
      attemptMode !== "initial" &&
      targetPointIds.length > 0 ? (
        <div className="mt-3 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2">
          <p className="text-2xs font-medium text-accent">
            本稿要改进的条目（{targetPointIds.length}）
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-2xs leading-4 text-muted">
            {targetPointIds.map((pointId) => {
              const point = block.rubric.points.find(
                (item) => item.pointId === pointId,
              );
              const criterion = block.rubric.essayCriteria.find(
                (item) => item.criterionId === pointId,
              );
              return (
                <li key={pointId}>{point?.label ?? criterion?.label ?? pointId}</li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div ref={cardRef} className="mt-4 space-y-4">
        {stage === "write" && effectiveFocus ? (
          <details
            data-shenlun-focus-question
            className="rounded-lg border border-line bg-surface-2 px-3 py-2"
          >
            <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
              题目 / 材料
            </summary>
            <div className="mt-3">
              <QuestionPanel
                block={block}
                basePath={basePath}
                materialMode={materialMode}
                onLocateMaterial={onLocateMaterial}
              />
            </div>
          </details>
        ) : null}

        <div
          className={
            stage === "write" && !effectiveFocus && answerLayout.split
              ? "grid gap-4 grid-cols-2"
              : "grid gap-4 grid-cols-1"
          }
          data-shenlun-answer-layout={answerLayout.columns}
        >
          {stage === "write" && !effectiveFocus ? (
            <QuestionPanel
              block={block}
              basePath={basePath}
              materialMode={materialMode}
              onLocateMaterial={onLocateMaterial}
            />
          ) : null}

        <div className="space-y-3">
          {stage === "write" ? (
            <>
          {isEssay ? (
            <EssayOutlinePanel
              questionKey={questionKey}
              drill={findShenlunEssayDrill(questionKey)}
              onStartWriting={() => textareaRef.current?.focus()}
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium tracking-wide text-subtle">
              我的作答
            </h3>
            <div className="flex items-center gap-2">
              <SaveStatus
                state={saveState}
                savedAt={savedAt}
                hasDraft={Boolean(draft)}
              />
              <button
                type="button"
                onClick={() => {
                  flush();
                  void copyAnswer();
                }}
                className="rounded-md border border-line bg-surface-2 px-2 py-1 text-2xs text-muted hover:text-ink"
              >
                {copyState === "copied"
                  ? "已复制"
                  : copyState === "failed"
                    ? "复制失败"
                    : "复制答案"}
              </button>
            </div>
          </div>

          {handoffNotice ? (
            <div
              role="status"
              data-shenlun-handoff-notice={handoffNotice}
              className="rounded-md border border-accent/30 bg-accent/5 px-2 py-1.5 text-xs leading-5 text-muted"
            >
              {handoffNotice === "applied"
                ? "已从方法工作台填入草稿，尚未提交；请确认内容后自行提交。"
                : "本题已有草稿，未自动填入工作台草稿；如需替换，请先清空当前草稿。"}
            </div>
          ) : null}

          <textarea
            ref={textareaRef}
            aria-label={`第 ${block.ordinal} 题作答`}
            value={text}
            onChange={(event) => handleTextChange(event.target.value)}
            onBlur={flush}
            rows={10}
            spellCheck={false}
            placeholder="在这里作答。支持中文输入法；草稿自动保存在本机浏览器。"
            className="w-full resize-y rounded-lg border border-line bg-surface-2 px-3 py-2 text-[15px] leading-[1.9] text-ink focus:border-accent/60"
          />

          <dl
            className={`grid gap-2 text-2xs ${
              answerLayout.statsColumns === 1
                ? "grid-cols-1"
                : answerLayout.statsColumns === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
            }`}
            data-shenlun-stats-columns={answerLayout.statsColumns}
          >
            <div className="rounded-md border border-line bg-surface-2 px-2 py-1.5">
              <dt className="text-subtle">正文字符数</dt>
              <dd
                className="mt-0.5 text-sm font-semibold num text-ink"
                data-shenlun-char-count
              >
                {logicalChars}
              </dd>
            </div>
            <div className="rounded-md border border-line bg-surface-2 px-2 py-1.5">
              <dt className="text-subtle">已用格数</dt>
              <dd
                className="mt-0.5 text-sm font-semibold num text-ink"
                data-shenlun-cell-count
              >
                {usedCells}
                {capacity > 0 ? (
                  <span className="ml-1 text-2xs font-normal text-subtle">
                    / {capacity}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="rounded-md border border-line bg-surface-2 px-2 py-1.5">
              <dt className="text-subtle">本稿计时（含页面停留）</dt>
              <dd className="mt-0.5 text-sm font-semibold num text-ink">
                {formatDuration(elapsedSeconds)}
              </dd>
            </div>
          </dl>

          {wordNotice ? (
            <p
              role="status"
              className="rounded-md border border-accent/30 bg-accent/5 px-2 py-1.5 text-xs leading-5 text-muted"
            >
              {wordNotice}
            </p>
          ) : null}

          {blocked ? (
            <div
              role="alert"
              data-shenlun-storage-blocked
              className="rounded-md border border-warning/40 bg-warning/10 px-2 py-2 text-xs leading-5 text-warning"
            >
              <p>
                本机申论数据无法解析或版本不匹配，已暂停自动保存，避免覆盖旧数据。
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {rawBackup ? (
                  <button
                    type="button"
                    onClick={() => void copyRawBackup()}
                    className="rounded-md border border-warning/40 px-2 py-1 text-2xs hover:bg-warning/10"
                  >
                    {rawCopyState === "copied"
                      ? "已复制原始 JSON"
                      : rawCopyState === "failed"
                        ? "复制失败，请手动导出"
                        : "复制原始 JSON"}
                  </button>
                ) : null}
                {resetConfirm ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        resetStorage();
                        setResetConfirm(false);
                      }}
                      className="rounded-md border border-negative/50 px-2 py-1 text-2xs text-negative hover:bg-negative/10"
                    >
                      确认重置
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetConfirm(false)}
                      className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setResetConfirm(true)}
                    className="rounded-md border border-warning/40 px-2 py-1 text-2xs hover:bg-warning/10"
                  >
                    重置本机申论数据
                  </button>
                )}
              </div>
              <p className="mt-1 text-2xs">
                重置只清空当前浏览器的申论进度；行测数据不受影响。
              </p>
            </div>
          ) : null}

          {storageError ? (
            <div
              role="alert"
              data-shenlun-storage-error
              className="rounded-md border border-negative/40 bg-negative/10 px-2 py-2 text-xs leading-5 text-negative"
            >
              <p>{storageError}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={retrySave}
                  className="rounded-md border border-negative/40 px-2 py-1 text-2xs hover:bg-negative/10"
                >
                  重试保存
                </button>
                <button
                  type="button"
                  onClick={() => void copyAnswer()}
                  className="rounded-md border border-negative/40 px-2 py-1 text-2xs hover:bg-negative/10"
                >
                  复制答案
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              data-shenlun-submit
              className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              提交答案
            </button>
            {!canSubmit ? (
              <span className="text-2xs text-subtle">空答案不能提交</span>
            ) : (
              <span className="text-2xs text-subtle">
                提交后进入对照自评；改写或重做会另起一稿
              </span>
            )}
            {answered ? (
              <span className="text-2xs text-subtle">
                已提交 {attempts.length} 稿
              </span>
            ) : null}
          </div>

          <GridPreview
            layout={layout}
            columns={layoutProfile.columns}
            capacity={capacity}
            overflowIsHardLimit={overflowIsHardLimit}
          />
            </>
          ) : (
            <div
              id="shenlun-review-actions"
              data-shenlun-review-actions
              className="space-y-3 rounded-lg border border-line bg-surface-2 p-3"
            >
              <h3 className="text-sm font-semibold text-ink">本轮已提交</h3>
              {draft ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={resumeDraft}
                    className="w-full rounded-lg border border-accent/40 bg-surface px-3 py-2 text-left text-xs text-accent hover:bg-accent/10"
                  >
                    继续未提交的{ATTEMPT_MODE_LABELS[draft.mode ?? "initial"]}
                    {draft.text.trim().length > 0
                      ? ` · ${draft.text.replace(/\s+/gu, "").length} 字`
                      : " · 空白"}
                  </button>
                  {discardConfirm ? (
                    <div className="rounded-md border border-negative/40 bg-negative/10 px-2 py-1.5 text-2xs leading-4 text-muted">
                      <p>放弃这份未提交草稿？已提交的历史稿不会删除。</p>
                      <div className="mt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={discardDraft}
                          className="rounded-md border border-negative/40 px-2 py-1 text-negative hover:bg-negative/10"
                        >
                          确认放弃
                        </button>
                        <button
                          type="button"
                          onClick={() => setDiscardConfirm(false)}
                          className="rounded-md px-2 py-1 text-muted hover:text-ink"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDiscardConfirm(true)}
                      className="text-2xs text-subtle underline decoration-line underline-offset-2 hover:text-negative"
                    >
                      放弃草稿并重新选择方式
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      data-shenlun-rewrite
                      onClick={() => beginWriting("revision")}
                      disabled={!hashMatchesLatest || !rubricMatchesLatest}
                      className="rounded-lg border border-accent/40 bg-surface px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="block text-xs font-medium text-accent">
                        针对性改写
                      </span>
                      <span className="mt-0.5 block text-2xs leading-4 text-muted">
                        带入原稿，聚焦 partial / missed / 待改进条目
                      </span>
                    </button>
                    <button
                      type="button"
                      data-shenlun-retest
                      onClick={() => beginWriting("retest")}
                      className="rounded-lg border border-line bg-surface px-3 py-2 text-left hover:border-accent/40"
                    >
                      <span className="block text-xs font-medium text-ink">
                        空白闭卷重做
                      </span>
                      <span className="mt-0.5 block text-2xs leading-4 text-muted">
                        新计时、空白开始，提交后才重新展开反馈
                      </span>
                    </button>
                  </div>
                  <p className="text-2xs leading-4 text-subtle">
                    改写与重做都会形成新稿，不改历史；两者在历史记录中分开标注，不混称「二稿」。
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      </div>

      {stage === "review" && answered && latest ? (
        <div className="mt-4 space-y-4">
          {!hashMatchesLatest || !rubricMatchesLatest ? (
            <div className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted">
              题目内容已更新（
              {!hashMatchesLatest ? "questionHash 不同" : ""}
              {!hashMatchesLatest && !rubricMatchesLatest ? "、" : ""}
              {!rubricMatchesLatest ? "rubricVersion 不同" : ""}
              ），旧作答只保留历史快照，不用新规则重写。
            </div>
          ) : null}

          <section
            data-shenlun-my-answer
            className="rounded-lg border border-accent/30 bg-surface p-3"
          >
            <h3
              ref={myAnswerRef}
              tabIndex={-1}
              className="rounded-[2px] text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              我的答案
            </h3>
            <p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap text-[13px] leading-6 text-ink">
              {latest.answerText}
            </p>
            <p className="mt-1 text-2xs num text-subtle">
              最新一稿 · {latest.logicalCharacterCount} 字 ·{" "}
              {formatTutorialTime(latest.submittedAt)}
            </p>
          </section>

          {reviewProjection ? (
            <div
              data-shenlun-review-summary
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-muted"
            >
              <span className="num">
                本次改进{" "}
                <span className="font-medium text-ink">
                  {reviewProjection.summary.covered}
                </span>{" "}
                点
              </span>
              <span aria-hidden className="text-subtle">
                ·
              </span>
              <span className="num">
                仍有{" "}
                <span
                  className={
                    reviewProjection.summary.weak > 0
                      ? "font-medium text-negative"
                      : "font-medium text-positive"
                  }
                >
                  {reviewProjection.summary.weak}
                </span>{" "}
                点
              </span>
              <span aria-hidden className="text-subtle">
                ·
              </span>
              <span className="num">
                已评 {reviewProjection.summary.reviewed}/
                {reviewProjection.summary.total} 项
              </span>
              {reviewProjection.summary.unverified > 0 ? (
                <>
                  <span aria-hidden className="text-subtle">
                    ·
                  </span>
                  <span
                    className="num"
                    title="covered / partial 中尚未绑定本稿原句的条目；不改变覆盖计数"
                  >
                    未验证{" "}
                    <span className="font-medium text-ink">
                      {reviewProjection.summary.unverified}
                    </span>{" "}
                    点
                  </span>
                </>
              ) : null}
            </div>
          ) : null}

          <details
            data-shenlun-review-question
            className="rounded-lg border border-line bg-surface-2 px-3 py-2"
          >
            <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
              题目与材料（复盘对照）
            </summary>
            <div className="mt-3">
              <QuestionPanel
                block={block}
                basePath={basePath}
                materialMode={materialMode}
                onLocateMaterial={onLocateMaterial}
              />
            </div>
          </details>

          <section
            data-shenlun-references
            className="rounded-lg border border-line bg-surface-2 p-3"
          >
            <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
              <h3 className="text-sm font-semibold text-ink">参考答案</h3>
              <span className="text-2xs text-muted">
                {block.references.length} 份 · {sourceLabel} · 非官方标准答案
              </span>
            </header>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {block.references.map((reference) => (
                <button
                  key={reference.referenceId}
                  type="button"
                  aria-pressed={!compareMode && activeReferenceId === reference.referenceId}
                  onClick={() => {
                    setCompareMode(false);
                    setActiveReferenceId(reference.referenceId);
                  }}
                  className={`rounded-md border px-2 py-1 text-2xs ${
                    !compareMode && activeReferenceId === reference.referenceId
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-line bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {referenceLabel(reference.organization)}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={compareMode}
                onClick={() => setCompareMode((current) => !current)}
                className={`rounded-md border px-2 py-1 text-2xs ${
                  compareMode
                    ? "border-accent/50 bg-accent/15 text-accent"
                    : "border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                并排比较
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {compareMode ? (
                <div className="grid gap-2 lg:grid-cols-2">
                  {block.references.map((reference) => (
                    <ReferenceCard
                      key={reference.referenceId}
                      reference={reference}
                      label={referenceLabel(reference.organization)}
                    />
                  ))}
                </div>
              ) : (
                block.references
                  .filter(
                    (reference) =>
                      reference.referenceId ===
                      (activeReferenceId ?? block.references[0]?.referenceId),
                  )
                  .map((reference) => (
                    <ReferenceCard
                      key={reference.referenceId}
                      reference={reference}
                      label={referenceLabel(reference.organization)}
                    />
                  ))
              )}
            </div>
            <p className="mt-2 border-t border-line pt-2 text-2xs leading-4 text-subtle">
              同源组内不构成独立机构共识；答案只称「参考答案」，不冒充官方答案。
            </p>
          </section>

          <RubricReview
            block={block}
            attempt={latest}
            answerText={reviewProjection?.ownAnswer ?? latest.answerText}
            pointIds={pointIds}
            criterionIds={criterionIds}
            basePath={basePath}
            materialMode={materialMode}
            readOnly={!hashMatchesLatest || !rubricMatchesLatest}
            onReview={handleReview}
            onEssayReview={handleEssayReview}
            onLocateMaterial={onLocateMaterial}
            referenceLabel={referenceLabel}
          />

          <AttemptComparison
            block={block}
            attempts={attempts}
            pointIds={pointIds}
          />

          <AttemptHistory attempts={attempts} />
        </div>
      ) : null}

      <details className="mt-3 border-t border-line pt-3 text-xs leading-5 text-subtle">
        <summary className="cursor-pointer select-none text-muted hover:text-ink">
          内容校验信息
        </summary>
        <div className="mt-2 space-y-1">
          <p className="break-all">
            questionHash：<code className="text-muted">{block.questionHash}</code>
          </p>
          <p>
            关联材料 {block.materials.length} 份；参考答案来源：
            {[
              ...new Set(block.references.map((reference) => reference.organization)),
            ].join(" / ")}
          </p>
        </div>
      </details>
    </section>
  );
}
