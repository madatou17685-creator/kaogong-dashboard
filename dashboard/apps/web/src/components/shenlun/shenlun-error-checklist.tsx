"use client";

import { useState } from "react";
import type { RawShenlunErrorChecklistBlock } from "@kg/tutorial";
import {
  SHENLUN_ERROR_CAUSES,
  type ShenlunErrorCause,
} from "@/lib/shenlun-learning";
import { SHENLUN_ERROR_CAUSE_LABELS } from "@/lib/shenlun-labels";
import {
  getShenlunHubErrorSeverity,
  shenlunHubErrorKey,
} from "@/lib/shenlun-hub-storage";
import { useShenlunHubErrors } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import {
  CopyBackupButton,
  HubSaveStatus,
  HubStorageError,
} from "@/components/shenlun-hub/storage-controls";
import { ShenlunMethodPendingCard } from "@/components/shenlun/shenlun-method-pending";
import { useShenlunProvince } from "@/components/shenlun/shenlun-province-context";

const SEVERITY_TONE: Record<string, string> = {
  initial: "border-line bg-surface-2 text-muted",
  recurring: "border-warning/40 bg-warning/10 text-warning",
  stubborn: "border-negative/40 bg-negative/10 text-negative",
};

/**
 * slm-16 错题勾选表单（M19.5）
 *
 * 勾选 = 首次记录（occurrences=1）；改归因/备注不累加；
 * 「再次出现」才 +1；取消勾选/撤销 = 删除误记，不保留虚假次数。
 * 只读 block 的 A–H 定义，不在这里复制分类。
 */
function JiangsuErrorChecklist({
  block,
}: {
  block: RawShenlunErrorChecklistBlock;
}) {
  const errors = useShenlunHubErrors(block.paperId);
  const [questionId, setQuestionId] = useState(
    () => block.questions[0]?.questionId ?? "",
  );
  const selectedQuestion =
    block.questions.find((question) => question.questionId === questionId) ??
    block.questions[0] ??
    null;

  const activeQuestionId = selectedQuestion?.questionId ?? questionId;
  const entries = block.categories.flatMap((category) =>
    category.items.map((item) => ({
      category,
      item,
      key: shenlunHubErrorKey(block.paperId, activeQuestionId, item.code),
    })),
  );
  const recorded = entries.flatMap(({ key, item }) => {
    const entry = errors.value.entries[key];
    return entry ? [{ item, entry }] : [];
  });
  const recurring = recorded.filter(
    ({ entry }) => getShenlunHubErrorSeverity(entry.occurrences) === "recurring",
  ).length;
  const stubborn = recorded.filter(
    ({ entry }) => getShenlunHubErrorSeverity(entry.occurrences) === "stubborn",
  ).length;

  if (!errors.ready) {
    return (
      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <div className="h-4 w-40 animate-pulse rounded-md bg-surface-2" />
        <div className="mt-3 h-20 animate-pulse rounded-md bg-surface-2" />
        <p className="mt-2 text-xs text-subtle">正在读取本机错题记录…</p>
      </section>
    );
  }

  return (
    <section
      data-shenlun-error-checklist
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <p className="text-xs tracking-wide text-accent">本机训练记录</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            {block.title}
          </h2>
          <p className="mt-1 text-xs leading-5 text-subtle">
            只保存在本机浏览器，不进入行测错题本，不计算正确率或预测分。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HubSaveStatus state={errors.saveState} savedAt={errors.savedAt} />
          <CopyBackupButton
            getText={errors.exportJson}
            onBefore={errors.flush}
            label="复制错题备份"
          />
        </div>
      </div>

      {errors.storageError ? (
        <HubStorageError
          message={errors.storageError}
          onRetry={errors.retrySave}
          onDismiss={errors.dismissError}
        />
      ) : null}

      <div className="mt-3">
        <p className="text-xs font-medium text-muted">错题属于哪一题</p>
        <div
          role="group"
          aria-label="错题所属题目"
          className="mt-1.5 flex flex-wrap gap-1.5"
        >
          {block.questions.map((question) => {
            const selected = question.questionId === activeQuestionId;
            return (
              <button
                key={question.questionId}
                type="button"
                aria-pressed={selected}
                onClick={() => setQuestionId(question.questionId)}
                className={`rounded-md border px-2 py-1 text-2xs ${
                  selected
                    ? "border-accent/50 bg-accent/10 text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink"
                }`}
              >
                {question.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-2xs leading-4 text-subtle">
          本题已记录{" "}
          <span className="num text-ink">{recorded.length}</span> 条 ·
          复发 <span className="num text-warning">{recurring}</span> ·
          顽固 <span className="num text-negative">{stubborn}</span>
        </p>
      </div>

      {block.retiredCodes.length > 0 ? (
        <div className="mt-3 rounded-md border border-line bg-surface-2 px-2.5 py-2 text-2xs leading-5 text-subtle">
          {block.retiredCodes.map((retired) => (
            <p key={retired.code}>
              <span className="font-medium text-muted">
                {retired.code} 已并入 {retired.mergedInto}
              </span>
              ：{retired.reason} 不可勾选、不可独立计数。
            </p>
          ))}
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {block.categories.map((category) => (
          <fieldset
            key={category.code}
            className="min-w-0 rounded-lg border border-line bg-surface-2/40 p-3"
          >
            <legend className="px-1 text-xs font-medium text-ink">
              {category.code} · {category.title}
            </legend>
            <ul className="mt-1 space-y-2">
              {category.items.map((item) => {
                const key = shenlunHubErrorKey(
                  block.paperId,
                  activeQuestionId,
                  item.code,
                );
                const entry = errors.value.entries[key];
                const checked = entry !== undefined;
                const severity = entry
                  ? getShenlunHubErrorSeverity(entry.occurrences)
                  : "initial";
                return (
                  <li
                    key={item.code}
                    className={`rounded-md border px-2 py-1.5 ${
                      checked
                        ? "border-accent/30 bg-surface"
                        : "border-line bg-surface"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-ink">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          if (event.target.checked) {
                            errors.record(activeQuestionId, item.code, {
                              cause: null,
                              note: "",
                            });
                          } else {
                            errors.remove(activeQuestionId, item.code);
                          }
                        }}
                        className="mt-1 size-3.5 shrink-0 accent-accent"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium num text-muted">
                          {item.code}
                        </span>{" "}
                        {item.label}
                      </span>
                    </label>

                    {entry ? (
                      <div className="mt-1.5 space-y-1.5 border-t border-line pt-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                          <span
                            className={`rounded-[3px] border px-1 py-0.5 ${SEVERITY_TONE[severity] ?? SEVERITY_TONE.initial}`}
                          >
                            {severity === "initial"
                              ? "初现"
                              : severity === "recurring"
                                ? "复发"
                                : "顽固"}{" "}
                            · 第 <span className="num">{entry.occurrences}</span> 次
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              errors.confirm(activeQuestionId, item.code)
                            }
                            className="rounded-[3px] border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-warning hover:bg-warning/15"
                          >
                            再次出现 +1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              errors.remove(activeQuestionId, item.code)
                            }
                            className="rounded-[3px] border border-line px-1.5 py-0.5 text-subtle hover:text-negative"
                          >
                            撤销本条
                          </button>
                        </div>

                        <label className="block text-2xs text-subtle">
                          归因
                          <select
                            aria-label={`${item.code} 归因`}
                            value={entry.cause ?? ""}
                            onChange={(event) =>
                              errors.update(activeQuestionId, item.code, {
                                cause:
                                  event.target.value === ""
                                    ? null
                                    : (event.target.value as ShenlunErrorCause),
                              })
                            }
                            className="mt-0.5 w-full rounded-[3px] border border-line bg-surface-2 px-1.5 py-1 text-2xs text-ink focus:border-accent/60"
                          >
                            <option value="">未归因</option>
                            {SHENLUN_ERROR_CAUSES.map((cause) => (
                              <option key={cause} value={cause}>
                                {SHENLUN_ERROR_CAUSE_LABELS[cause]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block text-2xs text-subtle">
                          备注 / 改进动作
                          <input
                            aria-label={`${item.code} 备注`}
                            type="text"
                            value={entry.note}
                            onChange={(event) =>
                              errors.update(activeQuestionId, item.code, {
                                note: event.target.value,
                              })
                            }
                            placeholder="例如：每条概括词控制在 4–6 字"
                            className="mt-0.5 w-full rounded-[3px] border border-line bg-surface-2 px-1.5 py-1 text-2xs text-ink focus:border-accent/60"
                          />
                        </label>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ))}
      </div>

      <p className="mt-3 border-t border-line pt-2 text-2xs leading-5 text-subtle">
        改归因、改备注、切换题号都不会累加次数；只有点「再次出现」才 +1。
        取消勾选或点「撤销本条」会删除该条记录，不保留虚假复发次数。
      </p>
    </section>
  );
}

/**
 * 省份门禁（M62.3）：A–H 错题本只覆盖 2025 江苏 A；
 * 浙江视图只渲染待补说明，不调用任何写入 hook。
 */
export function ShenlunErrorChecklistBlock({
  block,
}: {
  block: RawShenlunErrorChecklistBlock;
}) {
  const province = useShenlunProvince();
  if (province !== "jiangsu-a") {
    return (
      <ShenlunMethodPendingCard
        testId="error-book"
        title="浙江 A 错因记录待补"
        description="A–H 分类当前只覆盖 2025 江苏 A 卷；浙江错题录入尚未接入，这里只显示说明，不会写入江苏数据。"
      />
    );
  }
  return <JiangsuErrorChecklist block={block} />;
}
