"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RotateCcw,
  Wand2,
} from "lucide-react";
import {
  SHENLUN_ESSAY_THEME_TYPES,
  type ShenlunEssayDrill,
} from "@kg/tutorial/shenlun-essay-drills";
import { getShenlunTemplate } from "@kg/tutorial/shenlun-templates";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { useShenlunTemplateStore } from "@/components/shenlun/use-shenlun-template";
import { isShenlunEssayOutlineFilled } from "@/lib/shenlun-essay-outline";
import { shenlunTemplateDraftToOutline } from "@/lib/shenlun-template";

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
  const templateStore = useShenlunTemplateStore();
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [confirmApply, setConfirmApply] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const savedTemplates = templateStore.store.saved;
  const selectedSaved =
    savedTemplates.find((item) => item.id === selectedTemplateId) ?? null;
  const themeType = outline?.themeType ?? "";
  const title = outline?.title ?? "";
  const thesis = outline?.thesis ?? "";
  const points = outline?.points ?? ["", "", ""];
  const hasAnyOutline =
    title.trim().length > 0 ||
    thesis.trim().length > 0 ||
    points.some((point) => point.trim().length > 0);

  const update = (
    patch: Parameters<typeof controller.update>[1],
  ): void => {
    controller.update(questionKey, patch);
    setConfirmClear(false);
    setApplyMessage(null);
  };

  const applyTemplate = (): void => {
    if (!selectedSaved || !controller.ready) return;
    const base = getShenlunTemplate(selectedSaved.templateId);
    if (!base) return;
    const mapped = shenlunTemplateDraftToOutline(base, selectedSaved);
    controller.update(questionKey, {
      themeType: drill?.themeType ?? mapped.themeType,
      title: mapped.title,
      thesis: mapped.thesis,
      points: mapped.points,
    });
    templateStore.incrementUsage(selectedSaved.id);
    setConfirmApply(false);
    setApplyMessage("已套用模板；可继续手改。");
  };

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

          <div className="rounded-[4px] border border-line bg-surface/60 px-2 py-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-[10px] text-subtle">
                <Wand2 className="size-3" aria-hidden />
                套模板（可选）
              </span>
              <Link
                href="/shenlun/template"
                prefetch={false}
                className="text-[10px] text-accent hover:text-ink"
              >
                模板工坊
              </Link>
            </div>
            {!templateStore.ready ? (
              <p className="mt-1 text-[10px] text-subtle">正在读取模板…</p>
            ) : savedTemplates.length === 0 ? (
              <p className="mt-1 text-[10px] leading-4 text-subtle">
                还没有保存的模板；先去模板工坊建一个，再回来套用。
              </p>
            ) : (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <select
                  value={selectedTemplateId}
                  onChange={(event) => {
                    setSelectedTemplateId(event.target.value);
                    setConfirmApply(false);
                    setApplyMessage(null);
                  }}
                  aria-label="选择模板"
                  data-shenlun-outline-template
                  className="min-h-8 min-w-0 flex-1 rounded-[4px] border border-line bg-surface px-1.5 text-[10px] text-ink"
                >
                  <option value="">选择我的模板</option>
                  {savedTemplates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {confirmApply ? (
                  <>
                    <button
                      type="button"
                      onClick={applyTemplate}
                      data-shenlun-outline-template-confirm
                      className="min-h-8 rounded-[4px] border border-negative/40 bg-negative/10 px-2 text-[10px] text-negative"
                    >
                      确认替换
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmApply(false)}
                      className="min-h-8 rounded-[4px] border border-line px-2 text-[10px] text-muted"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedSaved) return;
                      if (hasAnyOutline) setConfirmApply(true);
                      else applyTemplate();
                    }}
                    disabled={!selectedSaved}
                    data-shenlun-outline-template-apply
                    className="min-h-8 rounded-[4px] border border-accent/40 bg-surface px-2 text-[10px] text-accent hover:bg-accent/10 disabled:opacity-40"
                  >
                    套用
                  </button>
                )}
              </div>
            )}
            {applyMessage ? (
              <p role="status" className="mt-1 text-[10px] text-positive">
                {applyMessage}
              </p>
            ) : null}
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
