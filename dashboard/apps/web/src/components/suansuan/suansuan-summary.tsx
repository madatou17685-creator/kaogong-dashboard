"use client";

import Link from "next/link";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { formatSuansuanDuration } from "@/components/suansuan/duration";
import {
  SUANSUAN_SECTION_LABELS,
  evaluateSuansuanRubric,
  expectedSuansuanAnswerText,
  medianOfPositive,
  suansuanAssignmentLabel,
  suansuanAllowedRangeText,
  suansuanConfigLabel,
  suansuanRubricFor,
  suansuanHintForType,
  type SuansuanAnswer,
  type SuansuanConfig,
  type SuansuanQuestion,
  type SuansuanSession,
  type SuansuanSection,
} from "@kg/suansuan";

/**
 * 完成一组后的汇总（M20 SS3）
 *
 * 口径：
 * - 本组正确率 = correct / answered，未作答单列
 * - 有效用时来自本组计时；分节用时/错题只读本组 session.perSection，不反推全局
 * - 分节评级只在题量与材料分节一致时给出；材料没有合计标准，不算总评级
 * - 跳过不算错题；错题清单把「未作答」单独标注
 */

export interface SuansuanItemResult {
  questionId: string;
  status: "correct" | "wrong" | "skipped";
  answer: SuansuanAnswer | null;
  userText: string;
  elapsedMs: number;
}

const SECTION_ORDER: readonly SuansuanSection[] = [
  "basic",
  "divide",
  "compare",
  "assume",
];

function describeQuestion(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum":
      return question.operands.join(" + ");
    case "subtract":
      return `${question.left} − ${question.right}`;
    case "multiply":
      return `${question.base} × ${question.ratePct}%`;
    case "divide":
      return `${question.numerator} / ${question.denominator}`;
    case "compare":
      return `${question.left.numerator}/${question.left.denominator} ? ${question.right.numerator}/${question.right.denominator}`;
    case "assume":
      return `B=${question.current}，R=${question.ratePct}%`;
  }
}

function sourceLabel(question: SuansuanQuestion): string {
  const assignment = suansuanAssignmentLabel(question.assignment);
  const printed = `印刷 p${question.source.workbookPrintedPage}`;
  const answer =
    question.source.answerPdfPage === null
      ? "无答案 PDF · 公式计算"
      : `答案 PDF p${question.source.answerPdfPage}`;
  return `${question.cohort}期${assignment} · ${printed} · ${answer}`;
}

function levelTone(label: string): string {
  if (label === "达到优秀") return "text-positive";
  if (label === "达到及格") return "text-accent";
  return "text-muted";
}

export interface SuansuanSummaryProps {
  config: SuansuanConfig;
  questions: readonly SuansuanQuestion[];
  results: readonly SuansuanItemResult[];
  session: SuansuanSession;
  activeMs: number;
  onPracticeWrong: () => void;
  onPracticeAgain: () => void;
}

export function SuansuanSummary({
  config,
  questions,
  results,
  session,
  activeMs,
  onPracticeWrong,
  onPracticeAgain,
}: SuansuanSummaryProps) {
  const answered = results.filter((item) => item.status !== "skipped").length;
  const correct = results.filter((item) => item.status === "correct").length;
  const skipped = results.filter((item) => item.status === "skipped").length;
  const accuracyText = answered === 0 ? "—" : `${((correct / answered) * 100).toFixed(1)}%`;
  const median = medianOfPositive(
    results.filter((item) => item.status !== "skipped").map((item) => item.elapsedMs),
  );
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const wrongItems = results.filter((item) => item.status !== "correct");
  const sectionRows = SECTION_ORDER.map((section) => {
    const stats = session.perSection[section];
    const wrongCount = Math.max(0, stats.answered - stats.correct);
    const skippedCount = Math.max(0, stats.count - stats.answered);
    const rubric = suansuanRubricFor(section, stats.count);
    const evaluated =
      stats.count > 0
        ? evaluateSuansuanRubric({
            section,
            count: stats.count,
            activeMs: stats.activeMs,
            wrongCount,
          })
        : null;
    // 跳过不计错题，但未答完的分节不按「达到优秀/及格」展示。
    const evaluation =
      evaluated !== null && skippedCount > 0
        ? {
            ...evaluated,
            level: "keep" as const,
            label: "继续练",
            detail: `未作答 ${skippedCount} 题，按未完成分节处理`,
          }
        : evaluated;
    return { section, stats, wrongCount, skippedCount, rubric, evaluation };
  }).filter((row) => row.stats.count > 0);

  return (
    <div className="space-y-4" data-suansuan-summary>
      <section className="rounded-card border border-line bg-surface p-4">
        <p className="text-[11px] tracking-wide text-accent">本组完成</p>
        <h1 className="mt-1 text-lg font-semibold text-ink">
          {suansuanConfigLabel(config)}
        </h1>
        <p className="mt-1 text-xs leading-5 text-muted">
          {config.mode === "assignment"
            ? `${questions[0]?.cohort ?? ""}期整套 · 有效用时不含暂停与切后台`
            : "本机记录 · 按作答次数 · 暂停不计时"}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
            <dt className="text-[11px] text-muted">本组正确率</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {accuracyText}
            </dd>
            <dd className="mt-0.5 text-[10px] text-subtle">
              {correct} / {answered}，n={answered}
            </dd>
          </div>
          <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
            <dt className="text-[11px] text-muted">未作答</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {skipped}
            </dd>
            <dd className="mt-0.5 text-[10px] text-subtle">
              共 {session.itemCount} 题；跳过不计作答
            </dd>
          </div>
          <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
            <dt className="text-[11px] text-muted">有效用时</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {formatSuansuanDuration(activeMs)}
            </dd>
            <dd className="mt-0.5 text-[10px] text-subtle">暂停与后台不计</dd>
          </div>
          <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
            <dt className="text-[11px] text-muted">单题中位用时</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {median === null ? "—" : formatSuansuanDuration(median)}
            </dd>
            <dd className="mt-0.5 text-[10px] text-subtle">
              只取已作答且 &gt;0ms
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold text-ink">分节对照网页标准</h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          材料原值来自作业 PDF；网页作答要唤醒键盘与输入，因此按题加补偿（基础/除法
          5s、比较 1s、假设分配 10s）。材料「合计」列未填，因此不计算总评级；题量与分节不一致时不评级。
          分节里有未作答时按「继续练」处理：跳过不计错题，但不算完成该分节。
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-xs">
            <caption className="sr-only">
              按分节统计本组有效用时、错题数与网页优秀/及格标准
            </caption>
            <thead>
              <tr className="border-b border-line text-left text-[11px] text-muted">
                <th scope="col" className="py-2 pr-2 font-medium">
                  分节
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  题量
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  用时
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  错题
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  网页优秀
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  网页及格
                </th>
                <th scope="col" className="py-2 font-medium">
                  结果
                </th>
              </tr>
            </thead>
            <tbody>
              {sectionRows.map((row) => (
                <tr key={row.section} className="border-b border-line/60">
                  <th
                    scope="row"
                    className="py-2 pr-2 text-left font-normal text-ink"
                  >
                    {SUANSUAN_SECTION_LABELS[row.section]}
                  </th>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {row.stats.count}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {formatSuansuanDuration(row.stats.activeMs)}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {row.wrongCount}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums text-subtle">
                    {row.rubric === null ? (
                      "—"
                    ) : (
                      <>
                        {`${formatSuansuanDuration(row.rubric.web.excellent.seconds * 1000)} / 错≤${row.rubric.web.excellent.maxWrong}`}
                        <span className="block text-[10px]">
                          {`材料 ${formatSuansuanDuration(row.rubric.material.excellent.seconds * 1000)} +${formatSuansuanDuration((row.rubric.web.excellent.seconds - row.rubric.material.excellent.seconds) * 1000)}`}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums text-subtle">
                    {row.rubric === null ? (
                      "—"
                    ) : (
                      <>
                        {`${formatSuansuanDuration(row.rubric.web.pass.seconds * 1000)} / 错≤${row.rubric.web.pass.maxWrong}`}
                        <span className="block text-[10px]">
                          {`材料 ${formatSuansuanDuration(row.rubric.material.pass.seconds * 1000)} +${formatSuansuanDuration((row.rubric.web.pass.seconds - row.rubric.material.pass.seconds) * 1000)}`}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="py-2">
                    {row.evaluation === null ? (
                      <span className="text-subtle">题量不匹配 · 不评级</span>
                    ) : (
                      <span className={levelTone(row.evaluation.label)}>
                        {row.evaluation.label}
                        {row.evaluation.level === "keep" ? (
                          <span className="block text-[10px] text-subtle">
                            {row.evaluation.detail}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold text-ink">
          错题清单（{wrongItems.length} 题，含未作答）
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          跳过不计入错题；下表把「未作答」单独标出。来源页可回到作业 PDF 核对。
        </p>
        {wrongItems.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-positive">
            <CheckCircle2 className="size-4" aria-hidden />
            本组没有错题，也没有跳过。
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {wrongItems.map((item) => {
              const question = questionById.get(item.questionId);
              if (question === undefined) return null;
              const skippedItem = item.status === "skipped";
              const allowedRange = suansuanAllowedRangeText(question);
              return (
                <li
                  key={item.questionId}
                  className="rounded-[6px] border border-line bg-surface-2 px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-mono text-sm tabular-nums text-ink">
                      {describeQuestion(question)}
                    </p>
                    <span
                      className={
                        skippedItem
                          ? "inline-flex items-center gap-1 text-[11px] text-subtle"
                          : "inline-flex items-center gap-1 text-[11px] text-negative"
                      }
                    >
                      {skippedItem ? null : (
                        <XCircle className="size-3.5" aria-hidden />
                      )}
                      {skippedItem ? "未作答" : "答错"}
                    </span>
                  </div>
                  <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted">你的答案</dt>
                      <dd className="tabular-nums text-ink">
                        {skippedItem ? "未作答" : item.userText || "—"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted">参考答案</dt>
                      <dd className="tabular-nums text-ink">
                        {expectedSuansuanAnswerText(question)}
                      </dd>
                    </div>
                    {allowedRange !== null ? (
                      <div className="flex gap-2">
                        <dt className="shrink-0 text-muted">允许范围</dt>
                        <dd className="tabular-nums text-muted">
                          {allowedRange}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex gap-2 sm:col-span-2">
                      <dt className="shrink-0 text-muted">来源页</dt>
                      <dd className="text-muted">{sourceLabel(question)}</dd>
                    </div>
                    <div className="flex gap-2 sm:col-span-2">
                      <dt className="shrink-0 text-muted">方法提示</dt>
                      <dd className="text-muted">
                        {suansuanHintForType(question.type)}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onPracticeWrong}
          disabled={wrongItems.length === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-card border border-accent/40 bg-accent/10 px-4 text-sm font-medium text-accent hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-2 disabled:text-subtle"
        >
          <RotateCcw className="size-4" aria-hidden />
          重练本组错题/未作答
        </button>
        <button
          type="button"
          onClick={onPracticeAgain}
          className="inline-flex min-h-11 items-center rounded-card border border-line bg-surface px-4 text-sm text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          再练一组
        </button>
        <Link
          href="/suansuan"
          className="inline-flex min-h-11 items-center px-2 text-sm text-muted hover:text-ink"
        >
          返回速算首页
        </Link>
      </div>
      <p className="text-[11px] leading-5 text-subtle">
        「重练本组错题/未作答」只带本组的答错与未作答题目（最多 50 题），不会读取全局错题本。
      </p>
    </div>
  );
}
