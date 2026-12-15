"use client";

import { useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Languages,
  Plus,
  Trash2,
} from "lucide-react";
import type { ShenlunAnnotationRecord } from "@kg/db";
import { getCheatsheetTabForQuestionType } from "@kg/tutorial/shenlun-method";
import { SHENLUN_PHRASE_CONVERSIONS } from "@kg/tutorial/shenlun-expressions";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";
import {
  SHENLUN_ANNOTATION_TAG_META,
  type ShenlunAuditScaffold,
  type ShenlunEssayOutlineScaffold,
  type ShenlunScaffoldData,
  type ShenlunSmallGroupDraft,
} from "@/lib/shenlun2-types";
import {
  assembleSmallQuestionDraft,
  type SmallAssembleFormat,
} from "@/lib/shenlun-small-checks";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import { PhraseConversionDrawer } from "@/components/shenlun/shared/phrase-conversion-drawer";
import { cn } from "@/lib/cn";

const EMPTY_AUDIT: ShenlunAuditScaffold = {
  scope: "",
  object: "",
  questionType: "",
  form: "",
};

const EMPTY_OUTLINE: ShenlunEssayOutlineScaffold = {
  themeType: "",
  title: "",
  thesis: "",
  points: ["", "", ""],
  materialBasis: "",
};

function removeSnippetFromDraft(draft: string, snippet: string): string {
  const cleanSnippet = snippet.trim();
  if (!cleanSnippet) return draft;
  const parts = draft
    .split(/[；;]+/u)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== cleanSnippet);
  if (parts.length > 0 && parts.join("；") !== draft.trim()) {
    return parts.join("；");
  }
  return draft.replace(cleanSnippet, "").replace(/^[；;\s]+|[；;\s]+$/gu, "").trim();
}

export function ScaffoldDrawer({
  isEssay,
  questionType = "",
  isShortReview = false,
  promptText = "",
  hasExistingAnswerText = false,
  annotations,
  scaffold,
  methodModel,
  onChangeScaffold,
  onInsertText,
}: {
  isEssay: boolean;
  questionType?: string;
  isShortReview?: boolean;
  promptText?: string;
  hasExistingAnswerText?: boolean;
  scaffold: ShenlunScaffoldData;
  annotations: readonly ShenlunAnnotationRecord[];
  methodModel: ShenlunMethodModelArtifact | null;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string, mode?: "cursor" | "append" | "replace") => void;
}) {
  const [open, setOpen] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const [tab, setTab] = useState<"primary" | "secondary">("primary");
  const [showAuditRef, setShowAuditRef] = useState(false);
  const [pendingReplaceText, setPendingReplaceText] = useState<string | null>(
    null,
  );
  const [smallDocTitle, setSmallDocTitle] = useState("");
  const [smallDocSalutation, setSmallDocSalutation] = useState("");
  const [smallDocEnding, setSmallDocEnding] = useState("");
  const [smallSummary, setSmallSummary] = useState("");

  const isOnePara = /一段话/u.test(promptText);
  const defaultSmallFormat: SmallAssembleFormat = isShortReview
    ? "short-review"
    : questionType === "公文写作"
      ? "official-doc"
      : isOnePara
        ? "one-paragraph"
        : "bullets";
  const [smallFormat, setSmallFormat] =
    useState<SmallAssembleFormat>(defaultSmallFormat);

  const audit = scaffold.audit ?? EMPTY_AUDIT;
  const outline = scaffold.essayOutline ?? EMPTY_OUTLINE;
  const smallGroups: ShenlunSmallGroupDraft[] = scaffold.smallGroups ?? [];

  const handleInsertAllAnnotations = () => {
    if (annotations.length === 0) return;
    const text = annotations
      .map((a) => (a.refinedPhrase?.trim() || a.quote).trim())
      .join("；");
    onInsertText(text, "cursor");
  };

  const updateGroups = (nextGroups: ShenlunSmallGroupDraft[]) => {
    onChangeScaffold({
      ...scaffold,
      smallGroups: nextGroups,
    });
  };

  const addGroup = () => {
    const id = `g_${Date.now().toString(36)}_${smallGroups.length + 1}`;
    updateGroups([
      ...smallGroups,
      { id, label: "", noteIds: [], draft: "" },
    ]);
  };

  const assignAnnotationToGroup = (
    ann: ShenlunAnnotationRecord,
    groupId: string,
  ) => {
    const snippet = (ann.refinedPhrase?.trim() || ann.quote).trim();
    const cleaned = smallGroups.map((g) => {
      const hadAnn = g.noteIds.includes(ann.id);
      if (!hadAnn) return g;
      return {
        ...g,
        noteIds: g.noteIds.filter((id) => id !== ann.id),
        draft: removeSnippetFromDraft(g.draft, snippet),
      };
    });
    if (!groupId) {
      updateGroups(cleaned);
      return;
    }
    updateGroups(
      cleaned.map((g) => {
        if (g.id !== groupId) return g;
        const nextDraft = g.draft.trim()
          ? `${g.draft.trim()}；${snippet}`
          : snippet;
        return {
          ...g,
          noteIds: [...g.noteIds, ann.id],
          draft: nextDraft,
        };
      }),
    );
  };

  const buildSmallAssembledText = (format: SmallAssembleFormat): string =>
    assembleSmallQuestionDraft({
      groups: smallGroups.map((g) => ({
        label: g.label,
        content: g.draft,
      })),
      format,
      docTitle: smallDocTitle,
      docSalutation: smallDocSalutation,
      docEnding: smallDocEnding,
      analysisSummary: smallSummary,
    });

  const buildEssayAssembledOutline = (): string => {
    const lines: string[] = [];
    if (outline.title.trim()) lines.push(outline.title.trim());
    if (outline.thesis.trim()) lines.push(outline.thesis.trim());
    outline.points.forEach((p, idx) => {
      if (p.trim()) {
        lines.push(`分论点${idx + 1}：${p.trim()}`);
      }
    });
    return lines.join("\n\n");
  };

  const requestInsert = (text: string, mode: "append" | "replace") => {
    if (!text.trim()) return;
    if (mode === "replace" && hasExistingAnswerText) {
      setPendingReplaceText(text);
      return;
    }
    onInsertText(text, mode === "replace" ? "replace" : "append");
  };

  const essayPointsCount = outline.points.length >= 4 ? 4 : 3;

  return (
    <div
      data-shenlun-scaffold
      className="rounded-card border border-line bg-surface-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-medium text-muted hover:text-ink"
        >
          {open ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
          <span className="truncate">
            {isEssay
              ? "立意提纲与规范表达抽屉（与大作文专项双向同步）"
              : `要点归并箱 (${annotations.length}) · 审题便签（与小题专项同步）`}
          </span>
        </button>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-shenlun-small-phrases-tab
            onClick={() => setPhrasesOpen(true)}
            className="tap-compact inline-flex h-7 items-center gap-1 rounded-control border border-line bg-surface px-2 text-2xs font-medium text-ink hover:border-line-strong hover:bg-riso-butter hover:text-riso-ink"
          >
            <Languages className="size-3" />
            规范词库 ({SHENLUN_PHRASE_CONVERSIONS.length})
          </button>
          <button
            type="button"
            onClick={() => setCheatsheetOpen(true)}
            className="tap-compact inline-flex h-7 items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2 text-2xs font-semibold text-riso-ink hover:bg-riso-coral hover:text-riso-ink"
          >
            <BookOpenCheck className="size-3" />
            方法速查
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="px-1 text-2xs text-subtle hover:text-ink"
          >
            {open ? "收起" : "展开"}
          </button>
        </div>
      </div>

      <ShenlunCheatsheetDrawer
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab={getCheatsheetTabForQuestionType(
          isEssay ? "综合写作" : questionType,
          isShortReview,
        )}
      />

      <PhraseConversionDrawer
        open={phrasesOpen}
        onClose={() => setPhrasesOpen(false)}
        initialTheme={
          isEssay ? "全部" : isShortReview ? "公文与短评衔接" : "小题通用概括"
        }
        onInsert={(formal) => {
          onInsertText(formal, "cursor");
          setPhrasesOpen(false);
        }}
      />

      {pendingReplaceText !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-strong bg-riso-coral/20 px-3 py-2 text-2xs text-ink">
          <span className="font-semibold">
            当前编辑框已有作答内容，确认用拼装内容覆盖吗？
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onInsertText(pendingReplaceText, "replace");
                setPendingReplaceText(null);
              }}
              className="rounded-control border border-line-strong bg-riso-coral px-2.5 py-1 font-bold text-riso-ink"
            >
              确认覆盖
            </button>
            <button
              type="button"
              onClick={() => {
                onInsertText(pendingReplaceText, "append");
                setPendingReplaceText(null);
              }}
              className="rounded-control border border-line bg-surface px-2.5 py-1 text-ink"
            >
              改为追加到末尾
            </button>
            <button
              type="button"
              onClick={() => setPendingReplaceText(null)}
              className="px-1.5 text-muted hover:text-ink"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {open && (
        <div className="space-y-3 border-t border-line p-3">
          <div className="flex flex-wrap items-center gap-1 border-b border-line pb-2 text-2xs">
            <button
              type="button"
              onClick={() => setTab("primary")}
              className={cn(
                "rounded-control border px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
                tab === "primary"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent text-muted hover:text-ink",
              )}
            >
              {isEssay
                ? "立意与提纲板"
                : `要点归并箱 (${annotations.length})`}
            </button>
            {!isEssay && (
              <button
                type="button"
                onClick={() => setTab("secondary")}
                className={cn(
                  "rounded-control border px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
                  tab === "secondary"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                审题四要素便签
              </button>
            )}
          </div>

          {!isEssay && tab === "primary" && (
            <div className="space-y-3">
              {annotations.length === 0 ? (
                <p className="text-2xs leading-5 text-subtle">
                  在左侧材料划选关键句并按{" "}
                  <kbd className="rounded border border-line bg-surface px-1">1</kbd>–
                  <kbd className="rounded border border-line bg-surface px-1">5</kbd>{" "}
                  标色，要点会自动汇集于此，可归并成组或光标处插入正文。
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-2xs text-subtle">
                      左侧划词摘录（{annotations.length} 条）
                    </span>
                    <button
                      type="button"
                      onClick={handleInsertAllAnnotations}
                      className="tap-compact inline-flex h-7 items-center gap-1 rounded-control border border-line-strong bg-surface px-2 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
                    >
                      <Plus className="size-3" />
                      在光标处插入全部
                    </button>
                  </div>
                  <ul className="max-h-36 space-y-1.5 overflow-y-auto">
                    {annotations.map((ann) => {
                      const assignedIdx = smallGroups.findIndex((g) =>
                        g.noteIds.includes(ann.id),
                      );
                      return (
                        <li
                          key={ann.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="mr-1.5 text-subtle">
                              [{SHENLUN_ANNOTATION_TAG_META[ann.tag].label}]
                            </span>
                            <span className="text-ink">
                              {ann.refinedPhrase?.trim() || ann.quote}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {smallGroups.length > 0 && (
                              <select
                                aria-label="归入哪一组"
                                value={
                                  assignedIdx >= 0
                                    ? smallGroups[assignedIdx]!.id
                                    : ""
                                }
                                onChange={(e) =>
                                  assignAnnotationToGroup(ann, e.target.value)
                                }
                                className="rounded-control border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink"
                              >
                                <option value="">未分组</option>
                                {smallGroups.map((g, gIdx) => (
                                  <option key={g.id} value={g.id}>
                                    组 {gIdx + 1}
                                    {g.label ? `·${g.label.slice(0, 6)}` : ""}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onInsertText(
                                  ann.refinedPhrase?.trim() || ann.quote,
                                  "cursor",
                                )
                              }
                              className="text-accent hover:underline"
                            >
                              插入
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* 轻量归并成组草稿区 */}
              <div className="space-y-2 border-t border-line pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-2xs font-medium text-ink">
                    归并成组（4–8 字上位词 → 4 种题型格式拼装）
                  </span>
                  <button
                    type="button"
                    onClick={addGroup}
                    className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-ink hover:border-line-strong"
                  >
                    <FolderPlus className="size-3" />
                    新建归并组
                  </button>
                </div>

                {smallGroups.length === 0 ? (
                  <p className="text-[11px] text-subtle">
                    点「新建归并组」可先按主体/维度把要点归类，再按目标格式拼进下方答题框。
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-subtle">输出格式：</span>
                      {(
                        [
                          ["one-paragraph", "一段话总括"],
                          ["bullets", "分条罗列"],
                          ["official-doc", "公文格式"],
                          ["short-review", "短评段落"],
                        ] as const
                      ).map(([fmt, label]) => (
                        <button
                          key={fmt}
                          type="button"
                          aria-pressed={smallFormat === fmt}
                          onClick={() => setSmallFormat(fmt)}
                          className={cn(
                            "rounded-control border px-2 py-0.5 text-[11px] transition-colors motion-reduce:transition-none",
                            smallFormat === fmt
                              ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                              : "border-line bg-surface text-muted hover:text-ink",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {(smallFormat === "official-doc" ||
                      smallFormat === "short-review") && (
                      <div className="grid gap-1.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={smallDocTitle}
                          onChange={(e) => setSmallDocTitle(e.target.value)}
                          placeholder="标题（可选）"
                          className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                        />
                        {smallFormat === "official-doc" ? (
                          <input
                            type="text"
                            value={smallDocSalutation}
                            onChange={(e) =>
                              setSmallDocSalutation(e.target.value)
                            }
                            placeholder="称谓如 各位同志："
                            className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                          />
                        ) : null}
                        <input
                          type="text"
                          value={smallDocEnding}
                          onChange={(e) => setSmallDocEnding(e.target.value)}
                          placeholder="结尾收束/落款"
                          className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                        />
                      </div>
                    )}

                    {(smallFormat === "one-paragraph" ||
                      smallFormat === "bullets") && (
                      <input
                        type="text"
                        value={smallSummary}
                        onChange={(e) => setSmallSummary(e.target.value)}
                        placeholder="总括句 / 导语（可选，如：做法主要体现在以下几方面）"
                        className="w-full rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                      />
                    )}

                    {smallGroups.map((group, idx) => (
                      <div
                        key={group.id}
                        className="space-y-1.5 rounded-control border border-line bg-surface p-2 text-2xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-subtle">
                            0{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={group.label}
                            onChange={(e) =>
                              updateGroups(
                                smallGroups.map((g) =>
                                  g.id === group.id
                                    ? { ...g, label: e.target.value }
                                    : g,
                                ),
                              )
                            }
                            placeholder="4–8 字上位概括词（源自材料）"
                            className="flex-1 rounded-control border border-line bg-surface-2 px-2 py-1 text-xs text-ink focus:border-accent"
                          />
                          <button
                            type="button"
                            aria-label="删除归并组"
                            onClick={() =>
                              updateGroups(
                                smallGroups.filter((g) => g.id !== group.id),
                              )
                            }
                            className="p-1 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={group.draft}
                          onChange={(e) =>
                            updateGroups(
                              smallGroups.map((g) =>
                                g.id === group.id
                                  ? { ...g, draft: e.target.value }
                                  : g,
                              ),
                            )
                          }
                          placeholder="压缩本组要点（砍去流程虚词，只留核心动宾/成效）…"
                          className="w-full rounded-control border border-line bg-surface p-1.5 text-xs leading-5 text-ink focus:border-accent"
                        />
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          requestInsert(
                            buildSmallAssembledText(smallFormat),
                            "append",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-surface px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                      >
                        <Plus className="size-3" />
                        追加到正文末尾
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestInsert(
                            buildSmallAssembledText(smallFormat),
                            "replace",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        覆盖填入编辑框
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {!isEssay && tab === "secondary" && (
            <div className="space-y-2.5 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["scope", "材料范围（如：资料 1-4）"],
                    ["object", "作答对象（问成效/原因/做法？）"],
                    ["questionType", "题型判断"],
                    ["form", "形式要求（一段话/分条/短评）"],
                  ] as const
                ).map(([key, placeholder]) => (
                  <input
                    key={key}
                    type="text"
                    value={audit[key]}
                    onChange={(e) =>
                      onChangeScaffold({
                        ...scaffold,
                        audit: { ...audit, [key]: e.target.value },
                      })
                    }
                    placeholder={placeholder}
                    className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                  />
                ))}
              </div>
              {methodModel && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAuditRef((v) => !v)}
                    className="text-2xs text-accent underline underline-offset-4"
                  >
                    {showAuditRef ? "收起审题参考" : "先写完再点：对照审题要点与陷阱"}
                  </button>
                  {showAuditRef && (
                    <div className="space-y-1 rounded-control border border-line bg-surface p-2.5 text-2xs leading-5 text-muted">
                      <p>
                        <strong className="text-ink">作答对象：</strong>
                        {methodModel.model.audit.expected.object}
                      </p>
                      <p>
                        <strong className="text-ink">建议条数 / 形式：</strong>
                        {methodModel.model.audit.expected.pointCountRange[0]}–
                        {methodModel.model.audit.expected.pointCountRange[1]} 条 ·{" "}
                        {methodModel.model.checks.formRequirement}
                      </p>
                      <p>
                        <strong className="text-ink">常见陷阱：</strong>
                        {methodModel.model.audit.traps.join("；")}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {isEssay && tab === "primary" && (
            <div className="space-y-2 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={outline.title}
                  onChange={(e) =>
                    onChangeScaffold({
                      ...scaffold,
                      essayOutline: { ...outline, title: e.target.value },
                    })
                  }
                  placeholder="拟定标题（紧扣题干关键词）"
                  className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                />
                <input
                  type="text"
                  value={outline.themeType}
                  onChange={(e) =>
                    onChangeScaffold({
                      ...scaffold,
                      essayOutline: { ...outline, themeType: e.target.value },
                    })
                  }
                  placeholder="主题关系（单主题 / AB因果 / 辩证）"
                  className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                />
              </div>
              <input
                type="text"
                value={outline.thesis}
                onChange={(e) =>
                  onChangeScaffold({
                    ...scaffold,
                    essayOutline: { ...outline, thesis: e.target.value },
                  })
                }
                placeholder="总论点（一句回应题干与全卷主旨）"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
              />
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-subtle">
                <span>分论点数量（3 个稳妥 / 4 个详实）</span>
                <div className="flex items-center gap-1">
                  {([3, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      aria-pressed={essayPointsCount === cnt}
                      onClick={() => {
                        const nextPoints:
                          | [string, string, string]
                          | [string, string, string, string] =
                          cnt === 4
                            ? [
                                outline.points[0] ?? "",
                                outline.points[1] ?? "",
                                outline.points[2] ?? "",
                                outline.points[3] ?? "",
                              ]
                            : [
                                outline.points[0] ?? "",
                                outline.points[1] ?? "",
                                outline.points[2] ?? "",
                              ];
                        onChangeScaffold({
                          ...scaffold,
                          essayOutline: { ...outline, points: nextPoints },
                        });
                      }}
                      className={cn(
                        "rounded-control border px-2 py-0.5 font-mono",
                        essayPointsCount === cnt
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted",
                      )}
                    >
                      {cnt} 段
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                {Array.from({ length: essayPointsCount }).map((_, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={outline.points[idx] ?? ""}
                    onChange={(e) => {
                      const arr = [...outline.points];
                      while (arr.length < essayPointsCount) arr.push("");
                      arr[idx] = e.target.value;
                      onChangeScaffold({
                        ...scaffold,
                        essayOutline: {
                          ...outline,
                          points: arr as
                            | [string, string, string]
                            | [string, string, string, string],
                        },
                      });
                    }}
                    placeholder={`分论点 ${idx + 1}（注明拟转化的材料案例）`}
                    className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                  />
                ))}
              </div>
              <textarea
                rows={2}
                value={outline.materialBasis}
                onChange={(e) =>
                  onChangeScaffold({
                    ...scaffold,
                    essayOutline: { ...outline, materialBasis: e.target.value },
                  })
                }
                placeholder="全卷材料脉络/核心案例笔记（将附入 AI 批改对照）…"
                className="w-full rounded-control border border-line bg-surface p-2 text-xs text-ink focus:border-accent"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    requestInsert(buildEssayAssembledOutline(), "append")
                  }
                  className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-surface px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                >
                  <Plus className="size-3" />
                  拼装提纲追加至正文
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestInsert(buildEssayAssembledOutline(), "replace")
                  }
                  className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                >
                  覆盖填入编辑框
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
