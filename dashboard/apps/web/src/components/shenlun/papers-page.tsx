"use client";

import { useMemo } from "react";
import type { ShenlunBankManifest, ShenlunBankProvince } from "@kg/tutorial";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { ShenlunPaperList } from "@/components/shenlun/hub-paper-list";
import {
  ShenlunProvenancePanel,
  summarizeShenlunProvenance,
} from "@/components/shenlun/shenlun-provenance";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { useShenlunPaperSessions } from "@/components/shenlun/use-shenlun-paper-session";
import { useShenlunTargetPaper } from "@/components/shenlun/use-shenlun-target-paper";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import type { ShenlunProvinceSwitchOption } from "@/lib/shenlun-province";

export function ShenlunPapersPage({
  manifest,
  error,
  province,
  provinceOptions,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
}) {
  const { progress } = useShenlunBankProgress();
  const { sessions } = useShenlunPaperSessions();
  const stats = useMemo(
    () => (manifest ? buildShenlunBankStats(manifest, progress, sessions) : null),
    [manifest, progress, sessions],
  );
  const completePaperIds = useMemo(
    () =>
      manifest?.papers
        .filter((paper) => paper.complete)
        .map((paper) => paper.paperId) ?? [],
    [manifest],
  );
  const { targetPaperId } = useShenlunTargetPaper({
    province,
    completePaperIds,
  });

  if (manifest === null || stats === null) {
    return (
      <ShenlunPage
        active="papers"
        province={province}
        provinceOptions={provinceOptions}
        eyebrow="学习 / 申论 / 整卷"
        title="整卷"
        description="从新到旧；完整卷可开始整卷会话，部分卷按题练习。不补造缺题。"
      >
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error ?? "题库未构建。"}
                <br />
                运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。
              </span>
            }
          />
        </Panel>
      </ShenlunPage>
    );
  }

  return (
    <ShenlunPage
      active="papers"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论 / 整卷"
      title="整卷"
      description="从新到旧；完整卷可开始整卷会话，部分卷按题练习。不补造缺题。"
    >
      {manifest.provenance?.[province] ? (
        <div className="space-y-2">
          <p className="text-2xs leading-5 text-subtle">
            内容口径：
            {summarizeShenlunProvenance(manifest.provenance[province])}
          </p>
          <ShenlunProvenancePanel
            provenance={manifest.provenance[province]}
            compact
          />
        </div>
      ) : null}
      <StatRibbon label="整卷概览" columns={4}>
        <Stat
          label="完整卷"
          value={manifest.counts.completePapers}
          unit=" 套"
          note={`${manifest.counts.partialPapers} 份部分卷按题练`}
        />
        <Stat
          label="进行中"
          value={stats.paperSessions.activeCount}
          unit=" 套"
          note="有未完成的整卷会话"
        />
        <Stat
          label="已完成"
          value={stats.paperSessions.completedCount}
          unit=" 套"
          note="只算完整卷会话"
        />
        <Stat
          label="待改进"
          value={stats.pendingReviewPoints}
          unit=" 条"
          note="最新一稿 partial / missed"
        />
      </StatRibbon>
      <Panel
        title="年份"
        description={`${manifest.papers.length} 个年份 · 完整 ${manifest.counts.completePapers} 套 + 部分 ${manifest.counts.partialPapers} 份`}
        bodyClassName="px-4 py-1"
      >
        <ShenlunPaperList
          papers={manifest.papers}
          byPaper={stats.byPaper}
          sessions={stats.paperSessions}
          states={stats.questionStates}
          provenance={manifest.provenance?.[province] ?? null}
          targetPaperId={targetPaperId}
        />
      </Panel>
    </ShenlunPage>
  );
}
