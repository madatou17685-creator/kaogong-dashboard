"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Check,
  Copy,
  Layers3,
  Library,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ShenlunEssayAssetRecord,
  ShenlunEssayStudioSnapshot,
  ShenlunEssayWorkRecord,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import type { ShenlunBankProvince } from "@kg/tutorial";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { ESSAY_MASTER_CHEAT_SHEETS } from "@kg/tutorial/shenlun-essay-materials";
import {
  SHENLUN_TEMPLATES,
  shenlunTemplateIdForThemeType,
  type ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";
import type { ShenlunSentenceCategory } from "@kg/tutorial/shenlun-sentences";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import {
  EssayStepDrill,
  type EssayDrillProgressState,
} from "@/components/shenlun/essay/essay-step-drill";
import {
  EssayStepTemplate,
  assembleEssayDraft,
  emptyEssaySlots,
  resolveEssayPointCount,
  type EssayTemplateSlots,
} from "@/components/shenlun/essay/essay-step-template";
import { parseScaffold } from "@/components/shenlun/workspace/use-shenlun-workspace";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import type { MaterialDrawerTab } from "@/components/shenlun/essay/essay-material-drawer";
import {
  matchesShenlunTrackFilter,
  shenlunPaperShortBadge,
  type ShenlunTrackFilter,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

const DynamicEssayMaterialDrawer = dynamic(
  () =>
    import("@/components/shenlun/essay/essay-material-drawer").then(
      (mod) => mod.EssayMaterialDrawer,
    ),
  { ssr: false },
);

export type EssayStudioStep = "drill" | "template";

export interface EssayStudioSummary {
  questionKey: string;
  paperId: string;
  questionId: string;
  year: number;
  province: ShenlunBankProvince;
  keywordA: string;
  themeType: ShenlunEssayDrill["themeType"];
}

export interface EssayStudioItem {
  question: ShenlunUnifiedQuestionProjection;
  drill: ShenlunEssayDrill;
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

export function EssayStudio({
  summaries,
  initialItem,
  initialSubmittedKeys,
  initialSnapshot,
  initialStep,
  initialOpenMaterials,
  initialProvinceFilter = "all",
  isGuokaoBlueprint = false,
}: {
  summaries: readonly EssayStudioSummary[];
  initialItem: EssayStudioItem;
  initialSubmittedKeys: readonly string[];
  initialSnapshot: ShenlunEssayStudioSnapshot;
  initialStep: EssayStudioStep;
  initialOpenMaterials: boolean;
  initialProvinceFilter?: ShenlunTrackFilter;
  isGuokaoBlueprint?: boolean;
}) {
  const router = useRouter();
  const [loadedItems, setLoadedItems] = useState<
    Record<string, EssayStudioItem>
  >(() => ({
    [initialItem.question.questionKey]: initialItem,
  }));
  const [provinceFilter, setProvinceFilter] =
    useState<ShenlunTrackFilter>(initialProvinceFilter);
  const [questionKey, setQuestionKey] = useState<string>(
    initialItem.question.questionKey,
  );
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [step, setStep] = useState<EssayStudioStep>(initialStep);
  const [workByQ, setWorkByQ] = useState<
    Record<string, ShenlunEssayWorkRecord>
  >(initialSnapshot.workByQuestion);
  const [assets, setAssets] = useState<ShenlunEssayAssetRecord[]>(
    initialSnapshot.assets,
  );
  const [drawerOpen, setDrawerOpen] = useState<boolean>(initialOpenMaterials);
  const [drawerTab, setDrawerTab] = useState<MaterialDrawerTab>("cases");
  const [drawerCategory, setDrawerCategory] = useState<
    ShenlunSentenceCategory | "全部"
  >("全部");
  const [activeField, setActiveField] = useState<{ id: string; label: string }>(
    { id: "title", label: "标题" },
  );
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [copiedCheatId, setCopiedCheatId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submittedKeys] = useState<Set<string>>(
    () => new Set(initialSubmittedKeys),
  );

  type WorkPatch = {
    drillJson?: string;
    templateId?: string;
    genre?: string;
    slotsJson?: string;
  };
  const pendingPatchesRef = useRef<Map<string, WorkPatch>>(new Map());
  const timersRef = useRef<Map<string, number>>(new Map());
  const versionByKeyRef = useRef<Record<string, number>>({});
  const activeFetchKeyRef = useRef<string | null>(null);

  const sendWorkPatch = useCallback(async (qk: string, patch: WorkPatch) => {
    try {
      const body = JSON.stringify({
        action: "saveEssayWork",
        questionKey: qk,
        ...patch,
      });
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        ...(body.length <= 60_000 ? { keepalive: true } : {}),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setSaveError(null);
    } catch (err) {
      setSaveError(
        `大作文草稿保存失败（${err instanceof Error ? err.message : "网络异常"}），可点击右侧重试`,
      );
    }
  }, []);

  const flushWork = useCallback(
    async (targetKey?: string) => {
      const keys = targetKey
        ? [targetKey]
        : [...pendingPatchesRef.current.keys()];
      for (const qk of keys) {
        const timer = timersRef.current.get(qk);
        if (timer !== undefined) {
          window.clearTimeout(timer);
          timersRef.current.delete(qk);
        }
        const patch = pendingPatchesRef.current.get(qk);
        if (patch) {
          pendingPatchesRef.current.delete(qk);
          await sendWorkPatch(qk, patch);
        }
      }
    },
    [sendWorkPatch],
  );

  useEffect(() => {
    const onUnload = () => void flushWork();
    const onHide = () => {
      if (document.visibilityState === "hidden") void flushWork();
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
      document.removeEventListener("visibilitychange", onHide);
      void flushWork();
    };
  }, [flushWork]);

  const ensureQuestionLoaded = useCallback(
    async (targetKey: string) => {
      if (loadedItems[targetKey]) {
        setLoadingKey(null);
        setLoadError(null);
        return;
      }
      activeFetchKeyRef.current = targetKey;
      setLoadingKey(targetKey);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/shenlun?mode=essay-item&questionKey=${encodeURIComponent(targetKey)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const payload = (await res.json()) as EssayStudioItem;
        setLoadedItems((prev) => ({
          ...prev,
          [targetKey]: payload,
        }));
      } catch (err) {
        if (activeFetchKeyRef.current === targetKey) {
          setLoadError(
            `题目加载失败（${err instanceof Error ? err.message : "网络异常"}）`,
          );
        }
      } finally {
        if (activeFetchKeyRef.current === targetKey) {
          setLoadingKey(null);
        }
      }
    },
    [loadedItems],
  );

  const selectQuestion = useCallback(
    (qk: string) => {
      void flushWork(questionKey);
      setQuestionKey(qk);
      void ensureQuestionLoaded(qk);
    },
    [ensureQuestionLoaded, flushWork, questionKey],
  );

  // URL 轻量同步
  useEffect(() => {
    const sp = new URLSearchParams();
    sp.set("question", questionKey);
    if (step !== "drill") sp.set("step", step);
    if (provinceFilter !== "all") sp.set("province", provinceFilter);
    const qs = sp.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `/shenlun/essay?${qs}` : "/shenlun/essay",
    );
  }, [provinceFilter, questionKey, step]);

  const visibleSummaries = useMemo(
    () => summaries.filter((s) => matchesShenlunTrackFilter(s, provinceFilter)),
    [provinceFilter, summaries],
  );

  const provinceCounts = useMemo(
    () => ({
      all: summaries.length,
      "jiangsu-a": summaries.filter((s) => s.province === "jiangsu-a").length,
      "zhejiang-a": summaries.filter((s) => s.province === "zhejiang-a").length,
      guangdong: summaries.filter((s) => s.province === "guangdong").length,
      "guangdong-shishi": summaries.filter((s) =>
        matchesShenlunTrackFilter(s, "guangdong-shishi"),
      ).length,
      "guangdong-xianzhen": summaries.filter((s) =>
        matchesShenlunTrackFilter(s, "guangdong-xianzhen"),
      ).length,
    }),
    [summaries],
  );

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvinceFilter(next);
    persistShenlunProvinceFilter(next);
    const currentSum = summaries.find((s) => s.questionKey === questionKey);
    if (currentSum && !matchesShenlunTrackFilter(currentSum, next)) {
      const firstMatch = summaries.find((s) =>
        matchesShenlunTrackFilter(s, next),
      );
      if (firstMatch) {
        selectQuestion(firstMatch.questionKey);
      }
    }
  };

  const activeSummary =
    summaries.find((s) => s.questionKey === questionKey) ?? summaries[0];
  const activeItem = activeSummary
    ? (loadedItems[activeSummary.questionKey] ?? null)
    : null;
  const currentWork = activeSummary
    ? (workByQ[activeSummary.questionKey] ?? null)
    : null;
  const drillState = useMemo(
    () => parseJson<EssayDrillProgressState>(currentWork?.drillJson, {}),
    [currentWork?.drillJson],
  );
  const slots = useMemo(
    () => parseJson<EssayTemplateSlots>(currentWork?.slotsJson, emptyEssaySlots()),
    [currentWork?.slotsJson],
  );

  if (!activeSummary) {
    return (
      <ShenlunPage
        active="essay"
        eyebrow="学习 / 申论 / 大作文专项"
        title="大作文冲刺与模板工坊"
      >
        <p className="text-sm text-muted">题库中暂无大作文题目。</p>
      </ShenlunPage>
    );
  }

  const templateId =
    currentWork?.templateId ??
    shenlunTemplateIdForThemeType(
      activeItem?.drill.themeType ?? activeSummary.themeType,
    ) ??
    SHENLUN_TEMPLATES[0].templateId;
  const genre = (currentWork?.genre ??
    activeItem?.drill.genre ??
    "议论文") as ShenlunTemplateGenre;

  const persistWork = (patch: WorkPatch) => {
    const qk = activeSummary.questionKey;
    versionByKeyRef.current[qk] = (versionByKeyRef.current[qk] ?? 0) + 1;
    setWorkByQ((prev) => {
      const base = prev[qk] ?? {
        questionKey: qk,
        drillJson: null,
        templateId: null,
        genre: null,
        slotsJson: null,
        updatedAt: Date.now(),
      };
      return {
        ...prev,
        [qk]: { ...base, ...patch, updatedAt: Date.now() },
      };
    });

    const merged = { ...(pendingPatchesRef.current.get(qk) ?? {}), ...patch };
    pendingPatchesRef.current.set(qk, merged);
    const prevTimer = timersRef.current.get(qk);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }
    const nextTimer = window.setTimeout(() => {
      timersRef.current.delete(qk);
      const toSend = pendingPatchesRef.current.get(qk);
      if (!toSend) return;
      pendingPatchesRef.current.delete(qk);
      void sendWorkPatch(qk, toSend);
    }, 350);
    timersRef.current.set(qk, nextTimer);
  };

  const handleInsertFromDrawer = (text: string) => {
    if (step !== "template") {
      setStep("template");
    }
    const nextCapsules = [0, 1, 2, 3].map((i) => ({
      explain: slots.capsules[i]?.explain ?? "",
      evidence: slots.capsules[i]?.evidence ?? "",
      echo: slots.capsules[i]?.echo ?? "",
    }));
    const nextSlots: EssayTemplateSlots = {
      ...slots,
      capsules: nextCapsules,
    };
    const append = (old: string) =>
      old.trim().length > 0 ? `${old}${old.endsWith("。") ? "" : " "}${text}` : text;

    if (activeField.id.startsWith("capsule-")) {
      const [, idxStr, part] = activeField.id.split("-");
      const idx = Math.max(0, Math.min(3, Number(idxStr) || 0));
      if (part === "explain" || part === "evidence" || part === "echo") {
        nextSlots.capsules[idx]![part] = append(nextSlots.capsules[idx]![part]);
      }
    } else if (
      activeField.id === "title" ||
      activeField.id === "opening" ||
      activeField.id === "thesis" ||
      activeField.id === "point1" ||
      activeField.id === "point2" ||
      activeField.id === "point3" ||
      activeField.id === "ending"
    ) {
      nextSlots[activeField.id] = append(nextSlots[activeField.id]);
    } else if (activeField.id === "point4") {
      nextSlots.point4 = append(nextSlots.point4 ?? "");
    } else {
      nextSlots.opening = append(nextSlots.opening);
    }
    persistWork({ slotsJson: JSON.stringify(nextSlots) });
  };

  const savedTemplates = assets.filter((a) => a.kind === "saved_template");
  const customMaterials = assets.filter((a) => a.kind === "custom_material");

  const handleSaveMasterTemplate = async (title: string) => {
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsertEssayAsset",
        kind: "saved_template",
        title,
        theme: activeItem?.drill.themeType ?? activeSummary.themeType,
        payloadJson: JSON.stringify({ templateId, genre, slots }),
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { asset?: ShenlunEssayAssetRecord };
      if (json.asset) {
        setAssets((prev) => [json.asset!, ...prev]);
      }
    }
  };

  const handleCreateCustomMaterial = async (input: {
    title: string;
    theme: string;
    text: string;
  }) => {
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsertEssayAsset",
        kind: "custom_material",
        title: input.title,
        theme: input.theme,
        payloadJson: JSON.stringify({ text: input.text }),
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { asset?: ShenlunEssayAssetRecord };
      if (json.asset) setAssets((prev) => [json.asset!, ...prev]);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deleteEssayAsset", id }),
    });
    if (res.ok) {
      setAssets((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleGoWorkspace = async (assembledText?: string) => {
    if (navigating || !activeItem) return;
    setNavigating(true);
    try {
      await flushWork(activeSummary.questionKey);
      const qk = activeItem.question.questionKey;
      const existingDraftText = activeItem.workspace.draft?.answerText ?? "";
      const existingScaffold = parseScaffold(
        activeItem.workspace.draft?.scaffoldJson ?? null,
      );
      const pCount = resolveEssayPointCount(slots);
      const rawPoints = [
        slots.point1,
        slots.point2,
        slots.point3,
        ...(pCount === 4 ? [slots.point4 ?? ""] : []),
      ];
      const nextScaffold = {
        ...existingScaffold,
        essayOutline: {
          themeType: activeItem.drill.themeType,
          title: slots.title,
          thesis: slots.thesis,
          points: rawPoints.filter((p) => p.trim().length > 0),
          materialBasis: slots.opening,
        },
      };
      const textToCarry =
        existingDraftText.trim().length > 0
          ? existingDraftText
          : (assembledText ?? assembleEssayDraft(slots)).trim();

      const capacity = activeItem.question.wordLimit?.max ?? 1200;
      const charCount = countNonSpaceChars(textToCarry);
      const gridCells = layoutShenlunText(textToCarry, capacity).occupiedCellCount;

      if (textToCarry.length > 0 || slots.title || slots.thesis) {
        await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveDraft",
            questionKey: qk,
            paperId: activeItem.question.paperId,
            paperSessionId: null,
            inputMedium: "keyboard",
            answerText: textToCarry,
            charCount,
            gridCells,
            elapsedSec: activeItem.workspace.draft?.elapsedSec ?? 0,
            scaffoldJson: JSON.stringify(nextScaffold),
            questionHash: activeItem.question.questionHash,
            rubricVersion: activeItem.question.rubricVersion,
          }),
        }).catch(() => {});
      }

      router.push(
        `/shenlun/q/${activeSummary.paperId}/${activeSummary.questionId}?returnTo=${encodeURIComponent("/shenlun/essay")}`,
      );
    } finally {
      setNavigating(false);
    }
  };

  return (
    <ShenlunPage
      active="essay"
      eyebrow="学习 / 申论 / 大作文专项"
      title="大作文立意与模板工坊"
      description="3 分钟快拆防跑题 → 3/4 分论点提纲模板 + 素材抽屉；携带完整提纲直入申论工坊成文与 AI 精批。"
      actions={
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <button
            type="button"
            data-shenlun-cheatsheet-btn
            onClick={() => setCheatSheetOpen((v) => !v)}
            className={cn(
              "riso-pill tap-control inline-flex min-h-9 items-center gap-1 px-3",
              cheatSheetOpen
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-ink",
            )}
          >
            <BookMarked className="size-3.5" />
            考前速背母版 ({ESSAY_MASTER_CHEAT_SHEETS.length + savedTemplates.length})
          </button>
          <button
            type="button"
            data-shenlun-materials-toggle
            onClick={() => setDrawerOpen((v) => !v)}
            className={cn(
              "riso-pill tap-control inline-flex min-h-9 items-center gap-1 px-3",
              drawerOpen
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-ink",
            )}
          >
            <Library className="size-3.5" />
            {drawerOpen ? "收起素材库" : "展开冲刺素材库"}
          </button>
          <button
            type="button"
            onClick={() => setQuickGuideOpen(true)}
            className="riso-pill tap-control inline-flex min-h-9 items-center gap-1 bg-surface px-3 text-ink"
          >
            <BookOpen className="size-3.5" />
            考场速查卡
          </button>
        </div>
      }
    >
      {/* 考前 3 天速背兜底母版面板 */}
      {cheatSheetOpen && (
        <section
          data-shenlun-cheatsheet-panel
          className="riso-card-sm space-y-3 border-2 border-line-strong bg-surface p-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-ink">
                考前 3 天速背兜底母版（4 变体通用骨架）
              </h2>
              <p className="text-2xs text-subtle">
                考场时间紧张时直接按题干主题类型选一套，保证结构完整、关键词不漏、字数达标。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheatSheetOpen(false)}
              aria-label="关闭速背母版"
              className="rounded-control p-1 text-subtle hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {ESSAY_MASTER_CHEAT_SHEETS.map((sheet) => {
              const copyText = [
                `【${sheet.title}】`,
                `适用：${sheet.whenToUse}`,
                `标题：${sheet.skeleton.titleFormula}`,
                `开头：${sheet.skeleton.openingFormula}`,
                sheet.skeleton.point1Formula,
                sheet.skeleton.point2Formula,
                sheet.skeleton.point3Formula,
                `主体段公式：${sheet.skeleton.bodyParagraphFormula}`,
                `结尾：${sheet.skeleton.endingFormula}`,
              ].join("\n");
              return (
                <div
                  key={sheet.id}
                  className="space-y-1.5 rounded-card border border-line bg-surface-2 p-3 text-2xs leading-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {sheet.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(copyText)
                          .then(() => {
                            setCopiedCheatId(sheet.id);
                            window.setTimeout(() => setCopiedCheatId(null), 1800);
                          })
                          .catch(() => {});
                      }}
                      className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-muted hover:text-ink"
                    >
                      {copiedCheatId === sheet.id ? (
                        <Check className="size-3 text-positive" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      {copiedCheatId === sheet.id ? "已复制" : "复制背诵"}
                    </button>
                  </div>
                  <p className="text-subtle">{sheet.whenToUse}</p>
                  <p className="text-ink">
                    <strong>标题：</strong>
                    {sheet.skeleton.titleFormula}
                  </p>
                  <p className="text-muted">{sheet.skeleton.point1Formula}</p>
                  <p className="text-muted">{sheet.skeleton.point2Formula}</p>
                  <p className="text-muted">{sheet.skeleton.point3Formula}</p>
                  <p className="text-accent">
                    <strong>主体段：</strong>
                    {sheet.skeleton.bodyParagraphFormula}
                  </p>
                </div>
              );
            })}
          </div>

          {savedTemplates.length > 0 && (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-xs font-semibold text-ink">
                我保存的个人兜底母版（{savedTemplates.length} 份）
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {savedTemplates.map((tpl) => {
                  const payload = parseJson<{
                    templateId?: string;
                    genre?: ShenlunTemplateGenre;
                    slots?: EssayTemplateSlots;
                  }>(tpl.payloadJson, {});
                  return (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 rounded-card border border-line bg-surface-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">
                          {tpl.title}
                        </p>
                        <p className="text-2xs text-subtle">
                          {tpl.theme ?? "通用"} · {payload.genre ?? "议论文"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 text-2xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (payload.slots) {
                              persistWork({
                                templateId: payload.templateId ?? templateId,
                                genre: payload.genre ?? genre,
                                slotsJson: JSON.stringify(payload.slots),
                              });
                              setStep("template");
                              setCheatSheetOpen(false);
                            }
                          }}
                          className="rounded-control border border-line-strong bg-riso-butter px-2 py-1 font-bold text-riso-ink"
                        >
                          载入编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(tpl.id)}
                          aria-label="删除母版"
                          className="p-1 text-subtle hover:text-negative"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 江浙粤大作文真题切换带 */}
      <section className="riso-card-sm space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 text-2xs">
          <ShenlunProvinceFilter
            value={provinceFilter}
            onChange={handleProvinceChange}
            counts={provinceCounts}
            showGuokaoHint={isGuokaoBlueprint}
          />
          <span className="text-subtle">进度灯：拆（快拆）· 模（模板）· 写（工坊成文）</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {visibleSummaries.map((item) => {
            const qk = item.questionKey;
            const active = qk === activeSummary.questionKey;
            const w = workByQ[qk];
            const d = parseJson<EssayDrillProgressState>(w?.drillJson, {});
            const s = parseJson<EssayTemplateSlots>(w?.slotsJson, emptyEssaySlots());
            const hasDrill =
              d.themePassed === true &&
              d.chunksChecked === true &&
              d.skeletonPassed === true;
            const hasTemplate =
              s.title.trim().length > 0 && s.point1.trim().length > 0;
            const hasWritten = submittedKeys.has(qk);
            return (
              <button
                key={qk}
                type="button"
                onClick={() => selectQuestion(qk)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                <span className="font-mono">
                  {item.year}
                  {shenlunPaperShortBadge(item.province, item.paperId)}
                </span>
                <span className="max-w-[110px] truncate">
                  {item.keywordA}
                </span>
                <span className="inline-flex items-center gap-0.5 text-2xs">
                  <span className={hasDrill ? "text-positive" : "opacity-30"}>拆</span>
                  <span className={hasTemplate ? "text-accent" : "opacity-30"}>模</span>
                  <span className={hasWritten ? "text-mark" : "opacity-30"}>写</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {saveError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2 text-xs text-negative">
          <span>{saveError}</span>
          <button
            type="button"
            onClick={() => {
              const w = workByQ[activeSummary.questionKey];
              if (w) {
                void sendWorkPatch(activeSummary.questionKey, {
                  drillJson: w.drillJson ?? undefined,
                  templateId: w.templateId ?? undefined,
                  genre: w.genre ?? undefined,
                  slotsJson: w.slotsJson ?? undefined,
                });
              }
            }}
            className="rounded-control border border-negative/40 bg-surface px-2.5 py-1 text-2xs font-medium text-negative hover:bg-negative/10"
          >
            立即重试保存
          </button>
        </div>
      )}

      {/* 两步写前工坊 + 直达申论工坊单战区 */}
      <div className="grid gap-2 sm:grid-cols-3">
        {(
          [
            ["drill", "1. 3 分钟拆题", "判主题 · 圈关键词 · 定骨架", Layers3],
            ["template", "2. 填兜底模板", "3/4 分论点 + 案例胶囊", Sparkles],
          ] as const
        ).map(([id, title, sub, Icon]) => {
          const active = step === id;
          return (
            <button
              key={id}
              type="button"
              data-shenlun-essay-tab={id}
              onClick={() => setStep(id)}
              className={cn(
                "flex items-center gap-2.5 rounded-card border-2 px-3.5 py-2.5 text-left transition-colors motion-reduce:transition-none",
                active
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface hover:border-line-strong",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">{title}</p>
                <p className="truncate text-2xs opacity-80">{sub}</p>
              </div>
            </button>
          );
        })}

        <button
          type="button"
          disabled={navigating || !activeItem}
          onClick={() => void handleGoWorkspace()}
          className="group flex items-center justify-between gap-2 rounded-card border-2 border-line-strong bg-surface px-3.5 py-2.5 text-left text-ink transition-colors hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">
              {navigating ? "正在进入工坊…" : "直达申论工坊写完整大作文 →"}
            </p>
            <p className="truncate text-2xs text-muted group-hover:text-riso-ink/80">
              同步提纲 · 25 格答题纸 / 纸笔 & AI 精批
            </p>
          </div>
        </button>
      </div>

      {/* 主体工作区 + 可选右侧素材库抽屉 */}
      <div
        className={cn(
          "grid items-start gap-4",
          drawerOpen ? "lg:grid-cols-[minmax(0,1fr)_360px]" : "grid-cols-1",
        )}
      >
        <div className="min-w-0">
          {!activeItem ? (
            <div className="rounded-card border border-line bg-surface p-6 text-xs text-muted">
              {loadError ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-negative">{loadError}</span>
                  <button
                    type="button"
                    onClick={() => void ensureQuestionLoaded(activeSummary.questionKey)}
                    className="rounded-control border border-line bg-surface-2 px-3 py-1.5 font-medium text-ink hover:border-line-strong"
                  >
                    重新加载该真题
                  </button>
                </div>
              ) : (
                <span>
                  正在按需加载 {activeSummary.year}
                  {shenlunPaperShortBadge(
                    activeSummary.province,
                    activeSummary.paperId,
                  )}
                  （{activeSummary.keywordA}）材料与作答记录
                  {loadingKey === activeSummary.questionKey ? "…" : ""}
                </span>
              )}
            </div>
          ) : (
            <>
              {step === "drill" && (
                <EssayStepDrill
                  key={activeItem.question.questionKey}
                  question={activeItem.question}
                  drill={activeItem.drill}
                  state={drillState}
                  onChangeState={(next) =>
                    persistWork({ drillJson: JSON.stringify(next) })
                  }
                  onGoTemplate={() => setStep("template")}
                />
              )}

              {step === "template" && (
                <EssayStepTemplate
                  key={activeItem.question.questionKey}
                  question={activeItem.question}
                  drill={activeItem.drill}
                  templateId={templateId}
                  genre={genre}
                  slots={slots}
                  activeField={activeField.id}
                  onChangeTemplateId={(nextId) =>
                    persistWork({ templateId: nextId })
                  }
                  onChangeGenre={(nextGenre) => persistWork({ genre: nextGenre })}
                  onChangeSlots={(nextSlots) =>
                    persistWork({ slotsJson: JSON.stringify(nextSlots) })
                  }
                  onFocusField={(id, label) => setActiveField({ id, label })}
                  onRequestMaterial={(tab, category) => {
                    setDrawerOpen(true);
                    setDrawerTab(tab);
                    if (category) setDrawerCategory(category);
                  }}
                  onAssembleAndWrite={(text) => void handleGoWorkspace(text)}
                  onSaveMasterTemplate={handleSaveMasterTemplate}
                />
              )}
            </>
          )}
        </div>

        {drawerOpen && (
          <div className="lg:sticky lg:top-[76px]">
            <DynamicEssayMaterialDrawer
              open={drawerOpen}
              activeTab={drawerTab}
              defaultCategory={drawerCategory}
              targetLabel={activeField.label}
              starredAnnotations={initialSnapshot.starredAnnotations}
              customMaterials={customMaterials}
              onChangeTab={setDrawerTab}
              onClose={() => setDrawerOpen(false)}
              onInsert={handleInsertFromDrawer}
              onCreateCustom={handleCreateCustomMaterial}
              onDeleteCustom={handleDeleteAsset}
            />
          </div>
        )}
      </div>

      <ShenlunCheatsheetDrawer
        open={quickGuideOpen}
        onClose={() => setQuickGuideOpen(false)}
        initialTab="essay-skeleton"
      />
    </ShenlunPage>
  );
}
