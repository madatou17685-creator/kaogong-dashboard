"use client";

import { useState, type RefObject } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Send,
} from "lucide-react";
import type { QbankSessionRecord } from "@kg/db";
import { QbankMaterialBlocks } from "@/components/qbank/qbank-material-panel";
import {
  MockDurationBadges,
  MockElapsedReadout,
  type MockClockStore,
} from "@/components/qbank/qbank-mock-clock";
import type { QbankFlatEntry } from "@/components/qbank/qbank-mock-review";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
  type CustomScratchpadStorage,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import {
  PracticeQuestionView,
  type PracticeQuestionSessionAdapter,
} from "@/components/tutorial/workbench/practice-question-view";
import { qbankQuestionToIR } from "@/lib/qbank-adapter";
import type { QbankSetPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

export function QbankMockRunner({
  bankKey,
  courseKey,
  set,
  totalQuestions,
  flatEntries,
  activeSession,
  mockCursor,
  mockAnswers,
  mockExcluded,
  mockAnsweredCount,
  mockPaused,
  mockSaveHint,
  mockScratchpadOpen,
  blankPadOpen,
  hideMaterialInk,
  wideMaterialPane,
  clockStore,
  pauseResumeBtnRef,
  onResumeMock,
  onOpenSubmitModal,
  onToggleScratchpad,
  onExitScratchpad,
  onToggleBlankPad,
  onToggleHideMaterialInk,
  onToggleWideMaterialPane,
  onJumpCursor,
  onSelectChoice,
  onToggleExclude,
  makeAdapter,
  getScratchpadStorage,
}: {
  bankKey: string;
  courseKey: string;
  set: QbankSetPageData["set"];
  totalQuestions: number;
  flatEntries: readonly QbankFlatEntry[];
  activeSession: QbankSessionRecord;
  mockCursor: number;
  mockAnswers: Readonly<Record<string, string>>;
  mockExcluded: Readonly<Record<string, string[]>>;
  mockAnsweredCount: number;
  mockPaused: boolean;
  mockSaveHint: string | null;
  mockScratchpadOpen: boolean;
  blankPadOpen: boolean;
  hideMaterialInk: boolean;
  wideMaterialPane: boolean;
  clockStore: MockClockStore;
  pauseResumeBtnRef: RefObject<HTMLButtonElement | null>;
  onResumeMock: () => void;
  onOpenSubmitModal: () => void;
  onToggleScratchpad: () => void;
  onExitScratchpad: () => void;
  onToggleBlankPad: () => void;
  onToggleHideMaterialInk: () => void;
  onToggleWideMaterialPane: () => void;
  onJumpCursor: (idx: number) => void;
  onSelectChoice: (questionId: string, choice: string | null) => void;
  onToggleExclude: (questionId: string, key: string, optionCount: number) => void;
  makeAdapter: (
    questionId: string,
    forceChoice?: string | null,
    forceCorrect?: boolean | null,
  ) => PracticeQuestionSessionAdapter;
  getScratchpadStorage: (targetId: string) => CustomScratchpadStorage;
}) {
  const [standaloneSheetExpanded, setStandaloneSheetExpanded] = useState(false);
  const [mobilePane, setMobilePane] = useState<"split" | "material" | "question">(
    "split",
  );

  if (mockPaused) {
    return (
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="mock-pause-title"
        data-testid="mock-pause-curtain"
        className="mx-auto max-w-lg py-10"
      >
        <div className="riso-card-active space-y-4 p-8 text-center">
          <div className="mx-auto inline-flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-riso-butter text-riso-ink">
            <Pause className="size-5" aria-hidden />
          </div>
          <h2
            id="mock-pause-title"
            className="font-display text-xl font-bold text-ink"
          >
            模考计时已暂停
          </h2>
          <p className="text-xs leading-6 text-muted">
            为还原考场计时真实性，暂停期间已隐藏材料与题目内容。累计已答{" "}
            <span className="font-mono font-bold num text-ink">
              {mockAnsweredCount}/{totalQuestions}
            </span>{" "}
            题，已用时 <MockElapsedReadout store={clockStore} />。
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              ref={pauseResumeBtnRef}
              type="button"
              onClick={onResumeMock}
              className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-accent px-5 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong"
            >
              <Play className="size-4" aria-hidden />
              继续模考（Esc）
            </button>
            <button
              type="button"
              onClick={() => {
                onResumeMock();
                onOpenSubmitModal();
              }}
              className="riso-pill tap-control inline-flex min-h-11 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
            >
              <Send className="size-3.5" aria-hidden />
              直接交卷
            </button>
          </div>
        </div>
      </section>
    );
  }

  const currentEntry = flatEntries[mockCursor] ?? flatEntries[0]!;
  const isStandalone = currentEntry.material.blocks.length === 0;
  // 模考按 sessionId 隔离空白草稿层，彻底杜绝旧算式剧透
  const sessionInkTargetId = isStandalone
    ? `q:${currentEntry.question.id}:sess:${activeSession.id}`
    : `mat:${currentEntry.material.id}:sess:${activeSession.id}`;
  const scratchpadStorage = getScratchpadStorage(sessionInkTargetId);

  if (isStandalone) {
    const progressPct = Math.round(
      (mockAnsweredCount / Math.max(1, totalQuestions)) * 100,
    );
    return (
      <div className="mx-auto max-w-4xl space-y-2.5">
        {/* 20 题紧凑单行答题卡（默认收成进度条 + 单行题号条，可按需展开全部） */}
        <div className="riso-sheet space-y-1.5 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-2xs text-muted">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">
                已答{" "}
                <span className="font-mono font-bold num">
                  {mockAnsweredCount}/{totalQuestions}
                </span>
              </span>
              <span
                aria-hidden
                className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-2 sm:inline-block"
              >
                <span
                  className="block h-full rounded-full bg-mark transition-[width]"
                  style={{ width: `${progressPct}%` }}
                />
              </span>
              <MockDurationBadges
                store={clockStore}
                materialNo={currentEntry.material.materialNo}
                questionId={currentEntry.question.id}
                showMaterialDuration={false}
              />
              {mockSaveHint ? (
                <span className="text-2xs text-subtle">{mockSaveHint}</span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStandaloneSheetExpanded((v) => !v)}
                aria-expanded={standaloneSheetExpanded}
                className="tap-compact inline-flex min-h-7 items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-2xs font-medium text-ink hover:border-line-strong hover:bg-surface-2"
              >
                {standaloneSheetExpanded ? (
                  <>
                    收起答题卡
                    <ChevronUp className="size-3" aria-hidden />
                  </>
                ) : (
                  <>
                    展开全部 {totalQuestions} 题
                    <ChevronDown className="size-3" aria-hidden />
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenSubmitModal}
                className="tap-compact font-semibold text-accent hover:underline"
              >
                统一交卷
              </button>
            </div>
          </div>
          {standaloneSheetExpanded ? (
            <div className="grid grid-cols-5 gap-1.5 pt-0.5 sm:grid-cols-10">
              {flatEntries.map((entry, globalIdx) => {
                const isCur = globalIdx === mockCursor;
                const answered = Boolean(
                  mockAnswers[entry.question.id] &&
                    mockAnswers[entry.question.id] !== "__GIVE_UP__",
                );
                return (
                  <button
                    key={entry.question.id}
                    type="button"
                    onClick={() => onJumpCursor(globalIdx)}
                    aria-label={`跳至第 ${entry.question.questionNo} 题`}
                    aria-current={isCur ? "step" : undefined}
                    className={cn(
                      "tap-control flex min-h-8 items-center justify-center rounded-[4px] border font-mono text-2xs font-medium num transition-colors",
                      isCur
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : answered
                          ? "border-mark/50 bg-mark text-mark-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {entry.question.questionNo}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className="flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5"
              aria-label="题号快捷跳转条"
            >
              {flatEntries.map((entry, globalIdx) => {
                const isCur = globalIdx === mockCursor;
                const answered = Boolean(
                  mockAnswers[entry.question.id] &&
                    mockAnswers[entry.question.id] !== "__GIVE_UP__",
                );
                return (
                  <button
                    key={entry.question.id}
                    type="button"
                    onClick={() => onJumpCursor(globalIdx)}
                    aria-label={`跳至第 ${entry.question.questionNo} 题`}
                    aria-current={isCur ? "step" : undefined}
                    className={cn(
                      "tap-compact flex h-7 min-w-7 shrink-0 flex-1 items-center justify-center rounded-[4px] border font-mono text-2xs font-medium num transition-colors",
                      isCur
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : answered
                          ? "border-mark/50 bg-mark text-mark-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {entry.question.questionNo}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 当前独立模考题（限制题干图上限高度使 1440×900 一屏完整露出题干与选项，点击灯箱仍看原图） */}
        <div className="[&_figure_img]:max-h-[34vh] [&_figure_img]:w-auto [&_figure_img]:object-contain sm:[&_figure_img]:max-h-[36vh]">
          <PracticeQuestionView
            key={`mock-${currentEntry.question.id}`}
            question={qbankQuestionToIR(currentEntry.question, undefined, {
              hideAnswer: true,
            })}
            indexLabel={`第 ${currentEntry.question.questionNo} / ${totalQuestions} 题`}
            courseKey={courseKey}
            showScratchpad={true}
            scratchpadTargetId={sessionInkTargetId}
            customScratchpadStorage={scratchpadStorage}
            hideSharedMaterial={true}
            globalShortcuts
            hideSourceBeforeSubmit
            onNextQuestion={
              mockCursor < totalQuestions - 1
                ? () => onJumpCursor(Math.min(totalQuestions - 1, mockCursor + 1))
                : undefined
            }
            sessionAdapter={makeAdapter(currentEntry.question.id, null, null)}
            deferredSelection={{
              selectedChoice: mockAnswers[currentEntry.question.id] ?? null,
              excludedKeys: mockExcluded[currentEntry.question.id] ?? [],
              onSelectChoice: (choice) =>
                onSelectChoice(currentEntry.question.id, choice),
              onToggleExclude: (key) =>
                onToggleExclude(
                  currentEntry.question.id,
                  key,
                  currentEntry.question.options.length,
                ),
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={mockCursor <= 0}
            onClick={() => onJumpCursor(Math.max(0, mockCursor - 1))}
            className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一题
          </button>
          {mockCursor >= totalQuestions - 1 ? (
            <button
              type="button"
              onClick={onOpenSubmitModal}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-5 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
            >
              <Send className="size-3.5" aria-hidden />
              交卷查看战报
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onJumpCursor(Math.min(totalQuestions - 1, mockCursor + 1))
              }
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
            >
              下一题
              <ArrowRight className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </div>
    );
  }

  const hasMaterialStrokes = Boolean(
    scratchpadStorage.strokesJson &&
      scratchpadStorage.strokesJson !== "[]" &&
      scratchpadStorage.strokesJson.trim() !== "",
  );
  const effectiveMaterialStorage: CustomScratchpadStorage =
    hideMaterialInk && !mockScratchpadOpen
      ? { ...scratchpadStorage, strokesJson: undefined }
      : scratchpadStorage;

  return (
    <div className="space-y-3">
      {/* 移动端 (390px) & iPad 竖屏 (768px) 吸顶看材料/做题/上下双窗快切条 */}
      <div
        data-testid="mock-mobile-pane-bar"
        className="sticky top-[56px] z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-1.5 lg:hidden"
      >
        <div
          role="tablist"
          aria-label="移动端材料与题目视图切换"
          className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5"
        >
          {(
            [
              { key: "split", label: "上下双窗" },
              { key: "material", label: "看材料" },
              {
                key: "question",
                label: `做题 ${currentEntry.question.questionNo}/${totalQuestions}`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={mobilePane === tab.key}
              onClick={() => setMobilePane(tab.key)}
              className={cn(
                "tap-control min-h-9 rounded-full px-3 py-1 text-2xs font-semibold transition-colors",
                mobilePane === tab.key
                  ? "bg-riso-butter text-riso-ink shadow-control"
                  : "text-muted hover:text-ink",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleBlankPad}
          aria-pressed={blankPadOpen}
          className={cn(
            "tap-control inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-2xs font-semibold transition-colors",
            blankPadOpen
              ? "border-line-strong bg-riso-butter text-riso-ink"
              : "border-line bg-surface text-ink hover:border-line-strong",
          )}
        >
          <Pencil className="size-3.5" aria-hidden />
          演草纸
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      <aside
        className={cn(
          "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
          mobilePane === "question" && "hidden lg:block",
          mobilePane === "split" &&
            "max-h-[38dvh] overflow-y-auto rounded-card border border-line-sheet md:max-h-[42dvh] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:border-0",
          wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
        )}
      >
        <section className="riso-sheet relative space-y-3 p-4">
          <LazyQuestionScratchpad
            key={sessionInkTargetId}
            questionId={sessionInkTargetId}
            courseKey={courseKey}
            editing={mockScratchpadOpen}
            onExit={onExitScratchpad}
            customStorage={effectiveMaterialStorage}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
                {currentEntry.material.title}
              </span>
              <MockDurationBadges
                store={clockStore}
                materialNo={currentEntry.material.materialNo}
                questionId={currentEntry.question.id}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {mockSaveHint ? (
                <span className="text-2xs text-subtle">{mockSaveHint}</span>
              ) : null}
              {currentEntry.material.blocks.some((b) => b.type === "table") ? (
                <button
                  type="button"
                  onClick={onToggleWideMaterialPane}
                  aria-pressed={wideMaterialPane}
                  className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
                >
                  {wideMaterialPane ? (
                    <>
                      <Minimize2 className="size-3" aria-hidden />
                      恢复分栏
                    </>
                  ) : (
                    <>
                      <Maximize2 className="size-3" aria-hidden />
                      宽栏看表
                    </>
                  )}
                </button>
              ) : null}
              <div className="inline-flex items-center gap-1">
                <span className="sr-only">原文圈画工具</span>
                <LazyQuestionScratchpadButton
                  questionId={sessionInkTargetId}
                  courseKey={courseKey}
                  editing={mockScratchpadOpen}
                  onToggle={onToggleScratchpad}
                  customStorage={effectiveMaterialStorage}
                />
                {hasMaterialStrokes ? (
                  <button
                    type="button"
                    onClick={onToggleHideMaterialInk}
                    aria-pressed={hideMaterialInk}
                    title={hideMaterialInk ? "显示原文圈画笔迹" : "暂时隐藏原文圈画笔迹"}
                    className={cn(
                      "tap-control inline-flex items-center gap-1 rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                      hideMaterialInk
                        ? "border-mark bg-mark-soft text-mark"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {hideMaterialInk ? (
                      <>
                        <Eye className="size-3" aria-hidden />
                        显示笔迹
                      </>
                    ) : (
                      <>
                        <EyeOff className="size-3" aria-hidden />
                        隐藏笔迹
                      </>
                    )}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onToggleBlankPad}
                aria-pressed={blankPadOpen}
                title="打开独立空白演草纸抽屉，不遮挡数据表（快捷键 P）"
                className={cn(
                  "tap-control inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-xs font-semibold transition-colors",
                  blankPadOpen
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
                )}
              >
                <Pencil className="size-3.5" aria-hidden />
                空白演草纸 (P)
              </button>
            </div>
          </div>

          <QbankMaterialBlocks
            bankKey={bankKey}
            blocks={currentEntry.material.blocks}
            highlightEnabled={false}
          />
        </section>
      </aside>

      <div
        className={cn(
          "min-w-0 space-y-3",
          mobilePane === "material" && "hidden lg:block",
          mobilePane === "split" &&
            "md:max-h-[48dvh] md:overflow-y-auto md:pr-1 lg:max-h-none lg:overflow-visible lg:pr-0",
          wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
        )}
      >
        {/* 4 篇 × 5 题答题卡 */}
        <div className="riso-sheet space-y-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
            <span className="font-medium text-ink">
              答题卡（已答{" "}
              <span className="font-mono font-bold num">
                {mockAnsweredCount}/{totalQuestions}
              </span>
              ）
            </span>
            <button
              type="button"
              onClick={onOpenSubmitModal}
              className="tap-control font-semibold text-accent hover:underline"
            >
              统一交卷出战报
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {set.materials.map((mat) => (
              <div
                key={mat.id}
                className="flex items-center gap-1 rounded-control border border-line bg-surface-2/50 p-1.5"
              >
                {mat.questions.map((q) => {
                  const globalIdx = flatEntries.findIndex(
                    (e) => e.question.id === q.id,
                  );
                  const isCur = globalIdx === mockCursor;
                  const answered = Boolean(
                    mockAnswers[q.id] && mockAnswers[q.id] !== "__GIVE_UP__",
                  );
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onJumpCursor(globalIdx)}
                      aria-label={`跳至第 ${q.questionNo} 题`}
                      aria-current={isCur ? "step" : undefined}
                      className={cn(
                        "tap-compact flex h-7 flex-1 items-center justify-center rounded-[4px] border font-mono text-2xs font-medium num transition-colors",
                        isCur
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : answered
                            ? "border-mark/50 bg-mark text-mark-ink"
                            : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {q.questionNo}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* 当前模考题目（严格延迟判分态） */}
        <PracticeQuestionView
          key={`mock-${currentEntry.question.id}`}
          question={qbankQuestionToIR(currentEntry.question, undefined, {
            hideAnswer: true,
          })}
          indexLabel={`第 ${currentEntry.question.questionNo} / ${totalQuestions} 题`}
          courseKey={courseKey}
          showScratchpad={false}
          hideSharedMaterial={true}
          globalShortcuts
          hideSourceBeforeSubmit
          onNextQuestion={
            mockCursor < totalQuestions - 1
              ? () => onJumpCursor(Math.min(totalQuestions - 1, mockCursor + 1))
              : undefined
          }
          sessionAdapter={makeAdapter(currentEntry.question.id, null, null)}
          deferredSelection={{
            selectedChoice: mockAnswers[currentEntry.question.id] ?? null,
            excludedKeys: mockExcluded[currentEntry.question.id] ?? [],
            onSelectChoice: (choice) =>
              onSelectChoice(currentEntry.question.id, choice),
            onToggleExclude: (key) =>
              onToggleExclude(
                currentEntry.question.id,
                key,
                currentEntry.question.options.length,
              ),
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={mockCursor <= 0}
            onClick={() => onJumpCursor(Math.max(0, mockCursor - 1))}
            className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一题
          </button>
          {mockCursor >= totalQuestions - 1 ? (
            <button
              type="button"
              onClick={onOpenSubmitModal}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-5 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
            >
              <Send className="size-3.5" aria-hidden />
              交卷查看战报
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onJumpCursor(Math.min(totalQuestions - 1, mockCursor + 1))
              }
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
            >
              下一题
              <ArrowRight className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
