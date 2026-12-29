"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  CircleDot,
  Copy,
  Sparkles,
  X,
} from "lucide-react";
import type { LessonStatus } from "@kg/db";
import type { ShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal";
import type { ShenlunCheatsheetTab } from "@kg/tutorial/shenlun-curriculum";
import { cn } from "@/lib/cn";

export type ShenlunDrawerTab = "outline" | "cheatsheet" | "notes" | null;

export interface ShenlunOutlineTrackGroup {
  id: string;
  ordinal: string;
  title: string;
  lessons: ReadonlyArray<{
    slug: string;
    code: string;
    shortTitle: string;
    status: LessonStatus;
  }>;
}

function DrawerShell({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-end bg-scrim"
    >
      <button
        type="button"
        aria-label="关闭抽屉"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <div className="flex h-full w-full max-w-md flex-col border-l-2 border-line-strong bg-canvas shadow-card">
        <header className="flex items-center justify-between gap-2 border-b-2 border-line-strong bg-surface px-4 py-3">
          <h2 className="font-display text-base font-bold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function ShenlunOutlineDrawer({
  open,
  onClose,
  tracks,
  currentSlug,
}: {
  open: boolean;
  onClose: () => void;
  tracks: readonly ShenlunOutlineTrackGroup[];
  currentSlug: string;
}) {
  return (
    <DrawerShell open={open} title="申论 6 篇 · 15 讲目录" onClose={onClose}>
      <div className="space-y-4">
        {tracks.map((track) => (
          <div key={track.id} className="space-y-1.5">
            <p className="font-mono text-2xs font-bold uppercase tracking-wider text-mark">
              {track.ordinal} · {track.title}
            </p>
            <ul className="space-y-1">
              {track.lessons.map((item) => {
                const active = item.slug === currentSlug;
                return (
                  <li key={item.slug}>
                    <Link
                      href={`/shenlun/learn/${item.slug}`}
                      onClick={onClose}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-control border px-3 py-2 text-xs transition-colors",
                        active
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-transparent bg-surface text-ink hover:border-line hover:bg-surface-2",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="num font-mono text-2xs opacity-70">
                          {item.code}
                        </span>
                        <span className="truncate">{item.shortTitle}</span>
                      </span>
                      {item.status === "mastered" ? (
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-positive"
                          aria-label="已过关"
                        />
                      ) : item.status === "methods_read" ? (
                        <CircleDot
                          className="size-3.5 shrink-0 text-mark"
                          aria-label="已学方法"
                        />
                      ) : (
                        <Circle
                          className="size-3.5 shrink-0 text-line-strong/40"
                          aria-label="未开始"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </DrawerShell>
  );
}

export function ShenlunCheatsheetDrawer({
  open,
  onClose,
  tabs,
  defaultTabId,
  linkedCards,
}: {
  open: boolean;
  onClose: () => void;
  tabs: readonly ShenlunCheatsheetTab[];
  defaultTabId: ShenlunCheatsheetTab["id"];
  linkedCards: readonly ShenlunArsenalCard[];
}) {
  const [tabId, setTabId] = useState<ShenlunCheatsheetTab["id"]>(defaultTabId);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [prevDefault, setPrevDefault] = useState(defaultTabId);
  if (prevDefault !== defaultTabId) {
    setPrevDefault(defaultTabId);
    setTabId(defaultTabId);
  }

  const activeTab = tabs.find((t) => t.id === tabId) ?? tabs[0];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <DrawerShell open={open} title="申论速查口诀与武器卡" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const active = tab.id === tabId;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTabId(tab.id)}
                className={cn(
                  "riso-pill tap-control px-2.5 py-1 text-2xs",
                  active
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>

        {activeTab ? (
          <div className="space-y-3">
            <p className="text-xs leading-5 text-muted">
              {activeTab.description}
            </p>
            {activeTab.sections.map((sec, idx) => (
              <div key={idx} className="riso-sheet space-y-2 p-3.5">
                <h3 className="text-xs font-bold text-mark">{sec.title}</h3>
                <div className="divide-y divide-line">
                  {sec.rows.map((row, ri) => (
                    <div key={ri} className="py-2 text-xs leading-5">
                      <p className="font-semibold text-ink">{row.left}</p>
                      <p className="mt-0.5 text-muted">{row.right}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {linkedCards.length > 0 ? (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1 text-xs font-bold text-ink">
                <Sparkles className="size-3.5 text-mark" aria-hidden />
                本讲关联武器卡
              </p>
              <Link
                href="/shenlun/arsenal?mode=flashcard"
                onClick={onClose}
                className="text-2xs font-medium text-accent hover:underline"
              >
                去素材武器库闪卡 →
              </Link>
            </div>
            <div className="space-y-2">
              {linkedCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-control border border-line bg-surface p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-ink">{card.title}</p>
                    <button
                      type="button"
                      onClick={() => void handleCopy(card.id, `${card.title}\n${card.mantra}`)}
                      className="tap-compact inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs text-muted hover:text-ink"
                    >
                      {copiedId === card.id ? (
                        <Check className="size-3 text-positive" aria-hidden />
                      ) : (
                        <Copy className="size-3" aria-hidden />
                      )}
                      {copiedId === card.id ? "已复制" : "复制"}
                    </button>
                  </div>
                  <p className="mt-1 leading-5 text-muted">{card.mantra}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </DrawerShell>
  );
}

export function ShenlunNotesDrawer({
  open,
  onClose,
  courseKey,
  lessonSlug,
  lessonTitle,
  initialText,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  courseKey: string;
  lessonSlug: string;
  lessonTitle: string;
  initialText: string;
  onSaved: (text: string) => void;
}) {
  const [text, setText] = useState(initialText);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [prevKey, setPrevKey] = useState(`${lessonSlug}:${initialText}`);
  if (prevKey !== `${lessonSlug}:${initialText}`) {
    setPrevKey(`${lessonSlug}:${initialText}`);
    setText(initialText);
    setStatusMsg(null);
  }

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "note",
          courseKey,
          targetId: `lesson:${lessonSlug}`,
          lessonId: lessonSlug,
          text,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onSaved(text);
      setStatusMsg("已保存至本机 learning.db");
    } catch {
      setStatusMsg("保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerShell open={open} title="本讲个人笔记" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-muted">
          当前课节：<strong className="text-ink">{lessonTitle}</strong>
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder="记录你在本讲总结的专属口诀、易错点或省考真题体会……"
          className="w-full rounded-control border border-line-strong bg-surface p-3 text-sm leading-6 text-ink placeholder:text-subtle"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs text-subtle">
            {statusMsg ?? "笔记与行测共用本机备份体系"}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="riso-pill tap-control bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
          >
            {saving ? "保存中…" : "保存笔记"}
          </button>
        </div>
      </div>
    </DrawerShell>
  );
}
