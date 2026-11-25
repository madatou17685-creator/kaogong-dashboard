"use client";

import { useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { ShenlunAnnotationRecord } from "@kg/db";
import { getCheatsheetTabForQuestionType } from "@kg/tutorial/shenlun-method";
import {
  SHENLUN_ANNOTATION_TAG_META,
  type ShenlunAuditScaffold,
  type ShenlunEssayOutlineScaffold,
  type ShenlunScaffoldData,
  type ShenlunSmallGroupDraft,
} from "@/lib/shenlun2-types";
import { assembleSmallQuestionDraft } from "@/lib/shenlun-small-checks";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";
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

export function ScaffoldDrawer({
  isEssay,
  questionType = "",
  isShortReview = false,
  promptText = "",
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
  scaffold: ShenlunScaffoldData;
  annotations: readonly ShenlunAnnotationRecord[];
  methodModel: ShenlunMethodModelArtifact | null;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [tab, setTab] = useState<"primary" | "secondary" | "phrases">(
    "primary",
  );
  const [showAuditRef, setShowAuditRef] = useState(false);
  const [exprTheme, setExprTheme] = useState<"全部" | ShenlunExpressionTheme>(
    isEssay ? "全部" : isShortReview ? "公文与短评衔接" : "小题通用概括",
  );
  const [exprQuery, setExprQuery] = useState("");

  const audit = scaffold.audit ?? EMPTY_AUDIT;
  const outline = scaffold.essayOutline ?? EMPTY_OUTLINE;
  const smallGroups: ShenlunSmallGroupDraft[] = scaffold.smallGroups ?? [];

  const filteredPhrases = SHENLUN_PHRASE_CONVERSIONS.filter((item) => {
    if (exprTheme !== "全部" && item.theme !== exprTheme) return false;
    if (exprQuery.trim()) {
      const q = exprQuery.trim();
      return (
        item.colloquial.includes(q) ||
        item.formal.includes(q) ||
        item.usage.includes(q)
      );
    }
    return true;
  });

  const handleInsertAllAnnotations = () => {
    if (annotations.length === 0) return;
    const text = annotations
      .map((a) => (a.refinedPhrase?.trim() || a.quote).trim())
      .join("；");
    onInsertText(text);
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
    const cleaned = smallGroups.map((g) => ({
      ...g,
      noteIds: g.noteIds.filter((id) => id !== ann.id),
    }));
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

  const handleAssembleSmallGroups = (
    format: "one-paragraph" | "bullets" | "short-review" | "official-doc",
  ) => {
    const text = assembleSmallQuestionDraft({
      groups: smallGroups.map((g) => ({
        label: g.label,
        content: g.draft,
      })),
      format,
    });
    if (text) onInsertText(text);
  };

  const isOnePara = /一段话/u.test(promptText);

  return (
    <div
      data-shenlun-scaffold
      className="rounded-card border border-line bg-surface-2/40"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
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
              ? "立意提纲与规范表达抽屉（可选，无门禁）"
              : `要点归并箱 (${annotations.length}) · 审题便签 · 规范词`}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setCheatsheetOpen(true)}
            className="inline-flex items-center gap-1 rounded-control border border-mark/40 bg-mark/10 px-2 py-0.5 text-2xs font-medium text-mark hover:bg-mark/20"
          >
            <BookOpenCheck className="size-3" />
            方法速查
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-2xs text-subtle hover:text-ink"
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

      {open && (
        <div className="space-y-3 border-t border-line p-3">
          <div className="flex flex-wrap items-center gap-1 border-b border-line pb-2 text-2xs">
            <button
              type="button"
              onClick={() => setTab("primary")}
              className={cn(
                "rounded-control px-2.5 py-1 font-medium transition-colors",
                tab === "primary"
                  ? "bg-accent/15 text-accent"
                  : "text-muted hover:text-ink",
              )}
            >
              {isEssay
                ? "立意与提纲板"
                : `要点归并箱 (${annotations.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab("secondary")}
              className={cn(
                "rounded-control px-2.5 py-1 font-medium transition-colors",
                tab === "secondary"
                  ? "bg-accent/15 text-accent"
                  : "text-muted hover:text-ink",
              )}
            >
              {isEssay ? "大白话→规范词" : "审题四要素便签"}
            </button>
            {!isEssay && (
              <button
                type="button"
                data-shenlun-small-phrases-tab
                onClick={() => setTab("phrases")}
                className={cn(
                  "rounded-control px-2.5 py-1 font-medium transition-colors",
                  tab === "phrases"
                    ? "bg-accent/15 text-accent"
                    : "text-muted hover:text-ink",
                )}
              >
                规范词速查 ({SHENLUN_PHRASE_CONVERSIONS.length})
              </button>
            )}
          </div>

          {!isEssay && tab === "primary" && (
            <div className="space-y-3">
              {/* 划词素材池（支持一键插入或分配归并组） */}
              {annotations.length === 0 ? (
                <p className="text-2xs leading-5 text-subtle">
                  在左侧材料中用鼠标划选关键句并按{" "}
                  <kbd className="rounded border border-line px-1">1</kbd>–
                  <kbd className="rounded border border-line px-1">5</kbd>{" "}
                  标色，要点会自动汇集于此，可归并成组或一键插入正文。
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
                      className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2 py-0.5 text-2xs text-accent hover:bg-accent/15"
                    >
                      <Plus className="size-3" />
                      全部拼入正文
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
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-line bg-surface px-2.5 py-1.5 text-2xs"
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
                                className="rounded-[2px] border border-line bg-surface-2 px-1 py-0.5 text-[11px] text-ink"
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
              <div className="space-y-2 border-t border-line/70 pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-2xs font-medium text-ink">
                    轻量归并成组（起 4–8 字概括词 → 按格式拼入正文）
                  </span>
                  <button
                    type="button"
                    onClick={addGroup}
                    className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-ink hover:border-accent/50"
                  >
                    <FolderPlus className="size-3" />
                    新建归并组
                  </button>
                </div>

                {smallGroups.length === 0 ? (
                  <p className="text-[11px] text-subtle">
                    点「新建归并组」可先按地区/主体/维度把要点归类并提炼概括词，再一键拼进下方答题框。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {smallGroups.map((group, idx) => (
                      <div
                        key={group.id}
                        className="space-y-1.5 rounded-[2px] border border-line bg-surface p-2 text-2xs"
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
                            className="flex-1 rounded-control border border-line bg-surface-2/40 px-2 py-1 text-xs text-ink focus:border-accent"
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
                          className="w-full rounded-control border border-line bg-canvas/50 p-1.5 text-xs leading-5 text-ink focus:border-accent"
                        />
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleAssembleSmallGroups(
                            isOnePara ? "one-paragraph" : "bullets",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2.5 py-1 text-2xs font-medium text-accent hover:bg-accent/15"
                      >
                        <Plus className="size-3" />
                        {isOnePara ? "按一段话拼入正文" : "按分条拼入正文"}
                      </button>
                      {!isOnePara && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAssembleSmallGroups("one-paragraph")
                          }
                          className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-muted hover:text-ink"
                        >
                          分号一段话拼入
                        </button>
                      )}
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
                    <div className="space-y-1 rounded-[2px] border border-line bg-surface p-2.5 text-2xs leading-5 text-muted">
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
              <div className="space-y-1.5">
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={outline.points[idx]}
                    onChange={(e) => {
                      const next: [string, string, string] = [
                        ...outline.points,
                      ] as [string, string, string];
                      next[idx] = e.target.value;
                      onChangeScaffold({
                        ...scaffold,
                        essayOutline: { ...outline, points: next },
                      });
                    }}
                    placeholder={`分论点 ${idx + 1}（注明拟转化的材料案例）`}
                    className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                  />
                ))}
              </div>
            </div>
          )}

          {((isEssay && tab === "secondary") || (!isEssay && tab === "phrases")) && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-2 size-3.5 text-subtle" />
                  <input
                    type="text"
                    value={exprQuery}
                    onChange={(e) => setExprQuery(e.target.value)}
                    placeholder="搜大白话、上位概括词或衔接句…"
                    className="w-full rounded-control border border-line bg-surface py-1 pl-7 pr-2 text-2xs text-ink focus:border-accent"
                  />
                </div>
                <select
                  value={exprTheme}
                  onChange={(e) =>
                    setExprTheme(
                      e.target.value as "全部" | ShenlunExpressionTheme,
                    )
                  }
                  className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                >
                  <option value="全部">全部主题</option>
                  {SHENLUN_EXPRESSION_THEMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <ul className="max-h-48 space-y-1.5 overflow-y-auto">
                {filteredPhrases.slice(0, 12).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-[2px] border border-line bg-surface px-2.5 py-1.5 text-2xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-subtle line-through">
                        {item.colloquial}
                      </p>
                      <p className="font-medium text-ink">→ {item.formal}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInsertText(item.formal)}
                      className="shrink-0 text-accent hover:underline"
                    >
                      插入
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
