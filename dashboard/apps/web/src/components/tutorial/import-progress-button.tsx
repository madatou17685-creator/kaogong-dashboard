"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, Upload, X } from "lucide-react";
import { readStoredProgress } from "@/components/tutorial/use-tutorial-progress";
import { readStoredShenlunProgress } from "@/components/tutorial/use-shenlun-progress";
import { readStoredDrillProgress } from "@/components/tutorial/drill-storage";
import { buildTutorialProgressExport } from "@/lib/tutorial-progress-export";
import {
  buildTutorialImportPlan,
  parseTutorialProgressEnvelope,
  type TutorialImportEnvelope,
  type TutorialImportPlan,
} from "@/lib/tutorial-progress-import";
import { tutorialProgressKey } from "@/components/tutorial/use-tutorial-progress";
import { DRILL_TUTORIAL_KEYS, drillStorageKey } from "@/lib/tutorial-drill";

/**
 * 教程进度导入（M34.4；M61.3 扩训练场 drills）
 *
 * 流程：选文件 → 校验信封 → preview（不写盘）→ 确认 → 下载备份 →
 * merge 写回 `kg:tutorial:v1:{key}` 与 `kg:tutorial-drill:v1:{key}` → 刷新页面。
 * 坏 JSON / 坏信封 / 条目不是对象时只显示错误，不写 localStorage。
 * 只 merge，不 replace；shenlun 字段不应用。
 */

function backupFilename(at: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `tutorial-progress-backup-${at.getFullYear()}${pad(at.getMonth() + 1)}` +
    `${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}` +
    `${pad(at.getSeconds())}.json`
  );
}

function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildBackupPayload(tutorialKeys: readonly string[]): Record<string, unknown> {
  const tutorials = Object.fromEntries(
    tutorialKeys
      .filter((key) => key !== "shenlun")
      .map((key) => [key, readStoredProgress(key)]),
  );
  const drills = Object.fromEntries(
    DRILL_TUTORIAL_KEYS.filter((key) => tutorialKeys.includes(key)).map(
      (key) => [key, readStoredDrillProgress(key)],
    ),
  );
  const shenlun = tutorialKeys.includes("shenlun")
    ? readStoredShenlunProgress()
    : null;
  return buildTutorialProgressExport({
    tutorials,
    drills,
    shenlun: shenlun
      ? {
          storageKey: "kg:shenlun:v1",
          progress: shenlun.progress,
          error: shenlun.error,
        }
      : null,
    exportedAt: new Date().toISOString(),
  });
}

export function ImportProgressButton({
  tutorials,
}: {
  tutorials: ReadonlyArray<{ key: string; title: string }>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<TutorialImportEnvelope | null>(null);
  const [plan, setPlan] = useState<TutorialImportPlan | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("aria-hidden"));
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  const reset = () => {
    setEnvelope(null);
    setPlan(null);
    setError(null);
    setFileName(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setFileName(file.name);
    const raw = await file.text();
    const parsed = parseTutorialProgressEnvelope(raw);
    if (!parsed.ok) {
      setError(parsed.error);
      setOpen(true);
      return;
    }
    const currentByKey: Record<string, ReturnType<typeof readStoredProgress>> = {};
    for (const tutorial of tutorials) {
      currentByKey[tutorial.key] = readStoredProgress(tutorial.key);
    }
    const currentDrillByKey: Record<
      string,
      ReturnType<typeof readStoredDrillProgress>
    > = {};
    for (const key of DRILL_TUTORIAL_KEYS) {
      if (tutorials.some((tutorial) => tutorial.key === key)) {
        currentDrillByKey[key] = readStoredDrillProgress(key);
      }
    }
    const nextPlan = buildTutorialImportPlan({
      currentByKey,
      currentDrillByKey,
      envelope: parsed.envelope,
      tutorials,
    });
    if (nextPlan.previews.length === 0 && nextPlan.drillPreviews.length === 0) {
      setError(
        nextPlan.unknownKeys.length > 0 || nextPlan.unknownDrillKeys.length > 0
          ? `没有可导入的已知教程；未知 key：${[...nextPlan.unknownKeys, ...nextPlan.unknownDrillKeys].join("、")}`
          : "文件里没有可导入的教程进度",
      );
      setOpen(true);
      return;
    }
    setEnvelope(parsed.envelope);
    setPlan(nextPlan);
    setOpen(true);
  };

  const confirm = () => {
    if (!envelope || !plan) return;
    const keys = tutorials.map((tutorial) => tutorial.key);
    // 先备份当前进度（含训练场与申论，若在列表内），再写合并结果。
    downloadJson(backupFilename(new Date()), buildBackupPayload(keys));
    try {
      for (const [key, progress] of Object.entries(plan.merged)) {
        window.localStorage.setItem(
          tutorialProgressKey(key),
          JSON.stringify(progress),
        );
      }
      for (const [key, drill] of Object.entries(plan.mergedDrills)) {
        window.localStorage.setItem(drillStorageKey(key), JSON.stringify(drill));
      }
      window.location.reload();
    } catch {
      setError("写入 localStorage 失败，进度未全部保存；备份已下载。");
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="选择进度 JSON 文件"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void onFile(file);
        }}
      />
      <button
        type="button"
        onClick={() => {
          reset();
          inputRef.current?.click();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
      >
        <Upload className="size-3" aria-hidden />
        导入进度 JSON
      </button>

      {open ? (
        <div className="fixed inset-0 z-[65] flex items-start justify-center px-4 pt-[10vh]">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="导入进度预览"
            className="relative max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-card border border-line bg-canvas"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {error ? "导入失败" : "导入预览"}
                </p>
                <p className="truncate text-2xs text-subtle">
                  {fileName ?? "未选择文件"}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭导入预览"
                className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <div className="max-h-[58vh] overflow-y-auto px-4 py-3">
              {error ? (
                <div
                  data-import-error
                  className="flex items-start gap-2 rounded-card border border-negative/30 bg-negative/10 px-3 py-2 text-xs leading-5 text-negative"
                  role="status"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <p>
                    {error}
                    <span className="mt-1 block text-muted">
                      未写入任何 localStorage；本地进度未改变。
                    </span>
                  </p>
                </div>
              ) : plan ? (
                <div className="space-y-3">
                  <p className="text-xs leading-5 text-muted">
                    只合并、不替换；时间戳较新者保留，收藏/书签取并集，
                    尝试记录按作答时间合并后保留第 1 条 + 最近 19 条。
                    训练场记录按题目+时间合并，保留最近 500 次作答 / 50 次套题。
                    确认后会先下载当前进度备份，再写回本机并刷新页面。
                  </p>

                  <div className="space-y-2">
                    {plan.previews.map((preview) => (
                      <section
                        key={preview.tutorialKey}
                        data-import-preview-key={preview.tutorialKey}
                        className="rounded-card border border-line bg-surface px-3 py-2"
                      >
                        <p className="text-xs font-medium text-ink">
                          {preview.tutorialTitle}
                        </p>
                        <p className="mt-1 text-2xs leading-5 num text-muted">
                          页 {preview.localPages} → {preview.importedPages} ·
                          已答 {preview.localAnswers} → {preview.importedAnswers} ·
                          尝试 {preview.localAttempts} → {preview.importedAttempts} ·
                          笔记 {preview.localNotes} → {preview.importedNotes}
                        </p>
                        <p className="mt-0.5 text-2xs leading-5 num text-subtle">
                          导入较新 {preview.importedNewer} · 本地较新{" "}
                          {preview.localNewer} · 仅本地 {preview.localOnly} · 仅导入{" "}
                          {preview.importedOnly}
                        </p>
                      </section>
                    ))}
                  </div>

                  {plan.drillPreviews.length > 0 ? (
                    <div className="space-y-2">
                      {plan.drillPreviews.map((drill) => (
                        <section
                          key={`drill-${drill.tutorialKey}`}
                          data-import-drill-preview-key={drill.tutorialKey}
                          className="rounded-card border border-line bg-surface px-3 py-2"
                        >
                          <p className="text-xs font-medium text-ink">
                            {drill.tutorialTitle} · 训练场
                          </p>
                          <p className="mt-1 text-2xs leading-5 num text-muted">
                            作答 {drill.localAttempts} → {drill.importedAttempts} ·
                            套题 {drill.localRuns} → {drill.importedRuns}
                          </p>
                        </section>
                      ))}
                    </div>
                  ) : null}

                  {plan.unknownDrillKeys.length > 0 ? (
                    <p className="rounded-card border border-warning/30 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning">
                      忽略未知训练场 key：{plan.unknownDrillKeys.join("、")}
                    </p>
                  ) : null}
                  {plan.unknownKeys.length > 0 ? (
                    <p
                      data-import-unknown
                      className="rounded-card border border-warning/30 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning"
                    >
                      忽略未知 tutorialKey：{plan.unknownKeys.join("、")}
                    </p>
                  ) : null}
                  <p className="text-2xs leading-5 text-subtle">
                    申论字段（shenlun）保留在备份里，但本轮不导入、不覆盖申论作答。
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-2.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md px-2.5 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
              >
                取消
              </button>
              {plan && !error ? (
                <button
                  type="button"
                  data-import-confirm
                  onClick={confirm}
                  className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-xs font-medium text-accent"
                >
                  <Download className="size-3" aria-hidden />
                  下载备份并合并
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
