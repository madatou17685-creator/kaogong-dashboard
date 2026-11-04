"use client";

import { useMemo } from "react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunPaperList } from "@/components/shenlun/hub-paper-list";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";

export function ShenlunPapersPage({
  manifest,
  error,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
}) {
  const { progress } = useShenlunBankProgress();
  const stats = useMemo(
    () => (manifest ? buildShenlunBankStats(manifest, progress) : null),
    [manifest, progress],
  );

  if (manifest === null || stats === null) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">整卷</h1>
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error ?? "题库未构建。"}
                <br />
                运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。
              </span>
            }
          />
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-ink">整卷</h1>
        <p className="mt-1 text-sm text-muted">
          按年份顺序作答。部分卷只标注实际收录的题，不补造缺题。
        </p>
      </header>
      <Panel
        title="年份"
        description={`${manifest.papers.length} 套 · 完整 ${manifest.counts.completePapers} 套`}
        bodyClassName="px-4 py-1"
      >
        <ShenlunPaperList papers={manifest.papers} byPaper={stats.byPaper} />
      </Panel>
    </div>
  );
}
