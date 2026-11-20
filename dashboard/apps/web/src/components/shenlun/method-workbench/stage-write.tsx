"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import {
  buildShenlunAssembledAnswer,
  checkShenlunWorkbenchAnswer,
  checkShenlunWorkbenchSentence,
  countShenlunWorkbenchText,
  evaluateShenlunFormatChecklist,
  SHENLUN_WORKBENCH_MAX_SENTENCE,
  type ShenlunWorkbenchState,
} from "@/lib/shenlun-method-workbench-learning";
import { resolveShenlunWorkbenchAnswerForm } from "@/lib/shenlun-workbench-coaching";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";
import { writeShenlunDraftHandoff } from "@/lib/shenlun-draft-handoff";
import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchIssues,
  WorkbenchSectionTitle,
} from "@/components/shenlun/method-workbench/workbench-ui";

function writeCopy(questionType: string): {
  title: string;
  description: string;
  placeholder: string;
} {
  switch (questionType) {
    case "综合分析":
      return {
        title: "每组写一句：观点句 + 材料事实 + 分析落点",
        description:
          "先把每组写成一句话，再按「表态—分析—结论」组装；检查只提醒，不替你改，也不打分。",
        placeholder: "观点句 + 材料事实 + 一句分析。",
      };
    case "公文写作":
      return {
        title: "每组写一句：格式要素 + 关键事实 + 意义落点",
        description:
          "先按标题 / 导语 / 亮点 / 意义分组写，再组装成公文；检查只提醒，不打分。",
        placeholder: "按这一组的格式写：标题 / 导语 / 亮点 / 意义。",
      };
    case "提出对策":
      return {
        title: "每组写一句：问题 + 对策 + 落点",
        description:
          "先把每组写成一句话，再组装成答案；检查只提醒，不替你改，也不打分。",
        placeholder: "问题 + 材料里的做法 + 预期落点。",
      };
    default:
      return {
        title: "每组写一句：概括词 + 具体内容 + 成效落点",
        description:
          "先把每组写成一句话，再组装成一段话。检查只提醒，不替你改，也不打分。",
        placeholder: "概括词 + 具体做法 + 成效，一句话说完。",
      };
  }
}

export function StageWrite({
  projection,
  state,
  progress,
}: {
  projection: ShenlunWorkbenchProjection;
  state: ShenlunWorkbenchState;
  progress: ShenlunWorkbenchProgress;
}) {
  const [copied, setCopied] = useState(false);
  const group = state.group;
  const write = state.write;
  const materialTexts = useMemo(
    () =>
      projection.question.materials.flatMap((material) =>
        material.paragraphs.map((paragraph) => paragraph.text),
      ),
    [projection.question.materials],
  );
  const checks = projection.model.checks;
  const expectedForm = projection.model.audit.expected.answerForm;
  const formResolution = resolveShenlunWorkbenchAnswerForm({
    userForm: state.audit.fields.form,
    expected: expectedForm,
  });
  const form = formResolution.form;
  const copyHints = writeCopy(projection.model.questionType);
  const maxWords = projection.question.wordLimit?.max ?? null;
  const targetMin =
    maxWords !== null ? Math.round(maxWords * 0.85) : null;
  const targetMax =
    maxWords !== null ? Math.round(maxWords * 0.95) : null;
  const buckets = group.buckets;
  const sentences = write.sentences;
  const perGroupBudget =
    maxWords !== null && buckets.length > 0
      ? Math.floor(maxWords / buckets.length)
      : null;

  const setSentence = (bucketId: string, value: string): void => {
    progress.update((current) => ({
      ...current,
      write: {
        ...current.write,
        sentences: {
          ...current.write.sentences,
          [bucketId]: value.slice(0, SHENLUN_WORKBENCH_MAX_SENTENCE),
        },
      },
    }));
  };

  const assemble = (): void => {
    progress.update((current) => {
      const assembled = buildShenlunAssembledAnswer(
        current.group.buckets.map(
          (bucket) => current.write.sentences[bucket.bucketId] ?? "",
        ),
        form,
      );
      return {
        ...current,
        write: {
          ...current.write,
          assembled,
          checksRun: true,
        },
      };
    });
  };

  const copy = (): void => {
    const text = write.assembled.trim();
    if (text.length === 0) return;
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {
        setCopied(false);
      });
  };

  const sentenceIssuesByBucket = new Map(
    buckets.map((bucket) => {
      return [
        bucket.bucketId,
        checkShenlunWorkbenchSentence({
          sentence: sentences[bucket.bucketId] ?? "",
          label: bucket.label,
          materialTexts,
          checks,
          form,
        }),
      ];
    }),
  );

  const answerIssues =
    write.assembled.trim().length > 0
      ? checkShenlunWorkbenchAnswer({
          text: write.assembled,
          labels: buckets.map((bucket) => bucket.label),
          checks,
          form,
          maxWords,
          formatChecklist: checks.formatChecklist,
        })
      : [];
  const assembledCount = countShenlunWorkbenchText(write.assembled);

  const formatResults =
    write.assembled.trim().length > 0 &&
    form === "official-doc" &&
    checks.formatChecklist
      ? evaluateShenlunFormatChecklist(
          write.assembled,
          checks.formatChecklist,
        )
      : [];

  if (buckets.length === 0) {
    return (
      <WorkbenchCard data-workbench-card="write">
        <WorkbenchSectionTitle
          eyebrow="第 4 步 · 成句"
          title="先完成归并"
          description="成句按「组」来写；归并阶段至少建 3 组后再回来。"
        />
        <p className="mt-3 rounded-lg border border-dashed border-line px-3 py-2 text-xs leading-5 text-subtle">
          当前还没有分组。回到「归并」，把已选要点分到组里，并给每组一个概括词。
        </p>
      </WorkbenchCard>
    );
  }

  return (
    <WorkbenchCard data-workbench-card="write">
      <WorkbenchSectionTitle
        eyebrow="第 4 步 · 成句"
        title={copyHints.title}
        description={copyHints.description}
        aside={
          <WorkbenchBadge tone={write.assembled.length > 0 ? "positive" : "line"}>
            已组装 {write.assembled.length > 0 ? "是" : "否"}
          </WorkbenchBadge>
        }
      />

      {formResolution.note ? (
        <p
          data-workbench-form-note
          className={`mt-2 rounded-lg border px-3 py-2 text-2xs leading-4 ${
            formResolution.conflict
              ? "border-warning/40 bg-warning/10 text-warning"
              : "border-line bg-surface-2 text-subtle"
          }`}
        >
          {formResolution.note}
        </p>
      ) : null}

      <div className="mt-3 space-y-3">
        {buckets.map((bucket, index) => {
          const value = sentences[bucket.bucketId] ?? "";
          const issues = sentenceIssuesByBucket.get(bucket.bucketId) ?? [];
          return (
            <WorkbenchInner key={bucket.bucketId}>
              <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                <p className="text-xs font-medium text-ink">
                  {index + 1}. {bucket.label || "未命名组"}
                </p>
                <span className="text-2xs text-subtle num">
                  {countShenlunWorkbenchText(value)} 字
                  {perGroupBudget !== null
                    ? ` · 本组建议 ≤ ${perGroupBudget}`
                    : ""}
                </span>
              </div>
              <textarea
                value={value}
                onChange={(event) =>
                  setSentence(bucket.bucketId, event.target.value)
                }
                rows={3}
                placeholder={copyHints.placeholder}
                className="mt-1.5 w-full resize-y rounded-lg border border-line bg-surface px-2.5 py-2 text-[13px] leading-6 text-ink placeholder:text-subtle focus:border-accent/60"
              />
              <div className="mt-1.5">
                <WorkbenchIssues
                  issues={issues}
                  emptyLabel="这句没有明显的结构问题；仍要自己核对本组是否踩到采分点。"
                />
              </div>
            </WorkbenchInner>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <WorkbenchButton
          variant="primary"
          onClick={assemble}
          data-workbench-action="assemble-answer"
        >
          组装成一段话
        </WorkbenchButton>
        <span className="text-2xs text-subtle">
          形式要求：{checks.formRequirement}
        </span>
      </div>

      {write.assembled.trim().length > 0 ? (
        <div className="mt-3 space-y-2" data-workbench-assembled>
          <WorkbenchInner>
            <div className="flex flex-wrap items-baseline justify-between gap-1.5">
              <p className="text-xs font-medium text-ink">我的答案</p>
              <span
                className={`text-2xs num ${
                  maxWords !== null && assembledCount > maxWords
                    ? "text-negative"
                    : targetMin !== null && assembledCount < targetMin
                      ? "text-warning"
                      : "text-subtle"
                }`}
              >
                {assembledCount}
                {maxWords !== null ? ` / ${maxWords}` : ""} 字
              </span>
            </div>
            {targetMin !== null && targetMax !== null ? (
              <p className="mt-1 text-2xs leading-4 text-subtle num">
                方法建议写满上限的 85%–95%：{targetMin}–{targetMax} 字
              </p>
            ) : null}
            <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-6 text-ink">
              {write.assembled}
            </p>
            <div className="mt-2">
              <WorkbenchIssues
                issues={answerIssues}
                emptyLabel="没有触发结构提醒；提交后仍要按采分点逐点自评。"
              />
            </div>
            {maxWords !== null && assembledCount > 0 ? (
              <p
                data-workbench-word-target
                className={`mt-1 text-2xs leading-4 ${
                  assembledCount > maxWords
                    ? "text-negative"
                    : targetMin !== null && assembledCount < targetMin
                      ? "text-warning"
                      : "text-positive"
                }`}
              >
                {assembledCount > maxWords
                  ? `超出上限 ${assembledCount - maxWords} 字，先删重复细节。`
                  : targetMin !== null && assembledCount < targetMin
                    ? `比 85% 下限少 ${targetMin - assembledCount} 字，考虑补一条细节。`
                    : "在方法建议区间内。"}
              </p>
            ) : null}
          </WorkbenchInner>

          {form === "official-doc" && formatResults.length > 0 ? (
            <div data-workbench-format-check>
              <WorkbenchInner>
                <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                  <p className="text-xs font-medium text-ink">公文格式自检</p>
                  <span className="text-2xs text-subtle">
                    关键词检测，不是格式分
                  </span>
                </div>
                <ul className="mt-1.5 space-y-1">
                  {formatResults.map((result) => (
                    <li
                      key={result.item.label}
                      className="flex items-start gap-1.5 text-xs leading-5"
                    >
                      <WorkbenchBadge
                        tone={
                          result.matched
                            ? "positive"
                            : result.item.required
                              ? "warning"
                              : "line"
                        }
                      >
                        {result.matched
                          ? "已出现"
                          : result.item.required
                            ? "未检测到"
                            : "可选"}
                      </WorkbenchBadge>
                      <span className="min-w-0 flex-1 text-muted">
                        {result.item.label}
                        {result.matchedKeyword
                          ? ` · 命中「${result.matchedKeyword}」`
                          : ""}
                        {result.item.note ? ` · ${result.item.note}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </WorkbenchInner>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            <WorkbenchButton
              variant="secondary"
              onClick={copy}
              data-workbench-action="copy-answer"
            >
              {copied ? "已复制" : "复制答案"}
            </WorkbenchButton>
            <Link
              href={`/shenlun/q/${projection.question.paperId}/${projection.question.questionId}`}
              prefetch={false}
              data-workbench-action="handoff"
              onClick={() => {
                const text = write.assembled.trim();
                if (text.length === 0) return;
                writeShenlunDraftHandoff({
                  questionKey: projection.question.questionKey,
                  paperId: projection.question.paperId,
                  questionId: projection.question.questionId,
                  text,
                  methodVersion: projection.methodVersion,
                  createdAt: Date.now(),
                });
              }}
              className="inline-flex min-h-9 items-center rounded-md border border-accent/50 bg-accent px-3 text-xs text-mark-ink hover:bg-accent/90"
            >
              去作答页填入草稿
            </Link>
            <span className="text-2xs text-subtle">
              工作台不会自动提交；到作答页确认后再提交。
            </span>
          </div>
        </div>
      ) : null}

      <div className="mt-3 space-y-2">
        <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
            看句式参考（不是模板，别整段背）
          </summary>
          <p className="mt-1.5 text-xs leading-5 text-muted">
            {projection.model.shapes[0]?.sentencePattern ??
              "按「概括词 + 具体内容」写，条与条句式统一。"}
          </p>
        </details>
        <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
            本题常见写句陷阱（{projection.model.commonTraps.length} 条）
          </summary>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-muted">
            {projection.model.commonTraps.map((trap) => (
              <li key={trap}>{trap}</li>
            ))}
          </ul>
        </details>
      </div>
    </WorkbenchCard>
  );
}
