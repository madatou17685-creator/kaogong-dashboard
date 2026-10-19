import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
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
      {children}
    </AppShell>
  );
}
