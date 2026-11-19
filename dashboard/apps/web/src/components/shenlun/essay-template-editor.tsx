"use client";

import { AlertTriangle } from "lucide-react";
import {
  SHENLUN_SENTENCE_THEMES,
  type ShenlunSentence,
  type ShenlunSentenceTheme,
} from "@kg/tutorial/shenlun-sentences";
import type {
  ShenlunTemplate,
  ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";
import {
  TemplateField,
  isShenlunTemplatePointField,
  shenlunTemplatePointIndex,
} from "@/components/shenlun/template-field";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type {
  ShenlunTemplateAnalysis,
  ShenlunTemplateDraft,
} from "@/lib/shenlun-template";

/**
 * 模板编辑器的共享中段（M64.5）
 *
 * standalone 模板工坊与 train 内嵌模板共用：
 * - 句式主题筛选；
 * - 必填 / 可选槽位（TemplateField）；
 * - 实时检查与参考提纲。
 * 壳层仍各自负责骨架列表、保存、套提纲与训练步骤。
 */
export function EssayTemplateFields({
  template,
  draft,
  genre,
  themeFilter,
  onThemeFilterChange,
  suggestionField,
  onToggleSuggestion,
  suggestions,
  onValueChange,
  onBasisChange,
}: {
  template: ShenlunTemplate;
  draft: ShenlunTemplateDraft | null;
  genre: ShenlunTemplateGenre;
  themeFilter: "全部" | ShenlunSentenceTheme;
  onThemeFilterChange: (value: "全部" | ShenlunSentenceTheme) => void;
  suggestionField: string | null;
  onToggleSuggestion: (fieldId: string) => void;
  suggestions: readonly ShenlunSentence[];
  onValueChange: (fieldId: string, value: string) => void;
  onBasisChange: (index: number, value: string) => void;
}) {
  const required = template.fields.filter(
    (field) => !["opening", "ending"].includes(field.id),
  );
  const optional = template.fields.filter((field) =>
    ["opening", "ending"].includes(field.id),
  );

  return (
    <>
      <label className="flex flex-wrap items-center justify-end gap-1 text-2xs text-subtle">
        句式主题
        <select
          value={themeFilter}
          onChange={(event) =>
            onThemeFilterChange(
              event.target.value as "全部" | ShenlunSentenceTheme,
            )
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

      <div className="mt-3 space-y-3">
        {required.map((field) => (
          <TemplateField
            key={field.id}
            field={field}
            genre={genre}
            template={template}
            value={draft?.values[field.id] ?? ""}
            basis={
              isShenlunTemplatePointField(field.id)
                ? draft?.bases[shenlunTemplatePointIndex(field.id)] ?? ""
                : undefined
            }
            onChange={(value) => onValueChange(field.id, value)}
            onBasisChange={
              isShenlunTemplatePointField(field.id)
                ? (value) =>
                    onBasisChange(shenlunTemplatePointIndex(field.id), value)
                : undefined
            }
            suggestionOpen={suggestionField === field.id}
            onToggleSuggestion={() => onToggleSuggestion(field.id)}
            suggestions={suggestions}
            onPickSuggestion={(text) => {
              onValueChange(field.id, text);
              onToggleSuggestion(field.id);
            }}
          />
        ))}
      </div>

      <details className="mt-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
        <summary className="cursor-pointer select-none text-2xs text-muted">
          开头 / 结尾（可选，先保总论点）
        </summary>
        <div className="mt-3 space-y-3">
          {optional.map((field) => (
            <TemplateField
              key={field.id}
              field={field}
              genre={genre}
              template={template}
              value={draft?.values[field.id] ?? ""}
              onChange={(value) => onValueChange(field.id, value)}
              suggestionOpen={suggestionField === field.id}
              onToggleSuggestion={() => onToggleSuggestion(field.id)}
              suggestions={suggestions}
              onPickSuggestion={(text) => {
                onValueChange(field.id, text);
                onToggleSuggestion(field.id);
              }}
            />
          ))}
        </div>
      </details>
    </>
  );
}

export function EssayTemplateLiveCheck({
  analysis,
  draft,
  drill,
}: {
  analysis: ShenlunTemplateAnalysis | null;
  draft: ShenlunTemplateDraft | null;
  drill: ShenlunEssayDrill | null;
}) {
  const keywords = drill
    ? Array.from(
        new Set(
          [drill.keywords.a, drill.keywords.b, drill.keywords.c]
            .flatMap((keyword) => (keyword ?? "").split("/"))
            .map((keyword) => keyword.trim())
            .filter(Boolean),
        ),
      )
    : [];

  return (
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

      {keywords.length > 0 ? (
        <div className="mt-3 space-y-1 text-2xs">
          <p className="text-subtle">题干关键词</p>
          {keywords.map((keyword) => {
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
  );
}

export function EssayTemplateReference({
  drill,
}: {
  drill: ShenlunEssayDrill | null;
}) {
  if (!drill) return null;
  return (
    <section className="rounded-card border border-line bg-surface p-3">
      <details>
        <summary className="cursor-pointer select-none text-2xs font-medium text-ink">
          对照参考提纲
        </summary>
        <div className="mt-2 space-y-1.5 text-2xs leading-5 text-muted">
          <p className="text-xs font-semibold text-ink">{drill.referenceTitle}</p>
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
  );
}
