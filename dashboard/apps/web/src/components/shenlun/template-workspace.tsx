"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Plus,
  Save,
  Search,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_THEMES,
  type ShenlunSentenceTheme,
} from "@kg/tutorial/shenlun-sentences";
import {
  SHENLUN_TEMPLATE_GENRES,
  type ShenlunTemplate,
  type ShenlunTemplateField,
  type ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { useShenlunTemplateStore } from "@/components/shenlun/use-shenlun-template";
import {
  analyzeShenlunTemplateDraft,
  createShenlunTemplateDraft,
  shenlunTemplateDraftKey,
  shenlunTemplateDraftToOutline,
  type ShenlunSavedTemplate,
  type ShenlunTemplateDraft,
} from "@/lib/shenlun-template";
import type { ShenlunEssayQuestionView } from "@/lib/shenlun-essay-view";
import { cn } from "@/lib/cn";

const POINT_IDS = ["point-1", "point-2", "point-3"] as const;

function isPointField(id: string): id is (typeof POINT_IDS)[number] {
  return (POINT_IDS as readonly string[]).includes(id);
}

function pointIndex(id: string): number {
  return POINT_IDS.indexOf(id as (typeof POINT_IDS)[number]);
}

function savedToDraft(saved: ShenlunSavedTemplate): ShenlunTemplateDraft {
  return {
    templateId: saved.templateId,
    questionKey: saved.questionKey,
    genre: saved.genre,
    values: { ...saved.values },
    bases: [...saved.bases],
    updatedAt: saved.updatedAt,
  };
}

export function TemplateWorkspace({
  questions,
  drills,
  templates,
  initialQuestionKey,
}: {
  questions: ShenlunEssayQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  templates: readonly ShenlunTemplate[];
  initialQuestionKey: string | null;
}) {
  const templateStore = useShenlunTemplateStore();
  const outlineStore = useShenlunEssayOutline();
  const [templateId, setTemplateId] = useState(
    templates[0]?.templateId ?? "",
  );
  const [questionKey, setQuestionKey] = useState(
    initialQuestionKey ?? questions[0]?.questionKey ?? "",
  );
  const [genre, setGenre] = useState<ShenlunTemplateGenre>("议论文");
  const [draft, setDraft] = useState<ShenlunTemplateDraft | null>(null);
  const [themeFilter, setThemeFilter] = useState<"全部" | ShenlunSentenceTheme>(
    "全部",
  );
  const [suggestionField, setSuggestionField] = useState<string | null>(null);
  const [saveName, setSaveName] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const loadedKeyRef = useRef<string | null>(null);

  const template = useMemo(
    () => templates.find((item) => item.templateId === templateId) ?? null,
    [templateId, templates],
  );
  const question = useMemo(
    () =>
      questions.find((item) => item.questionKey === questionKey) ?? null,
    [questionKey, questions],
  );
  const drill = useMemo(
    () => drills.find((item) => item.questionKey === questionKey) ?? null,
    [drills, questionKey],
  );
  const suggestedTemplateId = useMemo(() => {
    if (!drill) return null;
    const map: Record<string, string> = {
      单主题: "single-argument",
      单主题多维度: "single-argument",
      "双主题 AB": "dual-ab",
      "双主题 ABC": "dual-abc",
      多主题: "multi-argument",
    };
    return map[drill.themeType] ?? null;
  }, [drill]);
  const draftKey = template
    ? shenlunTemplateDraftKey(template.templateId, questionKey || null)
    : "";

  useEffect(() => {
    if (!templateStore.ready || !template || !draftKey) return;
    if (loadedKeyRef.current === draftKey) return;
    const stored = templateStore.getDraft(draftKey);
    const next =
      stored ?? createShenlunTemplateDraft(template, questionKey || null);
    setDraft(next);
    setGenre(next.genre);
    setSavedId(null);
    setSaveName("");
    setConfirmApply(false);
    setApplyMessage(null);
    loadedKeyRef.current = draftKey;
  }, [draftKey, questionKey, template, templateStore.ready]);

  const updateDraft = (
    patch: Partial<Omit<ShenlunTemplateDraft, "updatedAt">>,
  ): void => {
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, ...patch, updatedAt: Date.now() };
      templateStore.saveDraft(next);
      return next;
    });
  };

  const setValue = (fieldId: string, value: string): void => {
    if (!draft) return;
    updateDraft({ values: { ...draft.values, [fieldId]: value } });
  };

  const setBasis = (index: number, value: string): void => {
    if (!draft) return;
    const bases = [...draft.bases] as [string, string, string];
    bases[index] = value;
    updateDraft({ bases });
  };

  const changeGenre = (next: ShenlunTemplateGenre): void => {
    setGenre(next);
    updateDraft({ genre: next });
  };

  const loadSaved = (saved: ShenlunSavedTemplate): void => {
    loadedKeyRef.current = shenlunTemplateDraftKey(
      saved.templateId,
      saved.questionKey,
    );
    setTemplateId(saved.templateId);
    setQuestionKey(saved.questionKey ?? "");
    setGenre(saved.genre);
    setDraft(savedToDraft(saved));
    setSavedId(saved.id);
    setSaveName(saved.name);
    setConfirmApply(false);
    setApplyMessage(null);
    templateStore.saveDraft(savedToDraft(saved));
  };

  const newDraft = (): void => {
    if (!template) return;
    const next = createShenlunTemplateDraft(template, questionKey || null);
    setDraft(next);
    setGenre("议论文");
    setSavedId(null);
    setSaveName("");
    setConfirmApply(false);
    setApplyMessage(null);
    templateStore.saveDraft(next);
  };

  const handleSave = (): void => {
    if (!draft) return;
    const saved = templateStore.saveAsTemplate(
      draft,
      saveName.trim() || "我的模板",
      savedId ?? undefined,
    );
    if (saved) {
      setSavedId(saved.id);
      setSaveName(saved.name);
      setApplyMessage("已保存到「我的模板」；刷新后仍在。");
    }
  };

  const handleApply = (): void => {
    if (!draft || !template || !questionKey || !outlineStore.ready) return;
    const mapped = shenlunTemplateDraftToOutline(template, draft);
    outlineStore.update(questionKey, {
      themeType: drill?.themeType ?? mapped.themeType,
      title: mapped.title,
      thesis: mapped.thesis,
      points: mapped.points,
    });
    if (savedId) templateStore.incrementUsage(savedId);
    setConfirmApply(false);
    setApplyMessage("已套到本题提纲；去作答页继续写正文。");
  };

  const analysis = useMemo(() => {
    if (!template || !draft) return null;
    const keywords = drill
      ? [drill.keywords.a, drill.keywords.b, drill.keywords.c].filter(
          (item): item is string => Boolean(item && item.trim()),
        )
      : [];
    return analyzeShenlunTemplateDraft({ template, draft, keywords });
  }, [draft, drill, template]);

  const outline = questionKey ? outlineStore.get(questionKey) : null;
  const hasAnyOutline = Boolean(
    outline &&
      (outline.title.trim().length > 0 ||
        outline.thesis.trim().length > 0 ||
        outline.points.some((point) => point.trim().length > 0)),
  );

  const savedTemplates = templateStore.store.saved;
  const activeSaved = savedTemplates.find((item) => item.id === savedId) ?? null;
  const overused = (activeSaved?.useCount ?? 0) >= 3;

  const suggestions = useMemo(() => {
    if (!suggestionField) return [];
    const field = template?.fields.find((item) => item.id === suggestionField);
    if (!field) return [];
    return SHENLUN_SENTENCES.filter((sentence) => {
      if (!field.sentenceCategories.includes(sentence.category)) return false;
      if (
        themeFilter !== "全部" &&
        !sentence.themes.includes(themeFilter)
      ) {
        return false;
      }
      return true;
    }).slice(0, 4);
  }, [suggestionField, template, themeFilter]);

  if (!template) {
    return (
      <div className="rounded-card border border-line bg-surface p-5 text-sm text-muted">
        模板数据未加载。
      </div>
    );
  }

  return (
    <div data-shenlun-template-page className="space-y-4">
      <header className="space-y-2">
        <Link
          href="/shenlun"
          prefetch={false}
          className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
        >
          <ArrowRight className="size-3 rotate-180" aria-hidden />
          申论学习中心
        </Link>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            模板工坊
          </h1>
          <p className="mt-1 text-sm text-muted">
            先选骨架，再填槽位；模板只保证不跑题、有话说，分论点论证才决定档次。
          </p>
          <p className="mt-1 text-[11px] text-subtle">
            4 个题型 × 3 种文体；模板不是整篇范文，槽位必须换成题干和材料。
          </p>
        </div>
      </header>

      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-subtle">学习路径</span>
          <Link
            href="/shenlun/method/slm-11"
            prefetch={false}
            className="rounded-[4px] border border-line px-2 py-1 text-muted hover:text-ink"
          >
            方法 11–15
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <span className="rounded-[4px] border border-accent/40 bg-accent/10 px-2 py-1 text-accent">
            模板工坊
          </span>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <Link
            href="/shenlun/essay"
            prefetch={false}
            className="rounded-[4px] border border-line px-2 py-1 text-muted hover:text-ink"
          >
            6 道提纲
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <span className="rounded-[4px] border border-line px-2 py-1 text-muted">
            成文 6 篇
          </span>
          <Link
            href="/shenlun/sentences"
            prefetch={false}
            className="ml-auto inline-flex items-center gap-1 rounded-[4px] border border-accent/30 bg-accent/10 px-2 py-1 text-accent hover:bg-accent/15"
          >
            <Search className="size-3" aria-hidden />
            句库
          </Link>
        </div>
      </section>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,240px)_minmax(0,1fr)_minmax(0,300px)]">
        <aside className="space-y-2">
          <section className="rounded-card border border-line bg-surface p-3">
            <p className="text-[10px] tracking-wide text-accent">内置骨架</p>
            <div className="mt-2 space-y-1.5">
              {templates.map((item) => (
                <button
                  key={item.templateId}
                  type="button"
                  onClick={() => setTemplateId(item.templateId)}
                  data-shenlun-template-option={item.templateId}
                  aria-pressed={item.templateId === templateId}
                  className={cn(
                    "w-full rounded-[5px] border px-2.5 py-2 text-left",
                    item.templateId === templateId
                      ? "border-accent/40 bg-accent/10"
                      : "border-line bg-surface-2/50 hover:border-accent/30",
                  )}
                >
                  <span className="block text-[12px] font-medium text-ink">
                    {item.name}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-muted">
                    {item.summary}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-card border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] tracking-wide text-accent">
                我的模板
                <span className="ml-1 tabular-nums text-subtle">
                  {savedTemplates.length}
                </span>
              </p>
              <button
                type="button"
                onClick={newDraft}
                className="inline-flex min-h-7 items-center gap-1 rounded-[4px] border border-line px-1.5 text-[10px] text-muted hover:text-ink"
              >
                <Plus className="size-3" aria-hidden />
                新建
              </button>
            </div>
            {savedTemplates.length === 0 ? (
              <p className="mt-2 text-[10px] leading-4 text-subtle">
                还没有保存的模板；填完右侧槽位后点「保存为我的模板」。
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {savedTemplates.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-[5px] border px-2 py-1.5",
                      item.id === savedId
                        ? "border-accent/40 bg-accent/10"
                        : "border-line bg-surface-2/50",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => loadSaved(item)}
                      data-shenlun-template-saved={item.id}
                      className="block w-full text-left"
                    >
                      <span className="block truncate text-[11px] text-ink">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block text-[9px] text-subtle">
                        {templates.find(
                          (candidate) => candidate.templateId === item.templateId,
                        )?.themeType ?? item.templateId}{" "}
                        · {item.genre} · 已用 {item.useCount} 次
                      </span>
                    </button>
                    <div className="mt-1 flex items-center gap-2">
                      {confirmDelete === item.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              templateStore.deleteSaved(item.id);
                              setConfirmDelete(null);
                              if (savedId === item.id) setSavedId(null);
                            }}
                            className="text-[9px] text-negative"
                          >
                            确认删除
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="text-[9px] text-subtle"
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item.id)}
                          className="inline-flex items-center gap-1 text-[9px] text-subtle hover:text-negative"
                        >
                          <Trash2 className="size-2.5" aria-hidden />
                          删除
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <main className="space-y-3">
          <section className="rounded-card border border-line bg-surface p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-[11px] text-muted">
                练习题
                <select
                  value={questionKey}
                  onChange={(event) => setQuestionKey(event.target.value)}
                  data-shenlun-template-question
                  className="min-h-10 rounded-[5px] border border-line bg-surface-2 px-2 text-[12px] text-ink outline-none focus:border-accent/60"
                >
                  <option value="">不绑定题目（只练骨架）</option>
                  {questions.map((item) => (
                    <option key={item.questionKey} value={item.questionKey}>
                      {item.year} · {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-[11px] text-muted">
                文体
                <select
                  value={genre}
                  onChange={(event) =>
                    changeGenre(event.target.value as ShenlunTemplateGenre)
                  }
                  data-shenlun-template-genre
                  className="min-h-10 rounded-[5px] border border-line bg-surface-2 px-2 text-[12px] text-ink outline-none focus:border-accent/60"
                >
                  {SHENLUN_TEMPLATE_GENRES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {question ? (
              <p className="mt-2 line-clamp-3 text-[11px] leading-5 text-muted">
                {question.prompt}
              </p>
            ) : (
              <p className="mt-2 text-[11px] leading-5 text-subtle">
                不绑定题目时，模板只练骨架；关键词和参考提纲不会出现。
              </p>
            )}
            {drill && suggestedTemplateId ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[10px]">
                <span className="text-subtle">本题建议</span>
                <span className="rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-accent">
                  {drill.themeType}
                </span>
                {templateId === suggestedTemplateId ? (
                  <span className="text-positive">已选对应骨架</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTemplateId(suggestedTemplateId)}
                    data-shenlun-template-suggest-match
                    className="text-accent underline decoration-line underline-offset-4 hover:text-ink"
                  >
                    用这个模板
                  </button>
                )}
              </div>
            ) : null}
          </section>

          {draft ? (
            <section className="rounded-card border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] tracking-wide text-accent">
                    {template.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-subtle">
                    {template.bestFor}
                  </p>
                </div>
                <label className="flex items-center gap-1 text-[10px] text-subtle">
                  句式主题
                  <select
                    value={themeFilter}
                    onChange={(event) =>
                      setThemeFilter(
                        event.target.value as "全部" | ShenlunSentenceTheme,
                      )
                    }
                    className="min-h-8 rounded-[4px] border border-line bg-surface-2 px-1.5 text-[10px] text-ink"
                  >
                    <option value="全部">全部</option>
                    {SHENLUN_SENTENCE_THEMES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-3 space-y-3">
                {template.fields
                  .filter((field) => !["opening", "ending"].includes(field.id))
                  .map((field) => (
                    <TemplateField
                      key={field.id}
                      field={field}
                      genre={genre}
                      template={template}
                      value={draft.values[field.id] ?? ""}
                      basis={
                        isPointField(field.id)
                          ? draft.bases[pointIndex(field.id)] ?? ""
                          : undefined
                      }
                      onChange={(value) => setValue(field.id, value)}
                      onBasisChange={
                        isPointField(field.id)
                          ? (value) => setBasis(pointIndex(field.id), value)
                          : undefined
                      }
                      suggestionOpen={suggestionField === field.id}
                      onToggleSuggestion={() =>
                        setSuggestionField((current) =>
                          current === field.id ? null : field.id,
                        )
                      }
                      suggestions={suggestions}
                      onPickSuggestion={(text) => {
                        setValue(field.id, text);
                        setSuggestionField(null);
                      }}
                    />
                  ))}
              </div>

              <details className="mt-3 rounded-[6px] border border-line bg-surface-2/50 px-3 py-2">
                <summary className="cursor-pointer select-none text-[11px] text-muted">
                  开头 / 结尾（可选，先保总论点）
                </summary>
                <div className="mt-3 space-y-3">
                  {template.fields
                    .filter((field) => ["opening", "ending"].includes(field.id))
                    .map((field) => (
                      <TemplateField
                        key={field.id}
                        field={field}
                        genre={genre}
                        template={template}
                        value={draft.values[field.id] ?? ""}
                        onChange={(value) => setValue(field.id, value)}
                        suggestionOpen={suggestionField === field.id}
                        onToggleSuggestion={() =>
                          setSuggestionField((current) =>
                            current === field.id ? null : field.id,
                          )
                        }
                        suggestions={suggestions}
                        onPickSuggestion={(text) => {
                          setValue(field.id, text);
                          setSuggestionField(null);
                        }}
                      />
                    ))}
                </div>
              </details>
            </section>
          ) : (
            <section className="rounded-card border border-line bg-surface p-5 text-[11px] text-subtle">
              正在读取模板…
            </section>
          )}
        </main>

        <aside className="space-y-3">
          <section className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">实时检查</h2>
              <span className="text-[10px] tabular-nums text-subtle">
                {analysis
                  ? `${analysis.requiredFilled}/${analysis.requiredTotal} 必填`
                  : "—"}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent"
                style={{
                  width: analysis
                    ? `${Math.round(
                        (analysis.requiredFilled / analysis.requiredTotal) * 100,
                      )}%`
                    : "0%",
                }}
              />
            </div>

            {drill ? (
              <div className="mt-3 space-y-1 text-[11px]">
                <p className="text-subtle">题干关键词</p>
                {[drill.keywords.a, drill.keywords.b, drill.keywords.c]
                  .filter((item): item is string => Boolean(item))
                  .map((keyword) => {
                    const covered = `${draft?.values.title ?? ""}${
                      draft?.values.thesis ?? ""
                    }`.includes(keyword);
                    return (
                      <p
                        key={keyword}
                        className={covered ? "text-positive" : "text-warning"}
                      >
                        {covered ? "✓" : "!"} {keyword}
                      </p>
                    );
                  })}
              </div>
            ) : null}

            {analysis && analysis.warnings.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {analysis.warnings.map((warning) => (
                  <li
                    key={warning}
                    className="flex gap-1.5 rounded-[4px] border border-warning/30 bg-warning/10 px-2 py-1.5 text-[10px] leading-4 text-muted"
                  >
                    <AlertTriangle
                      className="mt-0.5 size-3 shrink-0 text-warning"
                      aria-hidden
                    />
                    {warning}
                  </li>
                ))}
              </ul>
            ) : analysis ? (
              <p className="mt-3 rounded-[4px] border border-positive/30 bg-positive/10 px-2 py-1.5 text-[10px] text-positive">
                必填项已填完；下一步对照参考提纲，再套到真题。
              </p>
            ) : null}

            <p className="mt-2 text-[10px] leading-4 text-subtle">
              只做提示，不评分；「已填」不等于「写得好」。
            </p>
          </section>

          {drill ? (
            <section className="rounded-card border border-line bg-surface p-3">
              <details>
                <summary className="cursor-pointer select-none text-[11px] font-medium text-ink">
                  对照参考提纲
                </summary>
                <div className="mt-2 space-y-1.5 text-[11px] leading-5 text-muted">
                  <p className="text-[12px] font-semibold text-ink">
                    {drill.referenceTitle}
                  </p>
                  <p>{drill.referenceThesis}</p>
                  <ol className="space-y-1">
                    {drill.referencePoints.map((point, index) => (
                      <li key={point.text}>
                        <span className="mr-1 tabular-nums text-subtle">
                          {index + 1}.
                        </span>
                        {point.text}
                      </li>
                    ))}
                  </ol>
                  <p className="text-[10px] text-subtle">
                    参考提纲不唯一，以题干和材料为准。
                  </p>
                </div>
              </details>
            </section>
          ) : null}

          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">下一步</h2>
            {confirmApply ? (
              <div className="mt-2 rounded-[4px] border border-warning/30 bg-warning/10 px-2 py-2 text-[10px] text-muted">
                本题已有提纲内容，确认替换？
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={handleApply}
                    data-shenlun-template-confirm-apply
                    className="rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-1 text-negative"
                  >
                    确认替换
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmApply(false)}
                    className="rounded-[4px] border border-line px-2 py-1 text-muted"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!draft || !questionKey) return;
                  if (hasAnyOutline) setConfirmApply(true);
                  else handleApply();
                }}
                disabled={!draft || !questionKey || !outlineStore.ready}
                data-shenlun-template-apply
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-[5px] border border-accent/40 bg-surface px-3 text-[11px] font-medium text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ClipboardCheck className="size-3" aria-hidden />
                套到本题提纲
              </button>
            )}
            {question ? (
              <Link
                href={`/shenlun/q/${question.paperId}/${question.questionId}`}
                prefetch={false}
                data-shenlun-template-write
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-[5px] border border-line px-3 text-[11px] text-muted hover:text-ink"
              >
                <FileText className="size-3" aria-hidden />
                去写全文
              </Link>
            ) : null}
            {applyMessage ? (
              <p
                role="status"
                className="mt-2 rounded-[4px] border border-positive/30 bg-positive/10 px-2 py-1.5 text-[10px] leading-4 text-positive"
              >
                {applyMessage}
              </p>
            ) : null}

            <div className="mt-3 border-t border-line pt-3">
              <label className="grid gap-1 text-[10px] text-muted">
                模板名称
                <input
                  value={saveName}
                  onChange={(event) => setSaveName(event.target.value)}
                  data-shenlun-template-name
                  placeholder="例如：我的单主题模板 v1"
                  className="min-h-9 rounded-[4px] border border-line bg-surface-2 px-2 text-[12px] text-ink outline-none focus:border-accent/60"
                />
              </label>
              <button
                type="button"
                onClick={handleSave}
                disabled={!draft}
                data-shenlun-template-save
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-[5px] border border-accent/40 bg-accent/10 px-3 text-[11px] font-medium text-accent hover:bg-accent/15 disabled:opacity-40"
              >
                <Save className="size-3" aria-hidden />
                {savedId ? "更新我的模板" : "保存为我的模板"}
              </button>
              {overused ? (
                <div className="mt-2 rounded-[4px] border border-warning/30 bg-warning/10 px-2 py-2 text-[10px] leading-4 text-muted">
                  <p className="font-medium text-warning">该脱模板了</p>
                  <p className="mt-1">
                    这个模板已用 {activeSaved?.useCount} 次；下一次闭卷写，只留 8 问自检。
                  </p>
                  <Link
                    href="/shenlun/essay"
                    prefetch={false}
                    className="mt-1 inline-flex text-accent hover:text-ink"
                  >
                    去 6 道提纲闭卷练 →
                  </Link>
                </div>
              ) : null}
            </div>
          </section>

          {templateStore.storageError ? (
            <p
              role="alert"
              className="rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-1.5 text-[10px] text-negative"
            >
              {templateStore.storageError}
            </p>
          ) : null}
        </aside>
      </div>

      <section className="rounded-card border border-line bg-surface p-4 text-[11px] leading-5 text-subtle">
        <div className="flex flex-wrap items-center gap-2 text-muted">
          <Wand2 className="size-3.5" aria-hidden />
          <span>模板口径</span>
          <span className="text-subtle">
            模板只保证不跑题、有话说；不生成整篇范文，不做 AI 评分。
          </span>
        </div>
        <p className="mt-2">
          「套到本题提纲」只写 `kg:shenlun-essay-outline:v1`，不写 `kg:shenlun:v1`、
          不生成 attempt、不计入作答字数；套完后仍可手动改。
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            href="/shenlun/essay"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            6 道江苏 A 提纲
          </Link>
          <Link
            href="/shenlun/method/slm-14"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            分论点与论证
          </Link>
          <Link
            href="/shenlun/sentences"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            句库
          </Link>
        </div>
      </section>
    </div>
  );
}

function TemplateField({
  field,
  genre,
  template,
  value,
  basis,
  onChange,
  onBasisChange,
  suggestionOpen,
  onToggleSuggestion,
  suggestions,
  onPickSuggestion,
}: {
  field: ShenlunTemplateField;
  genre: ShenlunTemplateGenre;
  template: ShenlunTemplate;
  value: string;
  basis?: string;
  onChange: (value: string) => void;
  onBasisChange?: (value: string) => void;
  suggestionOpen: boolean;
  onToggleSuggestion: () => void;
  suggestions: readonly {
    id: string;
    text: string;
    usage: string;
  }[];
  onPickSuggestion: (text: string) => void;
}) {
  const formula =
    isPointField(field.id)
      ? template.pointPatterns[genre][pointIndex(field.id)]
      : field.formula;
  const isLong = ["thesis", "opening", "ending"].includes(field.id);

  return (
    <div data-shenlun-template-field-wrap={field.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={`template-${field.id}`}
          className="text-[11px] font-medium text-ink"
        >
          {field.label}
          {field.required ? (
            <span className="ml-1 text-[9px] text-accent">必填</span>
          ) : null}
        </label>
        <button
          type="button"
          onClick={onToggleSuggestion}
          data-shenlun-template-suggest={field.id}
          className="inline-flex min-h-7 items-center gap-1 rounded-[4px] border border-line px-1.5 text-[10px] text-muted hover:text-ink"
        >
          {suggestionOpen ? (
            <ChevronUp className="size-3" aria-hidden />
          ) : (
            <ChevronDown className="size-3" aria-hidden />
          )}
          换一句
        </button>
      </div>
      <p className="mt-0.5 text-[10px] leading-4 text-subtle">{formula}</p>
      {isLong ? (
        <textarea
          id={`template-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          data-shenlun-template-field={field.id}
          rows={2}
          placeholder={field.example}
          className="mt-1 w-full resize-y rounded-[5px] border border-line bg-surface-2 px-2 py-1.5 text-[12px] leading-5 text-ink outline-none focus:border-accent/60"
        />
      ) : (
        <input
          id={`template-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          data-shenlun-template-field={field.id}
          placeholder={field.example}
          className="mt-1 min-h-9 w-full rounded-[5px] border border-line bg-surface-2 px-2 text-[12px] text-ink outline-none focus:border-accent/60"
        />
      )}
      <p className="mt-1 text-[10px] leading-4 text-subtle">{field.hint}</p>

      {isPointField(field.id) && onBasisChange ? (
        <input
          value={basis ?? ""}
          onChange={(event) => onBasisChange(event.target.value)}
          data-shenlun-template-basis={field.id}
          placeholder="材料依据（可选）：如 m7-p3 / 材料 7 第 3 段"
          className="mt-1 min-h-8 w-full rounded-[4px] border border-line bg-surface px-2 text-[10px] text-muted outline-none focus:border-accent/60"
        />
      ) : null}

      {suggestionOpen ? (
        <div className="mt-1.5 space-y-1 rounded-[5px] border border-accent/25 bg-accent/5 p-2">
          {suggestions.length === 0 ? (
            <p className="text-[10px] text-subtle">
              句库里暂无匹配；直接按公式写，或去句库扩大筛选。
            </p>
          ) : (
            suggestions.map((sentence) => (
              <button
                key={sentence.id}
                type="button"
                onClick={() => onPickSuggestion(sentence.text)}
                className="block w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-left text-[11px] leading-5 text-muted hover:border-accent/40 hover:text-ink"
              >
                <span className="block">{sentence.text}</span>
                <span className="mt-0.5 block text-[9px] text-subtle">
                  {sentence.usage}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
