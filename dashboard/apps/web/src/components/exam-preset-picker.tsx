"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Compass } from "lucide-react";
import { EXAM_PRESETS, type ExamPresetId } from "@kg/db/exam-presets";
import { applyExamPresetAction } from "@/app/(dashboard)/settings/actions";
import { cn } from "@/lib/cn";
import { INITIAL_SETTINGS_ACTION_STATE } from "@/lib/settings-action-state";

export interface ExamPresetPickerProps {
  currentBlueprintName: string;
  currentTotalQuestions: number;
}

export function ExamPresetPicker({
  currentBlueprintName,
  currentTotalQuestions,
}: ExamPresetPickerProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    applyExamPresetAction,
    INITIAL_SETTINGS_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [router, state.status]);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {EXAM_PRESETS.map((preset) => {
          const presetId: ExamPresetId = preset.id;
          const active =
            currentBlueprintName === preset.name &&
            currentTotalQuestions === preset.totalQuestions;
          return (
            <form key={preset.id} action={formAction} className="min-w-0">
              <input type="hidden" name="presetId" value={presetId} />
              <button
                type="submit"
                disabled={pending || active}
                aria-pressed={active}
                className={cn(
                  "riso-card-sm flex h-full w-full flex-col justify-between p-3.5 text-left transition-[transform,box-shadow,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  active
                    ? "bg-riso-butter/35 text-ink"
                    : "bg-surface text-ink hover:bg-surface-2/80 disabled:opacity-60",
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex min-w-0 items-start gap-1.5 text-xs font-medium leading-snug text-ink">
                      <Compass className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                      <span>{preset.name}</span>
                    </span>
                    {active ? (
                      <span className="shrink-0 whitespace-nowrap rounded-full border border-line-strong bg-accent px-2 py-0.5 text-2xs font-semibold text-accent-ink">
                        当前
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-2xs leading-4 text-muted">
                    {preset.description}
                  </p>
                </div>
                <p className="mt-2.5 text-2xs num text-subtle">
                  默认申论：{preset.defaultShenlunProvince} · {preset.modules.length} 行配置
                </p>
              </button>
            </form>
          );
        })}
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
        <p
          role="alert"
          className="rounded-control border border-negative/25 bg-negative-soft px-3 py-2 text-xs leading-5 text-negative"
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
