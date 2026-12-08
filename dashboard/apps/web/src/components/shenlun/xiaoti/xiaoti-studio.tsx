"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Layers3,
  Plus,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import type {
  ShenlunMicroDrillRecord,
  ShenlunMicroDrillSkillKind,
  ShenlunQuestionWorkspaceData,
  ShenlunSmallStudioSnapshot,
  ShenlunSmallWorkRecord,
} from "@kg/db";
import type { ShenlunBankProvince } from "@kg/tutorial";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
} from "@kg/tutorial/shenlun-expressions";
import { getCheatsheetTabForQuestionType } from "@kg/tutorial/shenlun-method";
import {
  matchesShenlunTrackFilter,
  shenlunPaperShortBadge,
  type ShenlunSmallGroupDraft,
  type ShenlunTrackFilter,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import type { ShenlunMicroDrillPool } from "@/lib/shenlun-micro-drills";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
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
import { XiaotiStepWrite } from "@/components/shenlun/xiaoti/xiaoti-step-write";
import { XiaotiMicroDrillPanel } from "@/components/shenlun/xiaoti/xiaoti-micro-drill-panel";
import { parseScaffold } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { cn } from "@/lib/cn";

export type XiaotiStudioStep = "audit" | "find" | "group" | "write";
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
}) {
  const [mode, setMode] = useState<XiaotiStudioMode>(initialMode);
  const [step, setStep] = useState<XiaotiStudioStep>(initialStep);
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

  const [workByQuestion, setWorkByQuestion] = useState<
    Record<string, ShenlunSmallWorkRecord>
  >(initialSnapshot.workByQuestion);
  const [microDrills, setMicroDrills] = useState<ShenlunMicroDrillRecord[]>(
    initialSnapshot.microDrills,
  );
  const [submittedKeys, setSubmittedKeys] = useState<Set<string>>(
    () => new Set(initialSubmittedKeys),
  );

  // 第 3 步拼装传给第 4 步
  const [assembledDraft, setAssembledDraft] = useState<string | null>(null);
  const [externalInsert, setExternalInsert] = useState<{
    seq: number;
    text: string;
  } | null>(null);
  const [saveNotice, setSaveNotice] = useState<string>("");

  // 右侧规范词 & 考场速查卡抽屉
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [phraseDrawerOpen, setPhraseDrawerOpen] = useState(false);
  const [phraseTheme, setPhraseTheme] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const filteredSummaries = useMemo(
    () =>
      summaries.filter((s) => {
        if (!matchesShenlunTrackFilter(s, provinceFilter)) {
          return false;
        }
        if (typeFilter !== "all") {
          if (typeFilter === "浙江短评") {
            return s.isShortReview;
          }
          if (s.questionType !== typeFilter) return false;
        }
        return true;
      }),
    [provinceFilter, summaries, typeFilter],
  );

  // 防抖落库当前小题工作流
  const saveTimerRef = useRef<number | null>(null);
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
          setWorkByQuestion((prev) => ({
            ...prev,
            [json.work!.questionKey]: json.work!,
          }));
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

  const flushPendingSaveRef = useRef<() => void>(() => {});

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingPayloadRef.current;
    pendingPayloadRef.current = null;
    if (pending) void sendSaveWork(pending);
  }, [sendSaveWork]);

  useEffect(() => {
    flushPendingSaveRef.current = flushPendingSave;
  }, [flushPendingSave]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushPendingSaveRef.current();
    };
    const onPageHide = () => flushPendingSaveRef.current();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flushPendingSaveRef.current();
    };
  }, []);

  const selectQuestion = async (key: string) => {
    if (key === activeKey) return;
    flushPendingSave();
    setAssembledDraft(null);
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
      setLoadError(
        error instanceof Error ? error.message : "加载小题失败",
      );
    } finally {
      setLoadingKey(null);
    }
  };

  // URL 轻量同步
  useEffect(() => {
    const sp = new URLSearchParams();
    if (mode === "micro-drill") {
      sp.set("mode", "micro-drill");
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
  }, [activeKey, mode, provinceFilter, step, typeFilter]);

  const progressStats = useMemo(() => {
    let modelDone = 0;
    let submitted = 0;
    for (const s of summaries) {
      if (s.hasMethodModel) modelDone += 1;
      if (submittedKeys.has(s.questionKey)) submitted += 1;
    }
    return {
      total: summaries.length,
      modelDone,
      submitted,
      microRounds: microDrills.length,
    };
  }, [microDrills.length, submittedKeys, summaries]);

  const visiblePhrases = useMemo(
    () =>
      phraseTheme === "all"
        ? SHENLUN_PHRASE_CONVERSIONS
        : SHENLUN_PHRASE_CONVERSIONS.filter((p) => p.theme === phraseTheme),
    [phraseTheme],
  );

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const scaffoldBucketsJson = useMemo(() => {
    const existing = parseScaffold(
      activeItem.workspace.draft?.scaffoldJson ?? null,
    );
    const groups: ShenlunSmallGroupDraft[] = groupState.groups;
    return JSON.stringify({ ...existing, smallGroups: groups });
  }, [activeItem.workspace.draft?.scaffoldJson, groupState.groups]);

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvinceFilter(next);
    void fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setPref", key: "province", value: next }),
    }).catch(() => {});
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

  const handleWorkspaceSync = useCallback(
    (qk: string, nextWorkspace: ShenlunQuestionWorkspaceData) => {
      setItemCache((prev) => {
        const existing = prev[qk];
        if (!existing) return prev;
        const cur = existing.workspace;
        if (
          cur.draft === nextWorkspace.draft &&
          cur.attempts === nextWorkspace.attempts &&
          cur.reviewsByAttempt === nextWorkspace.reviewsByAttempt &&
          cur.annotations === nextWorkspace.annotations
        ) {
          return prev;
        }
        return {
          ...prev,
          [qk]: {
            ...existing,
            workspace: nextWorkspace,
          },
        };
      });
    },
    [],
  );

  return (
    <ShenlunPage
      active="xiaoti"
      title="小题专项工坊"
      description="审题切块 · 原文找点排雷 · 归并定类压字 · 3 分钟子技能快刷，把每一道小题打穿。"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("four-step")}
            className={cn(
              "rounded-control border px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "four-step"
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            真题四步精拆 ({summaries.length})
          </button>
          <button
            type="button"
            onClick={() => setMode("micro-drill")}
            className={cn(
              "rounded-control border px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "micro-drill"
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            3 分钟子技能微练
          </button>
          <button
            type="button"
            onClick={() => setPhraseDrawerOpen(true)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink"
          >
            <Sparkles className="size-3.5 text-accent" />
            规范词转化 ({SHENLUN_PHRASE_CONVERSIONS.length})
          </button>
          <button
            type="button"
            onClick={() => setCheatsheetOpen(true)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink"
          >
            <BookOpen className="size-3.5" />
            考场速查卡
          </button>
        </div>
      }
    >
      {/* 顶层进度条 */}
      <div className="riso-card-sm flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            小题总量 <strong className="text-ink">{progressStats.total}</strong>{" "}
            道
          </span>
          <span className="text-muted">
            带句级透视镜{" "}
            <strong className="text-ink">{progressStats.modelDone}</strong> 道
          </span>
          <span className="text-muted">
            已成文复盘{" "}
            <strong className="text-positive">{progressStats.submitted}</strong>{" "}
            道
          </span>
          <span className="text-muted">
            微练累计{" "}
            <strong className="text-accent">{progressStats.microRounds}</strong>{" "}
            轮
          </span>
        </div>
        {saveNotice && (
          <span className="text-2xs text-subtle">{saveNotice}</span>
        )}
      </div>

      {mode === "micro-drill" ? (
        <XiaotiMicroDrillPanel
          pool={microDrillPool}
          history={microDrills}
          initialSkill={initialSkill}
          provinceFilter={provinceFilter}
          onRecorded={(rec) =>
            setMicroDrills((prev) => [rec, ...prev.slice(0, 59)])
          }
        />
      ) : (
        <div className="space-y-4">
          {/* 筛选 + 题号选择条 */}
          <section className="riso-card-sm space-y-2.5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "全部省卷" },
                    { id: "jiangsu-a", label: "江苏 A" },
                    { id: "zhejiang-a", label: "浙江 A" },
                    { id: "guangdong", label: "广东全部" },
                    { id: "guangdong-shishi", label: "广东·省市" },
                    { id: "guangdong-xianzhen", label: "广东·县镇" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleProvinceChange(p.id)}
                    className={cn(
                      "rounded-control border px-2 py-1 text-2xs transition-colors",
                      provinceFilter === p.id
                        ? "border-accent/50 bg-accent/15 font-medium text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
                <span className="mx-1 text-line">|</span>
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
                    onClick={() => setTypeFilter(t.id)}
                    className={cn(
                      "rounded-control border px-2 py-1 text-2xs transition-colors",
                      typeFilter === t.id
                        ? "border-ink bg-ink text-surface"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-2xs tabular-nums text-subtle">
                当前显示 {filteredSummaries.length} 题（点选即时切换）
              </span>
            </div>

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
                      "shrink-0 rounded-control border px-2.5 py-1.5 text-left text-xs transition-colors",
                      isActive
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line bg-surface-2/40 text-muted hover:border-line-strong hover:text-ink",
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
                          title="写"
                        />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {loadError && (
            <div className="rounded-control border border-negative/40 bg-negative/10 px-3 py-2 text-xs text-negative">
              {loadError}
            </div>
          )}

          {/* 四步自由切换条 */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { id: "audit", label: "1. 审题切块", sub: "动词·对象·边界" },
                { id: "find", label: "2. 找点排雷", sub: "划句·透视镜对照" },
                { id: "group", label: "3. 归并定类", sub: "概括词·拼装成桶" },
                { id: "write", label: "4. 成文复盘", sub: "压字体检·逐点精批" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={cn(
                  "rounded-card border px-3 py-2 text-left transition-colors",
                  step === s.id
                    ? "border-accent bg-accent/10"
                    : "border-line bg-surface hover:border-line-strong",
                )}
              >
                <div
                  className={cn(
                    "text-xs font-medium",
                    step === s.id ? "text-accent" : "text-ink",
                  )}
                >
                  {s.label}
                </div>
                <div className="text-2xs text-subtle">{s.sub}</div>
              </button>
            ))}
          </div>

          {/* 步骤内容区（key 确保切题重置受控状态） */}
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
              onGoFind={() => setStep("find")}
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
              onGoGroup={() => setStep("group")}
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
              onAssembleToWrite={(draft) => {
                setAssembledDraft(draft);
                setStep("write");
              }}
              onOpenPhraseLibrary={() => setPhraseDrawerOpen(true)}
            />
          )}

          {step === "write" && (
            <XiaotiStepWrite
              key={`write-${currentQuestion.questionKey}`}
              question={currentQuestion}
              initialWorkspace={activeItem.workspace}
              assembledFromGroup={assembledDraft}
              bucketsScaffoldJson={scaffoldBucketsJson}
              externalInsertText={externalInsert}
              onConsumedAssembled={() => setAssembledDraft(null)}
              onConsumedInsert={() => setExternalInsert(null)}
              onWorkspaceSync={(wsData) =>
                handleWorkspaceSync(currentQuestion.questionKey, wsData)
              }
              onSubmitted={(attempt) => {
                const qk = currentQuestion.questionKey;
                setSubmittedKeys((prev) => {
                  const next = new Set(prev);
                  next.add(qk);
                  return next;
                });
                setItemCache((prev) => {
                  const existing = prev[qk];
                  if (!existing) return prev;
                  const deduped = existing.workspace.attempts.filter(
                    (a) => a.id !== attempt.id,
                  );
                  return {
                    ...prev,
                    [qk]: {
                      ...existing,
                      workspace: {
                        ...existing.workspace,
                        draft: null,
                        attempts: [attempt, ...deduped],
                      },
                    },
                  };
                });
              }}
            />
          )}
        </div>
      )}

      {/* 规范词转化 + 本站星标金句侧抽屉 */}
      {phraseDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ink/25"
          role="dialog"
          aria-modal="true"
          aria-label="规范词转化与星标语料"
        >
          <div
            className="flex-1"
            onClick={() => setPhraseDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="flex h-full w-full max-w-lg flex-col border-l border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-medium text-ink">
                  大白话 → 申论规范词（{SHENLUN_PHRASE_CONVERSIONS.length} 组）
                </h2>
                <p className="text-2xs text-subtle">
                  直接点复制，或在第 4 步成文时一键追加进答卷。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhraseDrawerOpen(false)}
                aria-label="关闭规范词抽屉"
                className="rounded-control p-1 text-subtle hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1 border-b border-line px-4 py-2 text-2xs">
              <button
                type="button"
                onClick={() => setPhraseTheme("all")}
                className={cn(
                  "rounded-control border px-2 py-0.5",
                  phraseTheme === "all"
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line text-muted",
                )}
              >
                全部主题
              </button>
              {SHENLUN_EXPRESSION_THEMES.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => setPhraseTheme(theme)}
                  className={cn(
                    "rounded-control border px-2 py-0.5",
                    phraseTheme === theme
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-line text-muted",
                  )}
                >
                  {theme}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
              {initialSnapshot.starredAnnotations.length > 0 && (
                <div className="space-y-1.5 rounded-control border border-mark/40 bg-mark/10 p-3">
                  <div className="flex items-center gap-1 text-2xs font-medium text-mark">
                    <Star className="size-3" fill="currentColor" />
                    我的星标提炼（来自历次做题）
                  </div>
                  {initialSnapshot.starredAnnotations.slice(0, 6).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 text-2xs"
                    >
                      <span className="truncate text-ink">
                        {s.refinedPhrase || s.quote}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setExternalInsert({
                            seq: Date.now(),
                            text: s.refinedPhrase || s.quote,
                          });
                          setStep("write");
                        }}
                        className="shrink-0 text-accent hover:underline"
                      >
                        插入作答
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {visiblePhrases.map((p) => (
                <div
                  key={p.id}
                  className="space-y-1 rounded-control border border-line bg-surface-2/40 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-2xs text-subtle">
                    <span>{p.theme}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyText(p.id, p.formal)}
                        className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-muted hover:text-ink"
                      >
                        {copiedId === p.id ? (
                          <Check className="size-3 text-positive" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExternalInsert({
                            seq: Date.now(),
                            text: p.formal,
                          });
                          setStep("write");
                          setPhraseDrawerOpen(false);
                        }}
                        className="inline-flex items-center gap-0.5 rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-accent hover:bg-accent/20"
                      >
                        <Plus className="size-3" />
                        插入
                      </button>
                    </div>
                  </div>
                  <div className="text-2xs text-muted">原话：{p.colloquial}</div>
                  <div className="font-medium text-ink">→ {p.formal}</div>
                  <div className="text-2xs text-subtle">用法：{p.usage}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
