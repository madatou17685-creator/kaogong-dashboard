"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { saveBlueprintAction } from "@/app/(dashboard)/settings/actions";
import { cn } from "@/lib/cn";
import {
  INITIAL_SETTINGS_ACTION_STATE,
  type SettingsActionState,
} from "@/lib/settings-action-state";

export interface BlueprintFormRow {
  module: string;
  parentModule: string | null;
  questionCount: number;
  targetAccuracy: number;
  sortOrder: number;
  note: string | null;
}

export interface BlueprintFormProps {
  rows: BlueprintFormRow[];
  totalQuestions: number;
}

interface RowValue {
  questionCount: string;
  targetAccuracy: string;
}

function fieldError(
  state: SettingsActionState,
  module: string,
  field: "questionCount" | "targetAccuracy",
): string | null {
  const error = state.errors?.find(
    (item) =>
      item.module === module &&
      (item.field === field || item.field === "module"),
  );
  return error?.message ?? null;
}

/**
 * 蓝图编辑表（T4.9）。
 *
 * 模块名/父子关系只读；只允许改题量与目标正确率。
 * 客户端只做即时合计提示，权威校验在 collector writer 内。
 */
export function BlueprintForm({ rows, totalQuestions }: BlueprintFormProps) {
  const [state, formAction, pending] = useActionState(
    saveBlueprintAction,
    INITIAL_SETTINGS_ACTION_STATE,
  );
  const [values, setValues] = useState<RowValue[]>(() =>
    rows.map((row) => ({
      questionCount: String(row.questionCount),
      targetAccuracy: String(row.targetAccuracy),
    })),
  );

  const topRows = rows.filter((row) => row.parentModule === null);
  const hasChildren = rows.some((row) => row.parentModule !== null);
  const showNote = rows.some(
    (row) => row.note !== null && row.note.trim() !== "",
  );
  const topSum = topRows.reduce((sum, row) => {
    const index = rows.indexOf(row);
    const value = Number(values[index]?.questionCount ?? "");
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);

  const update = (
    index: number,
    field: keyof RowValue,
    value: string,
  ): void => {
    setValues((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };

  return (
    <form action={formAction} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted">
          一级合计{" "}
          <span
            className={cn(
              "font-medium num",
              topSum === totalQuestions ? "text-positive" : "text-negative",
            )}
          >
            {topSum} / {totalQuestions}
          </span>
          {hasChildren ? (
            <>
              <span className="mx-1 text-subtle">·</span>
              子行合计必须 ≤ 父行
            </>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Save className="size-3.5" aria-hidden />
          {pending ? "保存中…" : "保存蓝图"}
        </button>
      </div>

      {state.status === "success" ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-control border border-positive/25 bg-positive-soft px-3 py-2 text-xs leading-5 text-positive"
        >
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      ) : null}

      {state.status === "error" ? (
        <div
          role="alert"
          className="rounded-control border border-negative/25 bg-negative-soft px-3 py-2 text-xs leading-5 text-negative"
        >
          {state.message ?? "保存失败，未写入"}
        </div>
      ) : null}

      <p className="mb-2 text-xs leading-5 text-subtle">
        目标正确率是模块级蓝图目标；计划页 Top3 的缺口按报告考点目标计算，二者不混用。
      </p>

      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-sm sm:min-w-[560px] sm:table-auto">
          <caption className="sr-only">
            蓝图模块题量与模块级目标正确率；计划页 Top3 缺口按报告考点目标计算，二者不混用。
          </caption>
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th scope="col" className="py-2 pr-2 font-medium">模块</th>
              <th scope="col" className="w-20 py-2 pr-2 text-right font-medium sm:w-24">
                题量
              </th>
              <th scope="col" className="w-20 py-2 text-right font-medium sm:w-24">
                目标（模块级）
              </th>
              {showNote ? (
                <th scope="col" className="hidden w-56 py-2 pl-3 font-medium sm:table-cell">
                  说明
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const qError = fieldError(state, row.module, "questionCount");
              const tError = fieldError(state, row.module, "targetAccuracy");
              return (
                <tr
                  key={row.module}
                  className="border-b border-line/70 align-top last:border-b-0"
                >
                  <td className="py-2 pr-2">
                    <span
                      className={cn(
                        "text-ink",
                        row.parentModule === null
                          ? "font-medium"
                          : "pl-4 text-muted",
                      )}
                    >
                      {row.parentModule !== null ? "└ " : ""}
                      {row.module}
                    </span>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      name={`questionCount:${row.module}`}
                      value={values[index]?.questionCount ?? ""}
                      onChange={(event) =>
                        update(index, "questionCount", event.target.value)
                      }
                      aria-label={`${row.module} 题量`}
                      aria-invalid={qError !== null}
                      className={cn(
                        "w-full rounded-control border bg-canvas/50 px-2.5 py-1 text-right num text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        qError ? "border-negative" : "border-line",
                      )}
                    />
                    {qError ? (
                      <p className="mt-0.5 text-2xs leading-4 text-negative">
                        {qError}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        name={`targetAccuracy:${row.module}`}
                        value={values[index]?.targetAccuracy ?? ""}
                        onChange={(event) =>
                          update(index, "targetAccuracy", event.target.value)
                        }
                        aria-label={`${row.module} 目标正确率`}
                        aria-invalid={tError !== null}
                        className={cn(
                          "w-full rounded-control border bg-canvas/50 px-2.5 py-1 text-right num text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          tError ? "border-negative" : "border-line",
                        )}
                      />
                      <span className="shrink-0 text-xs text-subtle">%</span>
                    </div>
                    {tError ? (
                      <p className="mt-0.5 text-2xs leading-4 text-negative">
                        {tError}
                      </p>
                    ) : null}
                  </td>
                  {showNote ? (
                    <td
                      className="hidden py-2 pl-3 text-xs leading-5 text-subtle sm:table-cell"
                      title={row.note ?? undefined}
                    >
                      {row.note ?? "—"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs leading-5 text-subtle">
        只允许改题量与目标正确率；模块名和父子关系只读。保存时由 collector
        再校验一次：一级 Σ={totalQuestions}
        {hasChildren ? "、子 Σ≤父" : ""}、target 0–100。
      </p>
    </form>
  );
}
