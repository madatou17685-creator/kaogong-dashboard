"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export interface TopbarMetaClientProps {
  mode: "local" | "auth_error" | "no_data" | "active";
  stamp?: string;
  toneLevel?: "fresh" | "warning" | "stale" | "unknown";
  statusText?: string | null;
  statusToneClass?: string;
  snapshotStale?: boolean;
  title: string;
  ariaLabel: string;
}

const LOCAL_WORKSHOP_PREFIXES = [
  "/tutorials",
  "/qbank",
  "/shenlun",
  "/suansuan",
] as const;

function isLocalWorkshopPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return LOCAL_WORKSHOP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function TopbarMetaClient({
  mode,
  stamp,
  toneLevel,
  statusText,
  statusToneClass,
  snapshotStale = false,
  title,
  ariaLabel,
}: TopbarMetaClientProps) {
  const pathname = usePathname();
  const inLocalWorkshop = isLocalWorkshopPath(pathname);

  if (mode === "local") {
    return (
      <Link
        href="/settings#fenbi-sync"
        prefetch={false}
        data-topbar-local-mode="true"
        className="tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet bg-surface px-3 text-2xs leading-none text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={title}
        aria-label={ariaLabel}
      >
        <span
          className="size-2 shrink-0 rounded-full border border-line-strong bg-riso-mint"
          aria-hidden
        />
        <span className="truncate font-medium text-ink">本机模式</span>
        <span className="hidden truncate text-subtle sm:inline">
          · 绑定粉笔（可选）
        </span>
      </Link>
    );
  }

  if (mode === "auth_error") {
    if (inLocalWorkshop) {
      return (
        <Link
          href="/settings#cookie-guide"
          prefetch={false}
          data-topbar-auth-error="muted"
          className="tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet bg-surface px-3 text-2xs leading-none text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          title={title}
          aria-label={ariaLabel}
        >
          <span
            className="size-2 shrink-0 rounded-full border border-line-strong bg-riso-butter"
            aria-hidden
          />
          <span className="truncate">本机工坊就绪 · 粉笔待更新</span>
        </Link>
      );
    }

    return (
      <Link
        href="/settings#cookie-guide"
        prefetch={false}
        data-topbar-auth-error="true"
        className="tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-strong bg-riso-coral/25 px-3 text-2xs leading-none text-ink transition-colors hover:bg-riso-coral/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={title}
        aria-label={ariaLabel}
      >
        <span
          className="size-2.5 shrink-0 rounded-full border border-line-strong bg-riso-coral"
          aria-hidden
        />
        <span className="truncate">
          <span className="font-bold text-negative">Cookie 失效</span>
          <span className="ml-1.5 hidden text-ink sm:inline">· 点此更新</span>
        </span>
      </Link>
    );
  }

  // 在本机工坊路由（教程 / 题库 / 申论 / 速算），弱化粉笔同步过期红标，避免无关干扰
  if (inLocalWorkshop) {
    return (
      <Link
        href="/settings#fenbi-sync"
        prefetch={false}
        className="tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet bg-surface px-3 text-2xs leading-none text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={title}
        aria-label={ariaLabel}
      >
        <span
          className="size-2 shrink-0 rounded-full border border-line-strong bg-riso-mint"
          aria-hidden
        />
        <span className="truncate text-muted">
          <span className="font-medium text-ink">本机工坊</span>
          {stamp ? (
            <span className="ml-1.5 hidden font-mono num text-subtle sm:inline">
              · 粉笔截至 {stamp}
            </span>
          ) : null}
        </span>
      </Link>
    );
  }

  if (mode === "no_data") {
    const pillTone =
      toneLevel === "stale"
        ? "bg-riso-coral/14 text-ink"
        : "bg-riso-butter/22 text-ink";
    return (
      <Link
        href="/settings#fenbi-sync"
        prefetch={false}
        className={cn(
          "tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet px-3 text-2xs leading-none transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          pillTone,
        )}
        title={title}
        aria-label={ariaLabel}
      >
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full border border-line-strong",
            toneLevel === "stale" ? "bg-riso-coral" : "bg-riso-butter",
          )}
          aria-hidden
        />
        <span className="truncate text-muted">
          <span className="hidden sm:inline">数据截至 </span>
          <span className="font-mono font-medium num text-ink">—</span>
          {statusText ? (
            <span className={cn("ml-1.5 font-semibold", statusToneClass)}>
              · {statusText}
            </span>
          ) : null}
        </span>
      </Link>
    );
  }

  const isWarningState =
    toneLevel === "warning" ||
    toneLevel === "unknown" ||
    (toneLevel === "fresh" && snapshotStale);

  const pillClass =
    toneLevel === "stale"
      ? "bg-riso-coral/14 text-ink"
      : isWarningState
        ? "bg-riso-butter/22 text-ink"
        : "bg-surface text-muted";

  const dotFillClass =
    toneLevel === "stale"
      ? "bg-riso-coral"
      : isWarningState
        ? "bg-riso-butter"
        : "bg-riso-mint";

  return (
    <Link
      href="/settings#fenbi-sync"
      prefetch={false}
      className={cn(
        "tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet px-3 text-2xs leading-none transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        pillClass,
      )}
      title={title}
      aria-label={ariaLabel}
    >
      <span
        className={cn(
          "size-2.5 shrink-0 rounded-full border border-line-strong",
          dotFillClass,
        )}
        aria-hidden
      />
      <span className="truncate text-muted">
        <span className="hidden sm:inline">数据截至 </span>
        <span className="font-mono font-medium num text-ink">{stamp}</span>
        {statusText ? (
          <span className={cn("ml-1.5 font-semibold", statusToneClass)}>
            · {statusText}
          </span>
        ) : snapshotStale ? (
          <span className="ml-1.5 font-semibold text-warning">
            · 快照待更新
          </span>
        ) : null}
      </span>
    </Link>
  );
}
