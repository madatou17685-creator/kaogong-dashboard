"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, Upload } from "lucide-react";
import { formatInt } from "@/lib/format";

interface PendingBackupPreview {
  fileName: string;
  exportedAt: string | null;
  payload: Record<string, unknown>;
  counts: {
    lessons: number;
    questions: number;
    attempts: number;
    notes: number;
    shenlun: number;
    qbank: number;
    suansuan: number;
    examPrefs: number;
  };
}

function arrayLen(obj: Record<string, unknown>, key: string): number {
  const value = obj[key];
  return Array.isArray(value) ? value.length : 0;
}

function summarizeBackupPayload(
  fileName: string,
  raw: unknown,
): PendingBackupPreview | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const exportedAt =
    typeof obj.exportedAt === "string" && obj.exportedAt.trim().length > 0
      ? obj.exportedAt
      : null;

  return {
    fileName,
    exportedAt,
    payload: obj,
    counts: {
      lessons: arrayLen(obj, "lessonProgress"),
      questions: arrayLen(obj, "questionStates"),
      attempts: arrayLen(obj, "questionAttempts"),
      notes: arrayLen(obj, "userNotes") + arrayLen(obj, "userAnnotations"),
      shenlun:
        arrayLen(obj, "shenlunAttempts") +
        arrayLen(obj, "shenlunReviews") +
        arrayLen(obj, "shenlunAiFeedback") +
        arrayLen(obj, "shenlunAnnotations") +
        arrayLen(obj, "shenlunEssayAssets"),
      qbank: arrayLen(obj, "qbankSessions"),
      suansuan: arrayLen(obj, "suansuanRuns") + arrayLen(obj, "suansuanState"),
      examPrefs: arrayLen(obj, "userExamPrefs"),
    },
  };
}

export function LearningBackupPanel() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pending, setPending] = useState<PendingBackupPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/learning?mode=export", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const jsonText = await res.text();
      const blob = new Blob([jsonText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kaogong-learning-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage("已导出全库 JSON 备份文件，建议妥善保存在云盘或移动硬盘。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "导出失败，请稍后重试");
    } finally {
      setExporting(false);
    }
  };

  const handleSelectFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setMessage(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const preview = summarizeBackupPayload(file.name, parsed);
      if (!preview) {
        throw new Error("文件内容不是合法的学习备份 JSON 对象");
      }
      setPending(preview);
    } catch (err) {
      setPending(null);
      setError(
        err instanceof Error ? err.message : "解析备份文件失败，请确认文件格式",
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pending) return;
    setImporting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import-backup",
          payload: pending.payload,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        imported?: Record<string, number>;
      };
      if (!res.ok || !json.ok || !json.imported) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      const counts = json.imported;
      const shenlunTotal =
        (counts.shenlunAttempts ?? 0) +
        (counts.shenlunReviews ?? 0) +
        (counts.shenlunAiFeedback ?? 0) +
        (counts.shenlunAnnotations ?? 0) +
        (counts.shenlunEssayAssets ?? 0);
      const qbankTotal = counts.qbankSessions ?? 0;
      const suansuanTotal = counts.suansuanRuns ?? 0;
      const examPrefsTotal = counts.userExamPrefs ?? 0;
      const segments = [
        `课时 ${formatInt(counts.lessonProgress ?? 0)} 条`,
        `题目状态 ${formatInt(counts.questionStates ?? 0)} 条`,
        `答题历史 ${formatInt(counts.questionAttempts ?? 0)} 条`,
        `笔记批注 ${formatInt((counts.userNotes ?? 0) + (counts.userAnnotations ?? 0))} 条`,
      ];
      if (shenlunTotal > 0) {
        segments.push(`申论记录 ${formatInt(shenlunTotal)} 条`);
      }
      if (qbankTotal > 0) {
        segments.push(`独立题库 ${formatInt(qbankTotal)} 场`);
      }
      if (suansuanTotal > 0) {
        segments.push(`速算记录 ${formatInt(suansuanTotal)} 组`);
      }
      if (examPrefsTotal > 0) {
        segments.push(`考情偏好 ${formatInt(examPrefsTotal)} 条`);
      }
      setMessage(`已合并恢复「${pending.fileName}」：${segments.join("、")}。`);
      setPending(null);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "恢复备份失败，请确认文件格式",
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs leading-5 text-muted">
        导出内容覆盖行测教程课时/错题/笔记批注、申论作答/自批/AI 复盘/素材、独立题库刷题记录与速算练习记录。仅在本机处理，不上传云端，也不影响粉笔同步数据。
      </p>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting || importing}
          className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          <Download className="size-3.5" aria-hidden />
          {exporting ? "正在导出..." : "导出全库备份（JSON）"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => void handleSelectFile(event)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={exporting || importing}
          className="riso-tool tap-control inline-flex min-h-10 items-center gap-1.5 px-4 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          <Upload className="size-3.5" aria-hidden />
          选择备份文件恢复
        </button>
      </div>

      {pending ? (
        <div
          role="region"
          aria-label="确认恢复备份"
          className="rounded-control border-2 border-line-strong bg-surface-2/60 p-4 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden
            />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold text-ink">
                确认将「{pending.fileName}」合并恢复到本机学习记录？
              </p>
              <p className="text-2xs leading-5 num text-muted">
                {pending.exportedAt
                  ? `备份时间 ${pending.exportedAt.slice(0, 19).replace("T", " ")} · `
                  : ""}
                课时 {formatInt(pending.counts.lessons)} · 题目{" "}
                {formatInt(pending.counts.questions)} · 历史{" "}
                {formatInt(pending.counts.attempts)} · 笔记{" "}
                {formatInt(pending.counts.notes)} · 申论{" "}
                {formatInt(pending.counts.shenlun)} · 题库{" "}
                {formatInt(pending.counts.qbank)} · 速算{" "}
                {formatInt(pending.counts.suansuan)}
              </p>
              <p className="text-2xs text-subtle">
                恢复按主键合并写入（不会清空已有其他记录，同键记录以备份内容更新）。
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={importing}
                  className="riso-pill tap-control inline-flex min-h-9 items-center gap-1.5 bg-riso-mint px-3.5 text-xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  {importing ? "正在合并恢复..." : "确认合并恢复"}
                </button>
                <button
                  type="button"
                  onClick={() => setPending(null)}
                  disabled={importing}
                  className="riso-tool tap-control inline-flex min-h-9 items-center px-3 text-xs text-muted hover:text-ink disabled:opacity-50"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2.5 text-xs font-medium text-negative"
        >
          操作失败：{error}
        </p>
      ) : null}

      {message ? (
        <p
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-control border border-positive/40 bg-positive-soft px-3.5 py-2.5 text-xs font-medium text-positive"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{message}</span>
        </p>
      ) : null}
    </div>
  );
}
