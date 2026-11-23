"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { RawExampleRevealBlock, RawQuestionOption } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Star,
  X,
} from "lucide-react";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { AnnotationCanvas } from "@/components/tutorial/annotation-canvas";
import { Figure } from "@/components/tutorial/figure";
import {
  HighlightedParagraph,
  HighlightedRichText,
  HintHighlightProvider,
} from "@/components/tutorial/hint-highlight-context";
import { ImageLightbox } from "@/components/tutorial/image-lightbox";
import { SourceJump } from "@/components/tutorial/source-jump";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { useReaderUiPreferences } from "@/components/tutorial/reader-ui-preferences";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { AnalysisSupplements } from "@/components/tutorial/analysis-supplements";
import {
  QuestionActionsMenu,
  isMenuKeyEvent,
} from "@/components/tutorial/question-actions-menu";
import {
  formatDurationMs,
  normalizeExcludedKeys,
  toggleExcludedKey,
  TUTORIAL_ERROR_TAGS,
  TUTORIAL_MAX_DURATION_MS,
  type TutorialErrorTag,
} from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

function canRevealShenlunSelfTestAnalysis(input: {
  hasAnswered?: boolean;
  submitted?: boolean;
  tutorialKey?: string;
}): boolean {
  return Boolean(input.hasAnswered || input.submitted);
}

/** 题卡来源标签去掉冗余的“· 原稿 p.N”；回源按钮会单独显示页码 */
function sourceLabelWithoutPage(source: string | undefined): string | undefined {
  return source
    ?.replace(/\s*·\s*原稿\s*p{1,2}\.?\s*\d{1,3}\s*$/u, "")
    .trim();
}
import { clampMaxWidth } from "@/lib/media";

/**
 * 例题卡（T9.6 / M15.2）
 *
 * - 题干 / 题干表 / 题干图 / 文字或图片选项 / 提交 / 解析 / 重做
 * - 每题独立；答案写 localStorage（通过 TutorialProgressProvider）
 * - 文字/图片选项统一支持多排除；排除状态写 draft，刷新恢复
 * - 图片选项的“选择 / 排除 / 放大”是三个独立按钮，不嵌套 button
 * - hintTerms 联动：整道题共用一个 Provider
 */
export function QuestionCard({
  block,
  tutorialKey = "ziliaofenxi",
}: {
  block: RawExampleRevealBlock;
  tutorialKey?: string;
}) {
  const {
    ready,
    progress,
    setAnswer,
    setDraft,
    clearAnswer,
    toggleFavorite,
    setNote,
    setErrorTags,
    clearErrorTags,
  } = useTutorialProgress();
  const { hideQuestionHints } = useReaderUiPreferences();

  const saved = progress.answers[block.id];
  const options = block.options ?? [];
  const optionKeys = options.map((option) => option.key);
  const optionKeySignature = optionKeys.join("|");
  const isMethodSelfTest = tutorialKey === "shenlun-fangfa";
  // M34 错因是行测学习闭环；申论（moduleName=null）不写、不显示错因。
  const canRecordErrorTags =
    tutorialKey !== "shenlun" && tutorialKey !== "shenlun-fangfa";
  const defaultAnalysisOpen =
    !isMethodSelfTest && block.defaultShowAnalysis === true;

  const [pendingChoice, setPendingChoice] = useState<string | null>(null);
  const [excludedKeys, setExcludedKeys] = useState<string[]>([]);
  const [excludeNotice, setExcludeNotice] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [showAnalysis, setShowAnalysis] = useState(defaultAnalysisOpen);
  const [annotating, setAnnotating] = useState(false);
  const [zoomOption, setZoomOption] = useState<RawQuestionOption | null>(null);
  const [errorPanelOpen, setErrorPanelOpen] = useState(false);
  const [errorPanelDismissed, setErrorPanelDismissed] = useState(false);
  const [tagDraft, setTagDraft] = useState<TutorialErrorTag[]>([]);
  const [hintRevealed, setHintRevealed] = useState(false);
  const zoomTriggerRef = useRef<HTMLButtonElement | null>(null);
  const hydratedRef = useRef<string | null>(null);
  /** 第一次选择/排除/键盘选择时开始；提交后清空，重做重新计时 */
  const startedAtRef = useRef<number | null>(null);
  /** 本次提交后不要被 hydration effect 把解析重新收起 */
  const justSubmittedRef = useRef(false);

  const savedTags = progress.errorTags[block.id]?.tags ?? [];
  const savedTagSignature = savedTags.join("|");

  useEffect(() => {
    if (!ready) return;
    setTagDraft(progress.errorTags[block.id]?.tags ?? []);
  }, [ready, block.id, savedTagSignature]);

  useEffect(() => {
    if (!ready) return;
    const hydrationKey = `${block.id}:${saved ? "submitted" : "draft"}`;
    if (hydratedRef.current === hydrationKey) return;
    hydratedRef.current = hydrationKey;

    if (saved) {
      setPendingChoice(null);
      setExcludedKeys([]);
      setExcludeNotice(null);
      // 刚提交时保留 submit() 的“自动展开解析”；只有重新挂载/外部恢复才回到默认。
      if (justSubmittedRef.current) {
        justSubmittedRef.current = false;
      } else {
        setShowAnalysis(defaultAnalysisOpen);
      }
      return;
    }

    const draft = progress.drafts[block.id];
    setPendingChoice(draft?.choice ?? null);
    setExcludedKeys(
      normalizeExcludedKeys(draft?.excludedKeys ?? [], optionKeys),
    );
    setExcludeNotice(null);
    setShowAnalysis(defaultAnalysisOpen);
  }, [
    ready,
    block.id,
    defaultAnalysisOpen,
    saved,
    progress.drafts,
    optionKeySignature,
  ]);

  const isChoice = options.length > 0;
  const chosen = saved?.choice ?? pendingChoice;
  const submitted = Boolean(saved);
  const correct = saved?.correct ?? false;
  const hasNote = Boolean(progress.notes[block.id]?.text);
  const favorite = progress.favorites.includes(block.id);
  const canToggleAnalysis =
    block.showAnalysisToggle !== false &&
    canRevealShenlunSelfTestAnalysis({ submitted, tutorialKey });
  const showErrorPanel =
    canRecordErrorTags &&
    submitted &&
    (errorPanelOpen || (!correct && !errorPanelDismissed));
  const latestAttempt = progress.attempts[block.id]?.at(-1) ?? null;
  // 隐藏提示默认关闭；开启后只影响未提交的 title，提交后恢复。
  const titleHidden = hideQuestionHints && !submitted && !hintRevealed;

  /** 第一次真实交互开始计时；未交互不启动 */
  const beginTiming = () => {
    if (startedAtRef.current !== null || submitted || !ready) return;
    startedAtRef.current = Date.now();
  };

  const hasOptionText = (text: RawQuestionOption["text"]): boolean => {
    if (text === undefined) return false;
    if (typeof text === "string") return text.trim().length > 0;
    return Array.isArray(text) && text.length > 0;
  };
  const imageOptions =
    options.length > 0 &&
    options.every(
      (option) => Boolean(option.media) && !hasOptionText(option.text),
    );
  const zoomable = tutorialKey === "tuxing";

  const persistDraft = (choice: string | null, keys: string[]) => {
    if (!ready) return;
    setDraft(block.id, { choice, excludedKeys: keys });
  };

  const choose = (key: string) => {
    if (!ready || submitted || !isChoice) return;
    if (excludedKeys.includes(key)) return;
    beginTiming();
    setPendingChoice(key);
    setExcludeNotice(null);
    persistDraft(key, excludedKeys);
  };

  const toggleExclude = (key: string) => {
    if (!ready || submitted) return;
    beginTiming();
    const result = toggleExcludedKey(excludedKeys, key, optionKeys);
    if (result.blocked) {
      setExcludeNotice("至少保留一个可选项，不能把全部选项都排除。");
      return;
    }
    const nextChoice =
      pendingChoice !== null && result.excludedKeys.includes(pendingChoice)
        ? null
        : pendingChoice;
    setExcludedKeys(result.excludedKeys);
    setPendingChoice(nextChoice);
    setExcludeNotice(null);
    persistDraft(nextChoice, result.excludedKeys);
  };

  const submit = () => {
    if (submitted || !isChoice || !chosen) return;
    if (excludedKeys.includes(chosen)) return;
    const startedAt = startedAtRef.current;
    const now = Date.now();
    const durationMs =
      startedAt === null
        ? undefined
        : Math.min(
            Math.max(1, now - startedAt),
            TUTORIAL_MAX_DURATION_MS,
          );
    justSubmittedRef.current = true;
    setAnswer(block.id, {
      choice: chosen,
      correct: chosen === block.answer,
      at: now,
      ...(durationMs === undefined ? {} : { durationMs }),
    });
    startedAtRef.current = null;
    // 方法论自测提交后仍保持解析收起，由用户点「展开解析」。
    setShowAnalysis(isMethodSelfTest ? false : true);
    setPendingChoice(null);
    setExcludedKeys([]);
    setExcludeNotice(null);
    setTagDraft(savedTags);
    setErrorPanelDismissed(false);
    setErrorPanelOpen(false);
  };

  const redo = () => {
    justSubmittedRef.current = false;
    clearAnswer(block.id);
    startedAtRef.current = null;
    setHintRevealed(false);
    setPendingChoice(null);
    setExcludedKeys([]);
    setExcludeNotice(null);
    setShowAnalysis(defaultAnalysisOpen);
    setZoomOption(null);
    setTagDraft(savedTags);
    setErrorPanelDismissed(false);
    setErrorPanelOpen(false);
  };

  const openNote = () => {
    setNoteDraft(progress.notes[block.id]?.text ?? "");
    setNoteOpen(true);
  };

  const optionClass = (key: string): string => {
    if (submitted) {
      if (key === block.answer) {
        return "border-positive/50 bg-positive/10";
      }
      if (key === chosen) {
        return "border-negative/50 bg-negative/10";
      }
      return "border-line bg-surface opacity-70";
    }
    if (excludedKeys.includes(key)) {
      return "border-line bg-surface opacity-40";
    }
    if (key === chosen) {
      return "border-accent/60 bg-accent/10";
    }
    return "border-line bg-surface hover:border-accent/40 hover:bg-surface-2";
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (annotating || submitted || !ready) return;
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
    // 菜单内按 A–E 不触发选项选择。
    if (isMenuKeyEvent(event)) return;
    const key = event.key.toUpperCase();
    if (!optionKeys.includes(key)) return;
    event.preventDefault();
    choose(key);
  };

  const excludedSummary =
    excludedKeys.length > 0
      ? `已排除 ${excludedKeys.join("、")}（仅本地状态，不参与判分）`
      : null;

  const menuProps = {
    hasNote,
    // M35.3 确认：答错或已有错因都显示，保证答对后仍可修改/清空。
    showErrorItem:
      canRecordErrorTags && submitted && (!correct || savedTags.length > 0),
    savedTagsCount: savedTags.length,
    submitted,
    excludeOptions:
      !submitted && isChoice
        ? options.map((option) => ({
            key: option.key,
            excluded: excludedKeys.includes(option.key),
          }))
        : [],
    onOpenNote: openNote,
    onToggleErrorPanel: () => {
      setTagDraft(savedTags);
      if (showErrorPanel) {
        setErrorPanelOpen(false);
        setErrorPanelDismissed(true);
      } else {
        setErrorPanelDismissed(false);
        setErrorPanelOpen(true);
      }
    },
    onRedo: redo,
    onToggleExclude: toggleExclude,
  };

  return (
    <HintHighlightProvider>
      <section
        onKeyDown={onKeyDown}
        tabIndex={-1}
        data-tutorial-question={block.id}
        className="relative rounded-card border border-line bg-surface p-4"
      >
        <header className="relative z-20 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-subtle">
              <span>
                {sourceLabelWithoutPage(block.source) ?? "例题"}
                {block.isRealQuestion ? " · 真题" : ""}
              </span>
              <SourceJump source={block.source} />
            </p>
            {block.title ? (
              titleHidden ? (
                <div data-question-hint-hidden className="mt-0.5">
                  <button
                    type="button"
                    data-question-hint-toggle
                    onClick={() => setHintRevealed(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 py-1 text-2xs text-muted hover:text-ink"
                  >
                    <Eye className="size-3" aria-hidden />
                    提示已隐藏 · 显示
                  </button>
                </div>
              ) : (
                <p
                  data-question-title
                  className="mt-0.5 text-xs text-muted"
                >
                  {block.title}
                </p>
              )
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => toggleFavorite(block.id)}
              aria-pressed={favorite}
              aria-label={favorite ? "取消收藏" : "收藏本题"}
              className="inline-flex size-7 items-center justify-center rounded-lg text-subtle hover:bg-surface-2 hover:text-ink"
            >
              <Star
                className={cn("size-4", favorite ? "fill-warning text-warning" : "")}
                aria-hidden
              />
            </button>

            {!isMethodSelfTest ? (
              <button
                type="button"
                data-question-annotate
                onClick={() => setAnnotating((value) => !value)}
                aria-pressed={annotating}
                aria-label="批注本题"
                title={annotating ? "退出批注" : "批注本题"}
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-lg",
                  annotating
                    ? "bg-accent/10 text-accent hover:bg-accent/15"
                    : "text-subtle hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Pencil className="size-4" aria-hidden />
              </button>
            ) : null}

            <QuestionActionsMenu
              {...menuProps}
              triggerContent={
                <MoreHorizontal className="size-4" aria-hidden />
              }
              triggerLabel="更多题目操作"
              triggerClassName={cn(
                "inline-flex size-7 items-center justify-center rounded-lg text-subtle hover:bg-surface-2 hover:text-ink",
                showErrorPanel ? "text-accent" : "",
              )}
            />
          </div>
        </header>

        {noteOpen ? (
          <div className="mt-2 rounded-lg border border-line bg-surface-2 p-2">
            <textarea
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              rows={4}
              aria-label="本题笔记"
              placeholder="写下这道题的思路、易错点…"
              className="w-full resize-y rounded-md border border-line bg-canvas px-2 py-1.5 text-[13px] leading-6 text-ink placeholder:text-subtle"
            />
            <div className="mt-1.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteOpen(false)}
                className="rounded-md px-2 py-1 text-xs text-muted hover:text-ink"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setNote(block.id, noteDraft);
                  setNoteOpen(false);
                }}
                className="rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs text-accent"
              >
                保存笔记
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-3 space-y-3">
          {block.stemMedia && block.stemMediaLayout === "above" ? (
            <Figure
              media={block.stemMedia}
              tutorialKey={tutorialKey}
              zoomable={zoomable}
            />
          ) : null}

          <div className="text-[15px] leading-[1.9] text-ink">
            <HighlightedRichText tokens={block.stem} />
          </div>

          {block.stemTable ? (
            <DataTable
              table={block.stemTable}
              renderText={(tokens) => <HighlightedRichText tokens={tokens} />}
            />
          ) : null}

          {block.stemMedia && block.stemMediaLayout !== "above" ? (
            <Figure
              media={block.stemMedia}
              tutorialKey={tutorialKey}
              zoomable={zoomable}
            />
          ) : null}
        </div>

        {imageOptions ? (
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            {options.map((option) => {
              const excluded = excludedKeys.includes(option.key);
              return (
                <div
                  key={option.key}
                  className={cn(
                    "group/option relative min-w-0 rounded-card border p-2 pt-12 transition-colors",
                    optionClass(option.key),
                    submitted ? "cursor-default" : "",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => choose(option.key)}
                    disabled={submitted || excluded}
                    aria-pressed={chosen === option.key}
                    aria-label={`选择选项 ${option.key}`}
                    className="absolute left-0 top-0 z-10 inline-flex size-11 items-start justify-start p-2 disabled:cursor-default"
                  >
                    <span
                      className={cn(
                        "inline-flex size-6 items-center justify-center rounded-md border border-line bg-surface-2 text-xs font-medium num",
                        chosen === option.key ? "text-accent" : "text-muted",
                      )}
                    >
                      {option.key}
                    </span>
                  </button>

                  {!submitted && !isMethodSelfTest ? (
                    <button
                      type="button"
                      onClick={() => toggleExclude(option.key)}
                      aria-pressed={excluded}
                      aria-label={
                        excluded
                          ? `取消排除选项 ${option.key}`
                          : `排除选项 ${option.key}`
                      }
                      title={excluded ? "取消排除" : "排除此选项"}
                      className={cn(
                        "absolute right-1 top-1 z-10 hidden size-9 items-center justify-center rounded-md opacity-0 transition-opacity group-hover/option:opacity-100 group-focus-within/option:opacity-100 focus-visible:opacity-100 lg:inline-flex",
                        excluded
                          ? "bg-negative/10 text-negative opacity-100"
                          : "text-subtle hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <Ban className="size-3.5" aria-hidden />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    data-option-image
                    onClick={(event) => {
                      zoomTriggerRef.current = event.currentTarget;
                      setZoomOption(option);
                    }}
                    aria-label={`放大查看选项 ${option.key}`}
                    className="block w-full cursor-zoom-in"
                  >
                    <span className="block rounded-card border border-line bg-media-paper p-1.5">
                      <img
                        src={toAssetUrl(option.media!.src, tutorialKey)}
                        alt={option.media!.alt}
                        loading="lazy"
                        decoding="async"
                        className="mx-auto block h-auto max-w-full"
                        style={{ maxWidth: clampMaxWidth(option.media!.maxWidth) }}
                      />
                    </span>
                  </button>

                  {submitted && option.key === block.answer ? (
                    <Check
                      className="absolute bottom-1 right-2 size-4 text-positive"
                      aria-hidden
                    />
                  ) : null}
                  {submitted &&
                  option.key === chosen &&
                  option.key !== block.answer ? (
                    <X
                      className="absolute bottom-1 right-2 size-4 text-negative"
                      aria-hidden
                    />
                  ) : null}
                  {submitted &&
                  option.note &&
                  (typeof option.note !== "string" ||
                    option.note.trim().length > 0) ? (
                    <span
                      data-option-note
                      className={cn(
                        "mt-1 block border-l pl-2 text-[12px] leading-5",
                        option.noteTone === "positive"
                          ? "border-positive/40 text-positive"
                          : option.noteTone === "negative"
                            ? "border-negative/40 text-negative"
                            : "border-line text-muted",
                      )}
                    >
                      {typeof option.note === "string" ? (
                        option.note
                      ) : (
                        <RichParagraph tokens={option.note} />
                      )}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 grid gap-2">
            {options.map((option) => {
              const excluded = excludedKeys.includes(option.key);
              return (
                <div
                  key={option.key}
                  className="group/option relative flex min-h-11 items-stretch gap-1.5"
                >
                  <div
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("button")) return;
                      choose(option.key);
                    }}
                    className={cn(
                      "flex min-w-0 flex-1 items-start gap-1 rounded-card border px-2 py-2 text-left transition-colors",
                      optionClass(option.key),
                      submitted ? "cursor-default" : "cursor-pointer",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => choose(option.key)}
                      disabled={submitted || excluded}
                      aria-pressed={chosen === option.key}
                      aria-label={`选择选项 ${option.key}`}
                      className="inline-flex size-11 shrink-0 items-start justify-start p-1 disabled:cursor-default"
                    >
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-md border border-line bg-surface-2 text-xs font-medium num",
                          chosen === option.key ? "text-accent" : "text-muted",
                        )}
                      >
                        {option.key}
                      </span>
                    </button>
                    <span className="min-w-0 flex-1 text-[13.5px] leading-[1.8] text-ink">
                      {option.text && option.text.length > 0 ? (
                        <HighlightedRichText tokens={option.text} />
                      ) : null}
                      {option.media ? (
                        <button
                          type="button"
                          data-option-image
                          onClick={(event) => {
                            zoomTriggerRef.current = event.currentTarget;
                            setZoomOption(option);
                          }}
                          aria-label={`放大查看选项 ${option.key}`}
                          className="mt-1 block max-w-full cursor-zoom-in rounded-card border border-line bg-media-paper p-1.5 text-left"
                        >
                          <img
                            src={toAssetUrl(option.media.src, tutorialKey)}
                            alt={option.media.alt}
                            loading="lazy"
                            decoding="async"
                            className="mx-auto block h-auto max-w-full"
                            style={{ maxWidth: clampMaxWidth(option.media.maxWidth) }}
                          />
                        </button>
                      ) : null}
                      {submitted &&
                      option.note &&
                      (typeof option.note !== "string" ||
                        option.note.trim().length > 0) ? (
                        <span
                          data-option-note
                          className={cn(
                            "mt-1 block border-l pl-2 text-[12px] leading-5",
                            option.noteTone === "positive"
                              ? "border-positive/40 text-positive"
                              : option.noteTone === "negative"
                                ? "border-negative/40 text-negative"
                                : "border-line text-muted",
                          )}
                        >
                          {typeof option.note === "string" ? (
                            option.note
                          ) : (
                            <RichParagraph tokens={option.note} />
                          )}
                        </span>
                      ) : null}
                    </span>
                    {submitted && option.key === block.answer ? (
                      <Check
                        className="mt-2 size-4 shrink-0 text-positive"
                        aria-hidden
                      />
                    ) : null}
                    {submitted &&
                    option.key === chosen &&
                    option.key !== block.answer ? (
                      <X
                        className="mt-2 size-4 shrink-0 text-negative"
                        aria-hidden
                      />
                    ) : null}
                  </div>

                  {!submitted && !isMethodSelfTest ? (
                    <button
                      type="button"
                      onClick={() => toggleExclude(option.key)}
                      aria-pressed={excluded}
                      aria-label={
                        excluded
                          ? `取消排除选项 ${option.key}`
                          : `排除选项 ${option.key}`
                      }
                      title={excluded ? "取消排除" : "排除此选项"}
                      className={cn(
                        "hidden shrink-0 items-center justify-center self-center rounded-lg border p-1.5 opacity-0 transition-opacity group-hover/option:opacity-100 group-focus-within/option:opacity-100 focus-visible:opacity-100 lg:inline-flex",
                        excluded
                          ? "border-negative/40 bg-negative/10 text-negative opacity-100"
                          : "border-line text-subtle hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <Ban className="size-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {excludedSummary ? (
          <p className="mt-1 text-xs text-subtle">{excludedSummary}</p>
        ) : null}
        {excludeNotice ? (
          <p className="mt-1 text-xs text-negative" role="status">
            {excludeNotice}
          </p>
        ) : null}

        <div
          data-question-actions
          className="question-actions mt-3 flex flex-wrap items-center gap-2"
        >
          {!submitted && isChoice ? (
            <button
              type="button"
              onClick={submit}
              disabled={!chosen || !ready}
              className="inline-flex items-center rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              提交答案
            </button>
          ) : submitted ? (
            <p
              data-question-result
              className={cn(
                "text-xs font-medium",
                correct ? "text-positive" : "text-negative",
              )}
            >
              {correct ? "回答正确" : "回答错误"} · 正确答案 {block.answer}
              <span
                data-question-duration
                className="ml-2 font-normal text-subtle"
              >
                用时 {formatDurationMs(latestAttempt?.durationMs)}
              </span>
            </p>
          ) : null}

          {block.analysis.length > 0 && canToggleAnalysis ? (
            <button
              type="button"
              data-analysis-toggle
              onClick={() => setShowAnalysis((value) => !value)}
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
              aria-expanded={showAnalysis}
            >
              {showAnalysis && (!isMethodSelfTest || submitted) ? (
                <ChevronUp className="size-3" aria-hidden />
              ) : (
                <ChevronDown className="size-3" aria-hidden />
              )}
              {showAnalysis ? "收起解析" : "展开解析"}
            </button>
          ) : null}

          <div className="ml-auto flex items-center gap-1 lg:hidden">
            <button
              type="button"
              onClick={openNote}
              aria-label="本题笔记"
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-line px-2 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              <NotebookPen className="size-4" aria-hidden />
              笔记
              {hasNote ? (
                <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              ) : null}
            </button>
            <QuestionActionsMenu
              {...menuProps}
              triggerContent={
                <>
                  <MoreHorizontal className="size-4" aria-hidden />
                  更多
                </>
              }
              triggerLabel="更多题目操作"
              triggerClassName="inline-flex h-11 items-center gap-1 rounded-lg border border-line px-2 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            />
          </div>
        </div>

        {showErrorPanel ? (
          <div className="mt-3 rounded-lg border border-line bg-surface-2 p-2">
            <p className="text-xs text-muted">
              这道题错在哪？可多选，只用于复习上下文，不影响正确率和复习排期。
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {TUTORIAL_ERROR_TAGS.map((tag) => {
                const active = tagDraft.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setTagDraft((current) =>
                        active
                          ? current.filter((item) => item !== tag)
                          : [...current, tag],
                      )
                    }
                    className={cn(
                      "rounded-md border px-2 py-1 text-xs",
                      active
                        ? "border-accent/40 bg-accent/10 text-accent"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorPanelDismissed(true);
                  setErrorPanelOpen(false);
                }}
                className="rounded-md px-2 py-1 text-xs text-muted hover:text-ink"
              >
                跳过
              </button>
              {savedTags.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    clearErrorTags(block.id);
                    setTagDraft([]);
                    setErrorPanelOpen(false);
                  }}
                  className="rounded-md px-2 py-1 text-xs text-negative hover:bg-negative/10"
                >
                  清空错因
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setErrorTags(block.id, tagDraft);
                  setErrorPanelOpen(false);
                  setErrorPanelDismissed(true);
                }}
                className="rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs text-accent"
              >
                保存错因
              </button>
            </div>
          </div>
        ) : null}

        {showAnalysis ? (
          <div className="mt-3 space-y-2 border-t border-line pt-3">
            <p className="text-xs text-subtle">解析</p>
            {!isChoice ? (
              <p className="text-xs text-muted">参考答案：{block.answer}</p>
            ) : null}
            {block.analysis.map((paragraph, index) => (
              <HighlightedParagraph key={index} tokens={paragraph} />
            ))}
            <AnalysisSupplements
              supplements={block.analysisSupplements}
              tutorialKey={tutorialKey}
            />
          </div>
        ) : null}

        {zoomOption?.media ? (
          <ImageLightbox
            open
            media={zoomOption.media}
            tutorialKey={tutorialKey}
            onClose={() => setZoomOption(null)}
            triggerRef={zoomTriggerRef}
          />
        ) : null}

        {!isMethodSelfTest ? (
          <AnnotationCanvas
            blockId={block.id}
            editing={annotating}
            onExit={() => setAnnotating(false)}
          />
        ) : null}
      </section>
    </HintHighlightProvider>
  );
}
