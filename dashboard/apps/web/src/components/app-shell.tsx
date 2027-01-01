"use client";

import {
  BookOpen,
  BookOpenText,
  Calculator,
  ClipboardList,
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
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { BRAND_NAME, BrandMark } from "@/components/brand-mark";
import {
  AppShellContext,
  isFocusedWorkbenchRoute,
} from "@/components/app-shell-context";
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
      { href: "/qbank", label: "题库刷题", icon: ClipboardList },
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
const sidebarListeners = new Set<() => void>();

function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

function subscribeSidebarCollapsed(listener: () => void): () => void {
  sidebarListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      sidebarListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    sidebarListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function toggleStoredSidebarCollapsed(): void {
  const next = !readSidebarCollapsed();
  try {
    window.localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      next ? "collapsed" : "expanded",
    );
  } catch {
    // localStorage 不可用时忽略
  }
  for (const listener of sidebarListeners) listener();
}

function isActive(pathname: string, item: NavItemDef): boolean {
  const prefixes = item.matchPrefixes ?? [item.href];
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * 考场禅定路由：所有活跃刷题/作答页默认收起 236px 桌面侧栏以释放作答宽度，
 * 用户仍可通过快捷键 `[` 或展开按钮随时手动打开（不覆盖全局侧栏偏好）。
 */
function isZenSidebarPathname(pathname: string): boolean {
  if (pathname.startsWith("/shenlun/q/")) return true;
  if (pathname.startsWith("/suansuan/drill")) return true;
  if (pathname.startsWith("/suansuan/infinite")) return true;
  if (/^\/qbank\/[^/]+\/set\//u.test(pathname)) return true;
  if (/^\/qbank\/[^/]+\/drill(?:\/|$)/u.test(pathname)) return true;
  return false;
}

function SpotSwatches() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      <span className="size-2.5 rounded-full border-[1.5px] border-line-strong bg-riso-coral" />
      <span className="size-2.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint" />
      <span className="size-2.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter" />
    </span>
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
        "flex h-[60px] items-center border-b-2 border-line-strong",
        collapsed ? "justify-center px-0" : "gap-3 px-4",
      )}
    >
      <BrandMark className="size-8 shrink-0" />
      {collapsed ? null : (
        <span className="min-w-0">
          <span className="block truncate font-display text-[19px] font-bold tracking-tight text-shell-ink">
            {BRAND_NAME}
          </span>
          {brandSubtitle ?? (
            <span className="block truncate font-mono text-2xs text-shell-muted">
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
    <p className="flex items-center justify-between gap-2 border-t-2 border-line-strong px-4 py-3.5 font-mono text-2xs text-shell-muted">
      <span className="flex items-center gap-2">
        <span
          className="size-2 rounded-full border border-line-strong bg-riso-mint"
          aria-hidden
        />
        卷 2026 · 仅本机
      </span>
      <SpotSwatches />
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
    <div className="border-t-2 border-line-strong px-3.5 py-2.5">
      <div
        className={cn(
          "flex items-center gap-2",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        {collapsed ? null : (
          <div className="flex min-w-0 items-center gap-2">
            <SpotSwatches />
            <p className="truncate font-mono text-2xs text-shell-muted">
              卷 2026 · 本机
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          aria-expanded={!collapsed}
          aria-controls="desktop-sidebar"
          aria-keyshortcuts="["
          title={`${label}（[）`}
          className="riso-pill tap-control inline-flex size-8 shrink-0 items-center justify-center bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:transform-none"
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
        collapsed ? "space-y-1.5 p-2" : "space-y-1.5 p-3",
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
            <p className="px-3 pb-1.5 font-mono text-2xs font-medium tracking-[0.04em] text-subtle">
              {group.label}
            </p>
          )}

          <div className="space-y-1">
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
                    "tap-control group relative flex min-h-9 items-center rounded-full border-2 text-[13.5px] transition-[color,background-color,border-color,box-shadow,transform] duration-[150ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    collapsed ? "justify-center px-0" : "gap-2.5 px-3.5",
                    active
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control dark:border-riso-butter/60 dark:bg-riso-butter/14 dark:text-riso-butter dark:shadow-none"
                      : "border-transparent text-shell-muted hover:border-line-strong/35 hover:bg-surface/85 hover:text-shell-ink",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors duration-[150ms]",
                      active
                        ? "text-riso-ink dark:text-riso-butter"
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
  const isFocusedRoute = isFocusedWorkbenchRoute(pathname);
  const isZenSidebarRoute = isZenSidebarPathname(pathname);
  const [open, setOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [prevWasZenSidebar, setPrevWasZenSidebar] = useState(isZenSidebarRoute);
  const [zenSidebarExpanded, setZenSidebarExpanded] = useState(false);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }
  if (prevWasZenSidebar !== isZenSidebarRoute) {
    setPrevWasZenSidebar(isZenSidebarRoute);
    setZenSidebarExpanded(false);
  }
  const storedSidebarCollapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );
  const sidebarCollapsed = isZenSidebarRoute ? false : storedSidebarCollapsed;
  const hideDesktopSidebarForZen = isZenSidebarRoute && !zenSidebarExpanded;
  const menuRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  // `[` 收起/展开桌面侧栏；在考场路由下仅切换临时展开态，绝不覆盖用户全局侧栏偏好。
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
      if (isZenSidebarRoute) {
        setZenSidebarExpanded((v) => !v);
      } else {
        toggleStoredSidebarCollapsed();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isZenSidebarRoute]);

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
    <AppShellContext.Provider
      value={{
        openMobileNav: () => setOpen(true),
        isFocusedRoute,
        isZenSidebarRoute,
        zenSidebarExpanded,
        toggleZenSidebar: () => setZenSidebarExpanded((v) => !v),
      }}
    >
      <div
        className="flex min-h-dvh w-full"
        style={
          isFocusedRoute
            ? ({ ["--sticky-chrome-h" as string]: "56px" } as React.CSSProperties)
            : undefined
        }
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:border-2 focus:border-line-strong focus:bg-riso-butter focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-riso-ink focus:shadow-control focus:outline-2 focus:outline-offset-2 focus:outline-accent"
        >
          跳到主内容
        </a>

        <aside
          id="desktop-sidebar"
          data-shell-chrome
          data-zen-collapsed={hideDesktopSidebarForZen ? "true" : "false"}
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r-2 border-line-strong bg-shell transition-[width] duration-150 motion-reduce:transition-none",
            hideDesktopSidebarForZen
              ? "lg:hidden"
              : sidebarCollapsed
                ? "lg:flex w-16"
                : "lg:flex w-[236px]",
          )}
        >
          <Brand collapsed={sidebarCollapsed} brandSubtitle={brandSubtitle} />
          <NavItems pathname={pathname} collapsed={sidebarCollapsed} />
          <SidebarFooter
            collapsed={sidebarCollapsed}
            onToggle={
              isZenSidebarRoute
                ? () => setZenSidebarExpanded(false)
                : toggleStoredSidebarCollapsed
            }
          />
        </aside>

        {hideDesktopSidebarForZen &&
        !pathname.startsWith("/shenlun/q/") &&
        !pathname.startsWith("/suansuan/") ? (
          <button
            type="button"
            data-shell-chrome
            onClick={() => setZenSidebarExpanded(true)}
            aria-label="展开全局导航侧栏"
            aria-expanded={false}
            aria-controls="desktop-sidebar"
            aria-keyshortcuts="["
            title="展开全局导航侧栏（[）"
            className="riso-pill fixed bottom-4 left-3 z-40 hidden size-9 items-center justify-center bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:transform-none lg:inline-flex"
          >
            <PanelLeftOpen className="size-4" aria-hidden />
          </button>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {!isFocusedRoute ? (
            <header
              data-shell-chrome
              className="sticky top-0 z-30 flex h-[60px] items-center gap-2.5 border-b border-line-sheet bg-canvas px-4 lg:px-10"
            >
              <button
                ref={menuRef}
                type="button"
                onClick={() => setOpen(true)}
                aria-label="打开导航"
                aria-expanded={open}
                aria-controls="mobile-nav"
                className="riso-tool tap-expand inline-flex size-9 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none motion-reduce:transform-none lg:hidden"
              >
                <Menu className="size-4" aria-hidden />
              </button>

              <div className="min-w-0 flex-1">{topbarMeta}</div>

              <div className="flex shrink-0 items-center gap-2">
                <ThemeToggle />
                <RefreshButton />
              </div>
            </header>
          ) : null}

          <main
            id="main-content"
            tabIndex={-1}
            className={cn(
              "mx-auto w-full flex-1",
              isFocusedRoute
                ? pathname.startsWith("/shenlun/q/")
                  ? "max-w-[1600px] px-3 pb-4 pt-0 lg:px-6"
                  : "max-w-[1280px] px-4 pb-8 pt-0 lg:px-10"
                : pathname.startsWith("/shenlun/q/")
                  ? "max-w-[1600px] px-5 py-7 xl:px-6 lg:py-9"
                  : "max-w-[1280px] px-5 py-7 lg:px-10 lg:py-9",
            )}
          >
            {children}
          </main>
        </div>

        {open ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              aria-hidden
              onClick={() => setOpen(false)}
              className="overlay-scrim absolute inset-0"
            />

            <aside
              id="mobile-nav"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-nav-title"
              tabIndex={-1}
              className="relative flex h-full w-[min(86vw,300px)] flex-col border-r-2 border-line-strong bg-shell shadow-overlay"
            >
              <div className="flex h-[60px] items-center justify-between border-b-2 border-line-strong px-4">
                <div className="flex items-center gap-3">
                  <BrandMark className="size-8 shrink-0" />
                  <span
                    id="mobile-nav-title"
                    className="font-display text-[19px] font-bold tracking-tight text-shell-ink"
                  >
                    {BRAND_NAME}
                  </span>
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="关闭导航"
                  className="riso-tool tap-expand inline-flex size-9 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none motion-reduce:transform-none"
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
    </AppShellContext.Provider>
  );
}
