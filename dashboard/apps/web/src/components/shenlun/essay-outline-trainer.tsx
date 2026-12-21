"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Save,
} from "lucide-react";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import {
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface SavedEssayOutlineDraft {
  pickedTheme: string;
  title: string;
  thesis: string;
  pts: [string, string, string];
  updatedAt: number;
}

const CLICHE_PATTERN =
  /以[^，。！？；\s]{1,8}为笔|绘就[^，。！？；\s]{0,8}画卷|谱写[^，。！？；\s]{0,8}新篇|雄关漫道真如铁|追风赶月莫停留/u;

async function persistOutlines(
  outlines: Record<string, SavedEssayOutlineDraft>,
): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "setPref",
      key: "drills_essay_outlines",
      value: outlines,
    }),
  });
}

/**
 * 10 分钟大作文真题手写提纲训（纯输出型，零选择题）
 * 支持在第 12 讲「大作文审题定立意与搭 3 条分论点」内嵌，以及在「真题考场 · 立意提纲」独立快练。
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
  const [title, setTitle] = useState(initialActive?.title ?? "");
  const [thesis, setThesis] = useState(initialActive?.thesis ?? "");
  const [pts, setPts] = useState<[string, string, string]>(
    initialActive?.pts ?? ["", "", ""],
  );
  const [revealed, setRevealed] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (activeDrillId !== activeEssay.drillId) {
    setActiveDrillId(activeEssay.drillId);
    const saved = outlineDrafts[activeEssay.drillId];
    setTitle(saved?.title ?? "");
    setThesis(saved?.thesis ?? "");
    setPts(saved?.pts ?? ["", "", ""]);
    setRevealed(false);
    setSavedNotice(false);
  }

  const liveCheck = useMemo(() => {
    const reqKeywords = [
      activeEssay.keywords.a,
      activeEssay.keywords.b,
      activeEssay.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const headText = `${title} ${thesis}`;
    const coveredKeywords = reqKeywords.filter((kw) => {
      if (headText.includes(kw)) return true;
      return kw.length >= 4 && headText.includes(kw.slice(0, 2));
    });
    const missingKeywords = reqKeywords.filter(
      (kw) => !coveredKeywords.includes(kw),
    );
    const fullText = `${title} ${thesis} ${pts.join(" ")}`;
    const hasCliche = CLICHE_PATTERN.test(fullText);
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

  const handleSave = useCallback(() => {
    const draft: SavedEssayOutlineDraft = {
      pickedTheme: activeEssay.themeType,
      title: title.trim(),
      thesis: thesis.trim(),
      pts: [pts[0].trim(), pts[1].trim(), pts[2].trim()],
      updatedAt: Date.now(),
    };
    setOutlineDrafts((prev) => {
      const next = { ...prev, [activeEssay.drillId]: draft };
      void persistOutlines(next).catch(() => {});
      return next;
    });
    setSavedNotice(true);
  }, [activeEssay.drillId, activeEssay.themeType, pts, thesis, title]);

  const handleReset = () => {
    setTitle("");
    setThesis("");
    setPts(["", "", ""]);
    setRevealed(false);
    setSavedNotice(false);
  };

  const savedCount = Object.values(outlineDrafts).filter(
    (d) =>
      d.title.trim().length > 0 ||
      d.thesis.trim().length > 0 ||
      d.pts.some((p) => p.trim().length > 0),
  ).length;

  const [paperId, questionId] = activeEssay.questionKey.split("/");

  return (
    <section
      data-essay-outline-trainer
      className={cn("riso-sheet space-y-4", compact ? "p-4" : "p-5")}
    >
      {/* 头部与切题栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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

        <div className="flex items-center gap-1.5">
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

      {/* 真题题干 */}
      <div className="rounded-control border border-line bg-surface-2/65 p-3.5 text-xs leading-6 text-ink">
        <p className="font-medium">
          {activeEssay.chunks.map((ch) => ch.text).join("")}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-2xs text-subtle">
          <span>参考主题型：{activeEssay.themeType}</span>
          <span>·</span>
          <span>推荐文体：{activeEssay.genre}</span>
          {paperId && questionId ? (
            <Link
              href={`/shenlun/q/${paperId}/${questionId}?returnTo=${encodeURIComponent("/shenlun/practice?view=outline")}`}
              className="ml-auto inline-flex items-center gap-1 font-semibold text-mark hover:underline"
            >
              去考场读全文材料写 1000 字
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>

      {/* 纯输出区：标题 + 总论点 + 3 条分论点 */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-ink">1. 拟定克制政论标题</span>
            <input
              type="text"
              value={title}
              onChange={(e) => {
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
            3. 3 条不交叉的分论点句（放回主体段首句即成骨架）
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <textarea
                key={idx}
                rows={2}
                value={pts[idx]}
                onChange={(e) => {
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
              · 检出「以…为笔 / 绘就画卷」套话，建议换材料实词
            </span>
          ) : null}
        </div>
      ) : null}

      {/* 底部动作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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

        <button
          type="button"
          onClick={() => {
            if (liveCheck.hasInput) handleSave();
            setRevealed((v) => !v);
          }}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <Eye className="size-3.5" aria-hidden />
          {revealed ? "收起参考立意与多角度对照" : "核对参考立意与多角度方案"}
        </button>
      </div>

      {/* 参考立意 + 多角度替代方案 */}
      {revealed ? (
        <div className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/65 p-4 text-xs">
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
