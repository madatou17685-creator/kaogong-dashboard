"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Save,
} from "lucide-react";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import {
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { hasEssayCliche } from "@/lib/shenlun-cliche-rules";
import { analyzeSubpointOverlap } from "@/lib/shenlun-yuandong-engine";
import { cn } from "@/lib/cn";

export interface SavedEssayOutlineDraft {
  pickedTheme: string;
  pickedGenre?: string;
  title: string;
  thesis: string;
  pts: [string, string, string];
  updatedAt: number;
  elapsedSec?: number;
}

const OUTLINE_THEME_CHOICES = ["单主题", "双主题 AB", "多主题/关系型"] as const;
const OUTLINE_GENRE_CHOICES = ["议论文", "策论文", "政论文"] as const;

interface OutlineMaterialItem {
  materialId: string;
  label: string;
  title: string | null;
  paragraphs: ReadonlyArray<{ paragraphId: string; text: string }>;
}

const OUTLINE_LIMIT_SEC = 600; // 10 分钟立意计时红线

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function persistSingleOutline(
  drillId: string,
  outline: SavedEssayOutlineDraft,
): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "upsertEssayOutline",
      drillId,
      outline,
    }),
  });
}

/**
 * 10 分钟大作文真题手写提纲训（配真题给定资料原文 + 真实 10:00 倒计时 + 一键带入 60 分钟限时成文）
 */
export function EssayOutlineTrainer({
  initialOutlineDrafts = {},
  provinceFilter = "all",
  defaultQuestionKey,
  compact = false,
}: {
  initialOutlineDrafts?: Readonly<Record<string, SavedEssayOutlineDraft>>;
  provinceFilter?: ShenlunTrackFilter;
  defaultQuestionKey?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const filteredDrills = useMemo(() => {
    const list = SHENLUN_ESSAY_DRILLS.filter((d) =>
      matchesShenlunTrackFilter(
        {
          province: d.province,
          paperId: d.questionKey.split("/")[0] ?? "",
        },
        provinceFilter,
      ),
    );
    return list.length > 0 ? list : SHENLUN_ESSAY_DRILLS;
  }, [provinceFilter]);

  const initialIdx = useMemo(() => {
    if (!defaultQuestionKey) return 0;
    const found = filteredDrills.findIndex(
      (d) => d.questionKey === defaultQuestionKey,
    );
    return found >= 0 ? found : 0;
  }, [defaultQuestionKey, filteredDrills]);

  const [outlineDrafts, setOutlineDrafts] = useState<
    Record<string, SavedEssayOutlineDraft>
  >(() => ({ ...initialOutlineDrafts }));
  const [essayIdx, setEssayIdx] = useState(initialIdx);

  const [prevProvince, setPrevProvince] = useState(provinceFilter);
  if (prevProvince !== provinceFilter) {
    setPrevProvince(provinceFilter);
    setEssayIdx(0);
  }

  const activeEssay =
    filteredDrills[essayIdx % Math.max(1, filteredDrills.length)] ??
    SHENLUN_ESSAY_DRILLS[0]!;

  const initialActive = outlineDrafts[activeEssay.drillId];
  const [activeDrillId, setActiveDrillId] = useState(activeEssay.drillId);
  const [pickedTheme, setPickedTheme] = useState(
    initialActive?.pickedTheme ?? "",
  );
  const [pickedGenre, setPickedGenre] = useState(
    initialActive?.pickedGenre ?? "",
  );
  const [title, setTitle] = useState(initialActive?.title ?? "");
  const [thesis, setThesis] = useState(initialActive?.thesis ?? "");
  const [pts, setPts] = useState<[string, string, string]>(
    initialActive?.pts ?? ["", "", ""],
  );
  const [revealed, setRevealed] = useState(false);
  const [browseOnlyReveal, setBrowseOnlyReveal] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // 真实 10:00 倒计时状态
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(initialActive?.elapsedSec ?? 0);

  // 给定资料原文拉取与本地缓存
  const materialsCacheRef = useRef<Map<string, OutlineMaterialItem[]>>(
    new Map(),
  );
  const [materialsOpen, setMaterialsOpen] = useState(!compact);
  const [materials, setMaterials] = useState<OutlineMaterialItem[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialsError, setMaterialsError] = useState<string | null>(null);
  const [selectedMatId, setSelectedMatId] = useState<string>("all");
  const [jumpingToWrite, setJumpingToWrite] = useState(false);

  if (activeDrillId !== activeEssay.drillId) {
    setActiveDrillId(activeEssay.drillId);
    const saved = outlineDrafts[activeEssay.drillId];
    setPickedTheme(saved?.pickedTheme ?? "");
    setPickedGenre(saved?.pickedGenre ?? "");
    setTitle(saved?.title ?? "");
    setThesis(saved?.thesis ?? "");
    setPts(saved?.pts ?? ["", "", ""]);
    setRevealed(false);
    setBrowseOnlyReveal(false);
    setSavedNotice(false);
    setTimerRunning(false);
    setElapsedSec(saved?.elapsedSec ?? 0);
    setSelectedMatId("all");
  }

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const qKey = activeEssay.questionKey;
    const cached = materialsCacheRef.current.get(qKey);
    if (cached) {
      setMaterials(cached);
      setMaterialsLoading(false);
      setMaterialsError(null);
      return;
    }
    let cancelled = false;
    setMaterialsLoading(true);
    setMaterialsError(null);
    void fetch(
      `/api/shenlun?mode=essay-item&questionKey=${encodeURIComponent(qKey)}`,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          question?: { paperMaterials?: OutlineMaterialItem[] };
        };
        const mats = json.question?.paperMaterials ?? [];
        materialsCacheRef.current.set(qKey, mats);
        if (!cancelled) {
          setMaterials(mats);
          setMaterialsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMaterials([]);
          setMaterialsLoading(false);
          setMaterialsError("暂未能载入本题给定资料原文，可点击右侧按钮进考场查看。");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeEssay.questionKey]);

  const liveCheck = useMemo(() => {
    const reqKeywords = [
      activeEssay.keywords.a,
      activeEssay.keywords.b,
      activeEssay.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const headText = `${title} ${thesis}`;
    const coveredKeywords = reqKeywords.filter((kw) => {
      const variants = kw
        .replace(/（.*?）|\(.*?\)/gu, "")
        .split(/[/／]/u)
        .map((v) => v.trim())
        .filter((v) => v.length >= 2);
      return variants.some(
        (v) => headText.includes(v) || (v.length >= 4 && headText.includes(v.slice(0, 2))),
      );
    });
    const missingKeywords = reqKeywords.filter(
      (kw) => !coveredKeywords.includes(kw),
    );
    const fullText = `${title} ${thesis} ${pts.join(" ")}`;
    const hasCliche = hasEssayCliche(fullText);
    const filledPoints = pts.filter((p) => p.trim().length >= 4).length;
    return {
      reqKeywords,
      coveredKeywords,
      missingKeywords,
      allKeywordsCovered:
        reqKeywords.length > 0 && missingKeywords.length === 0,
      hasCliche,
      filledPoints,
      hasInput:
        title.trim().length >= 3 ||
        thesis.trim().length >= 6 ||
        filledPoints > 0,
    };
  }, [activeEssay.keywords, pts, thesis, title]);

  const subpointOverlap = useMemo(() => {
    const promptText = activeEssay.chunks.map((ch) => ch.text).join("");
    const rawKeywords = [
      activeEssay.keywords.a,
      activeEssay.keywords.b,
      activeEssay.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const safeTopicKeywords = revealed
      ? rawKeywords
      : rawKeywords.filter((kw) => {
          const clean = kw.replace(/（.*?）|\(.*?\)/gu, "").trim();
          return clean
            .split(/[/／、|]/u)
            .some((v) => v.trim().length > 0 && promptText.includes(v.trim()));
        });
    return analyzeSubpointOverlap(pts, safeTopicKeywords);
  }, [activeEssay.chunks, activeEssay.keywords, pts, revealed]);

  const saveCurrentOutline = useCallback(async () => {
    const draft: SavedEssayOutlineDraft = {
      pickedTheme: pickedTheme || "",
      pickedGenre: pickedGenre || undefined,
      title: title.trim(),
      thesis: thesis.trim(),
      pts: [pts[0].trim(), pts[1].trim(), pts[2].trim()],
      updatedAt: Date.now(),
      elapsedSec,
    };
    const next = { ...outlineDrafts, [activeEssay.drillId]: draft };
    setOutlineDrafts(next);
    setSavedNotice(true);
    try {
      await persistSingleOutline(activeEssay.drillId, draft);
    } catch {
      // ignore offline error
    }
  }, [
    activeEssay.drillId,
    elapsedSec,
    outlineDrafts,
    pickedGenre,
    pickedTheme,
    pts,
    thesis,
    title,
  ]);

  const handleSave = useCallback(() => {
    void saveCurrentOutline();
  }, [saveCurrentOutline]);

  const handleReset = () => {
    setPickedTheme("");
    setPickedGenre("");
    setTitle("");
    setThesis("");
    setPts(["", "", ""]);
    setRevealed(false);
    setBrowseOnlyReveal(false);
    setSavedNotice(false);
    setTimerRunning(false);
    setElapsedSec(0);
  };

  const handleLaunchTimedEssay = async () => {
    if (!paperId || !questionId || jumpingToWrite) return;
    setJumpingToWrite(true);
    setTimerRunning(false);
    if (liveCheck.hasInput) {
      await saveCurrentOutline();
    }
    router.push(
      `/shenlun/q/${paperId}/${questionId}?targetMin=60&fromOutline=1&returnTo=${encodeURIComponent("/shenlun/practice?view=outline")}`,
    );
  };

  const savedCount = Object.values(outlineDrafts).filter(
    (d) =>
      d.title.trim().length > 0 ||
      d.thesis.trim().length > 0 ||
      d.pts.some((p) => p.trim().length > 0),
  ).length;

  const [paperId, questionId] = activeEssay.questionKey.split("/");
  const remainingSec = Math.max(0, OUTLINE_LIMIT_SEC - elapsedSec);
  const overtimeSec = Math.max(0, elapsedSec - OUTLINE_LIMIT_SEC);
  const isOvertime = overtimeSec > 0;
  const visibleMaterials =
    selectedMatId === "all"
      ? materials
      : materials.filter((m) => m.materialId === selectedMatId);

  return (
    <section
      data-essay-outline-trainer
      className={cn("riso-sheet space-y-4", compact ? "p-4" : "p-5")}
    >
      {/* 头部、真实 10:00 倒计时与切题栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="rounded-full border border-line-strong/40 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
              10 分钟大作文立意与分论点手写提纲
            </span>
            <span className="num font-mono text-subtle">
              第 {(essayIdx % filteredDrills.length) + 1} /{" "}
              {filteredDrills.length} 题 · 已存档 {savedCount} 份
            </span>
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {activeEssay.year}{" "}
            {shenlunPaperProvinceDisplay(activeEssay.province, paperId ?? "")} ·{" "}
            {(questionId ?? "essay").toUpperCase()} 大作文
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 10 分钟真实倒计时器 */}
          <div
            data-outline-timer
            className={cn(
              "inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-2xs font-mono num",
              isOvertime
                ? "border-negative/60 bg-negative/12 font-bold text-negative"
                : timerRunning
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface-2 text-ink",
            )}
          >
            <Clock3 className="size-3.5 shrink-0" aria-hidden />
            <span>
              {isOvertime
                ? `超时 +${formatTimerClock(overtimeSec)}`
                : `剩余 ${formatTimerClock(remainingSec)}`}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              aria-label={timerRunning ? "暂停 10 分钟倒计时" : "开始 10 分钟倒计时"}
              className="rounded border border-line-strong/40 bg-surface px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink hover:bg-surface-2"
            >
              {timerRunning ? (
                <span className="inline-flex items-center gap-0.5">
                  <Pause className="size-2.5" aria-hidden />
                  暂停
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5">
                  <Play className="size-2.5" aria-hidden />
                  {elapsedSec > 0 ? "继续" : "开始计时"}
                </span>
              )}
            </button>
            {elapsedSec > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSec(0);
                }}
                aria-label="重置倒计时"
                className="text-subtle hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setMaterialsOpen((v) => !v)}
            className={cn(
              "riso-tool tap-compact inline-flex h-8 items-center gap-1 px-2.5 text-xs font-medium",
              materialsOpen
                ? "border-line-strong bg-riso-mint/70 text-riso-ink"
                : "text-ink hover:bg-surface-2",
            )}
          >
            <FileText className="size-3.5" aria-hidden />
            {materialsOpen ? "收起给定资料" : `展开给定资料 (${materials.length})`}
          </button>

          <button
            type="button"
            onClick={() =>
              setEssayIdx(
                (i) => (i - 1 + filteredDrills.length) % filteredDrills.length,
              )
            }
            className="riso-tool tap-compact inline-flex h-8 items-center gap-1 px-2.5 text-xs text-ink hover:bg-surface-2"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            上一题
          </button>
          <button
            type="button"
            onClick={() => setEssayIdx((i) => (i + 1) % filteredDrills.length)}
            className="riso-tool tap-compact inline-flex h-8 items-center gap-1 px-2.5 text-xs text-ink hover:bg-surface-2"
          >
            下一题
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {/* 真题题干（作答前零剧透：隐藏参考主题型与推荐文体，揭晓后对照） */}
      <div className="rounded-control border border-line bg-surface-2/65 p-3.5 text-xs leading-6 text-ink">
        <p className="font-medium">
          {activeEssay.chunks.map((ch) => ch.text).join("")}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-2xs text-subtle">
          <span>
            {revealed
              ? `已揭晓参考判型与立意 · 可对照自查`
              : "盲练防剧透保护中：请先独立判主题型、选文体并手拟提纲"}
          </span>
          {paperId && questionId ? (
            <button
              type="button"
              disabled={jumpingToWrite}
              onClick={() => void handleLaunchTimedEssay()}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
            >
              <BookOpen className="size-3" aria-hidden />
              {jumpingToWrite
                ? "正在载入考场…"
                : "带入提纲 · 开启 60 分钟限时成文"}
              <ArrowRight className="size-3" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {/* 主体：可选真实给定资料原文对照 + 五槽位手写提纲 */}
      <div
        className={cn(
          "grid gap-4",
          materialsOpen ? "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" : "grid-cols-1",
        )}
      >
        {materialsOpen ? (
          <div
            data-outline-materials-pane
            className="flex max-h-[460px] flex-col overflow-hidden rounded-control border border-line bg-surface"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-3 py-2 text-2xs">
              <span className="font-bold text-mark">
                本题全卷给定资料（边读材边抽分论点，告别盲写）
              </span>
              {materials.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedMatId("all")}
                    className={cn(
                      "rounded-full border px-2 py-0.5",
                      selectedMatId === "all"
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    全部 ({materials.length})
                  </button>
                  {materials.map((m) => (
                    <button
                      key={m.materialId}
                      type="button"
                      onClick={() => setSelectedMatId(m.materialId)}
                      className={cn(
                        "rounded-full border px-2 py-0.5",
                        selectedMatId === m.materialId
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted",
                      )}
                    >
                      {m.label.replace(/^给定资料\s*/u, "资料")}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-xs leading-6 text-ink">
              {materialsLoading ? (
                <p className="py-8 text-center text-subtle">正在载入给定资料原文…</p>
              ) : materialsError ? (
                <p className="py-8 text-center text-muted">{materialsError}</p>
              ) : visibleMaterials.length === 0 ? (
                <p className="py-8 text-center text-subtle">暂无材料原文</p>
              ) : (
                visibleMaterials.map((mat) => (
                  <div key={mat.materialId} className="space-y-2">
                    <p className="border-b border-line pb-1 font-mono text-2xs font-bold text-mark">
                      {mat.label}
                      {mat.title ? ` · ${mat.title}` : ""}
                    </p>
                    {mat.paragraphs.map((p, idx) => (
                      <div
                        key={p.paragraphId}
                        className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2"
                      >
                        <span className="num font-mono text-2xs text-subtle">
                          {idx + 1}
                        </span>
                        <p className="text-ink/90">{p.text}</p>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {/* 纯输出区：自判主题型/文体 + 标题 + 总论点 + 3 条分论点 */}
        <div className="space-y-3">
          <div className="grid gap-2.5 rounded-control border border-line bg-surface-2/50 p-2.5 text-2xs sm:grid-cols-2">
            <div className="space-y-1">
              <span className="font-bold text-ink">0. 我判主题型（审题自判）</span>
              <div className="flex flex-wrap gap-1.5">
                {OUTLINE_THEME_CHOICES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={pickedTheme === t}
                    onClick={() => {
                      if (!timerRunning && elapsedSec === 0) setTimerRunning(true);
                      setPickedTheme(t);
                      setSavedNotice(false);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 transition-colors",
                      pickedTheme === t
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <span className="font-bold text-ink">0. 我选文体倾向</span>
              <div className="flex flex-wrap gap-1.5">
                {OUTLINE_GENRE_CHOICES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={pickedGenre === g}
                    onClick={() => {
                      if (!timerRunning && elapsedSec === 0) setTimerRunning(true);
                      setPickedGenre(g);
                      setSavedNotice(false);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 transition-colors",
                      pickedGenre === g
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink">1. 拟定克制政论标题</span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  if (!timerRunning && elapsedSec === 0) setTimerRunning(true);
                  setTitle(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="必须锁死题干全部主题关键词，避免空洞文采标题…"
                className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink">2. 一句话总论点（核心关系）</span>
              <input
                type="text"
                value={thesis}
                onChange={(e) => {
                  if (!timerRunning && elapsedSec === 0) setTimerRunning(true);
                  setThesis(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="点透关键词之间的逻辑关系（并列 / 递进 / 辩证）…"
                className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-ink">
              3. 3 条不交叉的分论点句（从给定资料抽出，放回主体段首句即成骨架）
            </p>
            <div className={cn("grid gap-2", materialsOpen ? "grid-cols-1" : "sm:grid-cols-3")}>
              {[0, 1, 2].map((idx) => (
                <textarea
                  key={idx}
                  rows={2}
                  value={pts[idx]}
                  onChange={(e) => {
                    if (!timerRunning && elapsedSec === 0) setTimerRunning(true);
                    const val = e.target.value;
                    setPts((prev) => {
                      const next: [string, string, string] = [...prev];
                      next[idx] = val;
                      return next;
                    });
                    setSavedNotice(false);
                  }}
                  placeholder={`分论点 ${idx + 1}：用具体动作/维度切开，避免与另两条重复…`}
                  className="w-full rounded-control border border-line bg-surface p-2.5 text-xs leading-5 text-ink placeholder:text-subtle focus:border-accent"
                />
              ))}
            </div>
          </div>

          {/* 实时关键词与反套话体检条 */}
          {liveCheck.hasInput ? (
            <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs">
              {liveCheck.allKeywordsCovered ? (
                <span className="inline-flex items-center gap-1 font-bold text-positive">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  标题/总论点已扣全核心词（{liveCheck.coveredKeywords.join(" + ")}）
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-warning">
                  <AlertTriangle className="size-3.5" aria-hidden />
                  标题或总论点尚缺关键词：{liveCheck.missingKeywords.join("、")}
                </span>
              )}
              <span className="text-subtle">·</span>
              <span className="text-muted">
                已写分论点 {liveCheck.filledPoints}/3 条
              </span>
              {liveCheck.hasCliche ? (
                <span className="inline-flex items-center gap-1 font-bold text-negative">
                  · 检出八股套壳，建议换材料实词
                </span>
              ) : null}
            </div>
          ) : null}

          {subpointOverlap.hasHighOverlap ? (
            <div
              data-subpoint-overlap-warning
              role="status"
              className="flex items-start gap-2 rounded-control border border-warning/45 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <div className="space-y-0.5">
                <p className="font-bold">
                  分论点反交叉温和提醒（最高重合率{" "}
                  <span className="num">
                    {Math.round(subpointOverlap.maxOverlapRatio * 100)}%
                  </span>
                  ）
                </p>
                <p className="text-ink/90">
                  {subpointOverlap.pairs
                    .map(
                      (pair) =>
                        `第 ${pair.indexA + 1} 条与第 ${pair.indexB + 1} 条重合 ${Math.round(pair.overlapRatio * 100)}%（${pair.sharedBigrams.join("、")}）`,
                    )
                    .join("；")}
                  。建议换成互不交叉的不同切面（如制度供给、基层治理、市场赋能）。
                </p>
              </div>
            </div>
          ) : null}

          {/* 底部动作栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={!liveCheck.hasInput}
                className="riso-tool tap-compact inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:opacity-40"
              >
                <Save className="size-3.5" aria-hidden />
                {savedNotice ? "已存至本机档案" : "存档提纲"}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                清空重写
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!revealed && !liveCheck.hasInput ? (
                <button
                  type="button"
                  data-outline-skip-reveal
                  onClick={() => {
                    setTimerRunning(false);
                    setBrowseOnlyReveal(true);
                    setRevealed(true);
                  }}
                  className="tap-compact text-2xs font-medium text-subtle underline-offset-2 hover:text-ink hover:underline"
                >
                  跳过自拟，直接看参考思路
                </button>
              ) : null}
              <button
                type="button"
                data-outline-reveal-btn
                disabled={!revealed && !liveCheck.hasInput}
                onClick={() => {
                  setTimerRunning(false);
                  if (!revealed) {
                    setBrowseOnlyReveal(false);
                    if (liveCheck.hasInput) handleSave();
                    setRevealed(true);
                  } else {
                    setRevealed(false);
                  }
                }}
                title={
                  !revealed && !liveCheck.hasInput
                    ? "请先至少手拟标题（≥3字）或总论点（≥6字）后再核对"
                    : undefined
                }
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Eye className="size-3.5" aria-hidden />
                {revealed
                  ? "收起参考立意与多角度对照"
                  : liveCheck.hasInput
                    ? "核对参考立意与多角度方案"
                    : "先填标题/总论点解锁核对"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 参考立意 + 多角度替代方案 */}
      {revealed ? (
        <div
          data-outline-revealed-panel
          className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/65 p-4 text-xs"
        >
          {browseOnlyReveal ? (
            <p className="rounded-control border border-warning/45 bg-warning-soft px-3 py-1.5 text-2xs font-semibold text-warning">
              纯浏览未盲练：本次跳过了独立审题自拟，建议下次先花 3 分钟手写标题与 3 条分论点再核对，记忆留存率更高。
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-2xs">
            <span>
              参考主题型：<strong className="text-ink">{activeEssay.themeType}</strong>
              {pickedTheme ? (
                <span className="ml-1 text-subtle">
                  （你选：{pickedTheme}）
                </span>
              ) : null}
            </span>
            <span className="text-subtle">·</span>
            <span>
              推荐文体：<strong className="text-ink">{activeEssay.genre}</strong>
              {pickedGenre ? (
                <span
                  className={cn(
                    "ml-1 font-semibold",
                    pickedGenre === activeEssay.genre
                      ? "text-positive"
                      : "text-warning",
                  )}
                >
                  （你选：{pickedGenre}）
                </span>
              ) : null}
            </span>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-mark">
              参考范文骨架（关键词：
              {[
                activeEssay.keywords.a,
                activeEssay.keywords.b,
                activeEssay.keywords.c,
              ]
                .filter(Boolean)
                .join(" + ")}
              ）
            </p>
            <p className="font-display text-sm font-bold text-ink">
              《{activeEssay.referenceTitle}》
            </p>
            <p className="leading-6 text-ink">
              <strong>总论点：</strong>
              {activeEssay.referenceThesis}
            </p>
            <ol className="list-decimal space-y-1 pl-4 leading-6 text-ink">
              {activeEssay.referencePoints.map((pt, idx) => (
                <li key={idx}>
                  <strong>{pt.text}</strong>
                  <span className="ml-1 text-2xs text-muted">
                    （锚点：{pt.quote}）
                  </span>
                </li>
              ))}
            </ol>
            <p className="pt-1 text-2xs leading-5 text-muted">
              <strong className="text-ink">审题点拨：</strong>
              {activeEssay.note}
            </p>
          </div>

          {activeEssay.alternativeAngles &&
          activeEssay.alternativeAngles.length > 0 ? (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="font-bold text-ink">
                其他高分替代立意（审题不唯单一模板，立意扣材即可）
              </p>
              <div className="grid gap-2 md:grid-cols-2">
                {activeEssay.alternativeAngles.map((alt, idx) => (
                  <div
                    key={idx}
                    className="space-y-1 rounded-control border border-line bg-surface p-2.5"
                  >
                    <p className="font-bold text-mark">
                      角度 {idx + 1} · {alt.angleLabel}
                    </p>
                    <p className="text-2xs text-ink">{alt.thesis}</p>
                    <ol className="list-decimal space-y-0.5 pl-4 text-2xs text-muted">
                      {alt.subpoints.map((s, si) => (
                        <li key={si}>{s}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
