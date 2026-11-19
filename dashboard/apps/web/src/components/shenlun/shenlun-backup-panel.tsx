"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  SHENLUN_BACKUP_KEYS,
  createShenlunBackup,
  mergeShenlunBackupKey,
  parseShenlunBackup,
  summarizeShenlunBackup,
  type ShenlunBackupEnvelope,
} from "@/lib/shenlun-backup";
import { SHENLUN_HUB_STORAGE_EVENT } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { SHENLUN_PROGRESS_EVENT } from "@/components/tutorial/use-shenlun-progress";

/**
 * 申论本机数据备份（M62.2）
 *
 * 导出 8 个 key；导入前把当前串快照到 `kg:shenlun:backup:<timestamp>`，
 * 再按「保留较新」合并。导入后建议刷新页面，让各页重新挂载。
 */

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string): void {
  window.localStorage.setItem(key, value);
}

export function ShenlunBackupPanel({ compact = false }: { compact?: boolean }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<ShenlunBackupEnvelope | null>(null);
  const [summary, setSummary] = useState<Record<string, number> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState(false);

  const handleExport = (): void => {
    setError(null);
    try {
      const envelope = createShenlunBackup(readKey);
      const text = JSON.stringify(envelope, null, 2);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `shenlun-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setImported(false);
      setMessage(
        `已导出 ${Object.keys(envelope.stores).length} 个数据区（含草稿、作答、自评、整卷会话、错题、计划、批注、提纲、模板、训练）。`,
      );
    } catch (caught) {
      setError(
        `导出失败：${caught instanceof Error ? caught.message : String(caught)}`,
      );
    }
  };

  const handleFile = async (file: File | null): Promise<void> => {
    if (!file) return;
    setError(null);
    setMessage(null);
    setImported(false);
    try {
      const parsed = parseShenlunBackup(await file.text());
      if (!parsed.ok) {
        setPending(null);
        setSummary(null);
        setError(parsed.error);
        return;
      }
      setPending(parsed.envelope);
      setSummary(summarizeShenlunBackup(parsed.envelope));
      setMessage("已读取备份。确认后会与当前本机数据合并，并先自动快照。");
    } catch (caught) {
      setError(
        `读取文件失败：${caught instanceof Error ? caught.message : String(caught)}`,
      );
    }
  };

  const handleImport = (): void => {
    if (!pending) return;
    setError(null);
    try {
      const stamp = new Date().toISOString();
      const snapshot: Record<string, string | null> = {};
      for (const key of SHENLUN_BACKUP_KEYS) snapshot[key] = readKey(key);
      window.localStorage.setItem(
        `kg:shenlun:backup:${stamp}`,
        JSON.stringify({ exportedAt: stamp, stores: snapshot }),
      );

      let written = 0;
      for (const key of SHENLUN_BACKUP_KEYS) {
        const incoming = pending.stores[key];
        if (incoming === undefined) continue;
        writeKey(key, mergeShenlunBackupKey(key, readKey(key), incoming));
        written += 1;
      }
      window.dispatchEvent(new CustomEvent(SHENLUN_PROGRESS_EVENT));
      window.dispatchEvent(new Event("kg:shenlun-paper:storage"));
      window.dispatchEvent(new Event(SHENLUN_HUB_STORAGE_EVENT));
      setImported(true);
      setPending(null);
      setSummary(null);
      setMessage(
        `已合并 ${written} 个数据区；导入前快照保存在本机。刷新页面后所有入口读取新数据。`,
      );
    } catch (caught) {
      setError(
        `导入失败：${caught instanceof Error ? caught.message : String(caught)}`,
      );
    }
  };

  return (
    <section
      data-shenlun-backup-panel
      className={
        compact
          ? "rounded-card border border-line bg-surface p-3"
          : "rounded-card border border-line bg-surface p-4"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">本机数据备份</h2>
          <p className="mt-1 text-2xs leading-5 text-subtle">
            申论进度只存在当前浏览器。换机、清缓存或导入前先导出 JSON；
            导入会先自动快照当前数据，再按「保留较新」合并。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
          >
            <Download className="size-3" aria-hidden />
            导出备份
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
          >
            <Upload className="size-3" aria-hidden />
            选择备份文件
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              void handleFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </div>
      </div>

      {summary ? (
        <div className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2">
          <p className="text-2xs text-muted">
            备份包含 {Object.keys(summary).length} 个数据区：
          </p>
          <ul className="mt-1 grid gap-1 text-2xs text-subtle sm:grid-cols-2">
            {Object.entries(summary).map(([key, count]) => (
              <li key={key} className="flex items-center justify-between gap-2">
                <span className="truncate">{key}</span>
                <span className="num shrink-0 text-muted">{count} 条</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleImport}
              className="inline-flex min-h-8 items-center rounded-md border border-accent/50 bg-accent/10 px-2.5 text-2xs text-accent hover:bg-accent/15"
            >
              确认合并到本机
            </button>
            <button
              type="button"
              onClick={() => {
                setPending(null);
                setSummary(null);
                setMessage(null);
              }}
              className="inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
            >
              取消
            </button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p className="mt-2 text-2xs leading-5 text-muted">{message}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-2xs leading-5 text-negative">
          {error}
        </p>
      ) : null}
      {imported ? (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 inline-flex min-h-8 items-center rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
        >
          刷新页面
        </button>
      ) : null}
    </section>
  );
}
