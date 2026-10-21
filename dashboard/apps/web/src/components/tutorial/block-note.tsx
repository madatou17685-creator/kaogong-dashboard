"use client";

import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/** 通用块级笔记（T9.10）：纯文本，存 progress.notes[blockId] */
export function BlockNote({ blockId }: { blockId: string }) {
  const { progress, setNote } = useTutorialProgress();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const saved = progress.notes[blockId]?.text ?? "";

  const openPanel = () => {
    setDraft(saved);
    setOpen(true);
  };

  return (
    <div className="absolute right-1 top-1 z-20">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          openPanel();
        }}
        aria-label={saved ? "编辑块笔记" : "添加块笔记"}
        title={saved ? "编辑笔记" : "添加笔记"}
        className={cn(
          "relative inline-flex size-7 items-center justify-center rounded-[6px] text-subtle hover:bg-surface-2 hover:text-ink",
          saved ? "text-accent" : "opacity-60 hover:opacity-100",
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
          className="absolute right-0 top-8 w-[min(18rem,calc(100vw-2rem))] rounded-card border border-line bg-canvas p-2 shadow-none"
          onClick={(event) => event.stopPropagation()}
        >
          <label className="text-[11px] text-subtle" htmlFor={`note-${blockId}`}>
            块笔记（仅本地）
          </label>
          <textarea
            id={`note-${blockId}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={4}
            placeholder="写下这一块的思路、易错点…"
            className="mt-1 w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px] leading-6 text-ink placeholder:text-subtle"
          />
          <div className="mt-1.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-[4px] px-2 py-1 text-[11px] text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                setNote(blockId, draft);
                setOpen(false);
              }}
              className="rounded-[4px] border border-accent/30 bg-accent/10 px-2 py-1 text-[11px] text-accent"
            >
              保存
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
