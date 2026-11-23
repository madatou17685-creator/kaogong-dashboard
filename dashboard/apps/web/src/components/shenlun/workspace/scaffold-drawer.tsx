"use client";

import { useState } from "react";
import { BookOpenCheck, ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import type { ShenlunAnnotationRecord } from "@kg/db";
import { getCheatsheetTabForQuestionType } from "@kg/tutorial/shenlun-method";
import { SHENLUN_ANNOTATION_TAG_META } from "@/lib/shenlun2-types";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";
import type {
  ShenlunAuditScaffold,
  ShenlunEssayOutlineScaffold,
  ShenlunScaffoldData,
} from "@/lib/shenlun2-types";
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
  scaffold,
  annotations,
  methodModel,
  onChangeScaffold,
  onInsertText,
}: {
  isEssay: boolean;
  questionType?: string;
  isShortReview?: boolean;
  scaffold: ShenlunScaffoldData;
  annotations: readonly ShenlunAnnotationRecord[];
  methodModel: ShenlunMethodModelArtifact | null;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [tab, setTab] = useState<"primary" | "secondary">("primary");
  const [showAuditRef, setShowAuditRef] = useState(false);
  const [exprTheme, setExprTheme] = useState<"全部" | ShenlunExpressionTheme>(
    "全部",
  );
  const [exprQuery, setExprQuery] = useState("");

  const audit = scaffold.audit ?? EMPTY_AUDIT;
  const outline = scaffold.essayOutline ?? EMPTY_OUTLINE;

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
              : `要点草稿箱 (${annotations.length}) 与审题便签`}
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
          <div className="flex items-center gap-1 border-b border-line pb-2 text-2xs">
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
              {isEssay ? "立意与提纲板" : `要点草稿箱 (${annotations.length})`}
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
          </div>

          {!isEssay && tab === "primary" && (
            <div className="space-y-2">
              {annotations.length === 0 ? (
                <p className="text-2xs leading-5 text-subtle">
                  在左侧材料中用鼠标划选关键句并按{" "}
                  <kbd className="rounded border border-line px-1">1</kbd>–
                  <kbd className="rounded border border-line px-1">5</kbd>{" "}
                  标色，要点会自动汇集于此，支持一键插入正文。
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-2xs text-subtle">
                      共 {annotations.length} 条划词摘录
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
                  <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                    {annotations.map((ann) => (
                      <li
                        key={ann.id}
                        className="flex items-start justify-between gap-2 rounded-[2px] border border-line bg-surface px-2.5 py-1.5 text-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mr-1.5 text-subtle">
                            [{SHENLUN_ANNOTATION_TAG_META[ann.tag].label}]
                          </span>
                          <span className="text-ink">
                            {ann.refinedPhrase?.trim() || ann.quote}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInsertText(ann.refinedPhrase?.trim() || ann.quote)
                          }
                          className="shrink-0 text-accent hover:underline"
                        >
                          插入
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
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
                    {showAuditRef ? "收起审题参考" : "先写完再点：对照审题要点"}
                  </button>
                  {showAuditRef && (
                    <div className="space-y-1 rounded-[2px] border border-line bg-surface p-2.5 text-2xs leading-5 text-muted">
                      <p>
                        <strong className="text-ink">对象：</strong>
                        {methodModel.model.audit.expected.object}
                      </p>
                      <p>
                        <strong className="text-ink">常见陷阱：</strong>
                        {methodModel.model.audit.traps.slice(0, 2).join("；")}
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

          {isEssay && tab === "secondary" && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-2 size-3.5 text-subtle" />
                  <input
                    type="text"
                    value={exprQuery}
                    onChange={(e) => setExprQuery(e.target.value)}
                    placeholder="搜大白话或规范词…"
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
              <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                {filteredPhrases.slice(0, 8).map((item) => (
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
