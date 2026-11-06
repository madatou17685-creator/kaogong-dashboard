"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RotateCcw,
} from "lucide-react";
import {
  SHENLUN_ESSAY_THEME_TYPES,
  type ShenlunEssayDrill,
} from "@kg/tutorial/shenlun-essay-drills";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { isShenlunEssayOutlineFilled } from "@/lib/shenlun-essay-outline";

/**
 * 作文作答前的「先列提纲」步骤（M26）
 *
 * 设计取舍：
 *  - 可选、不阻塞提交：不列提纲也能直接写正文；
 *  - 与 /shenlun/essay 共用 kg:shenlun-essay-outline:v1；
 *  - 不写 kg:shenlun:v1，不生成 attempt，不计入作答字数；
 *  - 不自动判分，只做结构自检。
 */
export function EssayOutlinePanel({
  questionKey,
  drill,
  onStartWriting,
}: {
  questionKey: string;
  drill: ShenlunEssayDrill | null;
  onStartWriting: () => void;
}) {
  const controller = useShenlunEssayOutline();
  const outline = controller.get(questionKey);
  const filled = isShenlunEssayOutlineFilled(outline);
  /**
   * null = 还没手动开合，按 filled 自动决定：
   *  - 未填 → 展开，引导先列；
   *  - 已填 → 收起，避免每次进来都占屏。
   * 手动开合后固定用户选择，不因存储异步回读而弹回。
   */
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? !filled;
  const [confirmClear, setConfirmClear] = useState(false);

  const update = (
    patch: Parameters<typeof controller.update>[1],
  ): void => {
    controller.update(questionKey, patch);
    setConfirmClear(false);
  };

  const themeType = outline?.themeType ?? "";
  const title = outline?.title ?? "";
  const thesis = outline?.thesis ?? "";
  const points = outline?.points ?? ["", "", ""];

  return (
    <section
      data-shenlun-outline
      data-shenlun-outline-question-key={questionKey}
      data-shenlun-outline-open={open ? "true" : "false"}
      className="rounded-[6px] border border-accent/25 bg-accent/5 px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
            <ListChecks className="size-3.5" aria-hidden />
            第一步 · 先列提纲（可选）
            {filled ? (
              <span className="inline-flex items-center gap-0.5 rounded-[3px] border border-accent/30 bg-accent/10 px-1 py-0.5 text-[9px]">
                <Check className="size-2.5" aria-hidden />
                已填
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-[10px] leading-4 text-subtle">
            提纲只存本机，不计入作答字数；不列也能直接写正文。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUserOpen(!open)}
          aria-expanded={open}
          data-shenlun-outline-toggle
          className="inline-flex min-h-8 items-center gap-1 rounded-[4px] border border-line bg-surface px-2 text-[10px] text-muted hover:text-ink"
        >
          {open ? "收起" : filled ? "展开提纲" : "列提纲"}
          {open ? (
            <ChevronUp className="size-3" aria-hidden />
          ) : (
            <ChevronDown className="size-3" aria-hidden />
          )}
        </button>
      </div>

      {open ? (
        <div data-shenlun-outline-body className="mt-3 space-y-2.5">
          {drill && filled ? (
            <p className="rounded-[4px] border border-line bg-surface/70 px-2 py-1.5 text-[10px] leading-4 text-muted">
              自检提示：参考题型 {drill.themeType}；关键词 {drill.keywords.a}
              {drill.keywords.b ? ` / ${drill.keywords.b}` : ""}
              {drill.keywords.c ? ` / ${drill.keywords.c}` : ""}。只作对照，不替代你的判断。
            </p>
          ) : null}

          <label className="grid gap-1 text-[10px] text-muted">
            主题类型
            <select
              value={themeType}
              onChange={(event) => update({ themeType: event.target.value })}
              data-shenlun-outline-field="theme"
              className="min-h-9 rounded-[4px] border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent/60"
            >
              <option value="">未判 / 先不选</option>
              {SHENLUN_ESSAY_THEME_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-[10px] text-muted">
            标题
            <input
              value={title}
              onChange={(event) => update({ title: event.target.value })}
              data-shenlun-outline-field="title"
              placeholder="对策 + 影响；题干关键词别丢"
              className="min-h-9 rounded-[4px] border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent/60"
            />
          </label>

          <label className="grid gap-1 text-[10px] text-muted">
            总论点
            <textarea
              value={thesis}
              onChange={(event) => update({ thesis: event.target.value })}
              data-shenlun-outline-field="thesis"
              rows={2}
              placeholder="一句话：谁通过什么，达到什么；与标题同义"
              className="resize-y rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[12px] leading-5 text-ink outline-none focus:border-accent/60"
            />
          </label>

          {points.map((point, index) => (
            <label
              key={index}
              className="grid gap-1 text-[10px] text-muted"
            >
              分论点 {index + 1}
              <input
                value={point}
                onChange={(event) => {
                  const next = [...points] as [string, string, string];
                  next[index] = event.target.value;
                  update({ points: next });
                }}
                data-shenlun-outline-field={`point-${index + 1}`}
                placeholder={
                  index === 0
                    ? "第一条：从题干或材料来的对策 / 影响"
                    : "与上一条同一句式，不重复"
                }
                className="min-h-9 rounded-[4px] border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent/60"
              />
            </label>
          ))}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setUserOpen(false);
                onStartWriting();
              }}
              data-shenlun-outline-start
              className="inline-flex min-h-9 items-center gap-1 rounded-[5px] border border-accent/40 bg-surface px-3 text-[11px] font-medium text-accent hover:bg-accent/10"
            >
              开始写正文
            </button>
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    controller.clear(questionKey);
                    setConfirmClear(false);
                    setUserOpen(true);
                  }}
                  data-shenlun-outline-clear-confirm
                  className="inline-flex min-h-9 items-center rounded-[5px] border border-negative/40 bg-negative/10 px-2.5 text-[10px] text-negative"
                >
                  确认清空
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-9 items-center rounded-[5px] border border-line px-2.5 text-[10px] text-muted"
                >
                  取消
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                data-shenlun-outline-clear
                className="inline-flex min-h-9 items-center gap-1 rounded-[5px] border border-line px-2.5 text-[10px] text-muted hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                清空
              </button>
            )}
          </div>

          {controller.storageError ? (
            <p
              role="alert"
              className="rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-1 text-[10px] text-negative"
            >
              {controller.storageError}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-1.5 text-[10px] leading-4 text-subtle">
          {filled
            ? `已列提纲：${title || "（标题未填）"}`
            : "尚未列提纲；建议先定标题、总论点和 3 个分论点。"}
        </p>
      )}
    </section>
  );
}
