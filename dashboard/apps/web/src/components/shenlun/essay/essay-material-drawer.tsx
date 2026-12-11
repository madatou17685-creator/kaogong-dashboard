"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Plus, Search, Trash2, X } from "lucide-react";
import type {
  ShenlunAnnotationRecord,
  ShenlunEssayAssetRecord,
} from "@kg/db";
import {
  ESSAY_AUTHORITATIVE_QUOTES,
  ESSAY_CLASSIC_CASES,
  ESSAY_MATERIAL_THEMES,
  type EssayMaterialProvinceTag,
  type EssayMaterialTheme,
} from "@kg/tutorial/shenlun-essay-materials";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
  filterShenlunSentences,
  type ShenlunSentenceCategory,
} from "@kg/tutorial/shenlun-sentences";
import { cn } from "@/lib/cn";

export type MaterialDrawerTab = "cases" | "quotes" | "sentences" | "mine";

const PROVINCE_TAG_OPTIONS: Array<{
  key: "all" | EssayMaterialProvinceTag;
  label: string;
}> = [
  { key: "all", label: "全部考区" },
  { key: "jiangsu-a", label: "江苏 A" },
  { key: "zhejiang-a", label: "浙江 A" },
  { key: "guangdong", label: "广东" },
  { key: "common", label: "通用" },
];

export function EssayMaterialDrawer({
  open,
  activeTab,
  defaultCategory,
  targetLabel,
  starredAnnotations,
  customMaterials,
  onChangeTab,
  onClose,
  onInsert,
  onCreateCustom,
  onDeleteCustom,
}: {
  open: boolean;
  activeTab: MaterialDrawerTab;
  defaultCategory?: ShenlunSentenceCategory | "全部";
  targetLabel: string;
  starredAnnotations: readonly ShenlunAnnotationRecord[];
  customMaterials: readonly ShenlunEssayAssetRecord[];
  onChangeTab: (tab: MaterialDrawerTab) => void;
  onClose: () => void;
  onInsert: (text: string) => void;
  onCreateCustom: (input: {
    title: string;
    theme: string;
    text: string;
  }) => Promise<void>;
  onDeleteCustom: (id: string) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<"全部" | EssayMaterialTheme>("全部");
  const [provinceTag, setProvinceTag] = useState<"all" | EssayMaterialProvinceTag>("all");
  const [category, setCategory] = useState<"全部" | ShenlunSentenceCategory>(
    defaultCategory ?? "全部",
  );
  const syncKey = `${defaultCategory ?? ""}:${open ? "1" : "0"}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    if (defaultCategory) {
      setCategory(defaultCategory);
    }
  }
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTheme, setNewTheme] = useState<EssayMaterialTheme>("基层治理");
  const [newText, setNewText] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && window.innerWidth < 1024) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const q = query.trim();

  const matchesProvinceTag = (tag?: EssayMaterialProvinceTag): boolean => {
    if (provinceTag === "all") return true;
    const resolved = tag ?? "common";
    return resolved === provinceTag;
  };

  const cases = useMemo(
    () =>
      ESSAY_CLASSIC_CASES.filter((c) => {
        if (theme !== "全部" && c.theme !== theme) return false;
        if (!matchesProvinceTag(c.provinceTag)) return false;
        if (!q) return true;
        return (
          c.title.includes(q) ||
          c.summary.includes(q) ||
          c.angle.includes(q) ||
          c.argumentDemo.includes(q)
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [provinceTag, q, theme],
  );

  const quotes = useMemo(
    () =>
      ESSAY_AUTHORITATIVE_QUOTES.filter((item) => {
        if (theme !== "全部" && item.theme !== theme) return false;
        if (!matchesProvinceTag(item.provinceTag)) return false;
        if (!q) return true;
        return (
          item.quote.includes(q) ||
          item.source.includes(q) ||
          item.usageDemo.includes(q)
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [provinceTag, q, theme],
  );

  const sentences = useMemo(
    () =>
      filterShenlunSentences({
        query: q,
        category,
      }),
    [category, q],
  );

  const filteredCustomMaterials = useMemo(
    () =>
      customMaterials.filter((item) => {
        if (!q) return true;
        return (
          item.title.includes(q) ||
          (item.theme ?? "").includes(q) ||
          item.payloadJson.includes(q)
        );
      }),
    [customMaterials, q],
  );

  const filteredStarredAnnotations = useMemo(
    () =>
      starredAnnotations.filter((ann) => {
        if (!q) return true;
        return (
          ann.quote.includes(q) ||
          (ann.refinedPhrase ?? "").includes(q) ||
          ann.questionKey.includes(q)
        );
      }),
    [q, starredAnnotations],
  );

  if (!open) return null;

  const handleSaveCustom = async () => {
    if (!newTitle.trim() || !newText.trim()) return;
    await onCreateCustom({
      title: newTitle.trim(),
      theme: newTheme,
      text: newText.trim(),
    });
    setNewTitle("");
    setNewText("");
    setAdding(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end lg:static lg:inset-auto lg:z-auto lg:block">
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-scrim lg:hidden"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="大作文冲刺素材库"
        data-shenlun-essay-materials
        className="relative z-10 flex h-full w-[min(92vw,380px)] flex-col border-l-2 border-line-strong bg-surface shadow-card lg:h-auto lg:w-full lg:rounded-card lg:border-2 lg:shadow-card-sm"
      >
        <header className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-3.5 py-2.5">
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-ink">冲刺素材库</h3>
            <p className="truncate text-2xs text-subtle">
              点击即插入：{targetLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭素材库"
            className="riso-pill tap-control inline-flex size-8 items-center justify-center bg-surface text-ink"
          >
            <X className="size-4" />
          </button>
        </header>

        {/* 四合一 Tab */}
        <div className="grid grid-cols-4 gap-px border-b border-line bg-line text-2xs">
          {(
            [
              ["cases", `案例 ${ESSAY_CLASSIC_CASES.length}`],
              ["quotes", `金句 ${ESSAY_AUTHORITATIVE_QUOTES.length}`],
              ["sentences", `句式 ${SHENLUN_SENTENCES.length}`],
              [
                "mine",
                `我的 ${starredAnnotations.length + customMaterials.length}`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeTab === id}
              onClick={() => onChangeTab(id)}
              className={cn(
                "py-2 font-medium transition-colors motion-reduce:transition-none",
                activeTab === id
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "bg-surface text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 搜索与筛选 */}
        <div className="space-y-2 border-b border-line bg-surface-2 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-subtle" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜案例、金句、主题词…"
              aria-label="搜索冲刺素材"
              className="w-full rounded-control border border-line bg-surface py-1 pl-8 pr-2.5 text-xs text-ink"
            />
          </div>

          {(activeTab === "cases" || activeTab === "quotes") && (
            <>
              <div className="flex flex-wrap gap-1 text-[11px]">
                {PROVINCE_TAG_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={provinceTag === opt.key}
                    onClick={() => setProvinceTag(opt.key)}
                    className={cn(
                      "rounded-control border px-2 py-0.5",
                      provinceTag === opt.key
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 text-2xs">
                <button
                  type="button"
                  onClick={() => setTheme("全部")}
                  className={cn(
                    "rounded-control border px-2 py-0.5",
                    theme === "全部"
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted",
                  )}
                >
                  全部主题
                </button>
                {ESSAY_MATERIAL_THEMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={cn(
                      "rounded-control border px-2 py-0.5",
                      theme === t
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTab === "sentences" && (
            <div className="flex flex-wrap gap-1 text-2xs">
              <button
                type="button"
                onClick={() => setCategory("全部")}
                className={cn(
                  "rounded-control border px-2 py-0.5",
                  category === "全部"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted",
                )}
              >
                全部位置
              </button>
              {SHENLUN_SENTENCE_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={cn(
                    "rounded-control border px-2 py-0.5",
                    category === c
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 列表滚动区 */}
        <div className="max-h-[560px] flex-1 space-y-2.5 overflow-y-auto p-3">
          {activeTab === "cases" && (
            cases.length === 0 ? (
              <p className="py-6 text-center text-2xs text-subtle">
                当前筛选下暂无匹配的经典案例，试试切换考区或「全部主题」。
              </p>
            ) : (
              cases.map((c) => (
                <div
                  key={c.id}
                  className="space-y-1.5 rounded-card border border-line bg-surface-2 p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink">{c.title}</p>
                    <span className="shrink-0 rounded-control border border-line bg-surface px-1.5 py-0.5 text-2xs text-subtle">
                      {c.theme}
                    </span>
                  </div>
                  <p className="text-2xs text-muted">{c.summary}</p>
                  <p className="rounded-control border border-line bg-surface p-2 text-2xs leading-5 text-ink/90">
                    {c.argumentDemo}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-2xs">
                    <span className="truncate text-subtle">{c.angle}</span>
                    <button
                      type="button"
                      onClick={() => onInsert(c.argumentDemo)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      <Plus className="size-3" />
                      插入论证段
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {activeTab === "quotes" && (
            quotes.length === 0 ? (
              <p className="py-6 text-center text-2xs text-subtle">
                当前筛选下暂无匹配的权威金句，试试切换考区或「全部主题」。
              </p>
            ) : (
              quotes.map((item) => (
                <div
                  key={item.id}
                  className="space-y-1.5 rounded-card border border-line bg-surface-2 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-2xs">
                    <span className="text-mark">{item.position}</span>
                    <span className="text-subtle">{item.source}</span>
                  </div>
                  <p className="font-medium text-ink">“{item.quote}”</p>
                  <p className="text-2xs leading-5 text-muted">{item.usageDemo}</p>
                  <div className="flex justify-end gap-1.5 pt-0.5 text-2xs">
                    <button
                      type="button"
                      onClick={() => onInsert(item.quote)}
                      className="rounded-control border border-line bg-surface px-2 py-0.5 text-muted hover:text-ink"
                    >
                      插原句
                    </button>
                    <button
                      type="button"
                      onClick={() => onInsert(item.usageDemo)}
                      className="rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      插衔接示范
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {activeTab === "sentences" && (
            sentences.length === 0 ? (
              <p className="py-6 text-center text-2xs text-subtle">
                当前搜索或位置下暂无匹配句式。
              </p>
            ) : (
              sentences.map((item) => {
                const isSelfCheckOnly = item.insertable === false;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "space-y-1 rounded-card border p-2.5 text-xs",
                      isSelfCheckOnly
                        ? "border-warning/40 bg-warning/10"
                        : "border-line bg-surface-2",
                    )}
                  >
                    <div className="flex items-center justify-between text-2xs text-subtle">
                      <span>{item.category}</span>
                      <span>
                        {isSelfCheckOnly ? "反套话自检提示" : item.themes.join(" · ")}
                      </span>
                    </div>
                    <p className="font-medium text-ink">{item.text}</p>
                    <p className="text-2xs text-muted">{item.usage}</p>
                    {isSelfCheckOnly ? (
                      <div className="flex items-center gap-1 pt-0.5 text-[11px] text-warning">
                        <AlertCircle className="size-3 shrink-0" />
                        自检对照用，不建议原文直接套入考场作文
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onInsert(item.text)}
                          className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                        >
                          <Plus className="size-3" />
                          插入句式
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}

          {activeTab === "mine" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-medium text-muted">
                  自定义个人素材（存入 learning.db）
                </span>
                <button
                  type="button"
                  onClick={() => setAdding((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink"
                >
                  <Plus className="size-3" />
                  {adding ? "取消" : "新增素材"}
                </button>
              </div>

              {adding && (
                <div className="space-y-2 rounded-card border border-line-strong bg-surface-2 p-2.5 text-xs">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="素材标题（如：2026 江苏苏超文旅）"
                    className="w-full rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink"
                  />
                  <select
                    value={newTheme}
                    onChange={(e) =>
                      setNewTheme(e.target.value as EssayMaterialTheme)
                    }
                    className="w-full rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
                  >
                    {ESSAY_MATERIAL_THEMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    value={newText}
                    onChange={(e) => setNewText(e.target.value)}
                    placeholder="输入可直接套用的金句或案例论证段…"
                    className="w-full rounded-control border border-line bg-surface p-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveCustom()}
                    className="riso-pill bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink"
                  >
                    保存到本机素材库
                  </button>
                </div>
              )}

              {filteredCustomMaterials.length === 0 &&
              filteredStarredAnnotations.length === 0 ? (
                <p className="py-4 text-center text-2xs text-subtle">
                  {q ? "当前搜索词下暂无匹配的个人素材或标星摘录。" : "还没有自定义素材或标星摘录。"}
                </p>
              ) : null}

              {filteredCustomMaterials.map((item) => {
                let text = "";
                try {
                  const parsed = JSON.parse(item.payloadJson) as { text?: string };
                  text = parsed.text ?? "";
                } catch {
                  text = item.payloadJson;
                }
                return (
                  <div
                    key={item.id}
                    className="space-y-1 rounded-card border border-line bg-surface-2 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{item.title}</span>
                      <button
                        type="button"
                        onClick={() => void onDeleteCustom(item.id)}
                        aria-label="删除自定义素材"
                        className="text-subtle hover:text-negative"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <p className="text-2xs leading-5 text-muted">{text}</p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onInsert(text)}
                        className="rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink"
                      >
                        插入
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredStarredAnnotations.length > 0 && (
                <div className="space-y-2 border-t border-line pt-2">
                  <p className="text-2xs font-medium text-subtle">
                    从真题材料标星的摘录（{filteredStarredAnnotations.length} 条）
                  </p>
                  {filteredStarredAnnotations.map((ann) => {
                    const content = ann.refinedPhrase?.trim() || ann.quote;
                    return (
                      <div
                        key={ann.id}
                        className="space-y-1 rounded-card border border-line bg-surface-2 p-2 text-2xs"
                      >
                        <p className="text-ink">{content}</p>
                        <div className="flex items-center justify-between text-subtle">
                          <span className="font-mono">{ann.questionKey}</span>
                          <button
                            type="button"
                            onClick={() => onInsert(content)}
                            className="text-accent hover:underline"
                          >
                            插入
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
