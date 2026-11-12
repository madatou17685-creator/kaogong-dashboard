"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
} from "lucide-react";
import {
  SHENLUN_TEMPLATE_GENRES,
  SHENLUN_TEMPLATES,
  shenlunTemplateIdForThemeType,
  type ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_THEMES,
  type ShenlunSentenceTheme,
} from "@kg/tutorial/shenlun-sentences";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { shenlunProvinceLabel } from "@/lib/shenlun-province";
import { EssayTrainQuestionPicker } from "@/components/shenlun/essay-train-question-picker";
import { TemplateField } from "@/components/shenlun/template-field";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { useShenlunTemplateStore } from "@/components/shenlun/use-shenlun-template";
import {
  analyzeShenlunTemplateDraft,
  createShenlunTemplateDraft,
  shenlunTemplateDraftKey,
  shenlunTemplateDraftToOutline,
  type ShenlunTemplateDraft,
} from "@/lib/shenlun-template";
import type {
  ShenlunEssayTrainQuestionView,
} from "@/lib/shenlun-essay-view";
import type { ShenlunEssayTrainStoreV1 } from "@/lib/shenlun-essay-train";
import { cn } from "@/lib/cn";

export function EssayTrainTemplatePanel({
  questions,
  drills,
  question,
  drill,
  questionKey,
  store,
  onSelect,
  onGoWrite,
}: {
  questions: readonly ShenlunEssayTrainQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  question: ShenlunEssayTrainQuestionView;
  drill: ShenlunEssayDrill;
  questionKey: string;
  store: ShenlunEssayTrainStoreV1;
  onSelect: (questionKey: string) => void;
  onGoWrite: () => void;
}) {
  const templateStore = useShenlunTemplateStore();
  const outlineStore = useShenlunEssayOutline();
  const suggestedTemplateId =
    shenlunTemplateIdForThemeType(drill.themeType) ??
    SHENLUN_TEMPLATES[0]?.templateId ??
    "";
  const [templateId, setTemplateId] = useState(suggestedTemplateId);
  const [draft, setDraft] = useState<ShenlunTemplateDraft | null>(null);
  const [genre, setGenre] = useState<ShenlunTemplateGenre>(drill.genre);
  const [themeFilter, setThemeFilter] = useState<"全部" | ShenlunSentenceTheme>(
    "全部",
  );
  const [suggestionField, setSuggestionField] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const loadedKeyRef = useRef<string | null>(null);

  const template = useMemo(
    () =>
      SHENLUN_TEMPLATES.find((item) => item.templateId === templateId) ??
      SHENLUN_TEMPLATES[0] ??
      null,
    [templateId],
  );
  const draftKey =
    template && questionKey
      ? shenlunTemplateDraftKey(template.templateId, questionKey)
      : "";

  // 题目或骨架切换时，读取对应草稿；第一次进入用本题推荐文体。
  useEffect(() => {
    if (!templateStore.ready || !template || !draftKey) return;
    if (loadedKeyRef.current === draftKey) return;
    const stored = templateStore.getDraft(draftKey);
    const next =
      stored ?? {
        ...createShenlunTemplateDraft(template, questionKey),
        genre: drill.genre,
      };
    setDraft(next);
    setGenre(next.genre);
    setSuggestionField(null);
    setConfirmApply(false);
    setApplyMessage(null);
    loadedKeyRef.current = draftKey;
  }, [draftKey, drill.genre, questionKey, template, templateStore]);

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

  const changeGenre = (nextGenre: ShenlunTemplateGenre): void => {
    setGenre(nextGenre);
    updateDraft({ genre: nextGenre });
  };

  const selectTemplate = (nextTemplateId: string): void => {
    if (nextTemplateId === templateId) return;
    setTemplateId(nextTemplateId);
    loadedKeyRef.current = null;
    setDraft(null);
    setConfirmApply(false);
    setApplyMessage(null);
  };

  const analysis = useMemo(() => {
    if (!template || !draft) return null;
    const keywords = [drill.keywords.a, drill.keywords.b, drill.keywords.c].filter(
      (item): item is string => Boolean(item && item.trim()),
    );
    return analyzeShenlunTemplateDraft({ template, draft, keywords });
  }, [draft, drill.keywords, template]);

  const suggestions = useMemo(() => {
    if (!suggestionField || !template) return [];
    const field = template.fields.find((item) => item.id === suggestionField);
    if (!field) return [];
    return SHENLUN_SENTENCES.filter((sentence) => {
      if (!field.sentenceCategories.includes(sentence.category)) return false;
      if (themeFilter !== "全部" && !sentence.themes.includes(themeFilter)) {
        return false;
      }
      return true;
    }).slice(0, 4);
  }, [suggestionField, template, themeFilter]);

  const outline = outlineStore.get(questionKey);
  const hasAnyOutline = Boolean(
    outline &&
      (outline.title.trim().length > 0 ||
        outline.thesis.trim().length > 0 ||
        outline.points.some((point) => point.trim().length > 0)),
  );

  const handleApply = (): void => {
    if (!draft || !template || !outlineStore.ready) return;
    const mapped = shenlunTemplateDraftToOutline(template, draft);
    outlineStore.update(questionKey, {
      themeType: drill.themeType,
      title: mapped.title,
      thesis: mapped.thesis,
      points: mapped.points,
    });
    setConfirmApply(false);
    setApplyMessage("已套到本题提纲；可以继续修改，或去上手写。");
  };

  const requiredFields = template
    ? template.fields.filter((field) => !["opening", "ending"].includes(field.id))
    : [];
  const optionalFields = template
    ? template.fields.filter((field) => ["opening", "ending"].includes(field.id))
    : [];

  if (!template) {
    return (
      <section className="rounded-card border border-line bg-surface p-5 text-sm text-muted">
        模板数据未加载。
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <section className="rounded-card border border-line bg-surface p-4">
        <EssayTrainQuestionPicker
          questions={questions}
          drills={drills}
          questionKey={questionKey}
          store={store}
          onSelect={onSelect}
        />
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-2xs text-subtle">
            {question.year} 年 · {shenlunProvinceLabel(drill.province)} {question.questionId.toUpperCase()} · 填模板
          </p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              先选骨架，再把 7 个槽位换成题干和材料
            </h2>
            <span className="rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-2xs text-accent">
              本题建议：{drill.themeType} · {drill.genre}
            </span>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">
            模板只保证不跑题、有话说；分论点论证才决定档次。模板不是整篇范文。
          </p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-2xs text-muted">
            骨架
            <select
              value={templateId}
              onChange={(event) => selectTemplate(event.target.value)}
              data-shenlun-essay-train-template
              className="min-h-10 rounded-md border border-line bg-surface-2 px-2 text-xs text-ink outline-none focus:border-accent/60"
            >
              {SHENLUN_TEMPLATES.map((item) => (
                <option key={item.templateId} value={item.templateId}>
                  {item.name} · {item.themeType}
                </option>
              ))}
            </select>
            {templateId !== suggestedTemplateId ? (
              <button
                type="button"
                onClick={() => selectTemplate(suggestedTemplateId)}
                className="justify-self-start text-2xs text-accent underline decoration-line underline-offset-4 hover:text-ink"
              >
                用本题建议的骨架
              </button>
            ) : (
              <span className="text-2xs text-positive">已选对应骨架</span>
            )}
          </label>
          <div className="grid gap-1 text-2xs text-muted">
            文体
            <div className="flex flex-wrap gap-1.5">
              {SHENLUN_TEMPLATE_GENRES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => changeGenre(item)}
                  aria-pressed={genre === item}
                  data-shenlun-essay-train-genre={item}
                  className={cn(
                    "min-h-9 rounded-md border px-2.5 text-xs transition-colors",
                    genre === item
                      ? "border-accent/40 bg-accent/10 text-accent"
                      : "border-line bg-surface-2/50 text-muted hover:text-ink",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
            <p className="text-2xs leading-4 text-subtle">{drill.genreReason}</p>
          </div>
        </div>
        {applyMessage ? (
          <p
            role="status"
            className="mt-2 rounded-md border border-positive/30 bg-positive/10 px-2 py-1.5 text-2xs text-positive"
          >
            {applyMessage}
          </p>
        ) : null}
        {outlineStore.storageError ? (
          <p
            role="alert"
            className="mt-2 rounded-md border border-negative/40 bg-negative/10 px-2 py-1.5 text-2xs text-negative"
          >
            {outlineStore.storageError}
          </p>
        ) : null}
      </section>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <section className="rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-2xs tracking-wide text-accent">
              {template.name} · {template.summary}
            </p>
            <label className="flex items-center gap-1 text-2xs text-subtle">
              句式主题
              <select
                value={themeFilter}
                onChange={(event) =>
                  setThemeFilter(event.target.value as "全部" | ShenlunSentenceTheme)
                }
                className="min-h-8 rounded-md border border-line bg-surface-2 px-1.5 text-2xs text-ink"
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
            {requiredFields.map((field) => (
              <TemplateField
                key={field.id}
                field={field}
                genre={genre}
                template={template}
                value={draft?.values[field.id] ?? ""}
                basis={
                  field.id === "point-1"
                    ? draft?.bases[0]
                    : field.id === "point-2"
                      ? draft?.bases[1]
                      : field.id === "point-3"
                        ? draft?.bases[2]
                        : undefined
                }
                onChange={(value) => setValue(field.id, value)}
                onBasisChange={
                  field.id === "point-1"
                    ? (value) => setBasis(0, value)
                    : field.id === "point-2"
                      ? (value) => setBasis(1, value)
                      : field.id === "point-3"
                        ? (value) => setBasis(2, value)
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

          <details className="mt-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
            <summary className="cursor-pointer select-none text-2xs text-muted">
              开头 / 结尾（可选，先保总论点）
            </summary>
            <div className="mt-3 space-y-3">
              {optionalFields.map((field) => (
                <TemplateField
                  key={field.id}
                  field={field}
                  genre={genre}
                  template={template}
                  value={draft?.values[field.id] ?? ""}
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

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Link
              href={`/shenlun/template?question=${encodeURIComponent(questionKey)}`}
              prefetch={false}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
            >
              打开完整模板工坊
              <ExternalLink className="size-3" aria-hidden />
            </Link>
            <span className="text-2xs text-subtle">
              草稿自动保存在本机；与完整模板工坊共用。
            </span>
          </div>
        </section>

        <aside className="space-y-3">
          <section className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">实时检查</h2>
              <span className="text-2xs num text-subtle">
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

            <div className="mt-3 space-y-1 text-2xs">
              <p className="text-subtle">题干关键词</p>
              {Array.from(
                new Set(
                  [drill.keywords.a, drill.keywords.b, drill.keywords.c]
                    .flatMap((keyword) => (keyword ?? "").split("/"))
                    .map((keyword) => keyword.trim())
                    .filter(Boolean),
                ),
              ).map((keyword) => {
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

            {analysis && analysis.warnings.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {analysis.warnings.map((warning) => (
                  <li
                    key={warning}
                    className="flex gap-1.5 rounded-md border border-warning/30 bg-warning/10 px-2 py-1.5 text-2xs leading-4 text-muted"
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
              <p className="mt-3 rounded-md border border-positive/30 bg-positive/10 px-2 py-1.5 text-2xs text-positive">
                必填项已填完；下一步对照参考提纲，再套到真题。
              </p>
            ) : null}

            <p className="mt-2 text-2xs leading-4 text-subtle">
              只做提示，不评分；「已填」不等于「写得好」。
            </p>
          </section>

          <section className="rounded-card border border-line bg-surface p-3">
            <details>
              <summary className="cursor-pointer select-none text-2xs font-medium text-ink">
                对照参考提纲
              </summary>
              <div className="mt-2 space-y-1.5 text-2xs leading-5 text-muted">
                <p className="text-xs font-semibold text-ink">
                  {drill.referenceTitle}
                </p>
                <p>{drill.referenceThesis}</p>
                <ol className="space-y-1">
                  {drill.referencePoints.map((point, index) => (
                    <li key={point.text}>
                      <span className="mr-1 num text-subtle">{index + 1}.</span>
                      {point.text}
                    </li>
                  ))}
                </ol>
                <p className="text-2xs text-subtle">
                  参考提纲不唯一，以题干和材料为准。
                </p>
              </div>
            </details>
          </section>

          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">下一步</h2>
            {confirmApply ? (
              <div className="mt-2 rounded-md border border-warning/30 bg-warning/10 px-2 py-2 text-2xs text-muted">
                本题已有提纲内容，确认替换？
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={handleApply}
                    data-shenlun-essay-train-confirm-apply
                    className="rounded-md border border-negative/40 bg-negative/10 px-2 py-1 text-negative"
                  >
                    确认替换
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmApply(false)}
                    className="rounded-md border border-line px-2 py-1 text-muted"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!draft) return;
                  if (hasAnyOutline) setConfirmApply(true);
                  else handleApply();
                }}
                disabled={!draft || !outlineStore.ready}
                data-shenlun-essay-train-apply
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-accent/40 bg-surface px-3 text-2xs font-medium text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ClipboardCheck className="size-3.5" aria-hidden />
                套到本题提纲
              </button>
            )}
            <button
              type="button"
              onClick={onGoWrite}
              className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-line px-3 text-2xs text-muted hover:text-ink"
            >
              <FileText className="size-3.5" aria-hidden />
              去上手写
              <ArrowRight className="size-3" aria-hidden />
            </button>
            {outline?.title ? (
              <p className="mt-2 flex items-start gap-1 text-2xs leading-4 text-positive">
                <CheckCircle2 className="mt-0.5 size-3 shrink-0" aria-hidden />
                提纲已有标题；写作页会检查 5 个字段是否填完。
              </p>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
