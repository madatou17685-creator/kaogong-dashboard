"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { PanelLeftOpen } from "lucide-react";
import type { ShenlunInputMedium } from "@kg/db";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import { GuidedMaterialPane } from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import {
  layoutShenlunText,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import type { UserMaterialHighlight } from "@/lib/shenlun-highlight-match";
import {
  decodeGuidedDraftPayload,
  encodeGuidedDraftPayload,
  getLocalDateKey,
} from "@/lib/shenlun-guided-pass";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";
import {
  GuidedEssayStepOutline,
  GuidedSmallStepAudit,
} from "./guided-step-audit";
import { GuidedSmallStepHighlight } from "./guided-step-highlight";
import { GuidedStepHeader } from "./guided-step-header";
import { GuidedStepWrite } from "./guided-step-write";
import { useGuidedChecks } from "./use-guided-checks";
import { useGuidedPersistence } from "./use-guided-persistence";

type NarrowViewMode = "stacked" | "steps" | "material";

export function ShenlunGuidedWalkthrough({
  courseKey,
  lessonSlug,
  config,
  data,
  initialDraft,
  initialCompleted,
  practicedBankCount = 0,
  onBlindAbandoned,
  onCompleted,
  onGoToBank,
}: {
  courseKey: string;
  lessonSlug: string;
  config: ShenlunGuidedExampleConfig;
  data: GuidedExampleData;
  initialDraft: string;
  initialCompleted: boolean;
  practicedBankCount?: number;
  onBlindAbandoned?: () => void;
  onCompleted: () => void;
  onGoToBank: () => void;
}) {
  const initialDecoded = useMemo(
    () => decodeGuidedDraftPayload(initialDraft),
    [initialDraft],
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepsPaneRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<WritingEditorHandle | null>(null);
  const initialEncoded = useMemo(
    () =>
      encodeGuidedDraftPayload(
        initialDecoded.text,
        initialDecoded.checkedPoints,
        initialDecoded.blindAbandonedDate,
      ),
    [initialDecoded.blindAbandonedDate, initialDecoded.checkedPoints, initialDecoded.text],
  );

  const maxStep = data.kind === "small" ? 3 : 2;
  const [step, setStep] = useState<1 | 2 | 3>(
    initialCompleted ? (maxStep as 2 | 3) : 1,
  );
  const [wideMaterialOpen, setWideMaterialOpen] = useState(true);
  const [narrowView, setNarrowView] = useState<NarrowViewMode>("stacked");
  const [selectedMatId, setSelectedMatId] = useState("all");
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(0);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(null);
  const [activeEssayAnchorParaId, setActiveEssayAnchorParaId] = useState<string | null>(null);
  const [auditObjectNote, setAuditObjectNote] = useState("");
  const [auditFlags, setAuditFlags] = useState<string[]>([]);
  const [auditRevealed, setAuditRevealed] = useState(initialCompleted);
  const [userHighlights, setUserHighlights] = useState<UserMaterialHighlight[]>([]);
  const [highlightGraded, setHighlightGraded] = useState(false);
  const [essayTitle, setEssayTitle] = useState("");
  const [essayThesis, setEssayThesis] = useState("");
  const [essayPts, setEssayPts] = useState<[string, string, string]>(["", "", ""]);
  const [essayOutlineRevealed, setEssayOutlineRevealed] = useState(false);
  const [inputMedium, setInputMedium] = useState<ShenlunInputMedium>("keyboard");
  const [draftText, setDraftText] = useState(initialDecoded.text);
  const [checkedPoints, setCheckedPoints] = useState<string[]>(initialDecoded.checkedPoints);
  const [blindAbandonedDate, setBlindAbandonedDate] = useState<string | null>(
    initialDecoded.blindAbandonedDate,
  );
  const [firstAttemptBlocked, setFirstAttemptBlocked] = useState(false);
  const [compareOpen, setCompareOpen] = useState(
    initialCompleted || initialDecoded.blindAbandonedDate !== null,
  );
  const [completed, setCompleted] = useState(initialCompleted);
  const [refIdx, setRefIdx] = useState(0);
  const [submittedPaperChars, setSubmittedPaperChars] = useState<number>(0);
  const [autoArchiveOnPass, setAutoArchiveOnPass] = useState(false);

  const targetMax = config.writeTargetChars;
  const minPassChars =
    config.minPassChars ?? Math.max(40, Math.round(targetMax * 0.45));
  const charCount = draftText.replace(/\s+/gu, "").length;
  const gridCells = useMemo(
    () => layoutShenlunText(draftText, targetMax).physicalCellCount,
    [draftText, targetMax],
  );
  const persistence = useGuidedPersistence({
    courseKey,
    lessonSlug,
    questionKey: data.questionKey,
    paperId: data.paperId,
    inputMedium,
    draftText,
    gridCells,
    charCount,
    submittedPaperChars,
    checkedPoints,
    blindAbandonedDate,
    initialEncoded,
  });

  const [prevSlug, setPrevSlug] = useState(lessonSlug);
  if (prevSlug !== lessonSlug) {
    setPrevSlug(lessonSlug);
    const nextMax = data.kind === "small" ? 3 : 2;
    setStep(initialCompleted ? (nextMax as 2 | 3) : 1);
    setSelectedMatId("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveEssayAnchorParaId(null);
    setAuditObjectNote("");
    setAuditFlags([]);
    setAuditRevealed(initialCompleted);
    setUserHighlights([]);
    setHighlightGraded(false);
    setEssayTitle("");
    setEssayThesis("");
    setEssayPts(["", "", ""]);
    setEssayOutlineRevealed(false);
    setDraftText(initialDecoded.text);
    setCheckedPoints(initialDecoded.checkedPoints);
    setBlindAbandonedDate(initialDecoded.blindAbandonedDate);
    setFirstAttemptBlocked(false);
    setCompareOpen(initialCompleted || initialDecoded.blindAbandonedDate !== null);
    setCompleted(initialCompleted);
    persistence.setArchivedToBank(false);
    setSubmittedPaperChars(0);
    persistence.setSaveState("idle");
  }
  const effectiveSmallMax =
    data.kind === "small" ? (data.wordLimit?.max ?? targetMax) : null;
  const smallGridRedLine =
    effectiveSmallMax && effectiveSmallMax > 0
      ? Math.ceil(effectiveSmallMax * 1.05)
      : null;
  const isSmallOverRedLine =
    data.kind === "small" &&
    inputMedium === "keyboard" &&
    smallGridRedLine !== null &&
    gridCells > smallGridRedLine;
  const effectiveSubmittedChars =
    inputMedium === "paper"
      ? Math.max(submittedPaperChars, charCount)
      : charCount;
  const totalCheckItems =
    data.kind === "small" ? data.points.length : data.drill.checks.length;

  const {
    passGate,
    blindGate,
    canConfirmPass,
    gradedResult,
    liveChecks,
    essayDiagnosis,
    essayOutlineLiveCheck,
    outlineSummary,
  } = useGuidedChecks({
    config,
    data,
    inputMedium,
    draftText,
    charCount,
    gridCells,
    targetMax,
    minPassChars,
    isSmallOverRedLine,
    effectiveSubmittedChars,
    checkedPointsCount: checkedPoints.length,
    totalCheckItems,
    blindAbandonedDate,
    practicedBankCount,
    userHighlights,
    highlightGraded,
    essayTitle,
    essayThesis,
    essayPts,
  });

  const hasSmallAuditInput =
    auditObjectNote.trim().length >= 3 || auditFlags.length > 0;

  const handleAddHighlight = useCallback(
    (h: Omit<UserMaterialHighlight, "id">) => {
      setUserHighlights((prev) => {
        const dup = prev.some(
          (x) =>
            x.materialId === h.materialId &&
            x.paragraphId === h.paragraphId &&
            Math.abs(x.start - h.start) <= 2 &&
            Math.abs(x.end - h.end) <= 2,
        );
        if (dup) return prev;
        return [
          ...prev,
          {
            ...h,
            id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          },
        ];
      });
    },
    [],
  );

  const handleRemoveHighlight = useCallback((id: string) => {
    setUserHighlights((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const ensureMaterialVisible = useCallback(
    (materialId?: string): boolean => {
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
      let needsWait = false;
      if (isWide && !wideMaterialOpen) {
        setWideMaterialOpen(true);
        needsWait = true;
      } else if (!isWide && narrowView === "steps") {
        setNarrowView("stacked");
        needsWait = true;
      }
      if (materialId && selectedMatId !== "all" && selectedMatId !== materialId) {
        setSelectedMatId("all");
        needsWait = true;
      }
      return needsWait;
    },
    [narrowView, selectedMatId, wideMaterialOpen],
  );

  const locateCandidate = useCallback(
    (cid: string, materialId?: string) => {
      setActiveCandidateId(cid);
      const scroll = () => {
        const el = document.getElementById(`guided-cand-${cid}`);
        if (el) scrollIntoViewSafe(el, { block: "center" });
      };
      if (ensureMaterialVisible(materialId)) window.requestAnimationFrame(scroll);
      else scroll();
    },
    [ensureMaterialVisible],
  );

  const locateParagraph = useCallback(
    (paragraphId: string, materialId?: string) => {
      setActiveEssayAnchorParaId(paragraphId);
      const scroll = () => {
        const el = document.getElementById(`guided-essay-anchor-${paragraphId}`);
        if (el) scrollIntoViewSafe(el, { block: "center" });
      };
      if (ensureMaterialVisible(materialId)) window.requestAnimationFrame(scroll);
      else scroll();
    },
    [ensureMaterialVisible],
  );

  const handleSubmitGuided = (paperEstimatedChars?: number) => {
    if (inputMedium === "paper" && typeof paperEstimatedChars === "number") {
      setSubmittedPaperChars(Math.max(0, Math.round(paperEstimatedChars)));
    }
    persistence.persistDraft(draftText, checkedPoints, blindAbandonedDate);
    if (!completed && !compareOpen && !blindGate.canUnlockReference) {
      setFirstAttemptBlocked(true);
      return;
    }
    setFirstAttemptBlocked(false);
    setCompareOpen(true);
  };

  const handleAbandonBlindAndReveal = () => {
    const todayKey = getLocalDateKey();
    setBlindAbandonedDate(todayKey);
    setFirstAttemptBlocked(false);
    setCompareOpen(true);
    persistence.persistDraft(draftText, checkedPoints, todayKey);
    onBlindAbandoned?.();
  };

  const handleConfirmGuidedPass = () => {
    if (!canConfirmPass) return;
    persistence.persistDraft(draftText, checkedPoints);
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "answer",
        courseKey,
        questionId: `guided:${lessonSlug}`,
        lessonId: lessonSlug,
        source: "lesson",
        choice: `guided-done:${effectiveSubmittedChars}chars`,
        correct: true,
      }),
    }).catch(() => {});
    if (
      autoArchiveOnPass &&
      !persistence.archivedToBank &&
      effectiveSubmittedChars >= 20
    ) {
      void persistence.handleArchiveToReviewCenter(effectiveSubmittedChars);
    }
    setCompleted(true);
    onCompleted();
  };

  const materialPaneStep: 1 | 2 | 3 | 4 =
    data.kind === "small"
      ? step === 1 ? 1 : 4
      : step === 1 ? (essayOutlineRevealed ? 2 : 1) : 4;

  const freeHighlightMode: "off" | "collecting" | "graded" =
    data.kind === "small"
      ? step === 2 ? (highlightGraded ? "graded" : "collecting") : "off"
      : step === 1 && !essayOutlineRevealed ? "collecting" : "off";

  return (
    <div
      ref={containerRef}
      data-guided-practice-v5
      className="@container/guided space-y-3"
    >
      <GuidedStepHeader
        lessonSlug={lessonSlug}
        paperId={data.paperId}
        questionId={data.questionId}
        year={data.year}
        provinceDisplay={data.provinceDisplay}
        title={data.title}
        focusNote={config.focusNote}
        kind={data.kind}
        step={step}
        completed={completed}
        wideMaterialOpen={wideMaterialOpen}
        onExpandMaterial={() => setWideMaterialOpen(true)}
        onSelectStep={(num) => {
          setStep(num);
          if (narrowView === "material") setNarrowView("stacked");
        }}
      />

      <div
        className={cn(
          "grid items-stretch gap-3.5 @[800px]/guided:h-[calc(100dvh-168px)] @[800px]/guided:min-h-[540px] @[800px]/guided:grid-rows-[minmax(0,1fr)]",
          wideMaterialOpen
            ? "@[800px]/guided:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)]"
            : "grid-cols-1",
        )}
      >
        <div
          className={cn(
            "min-h-0 min-w-0",
            !wideMaterialOpen && "@[800px]/guided:hidden",
            narrowView === "steps" && "hidden @[800px]/guided:block",
          )}
        >
          <GuidedMaterialPane
            data={data}
            step={materialPaneStep}
            selectedMatId={selectedMatId}
            onSelectMatId={setSelectedMatId}
            activeCandidateId={activeCandidateId}
            activeBucketCandidateIds={new Set()}
            onSelectCandidate={setActiveCandidateId}
            activeChunkIdx={activeChunkIdx}
            onSelectChunkIdx={setActiveChunkIdx}
            activeEssayAnchorParaId={activeEssayAnchorParaId}
            onSelectEssayAnchor={setActiveEssayAnchorParaId}
            step4ShowHints={compareOpen}
            onToggleStep4Hints={() => setCompareOpen((v) => !v)}
            narrowMode={narrowView === "material" ? "material" : "stacked"}
            onToggleNarrowExpand={() =>
              setNarrowView((m) => (m === "material" ? "stacked" : "material"))
            }
            onCloseMaterial={() => {
              const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
              if (isWide) setWideMaterialOpen(false);
              else setNarrowView("steps");
            }}
            onJumpToSteps={() => {
              setNarrowView("stacked");
              window.requestAnimationFrame(() => {
                if (stepsPaneRef.current) {
                  scrollIntoViewSafe(stepsPaneRef.current, { block: "start" });
                }
              });
            }}
            suppressPromptChunks={
              data.kind === "small" ? !auditRevealed : !essayOutlineRevealed
            }
            freeHighlightMode={freeHighlightMode}
            userHighlights={userHighlights}
            onAddUserHighlight={handleAddHighlight}
            onRemoveUserHighlight={handleRemoveHighlight}
            gradedResult={gradedResult}
            showSourceMeta={false}
            fillSplitHeight
          />
        </div>

        <section
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet shenlun-pane-scroll min-h-0 min-w-0 space-y-4 p-4 sm:p-5",
            narrowView === "material" && "hidden @[800px]/guided:block",
          )}
        >
          {narrowView === "steps" ? (
            <div className="flex justify-end @[800px]/guided:hidden">
              <button
                type="button"
                onClick={() => setNarrowView("stacked")}
                className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink"
              >
                <PanelLeftOpen className="size-3" aria-hidden />
                展开题干与材料原文
              </button>
            </div>
          ) : null}

          {data.kind === "small" && step === 1 ? (
            <GuidedSmallStepAudit
              data={data}
              auditObjectNote={auditObjectNote}
              auditFlags={auditFlags}
              auditRevealed={auditRevealed}
              hasSmallAuditInput={hasSmallAuditInput}
              activeChunkIdx={activeChunkIdx}
              onChangeObjectNote={setAuditObjectNote}
              onToggleFlag={(flag) =>
                setAuditFlags((prev) =>
                  prev.includes(flag) ? prev.filter((x) => x !== flag) : [...prev, flag],
                )
              }
              onToggleReveal={() => setAuditRevealed((v) => !v)}
              onSelectChunkIdx={setActiveChunkIdx}
              onNextStep={() => setStep(2)}
            />
          ) : null}

          {data.kind === "small" && step === 2 ? (
            <GuidedSmallStepHighlight
              data={data}
              userHighlights={userHighlights}
              highlightGraded={highlightGraded}
              gradedResult={gradedResult}
              onRemoveHighlight={handleRemoveHighlight}
              onGrade={() => setHighlightGraded(true)}
              onReset={() => {
                setHighlightGraded(false);
                setUserHighlights([]);
              }}
              onPrevStep={() => setStep(1)}
              onNextStep={() => setStep(3)}
              onLocateCandidate={locateCandidate}
            />
          ) : null}

          {data.kind === "essay" && step === 1 ? (
            <GuidedEssayStepOutline
              data={data}
              essayTitle={essayTitle}
              essayThesis={essayThesis}
              essayPts={essayPts}
              essayOutlineRevealed={essayOutlineRevealed}
              essayOutlineLiveCheck={essayOutlineLiveCheck}
              onChangeTitle={setEssayTitle}
              onChangeThesis={setEssayThesis}
              onChangePoint={(idx, val) =>
                setEssayPts((prev) => {
                  const next: [string, string, string] = [...prev];
                  next[idx] = val;
                  return next;
                })
              }
              onToggleReveal={() => setEssayOutlineRevealed((v) => !v)}
              onNextStep={() => setStep(2)}
              onLocateParagraph={locateParagraph}
            />
          ) : null}

          {step === maxStep ? (
            <GuidedStepWrite
              lessonSlug={lessonSlug}
              config={config}
              data={data}
              editorRef={editorRef}
              draftText={draftText}
              inputMedium={inputMedium}
              charCount={charCount}
              gridCells={gridCells}
              targetMax={targetMax}
              minPassChars={minPassChars}
              smallGridRedLine={smallGridRedLine}
              isSmallOverRedLine={isSmallOverRedLine}
              effectiveSubmittedChars={effectiveSubmittedChars}
              userHighlights={userHighlights}
              outlineSummary={outlineSummary}
              essayTitle={essayTitle}
              essayThesis={essayThesis}
              essayPts={essayPts}
              saveState={persistence.saveState}
              liveChecks={liveChecks}
              compareOpen={compareOpen}
              firstAttemptBlocked={firstAttemptBlocked}
              checkedPoints={checkedPoints}
              totalCheckItems={totalCheckItems}
              passGate={passGate}
              blindGate={blindGate}
              essayDiagnosis={essayDiagnosis}
              refIdx={refIdx}
              completed={completed}
              archiving={persistence.archiving}
              archivedToBank={persistence.archivedToBank}
              autoArchiveOnPass={autoArchiveOnPass}
              onBackStep={() => setStep((maxStep - 1) as 1 | 2)}
              onChangeText={setDraftText}
              onChangeMedium={setInputMedium}
              onSubmitGuided={handleSubmitGuided}
              onAbandonBlindAndReveal={handleAbandonBlindAndReveal}
              onSelectRefIdx={setRefIdx}
              onToggleCheckedPoint={(id) =>
                setCheckedPoints((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                )
              }
              onToggleAutoArchive={setAutoArchiveOnPass}
              onLocateParagraph={locateParagraph}
              onConfirmPass={handleConfirmGuidedPass}
              onArchiveToReviewCenter={() =>
                void persistence.handleArchiveToReviewCenter()
              }
              onGoToBank={onGoToBank}
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
