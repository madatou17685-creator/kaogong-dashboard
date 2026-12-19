"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  FileCheck2,
  Flame,
  Highlighter,
  PenTool,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import {
  SHENLUN_ESSAY_DRILLS,
  SHENLUN_ESSAY_ROLE_KEYS,
  SHENLUN_ESSAY_ROLE_LABELS,
  SHENLUN_ESSAY_THEME_TYPES,
  type ShenlunEssayRoleKey,
} from "@kg/tutorial/shenlun-essay-drills";
import {
  BAILU_DIAGNOSTIC_BAD_ESSAYS,
  SHENLUN_COMPRESSION_DRILLS,
} from "@kg/tutorial/shenlun-course";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  GONGWEN_FORMAT_DRILL_COUNT,
  GongwenFormatDrillPanel,
  PointHuntDrillPanel,
  type PointHuntDrillQuestion,
} from "@/components/shenlun/drills/shenlun-extra-drills";
import { predictBailuAudit } from "@/lib/shenlun-bailu-engine";
import {
  isShenlunShortReviewTitle,
  shenlunPaperProvinceDisplay,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export type DrillTab =
  | "audit-speed"
  | "point-hunt"
  | "compress"
  | "gongwen-format"
  | "essay-outline"
  | "bad-essay";

const ROLE_CHIP_STYLE: Record<ShenlunEssayRoleKey, string> = {
  topic: "bg-riso-butter text-riso-ink border-line-strong font-bold",
  task: "bg-accent/15 text-accent border-accent/40 font-semibold",
  limit: "bg-warning/15 text-warning border-warning/40 font-semibold",
  material: "bg-mark/15 text-mark border-mark/40 font-semibold",
};

async function persistDoneIds(ids: string[]): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "setPref", key: "drills_done", value: ids }),
  });
}

export interface AuditDrillQuestion {
  questionKey: string;
  paperId: string;
  year: number;
  province: ShenlunBankManifest["questions"][number]["province"];
  title: string;
  questionType: string;
  isShortReview: boolean;
  prompt: string;
  requirements: readonly string[];
  wordLimit: { min: number | null; max: number | null; label: string } | null;
}

export function ShenlunDrillsView({
  auditQuestions,
  pointHuntItems = [],
  initialDoneIds = [],
  initialTab = "audit-speed",
}: {
  auditQuestions: readonly AuditDrillQuestion[];
  pointHuntItems?: readonly PointHuntDrillQuestion[];
  initialDoneIds?: readonly string[];
  initialTab?: DrillTab;
}) {
  const [tab, setTab] = useState<DrillTab>(initialTab);
  const [doneIds, setDoneIds] = useState<string[]>(() => [...initialDoneIds]);
  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      void persistDoneIds(next).catch(() => {});
      return next;
    });
  };

  // --- 1. 大作文 10 分钟破题立意 + 分论点快训（17 道全量真题） ---
  const [essayProv, setEssayProv] = useState<
    "all" | "jiangsu-a" | "zhejiang-a" | "guangdong"
  >("all");
  const filteredEssayDrills = useMemo(
    () =>
      SHENLUN_ESSAY_DRILLS.filter(
        (d) => essayProv === "all" || d.province === essayProv,
      ),
    [essayProv],
  );
  const [essayIdx, setEssayIdx] = useState(0);
  const activeEssay =
    filteredEssayDrills[essayIdx % Math.max(1, filteredEssayDrills.length)] ??
    SHENLUN_ESSAY_DRILLS[0]!;
  const [activeBrush, setActiveBrush] = useState<ShenlunEssayRoleKey>("topic");
  const [chunkMarks, setChunkMarks] = useState<
    Record<number, ShenlunEssayRoleKey | null>
  >({});
  const [pickedTheme, setPickedTheme] = useState<string>("");
  const [myTitle, setMyTitle] = useState("");
  const [myThesis, setMyThesis] = useState("");
  const [myPts, setMyPts] = useState<[string, string, string]>(["", "", ""]);
  const [revealEssay, setRevealEssay] = useState(false);

  const resetEssayDraft = () => {
    setChunkMarks({});
    setPickedTheme("");
    setMyTitle("");
    setMyThesis("");
    setMyPts(["", "", ""]);
    setRevealEssay(false);
  };

  const essayChunkAccuracy = useMemo(() => {
    let expectedCount = 0;
    let hit = 0;
    activeEssay.chunks.forEach((c, idx) => {
      if (c.role !== null) {
        expectedCount += 1;
        if (chunkMarks[idx] === c.role) hit += 1;
      }
    });
    return { hit, expectedCount };
  }, [activeEssay.chunks, chunkMarks]);

  // --- 2. 白鹭 30 秒审题秒判快训 ---
  const [auditIdx, setAuditIdx] = useState(0);
  const activeAudit =
    auditQuestions[auditIdx % Math.max(1, auditQuestions.length)] ?? null;
  const [guessType, setGuessType] = useState("");
  const [guessSentenceBand, setGuessSentenceBand] = useState("");
  const [auditRevealed, setAuditRevealed] = useState(false);

  const auditPrediction = useMemo(() => {
    if (!activeAudit) return null;
    return predictBailuAudit({
      questionType: activeAudit.questionType,
      isShortReview: activeAudit.isShortReview,
      prompt: activeAudit.prompt,
      requirements: activeAudit.requirements,
      wordLimit: activeAudit.wordLimit,
    });
  }, [activeAudit]);

  const expectedSentenceBand = useMemo(() => {
    const max = activeAudit?.wordLimit?.max ?? 300;
    if (max <= 160) return "≤3句（150字铁律）";
    if (max >= 550) return "分大层/自然段（≥6句）";
    return "常规 3–6 句";
  }, [activeAudit]);

  const expectedAuditType = activeAudit?.isShortReview
    ? "浙江短评"
    : (activeAudit?.questionType ?? "");

  // --- 3. 极限压字与规范词转化训 ---
  const [cmpIdx, setCmpIdx] = useState(0);
  const activeCmp =
    SHENLUN_COMPRESSION_DRILLS[cmpIdx % SHENLUN_COMPRESSION_DRILLS.length]!;
  const [cmpInput, setCmpInput] = useState("");
  const [cmpRevealed, setCmpRevealed] = useState(false);
  const cmpChars = cmpInput.replace(/\s+/gu, "").length;
  const rawCmpChars = activeCmp.rawMaterial.replace(/\s+/gu, "").length;

  // --- 4. 白鹭 DAY 51 病文找茬实训 ---
  const [badIdx, setBadIdx] = useState(0);
  const activeBad =
    BAILU_DIAGNOSTIC_BAD_ESSAYS[badIdx % BAILU_DIAGNOSTIC_BAD_ESSAYS.length]!;
  const [pickedFlaws, setPickedFlaws] = useState<string[]>([]);
  const [badRevealed, setBadRevealed] = useState(false);

  const totalDrills =
    auditQuestions.length +
    pointHuntItems.length +
    SHENLUN_COMPRESSION_DRILLS.length +
    GONGWEN_FORMAT_DRILL_COUNT +
    SHENLUN_ESSAY_DRILLS.length +
    BAILU_DIAGNOSTIC_BAD_ESSAYS.length;

  return (
    <ShenlunPage
      active="drills"
      eyebrow="学习 / 申论工坊 / 专项微训"
      title="申论 6 大专项微训场"
      description="按考场题型高频动作拆成 3–10 分钟碎片速刷：30 秒审题秒判、材料找点剔噪、大白话压字、公文格式排雷、大作文立意与病文找茬。"
      catalog={`已完成 ${doneIds.length} / ${totalDrills} 项专项微训`}
      actions={
        <Link
          href="/shenlun"
          className="riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          回题型教程
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
    >
      {/* 6 大专项模式切换 */}
      <section className="riso-sheet flex flex-wrap gap-1.5 p-2">
        {(
          [
            {
              id: "audit-speed" as const,
              label: `30 秒审题秒判 (${auditQuestions.length})`,
              icon: Clock3,
            },
            {
              id: "point-hunt" as const,
              label: `材料找点剔噪 (${pointHuntItems.length})`,
              icon: Highlighter,
            },
            {
              id: "compress" as const,
              label: `大白话→规范词压字 (${SHENLUN_COMPRESSION_DRILLS.length})`,
              icon: PenTool,
            },
            {
              id: "gongwen-format" as const,
              label: `公文格式排雷 (${GONGWEN_FORMAT_DRILL_COUNT})`,
              icon: FileCheck2,
            },
            {
              id: "essay-outline" as const,
              label: `大作文 10 分钟立意 (${SHENLUN_ESSAY_DRILLS.length})`,
              icon: Target,
            },
            {
              id: "bad-essay" as const,
              label: `大作文病文找茬 (${BAILU_DIAGNOSTIC_BAD_ESSAYS.length})`,
              icon: Flame,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "tap-compact inline-flex items-center gap-1.5 rounded-control px-3 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </section>

      {/* 新增模式 A：材料找点剔噪（44 题句级模型驱动） */}
      {tab === "point-hunt" ? (
        <PointHuntDrillPanel
          items={pointHuntItems}
          doneSet={doneSet}
          onMarkDone={markDone}
        />
      ) : null}

      {/* 新增模式 B：公文格式排雷 */}
      {tab === "gongwen-format" ? (
        <GongwenFormatDrillPanel doneSet={doneSet} onMarkDone={markDone} />
      ) : null}

      {/* 模式 1：大作文 10 分钟破题立意 + 分论点快训 */}
      {tab === "essay-outline" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all" as const, label: "全部 17 题" },
                  { id: "jiangsu-a" as const, label: "江苏 A" },
                  { id: "zhejiang-a" as const, label: "浙江 A" },
                  { id: "guangdong" as const, label: "广东" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setEssayProv(p.id);
                    setEssayIdx(0);
                    resetEssayDraft();
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium",
                    essayProv === p.id
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEssayIdx(
                    (i) =>
                      (i - 1 + filteredEssayDrills.length) %
                      filteredEssayDrills.length,
                  );
                  resetEssayDraft();
                }}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-muted hover:text-ink"
              >
                <ChevronLeft className="size-3.5" />
                上一题
              </button>
              <span className="num font-mono text-subtle">
                {(essayIdx % filteredEssayDrills.length) + 1} /{" "}
                {filteredEssayDrills.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEssayIdx((i) => (i + 1) % filteredEssayDrills.length);
                  resetEssayDraft();
                }}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-muted hover:text-ink"
              >
                下一题
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>

          <article className="riso-sheet space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-2xs">
                  <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                    {activeEssay.year}{" "}
                    {shenlunPaperProvinceDisplay(
                      activeEssay.province,
                      activeEssay.questionKey.split("/")[0] ?? "",
                    )}
                  </span>
                  {doneSet.has(`essay-${activeEssay.drillId}`) ? (
                    <span className="inline-flex items-center gap-1 text-positive font-semibold">
                      <CheckCircle2 className="size-3.5" />
                      已练过
                    </span>
                  ) : null}
                </div>
                <h2 className="font-display text-base font-bold text-ink">
                  第一步：用画笔圈出题干关键词角色（防跑题第一关）
                </h2>
              </div>
              <Link
                href={`/shenlun/q/${activeEssay.questionKey}?returnTo=/shenlun/drills`}
                className="text-2xs font-semibold text-accent hover:underline"
              >
                打开完整双栏工作台写全文 →
              </Link>
            </div>

            {/* 角色画笔 + 逐字可点击题干切块 */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                <span className="font-semibold text-muted">选择画笔：</span>
                {SHENLUN_ESSAY_ROLE_KEYS.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setActiveBrush(role)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition-colors",
                      activeBrush === role
                        ? ROLE_CHIP_STYLE[role]
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {SHENLUN_ESSAY_ROLE_LABELS[role]}
                  </button>
                ))}
                <span className="text-subtle">（点击下方题干短语标记或取消）</span>
              </div>

              <div className="rounded-control border border-line bg-surface p-4 text-sm leading-8 text-ink">
                {activeEssay.chunks.map((chunk, idx) => {
                  const marked = chunkMarks[idx] ?? null;
                  const showCorrect = revealEssay && chunk.role !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setChunkMarks((prev) => ({
                          ...prev,
                          [idx]: prev[idx] === activeBrush ? null : activeBrush,
                        }))
                      }
                      className={cn(
                        "inline rounded px-1 py-0.5 text-left transition-colors",
                        marked
                          ? cn("border", ROLE_CHIP_STYLE[marked])
                          : "hover:bg-surface-2",
                        showCorrect &&
                          !marked &&
                          "border border-dashed border-mark/60 bg-mark/10",
                      )}
                    >
                      {chunk.text}
                      {marked ? (
                        <sup className="ml-0.5 text-[10px]">
                          [{SHENLUN_ESSAY_ROLE_LABELS[marked].slice(0, 2)}]
                        </sup>
                      ) : showCorrect && chunk.role ? (
                        <sup className="ml-0.5 text-[10px] text-mark">
                          [标:{SHENLUN_ESSAY_ROLE_LABELS[chunk.role].slice(0, 2)}]
                        </sup>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 第二步：判型 + 写标题、总论点、3 分论点 */}
            <div className="space-y-3 border-t border-line pt-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-ink">
                  第二步：秒判主题类型 + 写出标题、总论点与 3 条分论点（不写全文，专攻立意！）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SHENLUN_ESSAY_THEME_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPickedTheme(t)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-2xs font-medium",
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

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={myTitle}
                  onChange={(e) => setMyTitle(e.target.value)}
                  placeholder="我的拟题（对策 + 影响，保留题干原词）"
                  className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                />
                <input
                  type="text"
                  value={myThesis}
                  onChange={(e) => setMyThesis(e.target.value)}
                  placeholder="我的总论点（= 标题完整句）"
                  className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                />
              </div>

              <div className="grid gap-2">
                {myPts.map((pt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={pt}
                    onChange={(e) =>
                      setMyPts(
                        myPts.map((v, i) =>
                          i === idx ? e.target.value : v,
                        ) as [string, string, string],
                      )
                    }
                    placeholder={`分论点 ${idx + 1}（尽量保持同一套排比句式）`}
                    className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetEssayDraft}
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs text-muted hover:text-ink"
                >
                  <RotateCcw className="size-3.5" />
                  清空重写
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealEssay(true);
                    markDone(`essay-${activeEssay.drillId}`);
                  }}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                >
                  <Eye className="size-3.5" aria-hidden />
                  揭晓袁东/参考立意并对照
                </button>
              </div>
            </div>

            {/* 对照结果 */}
            {revealEssay ? (
              <div className="space-y-3 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-mark">标准拆题对照</span>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-semibold text-ink">
                      标准主题：{activeEssay.themeType}
                    </span>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-semibold text-ink">
                      推荐文体：{activeEssay.genre}
                    </span>
                    {pickedTheme ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-2xs font-bold",
                          pickedTheme === activeEssay.themeType
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        {pickedTheme === activeEssay.themeType
                          ? "主题判型完全准确 ✓"
                          : `你判为「${pickedTheme}」，注意辨析`}
                      </span>
                    ) : null}
                  </div>
                  <span className="num text-2xs text-subtle">
                    题干圈词命中 {essayChunkAccuracy.hit}/
                    {essayChunkAccuracy.expectedCount}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5 rounded-control border border-line bg-surface p-3">
                    <p>
                      <strong className="text-ink">核心关键词：</strong>
                      <span className="text-mark font-semibold">
                        {[
                          activeEssay.keywords.a,
                          activeEssay.keywords.b,
                          activeEssay.keywords.c,
                        ]
                          .filter(Boolean)
                          .join(" ＋ ")}
                      </span>
                    </p>
                    <p>
                      <strong className="text-ink">参考标题：</strong>
                      {activeEssay.referenceTitle}
                    </p>
                    <p>
                      <strong className="text-ink">参考总论点：</strong>
                      {activeEssay.referenceThesis}
                    </p>
                    <p className="text-2xs text-muted">
                      <strong>文体说明：</strong>
                      {activeEssay.genreReason}
                    </p>
                  </div>
                  <div className="space-y-1.5 rounded-control border border-line bg-surface p-3">
                    <p className="font-bold text-ink">参考分论点骨架：</p>
                    <ol className="list-decimal space-y-1 pl-4 text-ink">
                      {activeEssay.referencePoints.map((rp) => (
                        <li key={rp.text}>{rp.text}</li>
                      ))}
                    </ol>
                    {activeEssay.note ? (
                      <p className="pt-1 text-2xs text-subtle">
                        教研点拨：{activeEssay.note}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </article>
        </div>
      ) : null}

      {/* 模式 2：白鹭 30 秒审题秒判快训 */}
      {tab === "audit-speed" && activeAudit && auditPrediction ? (
        <article className="riso-sheet space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                {activeAudit.year}{" "}
                {shenlunPaperProvinceDisplay(
                  activeAudit.province,
                  activeAudit.paperId,
                )}
              </span>
              <span className="num font-mono text-subtle">
                第 {(auditIdx % auditQuestions.length) + 1} /{" "}
                {auditQuestions.length} 题
              </span>
              {doneSet.has(`audit-${activeAudit.questionKey}`) ? (
                <span className="inline-flex items-center gap-1 text-positive font-semibold">
                  <CheckCircle2 className="size-3.5" />
                  已秒判
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAuditIdx(
                    (i) => (i - 1 + auditQuestions.length) % auditQuestions.length,
                  );
                  setGuessType("");
                  setGuessSentenceBand("");
                  setAuditRevealed(false);
                }}
                className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
              >
                上一题
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuditIdx((i) => (i + 1) % auditQuestions.length);
                  setGuessType("");
                  setGuessSentenceBand("");
                  setAuditRevealed(false);
                }}
                className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
              >
                下一题
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-4">
            <p className="text-sm font-semibold leading-6 text-ink">
              {activeAudit.prompt}
            </p>
            {activeAudit.requirements.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
                {activeAudit.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}
            <p className="text-2xs font-mono text-mark">
              字数要求：{activeAudit.wordLimit?.label ?? "见题干"}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-bold text-ink">
                1. 秒判母题类型：
              </p>
              <div className="flex flex-wrap gap-1.5">
                {["归纳概括", "综合分析", "提出对策", "公文写作", "浙江短评"].map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setGuessType(t)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        guessType === t
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {t}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-ink">
                2. 按 25 字/行预判句数粒度：
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "≤3句（150字铁律）",
                  "常规 3–6 句",
                  "分大层/自然段（≥6句）",
                ].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setGuessSentenceBand(b)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium",
                      guessSentenceBand === b
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setAuditRevealed(true);
                markDone(`audit-${activeAudit.questionKey}`);
              }}
              className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              核对审题标准
            </button>
          </div>

          {auditRevealed ? (
            <div className="space-y-2.5 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                    guessType === expectedAuditType
                      ? "bg-positive/15 text-positive"
                      : "bg-negative/15 text-negative",
                  )}
                >
                  题型：{expectedAuditType}
                  {guessType === expectedAuditType ? "（答对 ✓）" : "（再校准）"}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                    guessSentenceBand === expectedSentenceBand
                      ? "bg-positive/15 text-positive"
                      : "bg-warning/15 text-warning",
                  )}
                >
                  句数预判：{auditPrediction.estimatedSentences}
                </span>
              </div>
              <p className="text-ink">
                <strong className="text-mark">本题型口诀：</strong>
                {auditPrediction.mantra}
              </p>
              {auditPrediction.anomalyNote ? (
                <p className="text-warning">{auditPrediction.anomalyNote}</p>
              ) : null}
              {auditPrediction.requirementHints.length > 0 ? (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {auditPrediction.requirementHints.map((h) => (
                    <div
                      key={h.keyword}
                      className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                    >
                      <strong className="text-ink">{h.keyword}：</strong>
                      <span className="text-muted">{h.action}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="pt-1">
                <Link
                  href={`/shenlun/q/${activeAudit.questionKey}?returnTo=/shenlun/drills`}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  趁热进入本题双栏工作台实练 →
                </Link>
              </div>
            </div>
          ) : null}
        </article>
      ) : null}

      {/* 模式 3：大白话 → 规范词极限压字训 */}
      {tab === "compress" ? (
        <article className="riso-sheet space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                {activeCmp.tag}
              </span>
              <span className="text-subtle">{activeCmp.source}</span>
              <span className="num font-mono text-mark font-semibold">
                原文 {rawCmpChars} 字 → 目标 ≤ {activeCmp.targetMaxChars} 字
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCmpIdx(
                    (i) =>
                      (i - 1 + SHENLUN_COMPRESSION_DRILLS.length) %
                      SHENLUN_COMPRESSION_DRILLS.length,
                  );
                  setCmpInput("");
                  setCmpRevealed(false);
                }}
                className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
              >
                上一题
              </button>
              <span className="num font-mono text-xs text-subtle">
                {(cmpIdx % SHENLUN_COMPRESSION_DRILLS.length) + 1} /{" "}
                {SHENLUN_COMPRESSION_DRILLS.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCmpIdx((i) => (i + 1) % SHENLUN_COMPRESSION_DRILLS.length);
                  setCmpInput("");
                  setCmpRevealed(false);
                }}
                className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
              >
                下一题
              </button>
            </div>
          </div>

          <div className="rounded-control border border-line bg-surface-2/60 p-4 text-sm leading-7 text-ink">
            {activeCmp.rawMaterial}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ink">
                请用「前置提炼词 + 规范动宾短句」极限压缩：
              </span>
              <span
                className={cn(
                  "num font-mono font-bold",
                  cmpChars > activeCmp.targetMaxChars
                    ? "text-negative"
                    : cmpChars > 0
                      ? "text-positive"
                      : "text-subtle",
                )}
              >
                {cmpChars} / {activeCmp.targetMaxChars} 字
                {cmpChars > 0
                  ? `（压缩率 ${Math.max(0, Math.round((1 - cmpChars / rawCmpChars) * 100))}%）`
                  : ""}
              </span>
            </div>
            <textarea
              value={cmpInput}
              onChange={(e) => setCmpInput(e.target.value)}
              rows={3}
              placeholder="动手删掉故事细节与数字罗列，保留核心动宾原词并加前置词……"
              className="w-full rounded-control border border-line bg-surface p-3 text-sm leading-6 text-ink placeholder:text-subtle"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCmpRevealed(true);
                  markDone(activeCmp.id);
                }}
                className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                揭晓高密示范稿与压缩拆解
              </button>
            </div>
          </div>

          {cmpRevealed ? (
            <div className="space-y-2.5 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
              <p className="font-bold text-mark">
                高分示范（{activeCmp.modelCompressed.replace(/\s+/gu, "").length} 字）：
              </p>
              <p className="rounded-control border border-line bg-surface p-3 text-sm font-medium text-ink">
                {activeCmp.modelCompressed}
              </p>
              <ul className="list-disc space-y-1 pl-4 text-muted">
                {activeCmp.keyTransformations.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </article>
      ) : null}

      {/* 模式 4：白鹭 DAY 51 病文找茬实训 */}
      {tab === "bad-essay" ? (
        <article className="riso-sheet space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <div className="flex items-center gap-2 text-2xs">
                <span className="rounded-full bg-riso-coral/35 px-2.5 py-0.5 font-bold text-riso-ink">
                  {activeBad.sourceRef}
                </span>
                <span className="text-subtle">{activeBad.essayTopic}</span>
              </div>
              <h2 className="mt-1 font-display text-base font-bold text-ink">
                {activeBad.title}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              {BAILU_DIAGNOSTIC_BAD_ESSAYS.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBadIdx(i);
                    setPickedFlaws([]);
                    setBadRevealed(false);
                  }}
                  className={cn(
                    "num rounded-full border px-2.5 py-1 text-2xs font-semibold",
                    badIdx === i
                      ? "border-line-strong bg-riso-butter text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  病文 0{i + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-control border border-negative/30 bg-negative/5 p-4 text-sm leading-7 text-ink">
            <p className="mb-1.5 text-2xs font-bold text-negative">
              考生习作原文（请找出真正会导致掉档的硬伤）：
            </p>
            {activeBad.flawedExcerpt}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-ink">
              勾选你诊断出的真实病根（可多选）：
            </p>
            <div className="space-y-1.5">
              {activeBad.flawOptions.map((opt) => {
                const checked = pickedFlaws.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 rounded-control border p-3 text-xs transition-colors",
                      badRevealed
                        ? opt.isTrueFlaw
                          ? "border-positive/50 bg-positive/10"
                          : checked
                            ? "border-negative/50 bg-negative/10"
                            : "border-line bg-surface"
                        : checked
                          ? "border-line-strong bg-riso-butter/35"
                          : "border-line bg-surface hover:bg-surface-2/60",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickedFlaws((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((x) => x !== opt.id)
                            : [...prev, opt.id],
                        )
                      }
                      className="mt-0.5 shrink-0"
                    />
                    <div className="space-y-1">
                      <span className="font-semibold text-ink">{opt.label}</span>
                      {badRevealed ? (
                        <p className="text-2xs leading-5 text-muted">
                          {opt.isTrueFlaw ? "✅ 真实病根：" : "ℹ️ 干扰项："}
                          {opt.explanation}
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setBadRevealed(true);
                markDone(activeBad.id);
              }}
              className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              <Sparkles className="mr-1 inline size-3.5" aria-hidden />
              揭晓名师批注与一类文升格改写
            </button>
          </div>

          {badRevealed ? (
            <div className="space-y-2.5 rounded-control border border-positive/40 bg-positive/8 p-4 text-xs">
              <p className="font-bold text-positive">一类文升格示范：</p>
              <p className="leading-7 text-ink">{activeBad.upgradedRewrite}</p>
              <p className="flex items-start gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-2xs font-medium text-mark">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{activeBad.takeaway}</span>
              </p>
            </div>
          ) : null}
        </article>
      ) : null}
    </ShenlunPage>
  );
}

export { isShenlunShortReviewTitle };
