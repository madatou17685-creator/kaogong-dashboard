"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Layers,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ShenlunAnnotationRecord } from "@kg/db";
import type { ShenlunWordLimit } from "@kg/tutorial";
import type {
  ShenlunScaffoldData,
  ShenlunSmallGroupDraft,
} from "@/lib/shenlun2-types";
import {
  getBailuAnnotationTags,
  predictBailuAudit,
} from "@/lib/shenlun-bailu-engine";
import {
  assembleSmallQuestionDraft,
  resolveShenlunWordLimit,
  type SmallAssembleFormat,
} from "@/lib/shenlun-small-checks";
import { cn } from "@/lib/cn";

export function BailuSmallBar({
  questionType,
  isShortReview,
  prompt,
  requirements,
  wordLimit,
  annotations,
  scaffold,
  onChangeScaffold,
  onInsertText,
  onOpenArsenal,
}: {
  questionType: string;
  isShortReview: boolean;
  prompt: string;
  requirements: readonly string[];
  wordLimit: ShenlunWordLimit | null;
  annotations: readonly ShenlunAnnotationRecord[];
  scaffold: ShenlunScaffoldData;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string, mode?: "cursor" | "append" | "replace") => void;
  onOpenArsenal: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [frontLabel, setFrontLabel] = useState("");
  const matchedProblemIds = useMemo(
    () => scaffold.matchedProblemIds ?? [],
    [scaffold.matchedProblemIds],
  );
  const toggleMatchedProblem = (id: string) => {
    const next = matchedProblemIds.includes(id)
      ? matchedProblemIds.filter((x) => x !== id)
      : [...matchedProblemIds, id];
    onChangeScaffold({
      ...scaffold,
      matchedProblemIds: next,
    });
  };

  const auditDraft = useMemo(
    () => ({
      questionType: scaffold.audit?.questionType ?? "",
      object: scaffold.audit?.object ?? "",
      scope: scaffold.audit?.scope ?? "",
      form: scaffold.audit?.form ?? "",
    }),
    [scaffold.audit],
  );
  const auditFilledCount = [
    auditDraft.questionType,
    auditDraft.object,
    auditDraft.scope,
    auditDraft.form,
  ].filter((v) => v.trim().length > 0).length;

  const updateAuditField = (
    field: "questionType" | "object" | "scope" | "form",
    value: string,
  ) => {
    onChangeScaffold({
      ...scaffold,
      audit: {
        ...auditDraft,
        [field]: value,
      },
    });
  };

  const prediction = useMemo(
    () =>
      predictBailuAudit({
        questionType,
        isShortReview,
        prompt,
        requirements,
        wordLimit,
      }),
    [isShortReview, prompt, questionType, requirements, wordLimit],
  );

  const tagMetaList = useMemo(
    () => getBailuAnnotationTags(questionType),
    [questionType],
  );

  const tagOrderMap = useMemo(
    () => new Map(tagMetaList.map((t) => [t.tag, t])),
    [tagMetaList],
  );

  const sortedAnnotations = useMemo(() => {
    if (!prediction.isComprehensive3W) return annotations;
    return [...annotations].sort(
      (a, b) =>
        (tagOrderMap.get(a.tag)?.order ?? 9) -
        (tagOrderMap.get(b.tag)?.order ?? 9),
    );
  }, [annotations, prediction.isComprehensive3W, tagOrderMap]);

  const groups: readonly ShenlunSmallGroupDraft[] = useMemo(
    () => scaffold.smallGroups ?? [],
    [scaffold.smallGroups],
  );

  const setGroups = (nextGroups: ShenlunSmallGroupDraft[]) => {
    onChangeScaffold({
      ...scaffold,
      smallGroups: nextGroups,
    });
  };

  const problemAnnotations = useMemo(
    () => annotations.filter((a) => a.tag === "problem"),
    [annotations],
  );
  const measureAnnotations = useMemo(
    () => annotations.filter((a) => a.tag === "measure"),
    [annotations],
  );

  const showMatchBoard =
    questionType === "提出对策" || prediction.needsProblemSection;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleAddGroupFromSelected = () => {
    const picked = sortedAnnotations.filter((a) => selectedIds.includes(a.id));
    if (picked.length === 0) return;
    const body = picked
      .map((a) => (a.refinedPhrase?.trim() || a.quote).trim())
      .join("；");
    const newGroup: ShenlunSmallGroupDraft = {
      id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: frontLabel.trim(),
      noteIds: picked.map((p) => p.id),
      draft: body,
    };
    setGroups([...groups, newGroup]);
    setSelectedIds([]);
    setFrontLabel("");
  };

  const handleMergeSelectedDirect = () => {
    const picked = sortedAnnotations.filter((a) => selectedIds.includes(a.id));
    if (picked.length === 0) return;
    const body = picked
      .map((a) => (a.refinedPhrase?.trim() || a.quote).trim())
      .join("；");
    const prefix = frontLabel.trim() ? `${frontLabel.trim()}：` : "";
    onInsertText(`${prefix}${body}。`, "cursor");
    setSelectedIds([]);
    setFrontLabel("");
  };

  const handleMoveGroup = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    const tmp = next[idx]!;
    next[idx] = next[target]!;
    next[target] = tmp;
    setGroups(next);
  };

  const handleUpdateGroup = (
    id: string,
    patch: Partial<Pick<ShenlunSmallGroupDraft, "label" | "draft">>,
  ) => {
    setGroups(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const handleRemoveGroup = (id: string) => {
    setGroups(groups.filter((g) => g.id !== id));
  };

  const assembledPreview = useMemo(() => {
    if (groups.length === 0) return "";
    const isOnePara = /一段话/u.test(`${prompt} ${requirements.join(" ")}`);
    const format: SmallAssembleFormat = isShortReview
      ? "short-review"
      : isOnePara
        ? "one-paragraph"
        : prediction.isOfficialDoc
          ? "official-doc"
          : "bullets";
    return assembleSmallQuestionDraft({
      groups: groups.map((g) => ({ label: g.label, content: g.draft })),
      format,
    });
  }, [groups, isShortReview, prediction.isOfficialDoc, prompt, requirements]);

  const assembledChars = assembledPreview.replace(/\s+/gu, "").length;
  const maxLimit = resolveShenlunWordLimit(wordLimit).max;

  const handleInsertAllOrdered = () => {
    if (sortedAnnotations.length === 0) return;
    if (prediction.isComprehensive3W) {
      const grouped = tagMetaList
        .map((meta) => {
          const items = sortedAnnotations.filter((a) => a.tag === meta.tag);
          if (items.length === 0) return null;
          const text = items
            .map((a) => (a.refinedPhrase?.trim() || a.quote).trim())
            .join("；");
          return `【${meta.shortLabel}】${text}。`;
        })
        .filter(Boolean)
        .join("\n");
      onInsertText(grouped, "append");
      return;
    }
    const text = sortedAnnotations
      .map(
        (a, idx) =>
          `${idx + 1}. ${(a.refinedPhrase?.trim() || a.quote).trim()}。`,
      )
      .join("\n");
    onInsertText(text, "append");
  };

  return (
    <section className="riso-sheet space-y-2.5 p-3 text-xs">
      {/* 顶部紧凑一行：白鹭句数预判 + 展开开关 + 要点篮 + 对策连连看 + 武器库 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-mark/30 bg-mark/10 px-2 py-0.5 text-2xs font-bold text-mark">
            白鹭审题
          </span>
          <span className="num font-mono text-2xs font-semibold text-ink">
            {prediction.estimatedLines
              ? `约 ${prediction.estimatedLines} 行 · 预判 ${prediction.estimatedSentences}`
              : `预判 ${prediction.estimatedSentences}`}
          </span>
          {prediction.requirementHints.slice(0, 2).map((h) => (
            <span
              key={h.keyword}
              title={h.action}
              className="hidden rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-muted sm:inline"
            >
              {h.keyword}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-shenlun-audit-toggle
            onClick={() => setAuditOpen((v) => !v)}
            className={cn(
              "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
              auditOpen
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : auditFilledCount > 0
                  ? "border-mark/40 bg-mark/10 text-mark"
                  : "text-muted hover:text-ink",
            )}
          >
            <ClipboardList className="size-3" aria-hidden />
            审题四要素{auditFilledCount > 0 ? ` (${auditFilledCount}/4)` : ""}
          </button>
          <button
            type="button"
            onClick={() => setBasketOpen((v) => !v)}
            className={cn(
              "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
              basketOpen
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <Layers className="size-3" aria-hidden />
            要点篮 ({annotations.length}
            {groups.length > 0 ? ` · ${groups.length}条` : ""})
          </button>
          {showMatchBoard ? (
            <button
              type="button"
              onClick={() => setMatchOpen((v) => !v)}
              className={cn(
                "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
                matchOpen
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Link2 className="size-3" aria-hidden />
              连连看 ({matchedProblemIds.length}/{problemAnnotations.length})
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenArsenal}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-muted hover:text-ink"
          >
            <Sparkles className="size-3 text-mark" aria-hidden />
            口诀/规范词
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="riso-tool tap-compact inline-flex items-center gap-0.5 px-2 py-1 text-2xs text-muted hover:text-ink"
          >
            {expanded ? (
              <ChevronDown className="size-3" aria-hidden />
            ) : (
              <ChevronRight className="size-3" aria-hidden />
            )}
            {expanded ? "收起口诀" : "展开口诀"}
          </button>
        </div>
      </div>

      {/* 折叠面板：15 秒白鹭审题四要素便签（自动同步草稿与 AI 批改上下文） */}
      {auditOpen ? (
        <div className="space-y-2 border-t border-line pt-2.5 text-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              15 秒审题四要素自判（先自己抓题干，再动笔找点）
            </span>
            <span className="text-subtle">自动存入草稿并随 AI 精批同步</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-muted">① 作答任务 / 动词（概括/分析/对策/公文）</span>
              <input
                type="text"
                value={auditDraft.questionType}
                onChange={(e) => updateAuditField("questionType", e.target.value)}
                placeholder={`例：${questionType}`}
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">② 核心作答对象（问什么答什么）</span>
              <input
                type="text"
                value={auditDraft.object}
                onChange={(e) => updateAuditField("object", e.target.value)}
                placeholder="例：主要做法、成效或存在问题"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">③ 限定材料范围（只读哪几则资料）</span>
              <input
                type="text"
                value={auditDraft.scope}
                onChange={(e) => updateAuditField("scope", e.target.value)}
                placeholder="例：给定资料 1–2"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">④ 形式与字数红线（是否分段/格式/字数）</span>
              <input
                type="text"
                value={auditDraft.form}
                onChange={(e) => updateAuditField("form", e.target.value)}
                placeholder={wordLimit?.label ?? "例：分条作答，不超过 250 字"}
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-subtle focus:border-accent"
              />
            </label>
          </div>
        </div>
      ) : null}

      {/* 展开：本型白鹭口诀 + 具体要求翻译 */}
      {expanded ? (
        <div className="space-y-2 border-t border-line pt-2.5 text-2xs leading-5">
          <p className="rounded-control bg-surface-2/80 px-2.5 py-1.5 font-medium text-ink">
            <strong className="text-mark">本型口诀：</strong>
            {prediction.mantra}
          </p>
          {prediction.anomalyNote ? (
            <p className="flex items-start gap-1.5 rounded-control border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{prediction.anomalyNote}</span>
            </p>
          ) : null}
          {prediction.requirementHints.length > 0 ? (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {prediction.requirementHints.map((h) => (
                <div
                  key={h.keyword}
                  className="rounded-control border border-line bg-surface px-2.5 py-1.5"
                >
                  <span className="font-bold text-ink">{h.keyword}：</span>
                  <span className="text-muted">{h.action}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 白鹭对策题「问题 ↔ 对策连连看」核销面板 */}
      {matchOpen && showMatchBoard ? (
        <div className="space-y-2 border-t border-line pt-2.5 text-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink">
              白鹭「围点打援」连连看核销（确保每个问题都有对策兜底）
            </span>
            <span className="num font-mono text-subtle">
              已标问题 {problemAnnotations.length} · 已标对策{" "}
              {measureAnnotations.length} · 建议篇幅比 问题:对策 ≈ 1:2~1:3
            </span>
          </div>
          {problemAnnotations.length === 0 ? (
            <p className="rounded-control bg-surface-2/60 p-2.5 text-subtle">
              先在左侧材料中用「问题/短板」标签划出题干涉及的问题，再用「做法/对策」划出材料已有对策，逐条点选核销即可防止遗漏或两张皮。
            </p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              <div className="space-y-1">
                <p className="font-semibold text-negative">
                  材料问题清单（点击标「已兜底」）
                </p>
                {problemAnnotations.map((p) => {
                  const done = matchedProblemIds.includes(p.id);
                  const txt = (p.refinedPhrase?.trim() || p.quote).trim();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleMatchedProblem(p.id)}
                      className={cn(
                        "flex w-full items-start gap-1.5 rounded-control border px-2 py-1.5 text-left transition-colors",
                        done
                          ? "border-positive/40 bg-positive/10 text-positive line-through"
                          : "border-negative/30 bg-surface text-ink hover:bg-surface-2",
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "mt-0.5 size-3.5 shrink-0",
                          done ? "text-positive" : "text-line-strong/40",
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">{txt}</span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-accent">
                  材料现成对策参考（点击插入稿纸）
                </p>
                {measureAnnotations.length === 0 ? (
                  <p className="rounded-control border border-dashed border-line p-2 text-subtle">
                    材料若无直接对策，请对左侧每条问题用周边细节做针对性反推。
                  </p>
                ) : (
                  measureAnnotations.map((m) => {
                    const txt = (m.refinedPhrase?.trim() || m.quote).trim();
                    return (
                      <div
                        key={m.id}
                        className="flex items-start justify-between gap-2 rounded-control border border-accent/30 bg-surface px-2 py-1.5"
                      >
                        <span className="min-w-0 flex-1 text-ink">{txt}</span>
                        <button
                          type="button"
                          onClick={() => onInsertText(txt, "cursor")}
                          className="shrink-0 font-semibold text-accent hover:underline"
                        >
                          插入
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* 可折叠持久化白鹭要点篮（就近合并 → 持久分组排序 → 预估总字数 → 一键成稿） */}
      {basketOpen ? (
        <div className="space-y-2.5 border-t border-line pt-2.5">
          {sortedAnnotations.length === 0 && groups.length === 0 ? (
            <p className="py-2 text-2xs text-subtle">
              在左侧给定资料中划词标出要点后，会自动汇聚到这里；支持勾选「就近合并」并加「前置提炼词」，持久保存分组并预估总字数后一键成稿。
            </p>
          ) : (
            <>
              {sortedAnnotations.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                    <span>
                      {prediction.isComprehensive3W
                        ? "综合分析模式：已按「中 → 好 → 坏 → 因 → 策」自动排序"
                        : "勾选相邻要点 + 填前置提炼词 → 存入下方成稿组（随草稿自动保存）"}
                    </span>
                    <button
                      type="button"
                      onClick={handleInsertAllOrdered}
                      className="font-semibold text-mark hover:underline"
                    >
                      全部按序带入稿纸
                    </button>
                  </div>

                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {sortedAnnotations.map((ann) => {
                      const meta = tagOrderMap.get(ann.tag);
                      const checked = selectedIds.includes(ann.id);
                      const snippet = (
                        ann.refinedPhrase?.trim() || ann.quote
                      ).trim();
                      return (
                        <label
                          key={ann.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-2 rounded-control border px-2.5 py-1.5 text-2xs transition-colors",
                            checked
                              ? "border-line-strong bg-riso-butter/35"
                              : "border-line bg-surface hover:bg-surface-2/60",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(ann.id)}
                            className="mt-0.5 shrink-0"
                          />
                          <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono font-semibold text-mark">
                            {meta?.shortLabel ?? ann.tag}
                          </span>
                          <span className="min-w-0 flex-1 text-ink">
                            {snippet}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              onInsertText(snippet, "cursor");
                            }}
                            className="shrink-0 text-accent hover:underline"
                          >
                            单插
                          </button>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={frontLabel}
                      onChange={(e) => setFrontLabel(e.target.value)}
                      placeholder="前置提炼词（优先首尾原词，如：科技赋能）"
                      className="min-w-[160px] flex-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs text-ink placeholder:text-subtle"
                    />
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={handleAddGroupFromSelected}
                      className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
                    >
                      <Plus className="size-3" aria-hidden />
                      归并为一条 ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={handleMergeSelectedDirect}
                      className="riso-tool tap-compact px-2.5 py-1.5 text-2xs font-medium text-ink hover:bg-surface-2 disabled:opacity-40"
                    >
                      直接入稿
                    </button>
                  </div>
                </>
              ) : null}

              {/* 持久化分组队列 + 总字数预估 + 一键成稿 */}
              {groups.length > 0 ? (
                <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-2.5 text-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      已归并成稿组（{groups.length} 条 · 预估{" "}
                      <span
                        className={cn(
                          "num font-mono",
                          maxLimit && assembledChars > maxLimit
                            ? "text-negative"
                            : "text-mark",
                        )}
                      >
                        {assembledChars}
                        {maxLimit ? ` / ${maxLimit}` : ""} 字
                      </span>
                      ）
                    </span>
                    <button
                      type="button"
                      onClick={() => onInsertText(assembledPreview, "append")}
                      className="riso-pill tap-compact bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink"
                    >
                      按题型格式一键拼入稿纸
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {groups.map((grp, idx) => (
                      <div
                        key={grp.id}
                        className="flex flex-wrap items-center gap-1.5 rounded-control border border-line bg-surface p-1.5"
                      >
                        <span className="num w-4 text-center font-mono text-subtle">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={grp.label}
                          onChange={(e) =>
                            handleUpdateGroup(grp.id, { label: e.target.value })
                          }
                          placeholder="前置词"
                          className="w-24 rounded border border-line bg-surface-2/60 px-1.5 py-0.5 text-2xs font-semibold text-ink"
                        />
                        <input
                          type="text"
                          value={grp.draft}
                          onChange={(e) =>
                            handleUpdateGroup(grp.id, { draft: e.target.value })
                          }
                          className="min-w-[140px] flex-1 rounded border border-line bg-surface px-1.5 py-0.5 text-2xs text-ink"
                        />
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveGroup(idx, -1)}
                            aria-label="上移"
                            className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowUp className="size-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === groups.length - 1}
                            onClick={() => handleMoveGroup(idx, 1)}
                            aria-label="下移"
                            className="p-0.5 text-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowDown className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(grp.id)}
                            aria-label="删除分组"
                            className="p-0.5 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
