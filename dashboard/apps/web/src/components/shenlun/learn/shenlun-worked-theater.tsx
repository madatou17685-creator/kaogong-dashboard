"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { BookOpen, PanelLeftOpen } from "lucide-react";
import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";
import { GuidedMaterialPane } from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type { WorkedExampleLoadedItem } from "@/components/shenlun/learn/shenlun-guided-types";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";
import {
  scrollToDomId,
  type NarrowViewMode,
  type Step2Filter,
} from "./worked-theater-shared";
import { SmallTheaterRight } from "./worked-theater-small-right";
import { EssayTheaterRight } from "./worked-theater-essay-right";

export function ShenlunWorkedTheater({
  lessonSlug,
  workedExamples,
  defaultExampleIndex = 0,
  onGoToPractice,
}: {
  lessonSlug: string;
  workedExamples: readonly WorkedExampleLoadedItem[];
  defaultExampleIndex?: number;
  onGoToPractice: () => void;
}) {
  const safeDefaultIdx = Math.min(
    Math.max(0, defaultExampleIndex),
    Math.max(0, workedExamples.length - 1),
  );
  const [exampleIdx, setExampleIdx] = useState(safeDefaultIdx);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [wideMaterialOpen, setWideMaterialOpen] = useState(true);
  const [narrowView, setNarrowView] = useState<NarrowViewMode>("stacked");
  const [selectedMatId, setSelectedMatId] = useState("all");
  const [step2Filter, setStep2Filter] = useState<Step2Filter>("all");
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(0);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(
    null,
  );
  const [activeBucketId, setActiveBucketId] = useState("");
  const [activeEssayAnchorParaId, setActiveEssayAnchorParaId] = useState<
    string | null
  >(null);
  const [step4ShowHints, setStep4ShowHints] = useState(true);
  const [activeTracePointId, setActiveTracePointId] = useState<string | null>(
    null,
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepsPaneRef = useRef<HTMLElement | null>(null);

  const [prevSlug, setPrevSlug] = useState(lessonSlug);
  if (prevSlug !== lessonSlug) {
    setPrevSlug(lessonSlug);
    setExampleIdx(safeDefaultIdx);
    setStep(1);
    setSelectedMatId("all");
    setStep2Filter("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveBucketId("");
    setActiveEssayAnchorParaId(null);
    setActiveTracePointId(null);
    setStep4ShowHints(true);
  }

  const activeItem = workedExamples[exampleIdx] ?? workedExamples[0];
  const data = activeItem?.data;

  const effectiveBucketId = useMemo(() => {
    if (!data || data.kind !== "small") return "";
    if (
      activeBucketId &&
      data.model.buckets.some((b) => b.bucketId === activeBucketId)
    ) {
      return activeBucketId;
    }
    return data.model.buckets[0]?.bucketId ?? "";
  }, [activeBucketId, data]);

  const effectiveCandidateId = useMemo(() => {
    if (!data || data.kind !== "small") return null;
    if (
      activeCandidateId &&
      data.model.candidates.some((c) => c.candidateId === activeCandidateId)
    ) {
      return activeCandidateId;
    }
    return data.model.candidates[0]?.candidateId ?? null;
  }, [activeCandidateId, data]);

  const candidateById = useMemo(() => {
    const map = new Map<string, ShenlunMethodCandidate>();
    if (!data || data.kind !== "small") return map;
    for (const c of data.model.candidates) {
      map.set(c.candidateId, c);
    }
    return map;
  }, [data]);

  const activeBucketCandidateIds = useMemo(() => {
    if (!data || data.kind !== "small") return new Set<string>();
    const bucket = data.model.buckets.find(
      (b) => b.bucketId === effectiveBucketId,
    );
    return new Set(bucket?.candidateIds ?? []);
  }, [data, effectiveBucketId]);

  const handleSwitchExample = (nextIdx: number) => {
    setExampleIdx(nextIdx);
    setStep(1);
    setSelectedMatId("all");
    setStep2Filter("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveBucketId("");
    setActiveEssayAnchorParaId(null);
    setActiveTracePointId(null);
  };

  const ensureMaterialVisible = useCallback(
    (materialId?: string): boolean => {
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 860;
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
    (cid: string) => {
      setActiveCandidateId(cid);
      const cand = candidateById.get(cid);
      const needsWait = ensureMaterialVisible(cand?.materialId);
      if (needsWait) {
        window.requestAnimationFrame(() => scrollToDomId(`guided-cand-${cid}`));
      } else {
        scrollToDomId(`guided-cand-${cid}`);
      }
    },
    [candidateById, ensureMaterialVisible],
  );

  const locatePointSource = useCallback(
    (pointId: string, paragraphId?: string) => {
      setActiveTracePointId(pointId);
      setStep4ShowHints(true);
      if (!data || data.kind !== "small") return;
      const matchingCand = data.model.candidates.find(
        (c) => c.pointId === pointId,
      );
      if (matchingCand) {
        locateCandidate(matchingCand.candidateId);
        return;
      }
      if (paragraphId) {
        const needsWait = ensureMaterialVisible();
        if (needsWait) {
          window.requestAnimationFrame(() =>
            scrollToDomId(`guided-essay-anchor-${paragraphId}`),
          );
        } else {
          scrollToDomId(`guided-essay-anchor-${paragraphId}`);
        }
      }
    },
    [data, ensureMaterialVisible, locateCandidate],
  );

  const locateEssayAnchor = useCallback(
    (materialId: string, paragraphId: string) => {
      setActiveEssayAnchorParaId(paragraphId);
      const needsWait = ensureMaterialVisible(materialId);
      if (needsWait) {
        window.requestAnimationFrame(() =>
          scrollToDomId(`guided-essay-anchor-${paragraphId}`),
        );
      } else {
        scrollToDomId(`guided-essay-anchor-${paragraphId}`);
      }
    },
    [ensureMaterialVisible],
  );

  const handleSelectCandidateFromMaterial = useCallback(
    (cid: string) => {
      setActiveCandidateId(cid);
      if (step === 2 && data?.kind === "small") {
        const cand = candidateById.get(cid);
        if (cand) {
          const isPoint = cand.pointId !== null && cand.trap === null;
          if (
            (step2Filter === "points" && !isPoint) ||
            (step2Filter === "traps" && isPoint)
          ) {
            setStep2Filter("all");
          }
        }
        window.requestAnimationFrame(() => scrollToDomId(`worked-card-${cid}`));
      }
    },
    [candidateById, data?.kind, step, step2Filter],
  );

  if (!activeItem || !data) {
    return (
      <div className="riso-sheet p-5 text-sm text-muted">
        本讲示范真题数据暂未加载，请先检查题库构建状态。
      </div>
    );
  }

  const stepLabels =
    data.kind === "small"
      ? ([
          [1, "① 审题定界"],
          [2, "② 读材留点砍噪"],
          [3, "③ 加工与红笔升格"],
          [4, "④ 25格成品溯源"],
        ] as const)
      : ([
          [1, "① 审题锁关键词"],
          [2, "② 读材定 3 分论点"],
          [3, "③ 段落解剖与升格"],
          [4, "④ 25格整篇范文"],
        ] as const);

  return (
    <div
      ref={containerRef}
      data-worked-theater
      className="@container/guided space-y-3"
    >
      <section className="riso-sheet space-y-2.5 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {workedExamples.length > 1 ? (
              <div
                role="tablist"
                aria-label="选择本讲示范真题"
                className="inline-flex flex-wrap gap-1"
              >
                {workedExamples.map((ex, idx) => {
                  const active = idx === exampleIdx;
                  return (
                    <button
                      key={ex.config.questionKey}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSwitchExample(idx)}
                      className={cn(
                        "tap-compact rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                        active
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {ex.config.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="shrink-0 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {activeItem.config.label}
              </span>
            )}
            <span className="num shrink-0 font-mono text-xs font-semibold text-mark">
              {data.year} {data.provinceDisplay}
            </span>
            <h2 className="min-w-0 truncate font-display text-sm font-bold text-ink sm:text-base">
              {data.title}
            </h2>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {!wideMaterialOpen ? (
              <button
                type="button"
                onClick={() => setWideMaterialOpen(true)}
                className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
              >
                <PanelLeftOpen className="size-3.5" aria-hidden />
                展开材料
              </button>
            ) : null}
            <Link
              href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}`)}`}
              className="riso-tool tap-control inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
            >
              <BookOpen className="size-3" aria-hidden />
              完整试卷
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-2.5">
          <div
            role="tablist"
            aria-label="真题示范四步流程"
            className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap"
          >
            {stepLabels.map(([num, label]) => {
              const active = step === num;
              const passed = step > num;
              return (
                <button
                  key={num}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStep(num);
                    if (narrowView === "material") setNarrowView("stacked");
                  }}
                  className={cn(
                    "whitespace-nowrap rounded-control border px-3 py-1.5 text-xs transition-colors",
                    active
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : passed
                        ? "border-positive/35 bg-positive/8 font-medium text-ink hover:bg-positive/15"
                        : "border-transparent bg-surface-2/70 font-medium text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="min-w-0 flex-1 text-xs leading-5 text-muted @[1050px]/guided:text-right">
            <strong className="font-semibold text-mark">本例重点：</strong>
            {activeItem.config.focusNote}
          </p>
        </div>
      </section>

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
            step={step}
            selectedMatId={selectedMatId}
            onSelectMatId={setSelectedMatId}
            activeCandidateId={effectiveCandidateId}
            activeBucketCandidateIds={activeBucketCandidateIds}
            onSelectCandidate={handleSelectCandidateFromMaterial}
            activeChunkIdx={activeChunkIdx}
            onSelectChunkIdx={setActiveChunkIdx}
            activeEssayAnchorParaId={activeEssayAnchorParaId}
            onSelectEssayAnchor={setActiveEssayAnchorParaId}
            step4ShowHints={step4ShowHints}
            onToggleStep4Hints={() => setStep4ShowHints((v) => !v)}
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
            showSourceMeta={false}
            fillSplitHeight
          />
        </div>

        <section
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet flex min-h-0 min-w-0 flex-col overflow-hidden",
            narrowView === "material" && "hidden @[800px]/guided:flex",
          )}
        >
          {narrowView === "steps" ? (
            <div className="flex shrink-0 justify-end border-b border-line bg-surface-2/50 px-4 py-2 @[800px]/guided:hidden">
              <button
                type="button"
                onClick={() => setNarrowView("stacked")}
                className="riso-pill inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink"
              >
                <PanelLeftOpen className="size-3" aria-hidden />
                展开题干与材料
              </button>
            </div>
          ) : null}

          {data.kind === "small" ? (
            <SmallTheaterRight
              item={activeItem}
              data={data}
              step={step}
              activeChunkIdx={activeChunkIdx}
              onSelectChunkIdx={setActiveChunkIdx}
              step2Filter={step2Filter}
              onChangeFilter={setStep2Filter}
              activeCandidateId={effectiveCandidateId}
              onSelectCandidate={locateCandidate}
              activeBucketId={effectiveBucketId}
              candidateById={candidateById}
              onSelectBucket={(bid, firstCid) => {
                setActiveBucketId(bid);
                if (firstCid) locateCandidate(firstCid);
              }}
              onLocateSourceCandidate={locateCandidate}
              onLocatePointSource={locatePointSource}
              activeTracePointId={activeTracePointId}
              onPrev={() =>
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))
              }
              onNext={() =>
                setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))
              }
              onGoToPractice={onGoToPractice}
            />
          ) : (
            <EssayTheaterRight
              item={activeItem}
              data={data}
              step={step}
              activeChunkIdx={activeChunkIdx}
              onSelectChunkIdx={setActiveChunkIdx}
              onLocateEssayAnchor={locateEssayAnchor}
              onPrev={() =>
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))
              }
              onNext={() =>
                setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))
              }
              onGoToPractice={onGoToPractice}
            />
          )}
        </section>
      </div>
    </div>
  );
}
