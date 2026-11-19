"use client";

import { SHENLUN_ESSAY_THEME_TYPES } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { cn } from "@/lib/cn";

export interface EssayOutlineValues {
  themeType: string;
  title: string;
  thesis: string;
  points: [string, string, string];
}

export type EssayOutlinePatch = Partial<EssayOutlineValues>;

function fieldAttr(
  variant: "card" | "panel",
  field: string,
): Record<string, string> {
  return variant === "card"
    ? { "data-shenlun-essay-field": field }
    : { "data-shenlun-outline-field": field };
}

/**
 * 大作文提纲的五个字段（M64.5）
 *
 * /shenlun/essay 的题卡与作答页「先列提纲」共用；只负责字段渲染，
 * 存储、清空、套模板与参考对照仍由各容器负责。
 */
export function EssayOutlineFields({
  values,
  onChange,
  variant,
  drill = null,
  filled = false,
}: {
  values: EssayOutlineValues;
  onChange: (patch: EssayOutlinePatch) => void;
  variant: "card" | "panel";
  drill?: ShenlunEssayDrill | null;
  filled?: boolean;
}) {
  const card = variant === "card";
  const labelClass = card ? "text-xs text-muted" : "text-2xs text-muted";
  const controlClass = card
    ? "min-h-10 rounded-md border border-line bg-surface-2 px-2 text-[13px] text-ink focus:border-accent/60"
    : "min-h-9 rounded-md border border-line bg-surface px-2 text-[12px] text-ink focus:border-accent/60";
  const textareaClass = card
    ? "resize-y rounded-md border border-line bg-surface-2 px-2 py-1.5 text-[13px] leading-6 text-ink focus:border-accent/60"
    : "resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[12px] leading-5 text-ink focus:border-accent/60";

  return (
    <div className={cn("grid", card ? "gap-3" : "gap-2.5")}>
      {!card && drill && filled ? (
        <p className="rounded-md border border-line bg-surface/70 px-2 py-1.5 text-2xs leading-4 text-muted">
          自检提示：参考题型 {drill.themeType}；关键词 {drill.keywords.a}
          {drill.keywords.b ? ` / ${drill.keywords.b}` : ""}
          {drill.keywords.c ? ` / ${drill.keywords.c}` : ""}。只作对照，不替代你的判断。
        </p>
      ) : null}

      <label className={cn("grid gap-1", labelClass)}>
        主题类型
        <select
          value={values.themeType}
          onChange={(event) => onChange({ themeType: event.target.value })}
          {...fieldAttr(variant, "theme")}
          className={controlClass}
        >
          <option value="">未判 / 先不选</option>
          {SHENLUN_ESSAY_THEME_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>

      <label className={cn("grid gap-1", labelClass)}>
        标题
        <input
          value={values.title}
          onChange={(event) => onChange({ title: event.target.value })}
          {...fieldAttr(variant, "title")}
          placeholder={
            card
              ? "用题干关键词，写成「对策 + 影响」"
              : "对策 + 影响；题干关键词别丢"
          }
          className={controlClass}
        />
      </label>

      <label className={cn("grid gap-1", labelClass)}>
        总论点
        <textarea
          value={values.thesis}
          onChange={(event) => onChange({ thesis: event.target.value })}
          {...fieldAttr(variant, "thesis")}
          rows={2}
          placeholder="一句话：谁通过什么，达到什么；与标题同义"
          className={textareaClass}
        />
      </label>

      {values.points.map((point, index) => (
        <label key={index} className={cn("grid gap-1", labelClass)}>
          分论点 {index + 1}
          <input
            value={point}
            onChange={(event) => {
              const next = [...values.points] as [string, string, string];
              next[index] = event.target.value;
              onChange({ points: next });
            }}
            {...fieldAttr(variant, `point-${index + 1}`)}
            placeholder={
              index === 0
                ? "第一条：从题干或材料来的对策 / 影响"
                : "与上一条同一句式，不重复"
            }
            className={controlClass}
          />
        </label>
      ))}
    </div>
  );
}
