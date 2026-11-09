"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import type {
  ShenlunTemplate,
  ShenlunTemplateField,
  ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";

export const SHENLUN_TEMPLATE_POINT_IDS = [
  "point-1",
  "point-2",
  "point-3",
] as const;

export function isShenlunTemplatePointField(
  id: string,
): id is (typeof SHENLUN_TEMPLATE_POINT_IDS)[number] {
  return (SHENLUN_TEMPLATE_POINT_IDS as readonly string[]).includes(id);
}

export function shenlunTemplatePointIndex(id: string): number {
  return SHENLUN_TEMPLATE_POINT_IDS.indexOf(
    id as (typeof SHENLUN_TEMPLATE_POINT_IDS)[number],
  );
}

/** 模板工坊与训练页共用的单槽位编辑器。 */
export function TemplateField({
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
  const formula = isShenlunTemplatePointField(field.id)
    ? template.pointPatterns[genre][shenlunTemplatePointIndex(field.id)]
    : field.formula;
  const isLong = ["thesis", "opening", "ending"].includes(field.id);

  return (
    <div data-shenlun-template-field-wrap={field.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={`template-${field.id}`}
          className="text-2xs font-medium text-ink"
        >
          {field.label}
          {field.required ? (
            <span className="ml-1 text-2xs text-accent">必填</span>
          ) : null}
        </label>
        <button
          type="button"
          onClick={onToggleSuggestion}
          data-shenlun-template-suggest={field.id}
          className="inline-flex min-h-7 items-center gap-1 rounded-md border border-line px-1.5 text-2xs text-muted hover:text-ink"
        >
          {suggestionOpen ? (
            <ChevronUp className="size-3" aria-hidden />
          ) : (
            <ChevronDown className="size-3" aria-hidden />
          )}
          换一句
        </button>
      </div>
      <p className="mt-0.5 text-2xs leading-4 text-subtle">{formula}</p>
      {isLong ? (
        <textarea
          id={`template-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          data-shenlun-template-field={field.id}
          rows={2}
          placeholder={field.example}
          className="mt-1 w-full resize-y rounded-md border border-line bg-surface-2 px-2 py-1.5 text-xs leading-5 text-ink outline-none focus:border-accent/60"
        />
      ) : (
        <input
          id={`template-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          data-shenlun-template-field={field.id}
          placeholder={field.example}
          className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface-2 px-2 text-xs text-ink outline-none focus:border-accent/60"
        />
      )}
      <p className="mt-1 text-2xs leading-4 text-subtle">{field.hint}</p>

      {isShenlunTemplatePointField(field.id) && onBasisChange ? (
        <input
          value={basis ?? ""}
          onChange={(event) => onBasisChange(event.target.value)}
          data-shenlun-template-basis={field.id}
          placeholder="材料依据（可选）：如 m7-p3 / 材料 7 第 3 段"
          className="mt-1 min-h-8 w-full rounded-md border border-line bg-surface px-2 text-2xs text-muted outline-none focus:border-accent/60"
        />
      ) : null}

      {suggestionOpen ? (
        <div className="mt-1.5 space-y-1 rounded-md border border-accent/25 bg-accent/5 p-2">
          {suggestions.length === 0 ? (
            <p className="text-2xs text-subtle">
              句库里暂无匹配；直接按公式写，或去句库扩大筛选。
            </p>
          ) : (
            suggestions.map((sentence) => (
              <button
                key={sentence.id}
                type="button"
                onClick={() => onPickSuggestion(sentence.text)}
                className="block w-full rounded-md border border-line bg-surface px-2 py-1.5 text-left text-2xs leading-5 text-muted hover:border-accent/40 hover:text-ink"
              >
                <span className="block">{sentence.text}</span>
                <span className="mt-0.5 block text-2xs text-subtle">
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
