import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { AutoRefresh } from "@/components/auto-refresh";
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
    >
      <AutoRefresh />
      {children}
    </AppShell>
  );
}
