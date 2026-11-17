"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, X } from "lucide-react";
import { getTutorialCheatsheet } from "@/lib/tutorial-cheatsheet";

/**
 * 知识速查抽屉（M41）
 *
 * 只读静态速查表；不写进度、不查数据库。Esc / 点遮罩 / 关闭按钮都能退出，
 * 关闭后焦点回到触发按钮。
 */
export function CheatsheetDrawer({ tutorialKey }: { tutorialKey: string }) {
  const sections = getTutorialCheatsheet(tutorialKey);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => closeRef.current?.focus());
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
        return;
      }
      // 抽屉里只有关闭按钮可聚焦；Tab 留在对话框内，不跑到页面背景
      if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (sections.length === 0) return null;

  const close = () => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-cheatsheet-trigger
        className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-1 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        title="知识速查"
      >
        <BookOpen className="size-3" aria-hidden />
        <span className="hidden xl:inline">速查</span>
      </button>

      {mounted && open
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex justify-end bg-ink/35 sm:p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) close();
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="知识速查"
                data-cheatsheet
                className="flex h-full w-full max-w-xl flex-col border border-line bg-canvas sm:max-h-[calc(100dvh-2rem)] sm:rounded-card"
              >
                <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <p className="catalog-no text-2xs text-subtle">知识速查</p>
                    <h2 className="mt-0.5 text-sm font-semibold text-ink">
                      把规则压成一页
                    </h2>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    onClick={close}
                    aria-label="关闭速查"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-control border border-line text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                  <div className="space-y-3">
                    {sections.map((section) => (
                      <section
                        key={section.id}
                        className="rounded-card border border-line bg-surface p-3"
                      >
                        <h3 className="text-xs font-semibold text-ink">
                          {section.title}
                        </h3>
                        <dl className="mt-2 divide-y divide-line">
                          {section.rows.map((row, index) => (
                            <div
                              key={`${section.id}-${index}`}
                              className="grid gap-0.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-3"
                            >
                              <dt className="text-[12px] leading-5 text-muted">
                                {row.left}
                              </dt>
                              <dd className="text-[12px] leading-5 text-ink">
                                {row.right}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    ))}
                  </div>
                  <p className="mt-3 text-2xs leading-5 text-subtle">
                    速查只做规则索引；具体例题、来源与原稿页码回到正文。
                  </p>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
