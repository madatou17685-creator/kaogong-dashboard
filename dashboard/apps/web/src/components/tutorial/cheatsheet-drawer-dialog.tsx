"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { getTutorialCheatsheet } from "@/lib/tutorial-cheatsheet";

export function CheatsheetDrawerDialog({
  tutorialKey,
  onClose,
}: {
  tutorialKey: string;
  onClose: () => void;
}) {
  const sections = getTutorialCheatsheet(tutorialKey);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => closeRef.current?.focus());
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        const active = document.activeElement;
        if (active === closeRef.current && bodyRef.current) {
          bodyRef.current.focus();
        } else {
          closeRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      openerRef.current?.focus();
    };
  }, [onClose]);

  if (sections.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-scrim sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="知识速查"
        data-cheatsheet
        className="riso-card flex h-full w-full max-w-xl flex-col bg-canvas sm:max-h-[calc(100dvh-2rem)]"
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
            onClick={onClose}
            aria-label="关闭速查"
            className="riso-tool tap-expand inline-flex size-8 shrink-0 items-center justify-center text-muted hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div
          ref={bodyRef}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
        >
          <div className="space-y-3">
            {sections.map((section) => (
              <section
                key={section.id}
                className="riso-sheet p-3"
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
  );
}
