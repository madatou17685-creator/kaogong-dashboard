import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { AutoRefresh } from "@/components/auto-refresh";
import { SidebarBrandMeta } from "@/components/sidebar-brand-meta";
import { TopbarMeta, TopbarMetaSkeleton } from "@/components/topbar-meta";

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AppShell
      topbarMeta={
        <Suspense fallback={<TopbarMetaSkeleton />}>
          <TopbarMeta />
        </Suspense>
      }
      brandSubtitle={
        <Suspense
          fallback={
            <span className="block truncate text-2xs text-shell-muted">
              本机备考
            </span>
          }
        >
          <SidebarBrandMeta />
        </Suspense>
      }
    >
      <AutoRefresh />
      {children}
    </AppShell>
  );
}
