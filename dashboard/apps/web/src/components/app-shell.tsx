"use client";

import {
  AlertTriangle,
  CalendarCheck,
  FileText,
  Layers,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings,
  Timer,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { href: "/overview", label: "总览", icon: LayoutDashboard },
  { href: "/trend", label: "趋势", icon: TrendingUp },
  { href: "/modules", label: "模块考点", icon: Layers },
  { href: "/sessions", label: "套卷", icon: FileText },
  { href: "/speed", label: "速度习惯", icon: Timer },
  { href: "/errors", label: "错题", icon: AlertTriangle },
  { href: "/plan", label: "计划", icon: CalendarCheck },
  { href: "/settings", label: "设置", icon: Settings },
] as const;

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand() {
  return (
    <div className="flex h-14 items-center gap-2 border-b border-line px-5">
      <span className="size-2 rounded-full bg-accent" aria-hidden />
      <span className="text-sm font-semibold tracking-tight">考公仪表盘</span>
    </div>
  );
}

function LocalOnly() {
  return (
    <p className="border-t border-line px-5 py-4 text-xs text-subtle">
      仅本机 · 127.0.0.1
    </p>
  );
}

function NavItems({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="主导航">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-card px-3 py-2 text-sm transition-colors",
              active
                ? "bg-surface-2 text-ink"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {active ? (
              <span
                className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent"
                aria-hidden
              />
            ) : null}
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  topbarMeta,
  children,
}: {
  topbarMeta: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div className="flex min-h-dvh w-full bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-canvas lg:flex">
        <Brand />
        <NavItems pathname={pathname} />
        <LocalOnly />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="打开导航"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-card border border-line bg-surface text-muted lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <div className="min-w-0 flex-1">{topbarMeta}</div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              disabled
              title="同步将在 T5.2 接入"
              aria-label="刷新数据（同步将在 T5.2 接入）"
              className="inline-flex size-9 items-center justify-center rounded-card border border-line bg-surface text-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="size-4" aria-hidden />
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="关闭导航"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/60"
          />

          <aside className="relative flex h-full w-[min(82vw,280px)] flex-col border-r border-line bg-canvas">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-accent" aria-hidden />
                <span className="text-sm font-semibold">考公仪表盘</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭导航"
                className="inline-flex size-8 items-center justify-center rounded-card text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <NavItems pathname={pathname} onNavigate={() => setOpen(false)} />
            <LocalOnly />
          </aside>
        </div>
      ) : null}
    </div>
  );
}
