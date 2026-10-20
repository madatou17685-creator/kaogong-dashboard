"use client";

import { useActionState } from "react";
import { CalendarDays, CheckCircle2 } from "lucide-react";
import { saveExamDateAction } from "@/app/(dashboard)/settings/actions";
import { cn } from "@/lib/cn";
import { INITIAL_SETTINGS_ACTION_STATE } from "@/lib/settings-action-state";

export interface ExamDateFormProps {
  examDate: string | null;
}

export function ExamDateForm({ examDate }: ExamDateFormProps) {
  const [state, formAction, pending] = useActionState(
    saveExamDateAction,
    INITIAL_SETTINGS_ACTION_STATE,
  );
  const fieldError = state.errors?.find(
    (error) => error.module === "考期" && error.field === "examDate",
  );

  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-xs text-muted">考试日期</span>
          <input
            type="date"
            name="examDate"
            defaultValue={examDate ?? ""}
            aria-invalid={fieldError !== undefined}
            className={cn(
              "w-full rounded-[6px] border bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              fieldError ? "border-negative" : "border-line",
            )}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-line px-3 py-2 text-xs text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CalendarDays className="size-3.5" aria-hidden />
          {pending ? "保存中…" : "保存考期"}
        </button>
      </div>

      <p className="text-[11px] leading-5 text-subtle">
        留空表示「考期未设置」；计划页倒计时会立即更新。改考期不会自动移动 7
        周计划，周次是静态种子。
      </p>

      {state.status === "success" ? (
        <p
          role="status"
          className="flex items-start gap-2 text-xs leading-5 text-positive"
        >
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" className="text-xs leading-5 text-negative">
          {fieldError?.message ?? state.message}
        </p>
      ) : null}
    </form>
  );
}
