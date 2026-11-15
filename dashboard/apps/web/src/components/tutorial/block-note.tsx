"use client";

import { useEffect, useRef, useState } from "react";
import { NotebookPen } from "lucide-react";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/**
 * 通用块级笔记（T9.10 / M35.2）：纯文本，存 progress.notes[blockId]
 *
 * 默认透明，block 包裹层的 group-hover / group-focus-within 才显示；
 * 已保存常显。@media (hover:none) 由 reader.css 常显并放大到 44px。
 * inline 用于 section-heading / 有标题的 prose：按钮放在标题行右端，不压正文。
 */
export function BlockNote({
  blockId,
  inline = false,
}: {
  blockId: string;
  inline?: boolean;
}) {
  const { progress, setNote } = useTutorialProgress();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const saved = progress.notes[blockId]?.text ?? "";
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) textareaRef.current?.focus();
  }, [open]);

  const closePanel = () => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const openPanel = () => {
    setDraft(saved);
    setOpen(true);
  };

  return (
    <div
      data-block-note
      className={cn("z-20", inline ? "relative shrink-0" : "absolute right-1 top-1")}
    >
      <button
        ref={triggerRef}
        type="button"
        data-block-note-trigger
        data-saved={saved ? "true" : "false"}
        onClick={(event) => {
          event.stopPropagation();
          openPanel();
        }}
        aria-label={saved ? "编辑块笔记" : "添加块笔记"}
        title={saved ? "编辑笔记" : "添加笔记"}
        className={cn(
          "block-note-trigger relative inline-flex size-8 items-center justify-center rounded-lg text-subtle hover:bg-surface-2 hover:text-ink",
          saved ? "text-accent" : "",
        )}
      >
        <NotebookPen className="size-3.5" aria-hidden />
        {saved ? (
          <span
            className="absolute right-1 top-1 size-1.5 rounded-full bg-accent"
            aria-hidden
          />
        ) : null}
      </button>

      {open ? (
        <div
          className="absolute right-0 top-full z-30 mt-1 w-[min(18rem,calc(100vw-2rem))] rounded-card border border-line bg-canvas p-2 shadow-none"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closePanel();
            }
          }}
        >
          <label className="text-xs text-subtle" htmlFor={`note-${blockId}`}>
            块笔记（仅本地）
          </label>
          <textarea
            ref={textareaRef}
            id={`note-${blockId}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={4}
            placeholder="写下这一块的思路、易错点…"
            className="mt-1 w-full resize-y rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] leading-6 text-ink placeholder:text-subtle"
          />
          <div className="mt-1.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={closePanel}
              className="rounded-md px-2 py-1 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                setNote(blockId, draft);
                closePanel();
              }}
              className="rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs text-accent"
            >
              保存
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
