"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Sparkles, X } from "lucide-react";
import { extractCandidateGoldSentences } from "@/lib/shenlun-review-helpers";
import { cn } from "@/lib/cn";

const GOLD_THEMES = [
  "二稿金句",
  "开头/结尾",
  "分论点句",
  "规范概括",
  "过渡分析",
  "对策落地",
] as const;

function stableGoldAssetId(questionKey: string, text: string): string {
  const input = `${questionKey}|${text.trim()}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const safeKey = questionKey.replace(/[^a-zA-Z0-9-]/gu, "-");
  return `gold-${safeKey}-${(h >>> 0).toString(16)}`;
}

export function ReviewGoldSentencePicker({
  questionKey,
  questionTitle,
  answerText,
  sourceMode,
  collectedTexts,
  onCollected,
  onClose,
}: {
  questionKey: string;
  questionTitle: string;
  answerText: string;
  sourceMode: string;
  collectedTexts: ReadonlySet<string>;
  onCollected: (sentence: string) => void;
  onClose: () => void;
}) {
  const candidates = useMemo(
    () => extractCandidateGoldSentences(answerText, 12),
    [answerText],
  );
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [customText, setCustomText] = useState(candidates[0] ?? "");
  const [title, setTitle] = useState(
    (candidates[0] ?? "").slice(0, 18) || questionTitle.slice(0, 18),
  );
  const [theme, setTheme] = useState<string>("二稿金句");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSavedText, setJustSavedText] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const trimmed = customText.trim();
  const isAlreadyCollected = Boolean(trimmed && collectedTexts.has(trimmed));

  const handlePickCandidate = (sentence: string, idx: number) => {
    setSelectedIdx(idx);
    setCustomText(sentence);
    setTitle(sentence.slice(0, 18));
    setSaveError(null);
    setJustSavedText(null);
  };

  const handleSubmit = async () => {
    if (trimmed.length < 6 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsertEssayAsset",
          id: stableGoldAssetId(questionKey, trimmed),
          kind: "custom_material",
          title: title.trim() || trimmed.slice(0, 18),
          theme,
          payloadJson: JSON.stringify({
            text: trimmed,
            sourceQuestionKey: questionKey,
            sourceMode,
          }),
        }),
      });
      if (!res.ok) {
        setSaveError(`保存失败（HTTP ${res.status}），请稍后重试。`);
        return;
      }
      onCollected(trimmed);
      setJustSavedText(trimmed);
    } catch {
      setSaveError("网络异常，未能保存到个人闪卡库。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gold-picker-title"
      data-gold-sentence-picker
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="riso-card flex max-h-[calc(100vh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden bg-surface">
        <div className="flex items-center justify-between gap-3 border-b-2 border-line-strong bg-surface-2 px-4 py-3 sm:px-5">
          <div className="min-w-0 space-y-0.5">
            <h2
              id="gold-picker-title"
              className="flex items-center gap-1.5 font-display text-sm font-bold text-ink sm:text-base"
            >
              <Sparkles className="size-4 shrink-0 text-mark" aria-hidden />
              从{sourceMode === "revision" ? "二稿" : "答卷"}一键收金句入卡
            </h2>
            <p className="truncate text-2xs text-subtle">{questionTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭收金句弹窗"
            className="riso-tool tap-control inline-flex size-9 shrink-0 items-center justify-center text-ink hover:bg-surface"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 text-xs">
          {candidates.length > 0 ? (
            <div className="space-y-2">
              <p className="text-2xs font-bold text-ink">
                点击勾选候选句子（自动过滤过短句与占位符，最多展示 12 条）：
              </p>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {candidates.map((sentence, idx) => {
                  const picked = selectedIdx === idx && trimmed === sentence;
                  const saved = collectedTexts.has(sentence);
                  return (
                    <button
                      key={`${idx}-${sentence.slice(0, 12)}`}
                      type="button"
                      data-gold-candidate={idx}
                      onClick={() => handlePickCandidate(sentence, idx)}
                      className={cn(
                        "flex w-full items-start justify-between gap-2 rounded-control border p-2.5 text-left text-xs leading-5 transition-colors",
                        picked
                          ? "border-line-strong bg-riso-butter/45 font-medium text-ink"
                          : "border-line bg-surface-2/50 text-ink/90 hover:bg-surface-2",
                      )}
                    >
                      <span className="min-w-0 flex-1">{sentence}</span>
                      {saved ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-positive/15 px-2 py-0.5 text-[11px] font-semibold text-positive">
                          <Check className="size-3" aria-hidden />
                          已收录
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="rounded-control border border-line bg-surface-2/60 p-3 text-2xs text-muted">
              当前稿件未能自动切分出合适长度的句子，你也可以直接在下方输入或粘贴自写金句。
            </p>
          )}

          <div className="space-y-3 border-t border-line pt-3">
            <label className="block space-y-1">
              <span className="text-2xs font-bold text-ink">
                精修后收入卡片的正文（可微调删赘字）
              </span>
              <textarea
                rows={3}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setSaveError(null);
                  setJustSavedText(null);
                }}
                placeholder="输入或编辑要收入个人闪卡的好句…"
                className="w-full rounded-control border border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink placeholder:text-subtle"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-2xs font-bold text-ink">卡片标题</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="简短标题，便于闪卡检索"
                  className="w-full rounded-control border border-line bg-surface px-2.5 py-2 text-xs text-ink placeholder:text-subtle"
                />
              </label>

              <div className="space-y-1">
                <span className="block text-2xs font-bold text-ink">
                  分类标签
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {GOLD_THEMES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={theme === t}
                      onClick={() => setTheme(t)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        theme === t
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {saveError ? (
            <p className="rounded-control border border-negative/40 bg-negative/10 px-3 py-2 text-2xs font-semibold text-negative">
              {saveError}
            </p>
          ) : null}

          {justSavedText ? (
            <div
              data-gold-saved-notice
              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive/10 px-3 py-2 text-2xs"
            >
              <span className="inline-flex items-center gap-1 font-semibold text-positive">
                <Check className="size-3.5" aria-hidden />
                已收入你的个人闪卡库！
              </span>
              <Link
                href="/shenlun/arsenal?mode=flashcard&tab=mine"
                onClick={onClose}
                className="font-bold text-accent hover:underline"
              >
                去个人闪卡库复习 →
              </Link>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/60 px-4 py-3 sm:px-5">
          <Link
            href="/shenlun/arsenal?mode=flashcard&tab=mine"
            onClick={onClose}
            className="text-2xs font-medium text-muted hover:text-ink hover:underline"
          >
            查看个人闪卡库 →
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="riso-tool tap-control min-h-10 px-3.5 py-1.5 text-xs font-medium text-ink"
            >
              关闭
            </button>
            <button
              type="button"
              data-gold-save-confirm
              disabled={trimmed.length < 6 || saving}
              onClick={() => void handleSubmit()}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
            >
              {isAlreadyCollected ? (
                <>
                  <Check className="size-3.5" aria-hidden />
                  {saving ? "更新中…" : "已在闪卡库（点此更新）"}
                </>
              ) : (
                <>
                  <Plus className="size-3.5" aria-hidden />
                  {saving ? "收录中…" : "一键收入个人闪卡"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
