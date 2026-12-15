"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Layers3, Sparkles } from "lucide-react";
import type {
  ShenlunMicroDrillRecord,
  ShenlunMicroDrillSkillKind,
  ShenlunQuestionWorkspaceData,
  ShenlunSmallStudioSnapshot,
  ShenlunSmallWorkRecord,
} from "@kg/db";
import { getCheatsheetTabForQuestionType } from "@kg/tutorial/shenlun-method";
import { SHENLUN_PHRASE_CONVERSIONS } from "@kg/tutorial/shenlun-expressions";
import type { ShenlunMicroDrillPool } from "@/lib/shenlun-micro-drills";
import type { ShenlunBankProvince } from "@kg/tutorial";
import {
  matchesShenlunTrackFilter,
  shenlunPaperShortBadge,
  type ShenlunTrackFilter,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import { PhraseConversionDrawer } from "@/components/shenlun/shared/phrase-conversion-drawer";
import {
  XiaotiStepAudit,
  type XiaotiAuditState,
} from "@/components/shenlun/xiaoti/xiaoti-step-audit";
import {
  XiaotiStepFind,
  type XiaotiFindState,
} from "@/components/shenlun/xiaoti/xiaoti-step-find";
import {
  XiaotiStepGroup,
  defaultXiaotiGroupState,
  type XiaotiGroupState,
} from "@/components/shenlun/xiaoti/xiaoti-step-group";
import { XiaotiMicroDrillPanel } from "@/components/shenlun/xiaoti/xiaoti-micro-drill-panel";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import { parseScaffold } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { cn } from "@/lib/cn";

export type XiaotiStudioStep = "audit" | "find" | "group";
export type XiaotiStudioMode = "four-step" | "micro-drill";

export interface XiaotiStudioSummary {
  questionKey: string;
  paperId: string;
  questionId: string;
  ordinal: number;
  year: number;
  province: ShenlunBankProvince;
  provinceLabel: string;
  questionType: string;
  isShortReview: boolean;
  title: string;
  hasMethodModel: boolean;
}

export interface XiaotiStudioItem {
  question: ShenlunUnifiedQuestionProjection;
  workspace: ShenlunQuestionWorkspaceData;
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function XiaotiStudio({
  summaries,
  initialItem,
  initialSubmittedKeys,
  initialSnapshot,
  microDrillPool,
  initialStep,
  initialMode,
  initialSkill,
  initialTypeFilter,
  initialProvinceFilter,
  isGuokaoBlueprint = false,
}: {
  summaries: readonly XiaotiStudioSummary[];
  initialItem: XiaotiStudioItem;
  initialSubmittedKeys: readonly string[];
  initialSnapshot: ShenlunSmallStudioSnapshot;
  microDrillPool: ShenlunMicroDrillPool;
  initialStep: XiaotiStudioStep;
  initialMode: XiaotiStudioMode;
  initialSkill?: ShenlunMicroDrillSkillKind;
  initialTypeFilter: string;
  initialProvinceFilter: ShenlunTrackFilter;
  isGuokaoBlueprint?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<XiaotiStudioMode>(initialMode);
  const [step, setStep] = useState<XiaotiStudioStep>(initialStep);
  const [activeSkill, setActiveSkill] = useState<ShenlunMicroDrillSkillKind>(
    initialSkill ?? "trap-hunt",
  );
  const [provinceFilter, setProvinceFilter] =
    useState<ShenlunTrackFilter>(initialProvinceFilter);
  const [typeFilter, setTypeFilter] = useState<string>(initialTypeFilter);

  const [activeKey, setActiveKey] = useState<string>(
    initialItem.question.questionKey,
  );
  const [itemCache, setItemCache] = useState<Record<string, XiaotiStudioItem>>({
    [initialItem.question.questionKey]: initialItem,
  });
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [navigatingToWorkspace, setNavigatingToWorkspace] = useState(false);

  const [workByQuestion, setWorkByQuestion] = useState<
    Record<string, ShenlunSmallWorkRecord>
  >(initialSnapshot.workByQuestion);
  const [microDrills, setMicroDrills] = useState<ShenlunMicroDrillRecord[]>(
    initialSnapshot.microDrills,
  );
  const [submittedKeys] = useState<Set<string>>(
    () => new Set(initialSubmittedKeys),
  );
  const [saveNotice, setSaveNotice] = useState<string>("");

  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [phraseDrawerOpen, setPhraseDrawerOpen] = useState(false);

  const activeItem = itemCache[activeKey] ?? initialItem;
  const currentQuestion = activeItem.question;
  const currentWork = workByQuestion[activeKey] ?? null;

  const auditState = useMemo(
    () => parseJson<XiaotiAuditState>(currentWork?.auditJson, {}),
    [currentWork?.auditJson],
  );
  const findState = useMemo(
    () => parseJson<XiaotiFindState>(currentWork?.findJson, {}),
    [currentWork?.findJson],
  );
  const groupState = useMemo(
    () =>
      parseJson<XiaotiGroupState>(
        currentWork?.bucketsJson,
        defaultXiaotiGroupState(currentQuestion),
      ),
    [currentQuestion, currentWork?.bucketsJson],
  );

  const provinceFilteredSummaries = useMemo(
    () => summaries.filter((s) => matchesShenlunTrackFilter(s, provinceFilter)),
    [provinceFilter, summaries],
  );

  const filteredSummaries = useMemo(
    () =>
      provinceFilteredSummaries.filter((s) => {
        if (typeFilter === "all") return true;
        if (typeFilter === "浙江短评") return s.isShortReview;
        return s.questionType === typeFilter;
      }),
    [provinceFilteredSummaries, typeFilter],
  );

  // 防抖落库（版本号保护，防止并发请求覆盖更新的本地编辑）
  const saveTimerRef = useRef<number | null>(null);
  const localVersionByKeyRef = useRef<Record<string, number>>({});
  const pendingPayloadRef = useRef<{
    questionKey: string;
    auditJson?: string | null;
    findJson?: string | null;
    bucketsJson?: string | null;
  } | null>(null);

  const sendSaveWork = useCallback(
    async (payload: {
      questionKey: string;
      auditJson?: string | null;
      findJson?: string | null;
      bucketsJson?: string | null;
    }) => {
      const sentVersion = localVersionByKeyRef.current[payload.questionKey] ?? 0;
      try {
        const body = JSON.stringify({ action: "saveSmallWork", ...payload });
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          ...(body.length <= 60_000 ? { keepalive: true } : {}),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = (await res.json()) as { work?: ShenlunSmallWorkRecord };
        if (json.work) {
          const latestVersion =
            localVersionByKeyRef.current[payload.questionKey] ?? 0;
          if (latestVersion <= sentVersion) {
            setWorkByQuestion((prev) => ({
              ...prev,
              [json.work!.questionKey]: json.work!,
            }));
          }
          setSaveNotice("进度已存库");
        }
      } catch (err) {
        setSaveNotice(
          `保存失败（${err instanceof Error ? err.message : "网络异常"}），请稍后重试`,
        );
      }
    },
    [],
  );

  const scheduleSaveWork = useCallback(
    (patch: {
      questionKey: string;
      auditJson?: string | null;
      findJson?: string | null;
      bucketsJson?: string | null;
    }) => {
      localVersionByKeyRef.current[patch.questionKey] =
        (localVersionByKeyRef.current[patch.questionKey] ?? 0) + 1;

      setWorkByQuestion((prev) => {
        const existing = prev[patch.questionKey];
        return {
          ...prev,
          [patch.questionKey]: {
            questionKey: patch.questionKey,
            auditJson:
              patch.auditJson !== undefined
                ? patch.auditJson
                : (existing?.auditJson ?? null),
            findJson:
              patch.findJson !== undefined
                ? patch.findJson
                : (existing?.findJson ?? null),
            bucketsJson:
              patch.bucketsJson !== undefined
                ? patch.bucketsJson
                : (existing?.bucketsJson ?? null),
            updatedAt: Date.now(),
          },
        };
      });

      const merged =
        pendingPayloadRef.current &&
        pendingPayloadRef.current.questionKey === patch.questionKey
          ? { ...pendingPayloadRef.current, ...patch }
          : patch;
      pendingPayloadRef.current = merged;

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      setSaveNotice("保存中…");
      saveTimerRef.current = window.setTimeout(() => {
        const p = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        saveTimerRef.current = null;
        if (p) void sendSaveWork(p);
      }, 650);
    },
    [sendSaveWork],
  );

  const flushPendingSaveRef = useRef<() => Promise<void>>(async () => {});

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingPayloadRef.current;
    pendingPayloadRef.current = null;
    if (pending) {
      await sendSaveWork(pending);
    }
  }, [sendSaveWork]);

  useEffect(() => {
    flushPendingSaveRef.current = flushPendingSave;
  }, [flushPendingSave]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        void flushPendingSaveRef.current();
      }
    };
    const onPageHide = () => {
      void flushPendingSaveRef.current();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      void flushPendingSaveRef.current();
    };
  }, []);

  const selectQuestion = async (key: string) => {
    if (key === activeKey) return;
    void flushPendingSave();
    setLoadError(null);

    if (itemCache[key]) {
      setActiveKey(key);
      return;
    }
    setLoadingKey(key);
    try {
      const res = await fetch(
        `/api/shenlun?mode=small-item&questionKey=${encodeURIComponent(key)}`,
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setLoadError(err.error ?? `加载题目失败 (${res.status})`);
        return;
      }
      const data = (await res.json()) as XiaotiStudioItem;
      setItemCache((prev) => ({ ...prev, [key]: data }));
      setActiveKey(key);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "加载小题失败");
    } finally {
      setLoadingKey(null);
    }
  };

  // URL 轻量同步
  useEffect(() => {
    const sp = new URLSearchParams();
    if (mode === "micro-drill") {
      sp.set("mode", "micro-drill");
      if (activeSkill !== "trap-hunt") sp.set("skill", activeSkill);
    } else {
      sp.set("question", activeKey);
      if (step !== "audit") sp.set("step", step);
    }
    if (provinceFilter !== "all") sp.set("province", provinceFilter);
    if (typeFilter !== "all") sp.set("type", typeFilter);
    const qs = sp.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `/shenlun/xiaoti?${qs}` : "/shenlun/xiaoti",
    );
  }, [activeKey, activeSkill, mode, provinceFilter, step, typeFilter]);

  const progressStats = useMemo(() => {
    let modelDone = 0;
    let submitted = 0;
    for (const s of provinceFilteredSummaries) {
      if (s.hasMethodModel) modelDone += 1;
      if (submittedKeys.has(s.questionKey)) submitted += 1;
    }
    return {
      total: provinceFilteredSummaries.length,
      modelDone,
      submitted,
      microRounds: microDrills.length,
    };
  }, [microDrills.length, provinceFilteredSummaries, submittedKeys]);

  const provinceCounts = useMemo(
    () => ({
      all: summaries.length,
      "jiangsu-a": summaries.filter((q) => q.province === "jiangsu-a").length,
      "zhejiang-a": summaries.filter((q) => q.province === "zhejiang-a").length,
      guangdong: summaries.filter((q) => q.province === "guangdong").length,
      "guangdong-shishi": summaries.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-shishi"),
      ).length,
      "guangdong-xianzhen": summaries.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-xianzhen"),
      ).length,
    }),
    [summaries],
  );

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvinceFilter(next);
    persistShenlunProvinceFilter(next);
    if (!matchesShenlunTrackFilter(currentQuestion, next)) {
      const nextMatch = summaries.find((s) => {
        if (!matchesShenlunTrackFilter(s, next)) return false;
        if (typeFilter === "浙江短评") return s.isShortReview;
        if (typeFilter !== "all") return s.questionType === typeFilter;
        return true;
      });
      const fallbackMatch =
        nextMatch ?? summaries.find((s) => matchesShenlunTrackFilter(s, next));
      if (fallbackMatch) {
        void selectQuestion(fallbackMatch.questionKey);
      }
    }
  };

  const handleTypeChange = (nextType: string) => {
    setTypeFilter(nextType);
    const currentStillMatches =
      nextType === "all" ||
      (nextType === "浙江短评"
        ? currentQuestion.isShortReview
        : currentQuestion.questionType === nextType);
    if (!currentStillMatches) {
      const firstMatch = provinceFilteredSummaries.find((s) => {
        if (nextType === "all") return true;
        if (nextType === "浙江短评") return s.isShortReview;
        return s.questionType === nextType;
      });
      if (firstMatch) {
        void selectQuestion(firstMatch.questionKey);
      }
    }
  };

  const handleSendToWorkspace = async (assembledDraft: string) => {
    if (navigatingToWorkspace) return;
    setNavigatingToWorkspace(true);
    try {
      await flushPendingSave();
      const existingDraftText = activeItem.workspace.draft?.answerText ?? "";
      const existingScaffold = parseScaffold(
        activeItem.workspace.draft?.scaffoldJson ?? null,
      );
      const nextScaffold = {
        ...existingScaffold,
        ...(auditState.general
          ? {
              audit: {
                scope: auditState.general.scope,
                object: auditState.general.object,
                questionType: auditState.general.verb,
                form: auditState.general.form,
              },
            }
          : {}),
        smallGroups: groupState.groups,
      };
      const textToSave =
        existingDraftText.trim().length > 0
          ? existingDraftText
          : assembledDraft.trim();
      const capacity = currentQuestion.wordLimit?.max ?? 1200;
      const charCount = countNonSpaceChars(textToSave);
      const gridCells = layoutShenlunText(textToSave, capacity).occupiedCellCount;

      if (textToSave.length > 0 || groupState.groups.length > 0) {
        await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveDraft",
            questionKey: currentQuestion.questionKey,
            paperId: currentQuestion.paperId,
            paperSessionId: null,
            inputMedium: "keyboard",
            answerText: textToSave,
            charCount,
            gridCells,
            elapsedSec: activeItem.workspace.draft?.elapsedSec ?? 0,
            scaffoldJson: JSON.stringify(nextScaffold),
            questionHash: currentQuestion.questionHash,
            rubricVersion: currentQuestion.rubricVersion,
          }),
        }).catch(() => {});
      }

      router.push(
        `/shenlun/q/${currentQuestion.paperId}/${currentQuestion.questionId}?returnTo=${encodeURIComponent("/shenlun/xiaoti")}`,
      );
    } finally {
      setNavigatingToWorkspace(false);
    }
  };

  return (
    <ShenlunPage
      active="xiaoti"
      title="小题专项工坊"
      description="写前精拆（审题切块 · 找点排雷 · 归并拼装）与 3 分钟微训；成文与 AI 批改直入申论工坊单战区。"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={mode === "four-step"}
            onClick={() => setMode("four-step")}
            className={cn(
              "riso-pill tap-control px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
              mode === "four-step"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            写前三步精拆 ({summaries.length})
          </button>
          <button
            type="button"
            aria-pressed={mode === "micro-drill"}
            onClick={() => setMode("micro-drill")}
            className={cn(
              "riso-pill tap-control px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
              mode === "micro-drill"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            3 分钟子技能微练
          </button>
          <button
            type="button"
            onClick={() => setPhraseDrawerOpen(true)}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <Sparkles className="size-3.5 text-accent" />
            规范词转化 ({SHENLUN_PHRASE_CONVERSIONS.length})
          </button>
          <button
            type="button"
            onClick={() => setCheatsheetOpen(true)}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <BookOpen className="size-3.5" />
            考场速查卡
          </button>
        </div>
      }
    >
      {/* 顶层进度与统一省份筛选条 */}
      <div className="riso-card-sm flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            当前范围 <strong className="text-ink">{progressStats.total}</strong> 题
          </span>
          <span className="text-muted">
            带透视镜 <strong className="text-ink">{progressStats.modelDone}</strong> 道
          </span>
          <span className="text-muted">
            已进工坊作答{" "}
            <strong className="text-positive">{progressStats.submitted}</strong> 道
          </span>
          <span className="text-muted">
            微练累计 <strong className="text-accent">{progressStats.microRounds}</strong> 轮
          </span>
          {saveNotice && (
            <span className="text-2xs text-subtle">{saveNotice}</span>
          )}
        </div>
        <ShenlunProvinceFilter
          value={provinceFilter}
          onChange={handleProvinceChange}
          counts={provinceCounts}
          showGuokaoHint={isGuokaoBlueprint}
        />
      </div>

      {mode === "micro-drill" ? (
        <XiaotiMicroDrillPanel
          pool={microDrillPool}
          history={microDrills}
          initialSkill={activeSkill}
          provinceFilter={provinceFilter}
          onSkillChange={setActiveSkill}
          onRecorded={(rec) =>
            setMicroDrills((prev) => [rec, ...prev.slice(0, 59)])
          }
        />
      ) : (
        <div className="space-y-4">
          {/* 题型筛选 + 题号选择条 */}
          <section className="riso-card-sm space-y-2.5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "全部题型" },
                  { id: "归纳概括", label: "归纳概括" },
                  { id: "综合分析", label: "综合分析" },
                  { id: "提出对策", label: "提出对策" },
                  { id: "公文写作", label: "公文写作" },
                  { id: "浙江短评", label: "浙江短评" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={typeFilter === t.id}
                    onClick={() => handleTypeChange(t.id)}
                    className={cn(
                      "rounded-control border px-2.5 py-1 text-2xs transition-colors motion-reduce:transition-none",
                      typeFilter === t.id
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-2xs tabular-nums text-subtle">
                当前显示 {filteredSummaries.length} 题（点选切换）
              </span>
            </div>

            {filteredSummaries.length === 0 ? (
              <p className="rounded-control border border-line bg-surface-2 p-3 text-center text-xs text-muted">
                当前省份与题型组合下暂无小题，请点选「全部题型」或切换省份范围。
              </p>
            ) : (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {filteredSummaries.map((s) => {
                  const isActive = s.questionKey === activeKey;
                  const work = workByQuestion[s.questionKey];
                  const isSubmitted = submittedKeys.has(s.questionKey);
                  const auditDone = Boolean(work?.auditJson);
                  const findDone = Boolean(work?.findJson);
                  const groupDone = Boolean(work?.bucketsJson);
                  return (
                    <button
                      key={s.questionKey}
                      type="button"
                      onClick={() => void selectQuestion(s.questionKey)}
                      className={cn(
                        "shrink-0 rounded-control border px-2.5 py-1.5 text-left text-xs transition-colors motion-reduce:transition-none",
                        isActive
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        <span className="tabular-nums">
                          {s.year} {shenlunPaperShortBadge(s.province, s.paperId)}
                          ·Q{s.ordinal}
                        </span>
                        {s.hasMethodModel && (
                          <Layers3
                            className="size-3 text-accent"
                            aria-label="含句级透视镜"
                          />
                        )}
                        {loadingKey === s.questionKey && (
                          <span className="text-2xs text-accent">…</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-2xs">
                        <span className="max-w-[78px] truncate text-subtle">
                          {s.isShortReview ? "浙江短评" : s.questionType}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              auditDone ? "bg-positive" : "bg-line",
                            )}
                            title="审"
                          />
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              findDone ? "bg-positive" : "bg-line",
                            )}
                            title="找"
                          />
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              groupDone ? "bg-positive" : "bg-line",
                            )}
                            title="归"
                          />
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              isSubmitted ? "bg-accent" : "bg-line",
                            )}
                            title="已入工坊成文"
                          />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {loadError && (
            <div className="rounded-control border border-negative/40 bg-negative/10 px-3 py-2 text-xs text-negative">
              {loadError}
            </div>
          )}

          {/* 三步精拆切换条 + 一键进工坊入口 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            {(
              [
                { id: "audit", label: "1. 审题切块", sub: "动词·对象·边界" },
                { id: "find", label: "2. 找点排雷", sub: "划句·透视镜对照" },
                { id: "group", label: "3. 归并拼装", sub: "概括词·拼装成桶" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  void flushPendingSave();
                  setStep(s.id);
                }}
                className={cn(
                  "rounded-card border-2 px-3 py-2 text-left transition-colors motion-reduce:transition-none",
                  step === s.id
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface hover:border-line-strong",
                )}
              >
                <div className="text-xs font-bold">{s.label}</div>
                <div className="text-2xs opacity-80">{s.sub}</div>
              </button>
            ))}

            <button
              type="button"
              disabled={navigatingToWorkspace}
              onClick={() => void handleSendToWorkspace("")}
              className="group rounded-card border-2 border-line-strong bg-surface px-3 py-2 text-left text-ink transition-colors hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none"
            >
              <div className="text-xs font-bold">
                {navigatingToWorkspace ? "正在进入工坊…" : "直达申论工坊写完整答卷 →"}
              </div>
              <div className="text-2xs text-muted group-hover:text-riso-ink/80">
                同步要点桶与审题卡 · 进入限格作答与复盘
              </div>
            </button>
          </div>

          {step === "audit" && (
            <XiaotiStepAudit
              key={`audit-${currentQuestion.questionKey}`}
              question={currentQuestion}
              state={auditState}
              onChangeState={(next) =>
                scheduleSaveWork({
                  questionKey: currentQuestion.questionKey,
                  auditJson: JSON.stringify(next),
                })
              }
              onGoFind={() => {
                void flushPendingSave();
                setStep("find");
              }}
            />
          )}

          {step === "find" && (
            <XiaotiStepFind
              key={`find-${currentQuestion.questionKey}`}
              question={currentQuestion}
              initialWorkspace={activeItem.workspace}
              state={findState}
              onChangeState={(next) =>
                scheduleSaveWork({
                  questionKey: currentQuestion.questionKey,
                  findJson: JSON.stringify(next),
                })
              }
              onAnnotationsChange={(nextAnnotations) => {
                const qk = currentQuestion.questionKey;
                setItemCache((prev) => {
                  const existing = prev[qk];
                  if (
                    !existing ||
                    existing.workspace.annotations === nextAnnotations
                  ) {
                    return prev;
                  }
                  return {
                    ...prev,
                    [qk]: {
                      ...existing,
                      workspace: {
                        ...existing.workspace,
                        annotations: nextAnnotations,
                      },
                    },
                  };
                });
              }}
              onGoGroup={() => {
                void flushPendingSave();
                setStep("group");
              }}
            />
          )}

          {step === "group" && (
            <XiaotiStepGroup
              key={`group-${currentQuestion.questionKey}`}
              question={currentQuestion}
              annotations={activeItem.workspace.annotations}
              state={groupState}
              onChangeState={(next) =>
                scheduleSaveWork({
                  questionKey: currentQuestion.questionKey,
                  bucketsJson: JSON.stringify(next),
                })
              }
              onAssembleToWrite={(draft) => void handleSendToWorkspace(draft)}
              onOpenPhraseLibrary={() => setPhraseDrawerOpen(true)}
            />
          )}
        </div>
      )}

      <PhraseConversionDrawer
        open={phraseDrawerOpen}
        onClose={() => setPhraseDrawerOpen(false)}
      />

      <ShenlunCheatsheetDrawer
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab={getCheatsheetTabForQuestionType(
          currentQuestion.questionType,
          currentQuestion.isShortReview,
        )}
      />
    </ShenlunPage>
  );
}
