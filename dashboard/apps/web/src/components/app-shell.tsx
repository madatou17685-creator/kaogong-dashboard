"use client";

import {
  BookOpen,
  BookOpenText,
  Calculator,
  FileText,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BRAND_NAME, BrandMark } from "@/components/brand-mark";
import { RefreshButton } from "@/components/refresh-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";

interface NavItemDef {
  href: string;
  label: string;
  icon: LucideIcon;
  matchPrefixes?: readonly string[];
}

interface NavGroupDef {
  label: string;
  items: readonly NavItemDef[];
}

const NAV_GROUPS: readonly NavGroupDef[] = [
  {
    label: "备考",
    items: [
      { href: "/overview", label: "今日作战台", icon: LayoutDashboard },
      {
        href: "/modules",
        label: "薄弱与错题",
        icon: Layers,
        matchPrefixes: ["/modules", "/errors", "/plan"],
      },
      {
        href: "/sessions",
        label: "套卷与配速",
        icon: FileText,
        matchPrefixes: ["/sessions", "/speed", "/trend"],
      },
    ],
  },
  {
    label: "工坊",
    items: [
      { href: "/tutorials", label: "行测教程", icon: BookOpen },
      { href: "/shenlun", label: "申论工坊", icon: BookOpenText },
      { href: "/suansuan", label: "速算练习", icon: Calculator },
    ],
  },
  {
    label: "系统",
    items: [{ href: "/settings", label: "设置与考情", icon: Settings }],
  },
];

const SIDEBAR_STORAGE_KEY = "kg:shell:v1:sidebar";

function isActive(pathname: string, item: NavItemDef): boolean {
  const prefixes = item.matchPrefixes ?? [item.href];
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function Brand({
  collapsed,
  brandSubtitle,
}: {
  collapsed: boolean;
  brandSubtitle?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-14 items-center border-b border-line",
        collapsed ? "justify-center px-0" : "gap-3 px-5",
      )}
    >
      <BrandMark className="size-7 shrink-0" />
      {collapsed ? null : (
        <span className="min-w-0">
          <span className="block truncate font-display text-[17px] font-medium tracking-normal text-shell-ink">
            {BRAND_NAME}
          </span>
          {brandSubtitle ?? (
            <span className="block truncate text-2xs text-shell-muted">
              备考看板 · 本机
            </span>
          )}
        </span>
      )}
    </div>
  );
}

function LocalOnly() {
  return (
    <p className="flex items-center gap-2 border-t border-line px-5 py-4 text-2xs text-shell-muted">
      <span className="size-1.5 rounded-full bg-positive" aria-hidden />
      卷 2026 · 仅本机
    </p>
  );
}

/** 侧栏底部：版本说明 + 收起/展开；把顶栏的收起控件放回它所属的地方。 */
function SidebarFooter({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "展开侧边栏" : "收起侧边栏";
  return (
    <div className="border-t border-line px-4 py-2">
      <div
        className={cn(
          "flex items-center gap-2",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        {collapsed ? null : (
          <p className="flex items-center gap-2 text-2xs text-shell-muted">
            <span className="size-1.5 rounded-full bg-positive" aria-hidden />
            卷 2026 · 仅本机
          </p>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          aria-expanded={!collapsed}
          aria-controls="desktop-sidebar"
          aria-keyshortcuts="["
          title={`${label}（[）`}
          className="tap-control inline-flex size-9 shrink-0 items-center justify-center rounded-control border border-transparent text-shell-muted transition-[color,background-color,border-color,transform] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-line hover:bg-surface hover:text-shell-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:transform-none"
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" aria-hidden />
          ) : (
            <PanelLeftClose className="size-4" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}

function NavItems({
  pathname,
  collapsed = false,
  onNavigate,
}: {
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav
      className={cn(
        "flex-1 overflow-y-auto",
        collapsed ? "space-y-1 p-2" : "space-y-1 p-3",
      )}
      aria-label="主导航"
    >
      {NAV_GROUPS.map((group, groupIndex) => (
        <div
          key={group.label}
          className={cn(
            groupIndex > 0 &&
              (collapsed ? "pt-3" : "mt-3 border-t border-line pt-3"),
          )}
        >
          {collapsed ? (
            groupIndex > 0 ? (
              <div className="mx-2 mb-2 h-px bg-line" aria-hidden />
            ) : null
          ) : (
            <p className="px-3 pb-1.5 text-2xs font-medium tracking-[0.06em] text-subtle">
              {group.label}
            </p>
          )}

          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "tap-control group relative flex min-h-9 items-center rounded-control border text-[13.5px] transition-[color,background-color,border-color,box-shadow] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    collapsed ? "justify-center px-0" : "gap-3 px-3",
                    active
                      ? "border-line/80 bg-surface font-medium text-shell-ink shadow-control"
                      : "border-transparent text-shell-muted hover:bg-ink/[0.04] hover:text-shell-ink",
                  )}
                >
                  {active ? (
                    <span
                      className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-accent"
                      aria-hidden
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors duration-[160ms]",
                      active
                        ? "text-accent"
                        : "text-shell-muted group-hover:text-shell-ink",
                    )}
                    aria-hidden
                  />
                  <span className={collapsed ? "sr-only" : "truncate"}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({
  topbarMeta,
  brandSubtitle,
  children,
}: {
  topbarMeta: ReactNode;
  brandSubtitle?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarReady, setSidebarReady] = useState(false);
  const menuRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed") {
        setSidebarCollapsed(true);
      }
    } catch {
      // localStorage 不可用时保持展开
    }
    setSidebarReady(true);
  }, []);

  useEffect(() => {
    if (!sidebarReady) return;
    try {
      window.localStorage.setItem(
        SIDEBAR_STORAGE_KEY,
        sidebarCollapsed ? "collapsed" : "expanded",
      );
    } catch {
      // 忽略写入失败
    }
  }, [sidebarCollapsed, sidebarReady]);

  // `[` 收起/展开桌面侧栏；输入框、弹窗和禅模式下不抢键。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "[" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      if (document.documentElement.dataset.zen === "true") return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
        )
      ) {
        return;
      }
      event.preventDefault();
      setSidebarCollapsed((value) => !value);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // 打开时聚焦关闭按钮；关闭后焦点回菜单按钮。
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeRef.current?.focus();
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const root = panelRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.offsetParent !== null || element === document.activeElement,
      );

      if (focusables.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }

      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!root.contains(current) || current === root) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        event.preventDefault();
        first.focus();
      }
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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:text-ink focus:outline-2 focus:outline-offset-2 focus:outline-accent"
      >
        跳到主内容
      </a>

      <aside
        id="desktop-sidebar"
        data-shell-chrome
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-line bg-shell transition-[width] duration-150 motion-reduce:transition-none lg:flex",
          sidebarCollapsed ? "w-16" : "w-[232px]",
        )}
      >
        <Brand collapsed={sidebarCollapsed} brandSubtitle={brandSubtitle} />
        <NavItems pathname={pathname} collapsed={sidebarCollapsed} />
        <SidebarFooter
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed((value) => !value)}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-shell-chrome
          className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b border-line bg-canvas px-4 lg:px-10"
        >
          <button
            ref={menuRef}
            type="button"
            onClick={() => setOpen(true)}
            aria-label="打开导航"
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="tap-control inline-flex size-9 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-muted shadow-control transition-[color,background-color,border-color,transform] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-line-strong hover:bg-surface-2 hover:text-ink active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <div className="min-w-0 flex-1">{topbarMeta}</div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <RefreshButton />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-7 lg:px-10 lg:py-9"
        >
          {children}
        </main>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/30 dark:bg-black/60"
          />

          <aside
            id="mobile-nav"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-nav-title"
            tabIndex={-1}
            className="relative flex h-full w-[min(86vw,300px)] flex-col border-r border-line bg-shell"
          >
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <div className="flex items-center gap-3">
                <BrandMark className="size-7 shrink-0" />
                <span
                  id="mobile-nav-title"
                  className="font-display text-[17px] font-medium tracking-normal text-shell-ink"
                >
                  {BRAND_NAME}
                </span>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭导航"
                className="tap-control inline-flex size-9 items-center justify-center rounded-control border border-transparent text-shell-muted transition-[color,background-color,border-color,transform] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-line hover:bg-surface hover:text-shell-ink active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none"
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
