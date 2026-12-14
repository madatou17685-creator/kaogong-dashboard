"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { BookOpen } from "lucide-react";

const CHEATSHEET_COURSE_KEYS = new Set([
  "panduan",
  "yanyu",
  "tuxing",
  "ziliaofenxi",
  "shuliang",
  "ketui",
  "shutui",
]);

const DynamicCheatsheetDrawerDialog = dynamic(
  () =>
    import("@/components/tutorial/cheatsheet-drawer-dialog").then(
      (mod) => mod.CheatsheetDrawerDialog,
    ),
  { ssr: false },
);

const EMPTY_SUBSCRIBE = () => () => {};

/**
 * 知识速查抽屉（M41）
 *
 * 只读静态速查表；仅在点击展开后按需加载弹窗与词表内容。
 */
export function CheatsheetDrawer({
  tutorialKey,
  alwaysShowLabel = false,
}: {
  tutorialKey: string;
  alwaysShowLabel?: boolean;
}) {
  const mounted = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  if (!CHEATSHEET_COURSE_KEYS.has(tutorialKey)) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-cheatsheet-trigger
        className="riso-pill inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title="知识速查"
      >
        <BookOpen className="size-3.5" aria-hidden />
        <span className={alwaysShowLabel ? "inline" : "hidden xl:inline"}>
          {alwaysShowLabel ? "知识速查" : "速查"}
        </span>
      </button>

      {mounted && open ? (
        <DynamicCheatsheetDrawerDialog
          tutorialKey={tutorialKey}
          onClose={close}
        />
      ) : null}
    </>
  );
}
