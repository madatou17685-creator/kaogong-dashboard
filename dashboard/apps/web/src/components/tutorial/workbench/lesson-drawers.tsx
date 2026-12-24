"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Save,
  X,
} from "lucide-react";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import type {
  CourseManifestIR,
  LessonIR,
  SourcePageRefIR,
} from "@kg/tutorial/ir-types";
import { useLearningSession } from "@/components/tutorial/workbench/use-learning-session";
import { cn } from "@/lib/cn";

export type WorkbenchDrawerTab = "outline" | "source" | "notes" | null;

const EMPTY_SUBSCRIBE = () => () => {};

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
  const mounted = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false,
  );
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => closeRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        closeRef.current?.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!root.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      openerRef.current?.focus();
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-scrim sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="riso-card flex h-full w-full max-w-xl flex-col bg-surface text-ink sm:max-h-[calc(100dvh-2rem)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-display text-base font-semibold text-ink">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="关闭抽屉"
            className="riso-tool tap-expand inline-flex size-8 shrink-0 items-center justify-center text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function LessonOutlineDrawer({
  open,
  onClose,
  manifest,
  currentLessonId,
}: {
  open: boolean;
  onClose: () => void;
  manifest: CourseManifestIR;
  currentLessonId: string;
}) {
  const { snapshot } = useLearningSession();
  const activeLinkRef = useRef<HTMLAnchorElement | null>(null);

  const { lessons } = manifest;
  const chapters = useMemo(() => {
    const grouped = new Map<string, typeof lessons>();
    for (const item of lessons) {
      const key = item.chapterTitle ?? "全部课节";
      const list = grouped.get(key) ?? [];
      list.push(item);
      grouped.set(key, list);
    }
    return [...grouped.entries()].map(([title, items]) => ({
      title,
      items,
      hasCurrent: items.some((i) => i.lessonId === currentLessonId),
    }));
  }, [currentLessonId, lessons]);

  useEffect(() => {
    if (!open) return;
    const timer = window.requestAnimationFrame(() => {
      activeLinkRef.current?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(timer);
  }, [open, currentLessonId]);

  return (
    <DrawerShell
      open={open}
      onClose={onClose}
      title={`${manifest.title} · 课程目录`}
    >
      <div className="space-y-3">
        {chapters.map((chapter) => (
          <details
            key={chapter.title}
            open={chapter.hasCurrent || chapters.length <= 4}
            className="group rounded-control border border-line bg-surface-2/30"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-2">
              <span className="truncate">{chapter.title}</span>
              <span className="shrink-0 font-mono text-2xs font-normal num text-subtle">
                {chapter.items.length} 讲
              </span>
            </summary>
            <ul className="divide-y divide-line border-t border-line bg-surface">
              {chapter.items.map((item) => {
                const status = snapshot.lessons[item.lessonId]?.status ?? "unstarted";
                const active = item.lessonId === currentLessonId;
                return (
                  <li key={item.lessonId}>
                    <Link
                      ref={active ? activeLinkRef : undefined}
                      href={`${manifest.basePath}/${item.lessonId}`}
                      onClick={onClose}
                      className={cn(
                        "tap-control flex items-center justify-between gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-surface-2",
                        active && "bg-mark-soft font-medium text-ink",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {status === "mastered" ? (
                          <CheckCircle2
                            className="size-3.5 shrink-0 text-positive"
                            aria-label="已过关"
                          />
                        ) : status === "methods_read" ? (
                          <CircleDot
                            className="size-3.5 shrink-0 text-accent"
                            aria-label="已学方法"
                          />
                        ) : (
                          <Circle
                            className="size-3.5 shrink-0 text-subtle"
                            aria-label="未开始"
                          />
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                      <span className="shrink-0 font-mono text-2xs num text-subtle">
                        {item.questionCount} 题
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </details>
        ))}
      </div>
    </DrawerShell>
  );
}

export function SourcePagesDrawer({
  open,
  onClose,
  courseKey,
  sourcePages,
  targetPageNumber,
  openSeq = 0,
}: {
  open: boolean;
  onClose: () => void;
  courseKey: string;
  sourcePages: SourcePageRefIR[];
  targetPageNumber: number | null;
  openSeq?: number;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<"fit" | "150">("fit");
  const [prevTargetPage, setPrevTargetPage] = useState(targetPageNumber);
  const [prevSourcePages, setPrevSourcePages] = useState(sourcePages);
  const [prevOpenSeq, setPrevOpenSeq] = useState(openSeq);

  if (
    prevTargetPage !== targetPageNumber ||
    prevSourcePages !== sourcePages ||
    prevOpenSeq !== openSeq
  ) {
    setPrevTargetPage(targetPageNumber);
    setPrevSourcePages(sourcePages);
    setPrevOpenSeq(openSeq);
    if (sourcePages.length > 0 && targetPageNumber !== null) {
      const hitIdx = sourcePages.findIndex(
        (p) => p.pageNumber === targetPageNumber,
      );
      if (hitIdx >= 0) setIndex(hitIdx);
    }
  }

  const current = sourcePages[index] ?? sourcePages[0] ?? null;

  return (
    <DrawerShell
      open={open}
      onClose={onClose}
      title={`讲义原稿对照（本节共 ${sourcePages.length} 页）`}
    >
      {current ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={index <= 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                aria-label="上一页原稿"
                title="上一页原稿"
                className="riso-tool tap-expand inline-flex size-8 items-center justify-center disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
              </button>
              <span className="font-mono num text-ink">
                {current.sourceLabel ?? `原稿 p.${current.pageNumber}`}（
                {index + 1}/{sourcePages.length}）
              </span>
              <button
                type="button"
                disabled={index >= sourcePages.length - 1}
                onClick={() =>
                  setIndex((i) => Math.min(sourcePages.length - 1, i + 1))
                }
                aria-label="下一页原稿"
                title="下一页原稿"
                className="riso-tool tap-expand inline-flex size-8 items-center justify-center disabled:opacity-40"
              >
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setZoom((z) => (z === "fit" ? "150" : "fit"))}
              className="rounded-control border border-line px-2.5 py-1 text-2xs text-muted hover:text-ink"
            >
              {zoom === "fit" ? "放大 150%" : "适应宽度"}
            </button>
          </div>

          <div className="overflow-auto rounded-card border border-line bg-media-paper p-2">
            <img
              src={toAssetUrl(current.src, courseKey)}
              alt={current.alt}
              className={cn(
                "mx-auto block h-auto",
                zoom === "fit" ? "w-full max-w-full" : "w-[150%] max-w-none",
              )}
            />
          </div>

          {current.ocrText ? (
            <details className="rounded-control border border-line bg-surface-2/40 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-muted">
                展开本页原稿文字（OCR 辅助检索）
              </summary>
              <p className="mt-2 whitespace-pre-wrap leading-6 text-muted">
                {current.ocrText}
              </p>
            </details>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted">本课节未关联原稿扫描页。</p>
      )}
    </DrawerShell>
  );
}

export function LessonNotesDrawer({
  open,
  onClose,
  lesson,
}: {
  open: boolean;
  onClose: () => void;
  lesson: LessonIR;
}) {
  const { snapshot, saveNote } = useLearningSession();
  const lessonNoteTarget = `lesson:${lesson.lessonId}`;
  const savedLessonText = snapshot.notes[lessonNoteTarget]?.noteText ?? "";
  const [draft, setDraft] = useState(savedLessonText);
  const [savedNotice, setSavedNotice] = useState(false);
  const [prevSavedText, setPrevSavedText] = useState(savedLessonText);
  const [prevLessonId, setPrevLessonId] = useState(lesson.lessonId);

  if (prevSavedText !== savedLessonText || prevLessonId !== lesson.lessonId) {
    setPrevSavedText(savedLessonText);
    setPrevLessonId(lesson.lessonId);
    setDraft(savedLessonText);
  }

  const handleSave = () => {
    saveNote(lessonNoteTarget, draft, lesson.lessonId);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const relatedQuestionNotes = useMemo(() => {
    return lesson.practiceQuestions
      .map((q, idx) => ({
        idx: idx + 1,
        questionId: q.id,
        note: snapshot.notes[q.id]?.noteText ?? "",
      }))
      .filter((item) => item.note.trim().length > 0);
  }, [lesson.practiceQuestions, snapshot.notes]);

  return (
    <DrawerShell
      open={open}
      onClose={onClose}
      title={`本节讲义笔记 · ${lesson.title}`}
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <label
            htmlFor={`note-${lesson.lessonId}`}
            className="block text-xs font-medium text-ink"
          >
            课节总结与易错口诀（写入本地 learning.db）
          </label>
          <textarea
            id={`note-${lesson.lessonId}`}
            rows={6}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="写下本节的核心识别词、秒杀边界或自己的错因提醒..."
            className="w-full rounded-control border border-line bg-surface-2/40 p-3 text-sm leading-6 text-ink focus:border-accent"
          />
          <div className="flex items-center justify-between">
            <span role="status" aria-live="polite" className="text-2xs text-positive">
              {savedNotice ? "已保存至本地学习库 ✓" : ""}
            </span>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
            >
              <Save className="size-3.5" aria-hidden />
              保存本节笔记
            </button>
          </div>
        </div>

        {relatedQuestionNotes.length > 0 ? (
          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-xs font-medium text-subtle">
              本节单题笔记（{relatedQuestionNotes.length}）
            </p>
            <ul className="space-y-2">
              {relatedQuestionNotes.map((item) => (
                <li
                  key={item.questionId}
                  className="rounded-control border border-line bg-surface-2/40 p-3 text-xs"
                >
                  <p className="font-mono text-2xs text-accent">
                    第 {item.idx} 题
                  </p>
                  <p className="mt-1 whitespace-pre-wrap leading-5 text-ink">
                    {item.note}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </DrawerShell>
  );
}
