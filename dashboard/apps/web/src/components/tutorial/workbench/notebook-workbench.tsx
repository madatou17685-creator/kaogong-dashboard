"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Edit3,
  NotebookPen,
  Play,
  Star,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type {
  NotebookNoteEntry,
  NotebookQuestionEntry,
  TutorialNotebookData,
} from "@/lib/queries/tutorial-notebook";
import { TUTORIAL_ERROR_TAGS } from "@/lib/tutorial-learning";

export type NotebookTab = "wrong" | "favorites" | "notes" | "cheatsheet";

function formatDueBadge(
  q: NotebookQuestionEntry,
  nowMs: number,
): {
  label: string;
  tone: string;
} {
  if (q.isDue) {
    return {
      label: "今日到期",
      tone: "border-negative/35 bg-negative-soft text-negative",
    };
  }
  if (q.dueAt !== null) {
    const days = Math.max(
      1,
      Math.ceil((q.dueAt - nowMs) / (24 * 60 * 60 * 1000)),
    );
    return {
      label: `${days} 天后复习`,
      tone: "border-line bg-surface-2 text-muted",
    };
  }
  return q.latestAttemptCorrect
    ? {
        label: "最近答对",
        tone: "border-positive/35 bg-positive-soft text-positive",
      }
    : {
        label: "待复刷",
        tone: "border-line bg-surface-2 text-muted",
      };
}

export function NotebookWorkbench({
  data,
  initialTab,
  initialCourse,
}: {
  data: TutorialNotebookData;
  initialTab: NotebookTab;
  initialCourse: string;
}) {
  const [tab, setTab] = useState<NotebookTab>(initialTab);
  const [courseFilter, setCourseFilter] = useState<string>(initialCourse);
  const [tagFilter, setTagFilter] = useState<string>("");
  const [onlyLeech, setOnlyLeech] = useState<boolean>(false);

  const [wrongItems, setWrongItems] = useState<NotebookQuestionEntry[]>(
    data.wrongQuestions,
  );
  const [favoriteItems, setFavoriteItems] = useState<NotebookQuestionEntry[]>(
    data.favorites,
  );
  const [noteItems, setNoteItems] = useState<NotebookNoteEntry[]>(data.notes);
  const [bookmarkItems, setBookmarkItems] = useState(data.bookmarks);

  const [prevData, setPrevData] = useState(data);
  if (prevData !== data) {
    setPrevData(data);
    setWrongItems(data.wrongQuestions);
    setFavoriteItems(data.favorites);
    setNoteItems(data.notes);
    setBookmarkItems(data.bookmarks);
  }

  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cheatsheetCourse, setCheatsheetCourse] = useState<string>(
    initialCourse !== "all"
      ? initialCourse
      : (data.cheatsheetCourses[0]?.courseKey ?? "ziliaofenxi"),
  );

  const leechCount = useMemo(
    () => wrongItems.filter((item) => item.leech).length,
    [wrongItems],
  );

  const filteredWrong = useMemo(() => {
    return wrongItems.filter((item) => {
      if (courseFilter !== "all" && item.courseKey !== courseFilter) {
        return false;
      }
      if (onlyLeech && !item.leech) {
        return false;
      }
      if (
        tagFilter &&
        !(item.errorTags as readonly string[]).includes(tagFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [courseFilter, onlyLeech, tagFilter, wrongItems]);

  const filteredFavorites = useMemo(() => {
    return favoriteItems.filter(
      (item) => courseFilter === "all" || item.courseKey === courseFilter,
    );
  }, [courseFilter, favoriteItems]);

  const filteredNotes = useMemo(() => {
    return noteItems.filter(
      (item) => courseFilter === "all" || item.courseKey === courseFilter,
    );
  }, [courseFilter, noteItems]);

  const filteredBookmarks = useMemo(() => {
    return bookmarkItems.filter(
      (item) => courseFilter === "all" || item.courseKey === courseFilter,
    );
  }, [bookmarkItems, courseFilter]);

  const handleToggleFavorite = async (item: NotebookQuestionEntry) => {
    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "favorite",
          courseKey: item.courseKey,
          questionId: item.questionId,
          lessonId: item.lessonId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { favorite?: boolean };
      const nextFav = Boolean(json.favorite);
      setWrongItems((prev) =>
        prev.map((x) =>
          x.questionId === item.questionId && x.courseKey === item.courseKey
            ? { ...x, favorite: nextFav }
            : x,
        ),
      );
      if (nextFav) {
        setFavoriteItems((prev) =>
          prev.some(
            (x) =>
              x.questionId === item.questionId &&
              x.courseKey === item.courseKey,
          )
            ? prev
            : [{ ...item, favorite: true }, ...prev],
        );
      } else {
        setFavoriteItems((prev) =>
          prev.filter(
            (x) =>
              !(
                x.questionId === item.questionId &&
                x.courseKey === item.courseKey
              ),
          ),
        );
      }
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "收藏操作失败");
    }
  };

  const handleSaveNote = useCallback(async (item: NotebookNoteEntry) => {
    setSaving(true);
    const savedAt = Date.now();
    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "note",
          courseKey: item.courseKey,
          targetId: item.targetId,
          lessonId: item.lessonId,
          text: editingNoteText,
          at: savedAt,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (editingNoteText.trim().length === 0) {
        setNoteItems((prev) =>
          prev.filter(
            (n) =>
              !(n.courseKey === item.courseKey && n.targetId === item.targetId),
          ),
        );
      } else {
        setNoteItems((prev) =>
          prev.map((n) =>
            n.courseKey === item.courseKey && n.targetId === item.targetId
              ? { ...n, noteText: editingNoteText, updatedAt: savedAt }
              : n,
          ),
        );
      }
      setEditingNoteKey(null);
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "保存笔记失败");
    } finally {
      setSaving(false);
    }
  }, [editingNoteText]);

  const handleRemoveBookmark = async (courseKey: string, lessonId: string) => {
    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bookmark", courseKey, lessonId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setBookmarkItems((prev) =>
        prev.filter(
          (b) => !(b.courseKey === courseKey && b.lessonId === lessonId),
        ),
      );
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "更新书签失败");
    }
  };

  const activeCheatsheet =
    data.cheatsheetCourses.find((c) => c.courseKey === cheatsheetCourse) ??
    data.cheatsheetCourses[0] ??
    null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link
            href="/tutorials"
            className="tap-control inline-flex items-center gap-1 text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3" aria-hidden />
            行测诊断学习台
          </Link>
        }
        title="错题与笔记"
        description={`集中管理错题档案、收藏母题、随堂笔记与全 ${data.cheatsheetCourses.length} 门行测考前速查手册（均自动保存在本机）。`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/errors"
              className="riso-pill tap-control inline-flex items-center bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              粉笔错题
            </Link>
            <Link
              href="/shenlun/review"
              className="riso-pill tap-control inline-flex items-center bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              申论错因
            </Link>
            <Link
              href="/tutorials/practice?mode=due"
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Play className="size-3.5" aria-hidden />
              进入统一刷题引擎
            </Link>
          </div>
        }
      />

      {syncError ? (
        <p className="rounded-control border border-negative/40 bg-negative-soft px-3 py-2 text-xs text-negative">
          同步异常：{syncError}
        </p>
      ) : null}

      {/* ── 4 个顶层标签 + 课程筛选 ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div
          role="tablist"
          aria-label="错题与笔记栏目"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["wrong", `错题档案 (${wrongItems.length})`, AlertCircle],
              ["favorites", `收藏题目 (${favoriteItems.length})`, Star],
              [
                "notes",
                `笔记与书签 (${noteItems.length + bookmarkItems.length})`,
                NotebookPen,
              ],
              ["cheatsheet", `全行测速查手册 (${data.cheatsheetCourses.length} 课)`, BookOpen],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={cn(
                  "riso-pill tap-control inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  active
                    ? "bg-riso-mint font-bold text-riso-ink"
                    : "bg-surface font-medium text-ink hover:bg-surface-2",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>

        {tab !== "cheatsheet" ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="按课程筛选"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="h-9 rounded-control border-[1.5px] border-line-strong bg-surface px-2.5 text-xs text-ink"
            >
              <option value="all">全部 {data.cheatsheetCourses.length} 门课程</option>
              {data.courses.map((c) => (
                <option key={c.courseKey} value={c.courseKey}>
                  {c.title}
                </option>
              ))}
            </select>

            {tab === "wrong" ? (
              <>
                <select
                  aria-label="按错因标签筛选"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="h-9 rounded-control border-[1.5px] border-line-strong bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="">全部错因标签</option>
                  {TUTORIAL_ERROR_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
                {leechCount > 0 ? (
                  <button
                    type="button"
                    aria-pressed={onlyLeech}
                    onClick={() => setOnlyLeech((v) => !v)}
                    className={cn(
                      "tap-control inline-flex h-9 items-center gap-1 rounded-control border-[1.5px] px-2.5 text-xs font-semibold num transition-colors",
                      onlyLeech
                        ? "border-negative bg-negative-soft text-negative"
                        : "border-line-strong bg-surface text-muted hover:text-ink",
                    )}
                  >
                    <AlertTriangle className="size-3.5" aria-hidden />
                    仅顽固错题 ({leechCount})
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ── Tab 1: 错题档案 ─────────────────────────────────────────────── */}
      {tab === "wrong" ? (
        <section className="space-y-3">
          {filteredWrong.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/40 px-3.5 py-2.5 text-xs">
              <span className="text-muted">
                共 {filteredWrong.length} 条错题档案（含活跃错题、已当场订正待复测题及自报蒙对/方法错题；课节总览「错题」仅计当前未订正活跃题），支持一键拉进统一刷题引擎原地复刷。
              </span>
              <Link
                href={`/tutorials/practice?mode=error-tag&course=${courseFilter}${tagFilter ? `&errorTag=${encodeURIComponent(tagFilter)}` : ""}`}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                原地清零当前错题
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          ) : null}

          {filteredWrong.length === 0 ? (
            <div className="riso-card-sm p-8 text-center text-sm text-muted">
              当前筛选下暂无错题记录。
            </div>
          ) : (
            <ul className="riso-card-sm divide-y divide-line overflow-hidden">
              {filteredWrong.map((item) => {
                const badge = formatDueBadge(item, data.renderedAt);
                return (
                  <li
                    key={`${item.courseKey}/${item.questionId}`}
                    className="flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {item.stemMedia ? (
                        <div className="shrink-0 overflow-hidden rounded-control border border-line bg-media-paper p-1">
                          <img
                            src={item.stemMedia.src}
                            alt={item.stemMedia.alt}
                            loading="lazy"
                            decoding="async"
                            className="h-14 w-20 object-contain sm:h-16 sm:w-24"
                          />
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-2xs">
                          <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted">
                            {item.courseTitle}
                          </span>
                          {item.lessonTitle ? (
                            <span className="text-subtle">{item.lessonTitle}</span>
                          ) : null}
                          <span
                            className={cn(
                              "rounded-[4px] border px-1.5 py-0.5 font-mono num",
                              badge.tone,
                            )}
                          >
                            {badge.label}
                          </span>
                          {item.leech ? (
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-negative/50 bg-negative-soft px-1.5 py-0.5 font-bold text-negative num">
                              <AlertTriangle className="size-3" aria-hidden />
                              顽固错题 · 错 {item.lapses} 次
                            </span>
                          ) : null}
                          {item.errorTags.map((t) => (
                            <span
                              key={t}
                              className="rounded-[4px] border border-mark/40 bg-mark-soft px-1.5 py-0.5 text-ink"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                        <p className="text-sm font-medium text-ink">
                          {item.stemPreview}
                        </p>
                        <p className="font-mono text-2xs num text-subtle">
                          尝试 {item.attemptCount} 次 · 连续答对 {item.streak} 次 ·{" "}
                          {item.sourceLabel}
                          {item.latestAttemptAt
                            ? ` · 最近作答 ${formatDateTime(item.latestAttemptAt)}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(item)}
                        aria-pressed={item.favorite}
                        title={item.favorite ? "取消收藏" : "收藏"}
                        className="tap-control rounded-control border border-line p-1.5 text-muted hover:text-ink"
                      >
                        <Star
                          className={cn(
                            "size-3.5",
                            item.favorite && "fill-mark text-mark",
                          )}
                          aria-hidden
                        />
                      </button>
                      <Link
                        href={item.methodHref}
                        className={cn(
                          "tap-control inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-xs font-medium",
                          item.leech
                            ? "border-negative/50 bg-negative-soft text-negative hover:opacity-90"
                            : "border-line bg-surface text-muted hover:text-ink",
                        )}
                      >
                        回原课学方法
                      </Link>
                      <Link
                        href={item.href}
                        className="tap-control inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/15"
                      >
                        原题复看
                        <ArrowRight className="size-3" aria-hidden />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* ── Tab 2: 收藏题目 ─────────────────────────────────────────────── */}
      {tab === "favorites" ? (
        <section className="space-y-3">
          {filteredFavorites.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/40 px-3.5 py-2.5 text-xs">
              <span className="text-muted">
                共 {filteredFavorites.length} 道收藏母题，可作为考前限时热身卷。
              </span>
              <Link
                href={`/tutorials/practice?mode=timed&course=${courseFilter}&favorites=1`}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                用收藏题组卷开刷
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          ) : null}

          {filteredFavorites.length === 0 ? (
            <div className="riso-card-sm p-8 text-center text-sm text-muted">
              还没有收藏题目。在做题时点击题目右上角星标即可加入收藏。
            </div>
          ) : (
            <ul className="riso-card-sm divide-y divide-line overflow-hidden">
              {filteredFavorites.map((item) => (
                <li
                  key={`${item.courseKey}/${item.questionId}`}
                  className="flex flex-wrap items-start justify-between gap-3 p-4"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {item.stemMedia ? (
                      <div className="shrink-0 overflow-hidden rounded-control border border-line bg-media-paper p-1">
                        <img
                          src={item.stemMedia.src}
                          alt={item.stemMedia.alt}
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-20 object-contain sm:h-16 sm:w-24"
                        />
                      </div>
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                        <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted">
                          {item.courseTitle}
                        </span>
                        {item.lessonTitle ? <span>{item.lessonTitle}</span> : null}
                        <span>{item.sourceLabel}</span>
                      </div>
                      <p className="text-sm font-medium text-ink">
                        {item.stemPreview}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(item)}
                      className="tap-control inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-xs text-muted hover:text-ink"
                    >
                      取消收藏
                    </button>
                    <Link
                      href={item.href}
                      className="tap-control inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent"
                    >
                      打开原题
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* ── Tab 3: 上下文笔记与书签 ─────────────────────────────────────── */}
      {tab === "notes" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-3 lg:col-span-7">
            <h2 className="text-sm font-medium text-ink">
              随堂与题目笔记 ({filteredNotes.length})
            </h2>
            {filteredNotes.length === 0 ? (
              <div className="riso-card-sm p-6 text-center text-xs text-muted">
                暂无笔记。在单课右上角「本节笔记」抽屉记下解题心得后会集中展示在此。
              </div>
            ) : (
              <ul className="space-y-3">
                {filteredNotes.map((n) => {
                  const key = `${n.courseKey}::${n.targetId}`;
                  const isEditing = editingNoteKey === key;
                  return (
                    <li
                      key={key}
                      className="riso-card-sm p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted">
                            {n.courseTitle}
                          </span>
                          {n.lessonTitle ? <span>{n.lessonTitle}</span> : null}
                          <span>· {n.targetLabel}</span>
                        </div>
                        <span>{formatDateTime(n.updatedAt)}</span>
                      </div>

                      {isEditing ? (
                        <div className="mt-2.5 space-y-2">
                          <textarea
                            rows={4}
                            aria-label={`编辑${n.targetLabel}笔记`}
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className="w-full rounded-control border border-accent bg-surface-2 p-2.5 text-xs leading-6 text-ink"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingNoteKey(null)}
                              className="rounded-control border border-line px-2.5 py-1 text-xs text-muted"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleSaveNote(n)}
                              className="inline-flex items-center gap-1 rounded-control bg-accent px-3 py-1 text-xs font-medium text-accent-ink"
                            >
                              <Check className="size-3" aria-hidden />
                              {saving ? "保存中..." : "保存"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">
                            {n.noteText}
                          </p>
                          <div className="mt-2 flex items-center justify-end gap-3 text-2xs">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteKey(key);
                                setEditingNoteText(n.noteText);
                              }}
                              className="inline-flex items-center gap-1 text-muted hover:text-ink"
                            >
                              <Edit3 className="size-3" aria-hidden />
                              编辑 / 清空
                            </button>
                            <Link
                              href={n.href}
                              className="inline-flex items-center gap-1 text-accent hover:underline"
                            >
                              跳转原课
                              <ArrowRight className="size-3" aria-hidden />
                            </Link>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3 lg:col-span-5">
            <h2 className="text-sm font-medium text-ink">
              课节书签 ({filteredBookmarks.length})
            </h2>
            {filteredBookmarks.length === 0 ? (
              <div className="riso-card-sm p-6 text-center text-xs text-muted">
                暂无课节书签。阅读任意课节时点右上角「书签」可固定重点讲义。
              </div>
            ) : (
              <ul className="riso-card-sm divide-y divide-line overflow-hidden">
                {filteredBookmarks.map((b) => (
                  <li
                    key={`${b.courseKey}/${b.lessonId}`}
                    className="flex items-center justify-between gap-2 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-2xs text-subtle">
                        {b.courseTitle}
                        {b.chapterTitle ? ` · ${b.chapterTitle}` : ""}
                      </p>
                      <Link
                        href={b.href}
                        className="mt-0.5 block truncate text-sm font-medium text-ink hover:text-accent"
                      >
                        {b.lessonTitle}
                      </Link>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleRemoveBookmark(b.courseKey, b.lessonId)
                      }
                      aria-label={`取消书签：${b.lessonTitle}`}
                      title="取消书签"
                      className="riso-tool tap-expand inline-flex size-8 shrink-0 items-center justify-center text-mark hover:bg-surface-2"
                    >
                      <Bookmark className="size-3.5 fill-mark" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* ── Tab 4: 全行测 7 课总速查手册 ───────────────────────────────── */}
      {tab === "cheatsheet" ? (
        <section data-cheatsheet-handbook className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {data.cheatsheetCourses.map((c) => {
              const active = c.courseKey === activeCheatsheet?.courseKey;
              return (
                <button
                  key={c.courseKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCheatsheetCourse(c.courseKey)}
                  className={cn(
                    "riso-pill tap-control px-3.5 py-1.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    active
                      ? "bg-riso-butter font-bold text-riso-ink"
                      : "bg-surface font-medium text-ink hover:bg-surface-2",
                  )}
                >
                  {c.title}
                </button>
              );
            })}
          </div>

          {activeCheatsheet ? (
            <div className="grid gap-4 md:grid-cols-2">
              {activeCheatsheet.sections.map((section) => (
                <article
                  key={section.id}
                  className="riso-card-sm p-4"
                >
                  <h3 className="font-display text-base font-bold text-ink">
                    {section.title}
                  </h3>
                  <dl className="mt-3 divide-y divide-line text-xs">
                    {section.rows.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 py-2 leading-5"
                      >
                        <dt className="col-span-5 font-medium text-ink">
                          {row.left}
                        </dt>
                        <dd className="col-span-7 text-muted">{row.right}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
