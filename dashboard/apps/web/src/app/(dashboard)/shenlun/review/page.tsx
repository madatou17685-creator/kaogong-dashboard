import type { Metadata } from "next";
import { io } from "next/cache";
import { listShenlunAnnotations, listShenlunErrorArchive } from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ReviewCenterView } from "@/components/shenlun/review-center-view";
import { withLearningReader } from "@/lib/learning-db";
import { getShenlunBankQuestion } from "@/lib/shenlun-bank";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";

export const metadata: Metadata = {
  title: "复盘与积累 · 申论",
};

export const instant = false;

export default async function ShenlunReviewRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, { manifest, error }] = await Promise.all([
    searchParams,
    loadShenlunManifest(),
  ]);

  if (!manifest) {
    return (
      <Panel title="题库未就绪">
        <EmptyState
          title="还没有可复盘的申论数据"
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
    );
  }

  const { errorItems, starredAnnotations } = withLearningReader(
    (db) => ({
      errorItems: listShenlunErrorArchive(db),
      starredAnnotations: listShenlunAnnotations(db, { starredOnly: true }),
    }),
    { errorItems: [], starredAnnotations: [] },
  );

  // 为错因条目解析具体评分点 / 大作文评分维度名称（pointId/criterionId -> label）
  const pointLabelMap: Record<string, string> = {};
  const distinctKeys = [...new Set(errorItems.map((item) => item.questionKey))];
  await Promise.all(
    distinctKeys.map(async (qKey) => {
      const [paperId, qid] = qKey.split("/");
      if (!paperId || !qid) return;
      const res = await getShenlunBankQuestion(paperId, qid);
      const q = res.data?.question;
      if (!q) return;
      for (const p of q.rubric.points) {
        pointLabelMap[`${qKey}|point|${p.pointId}`] = p.label;
      }
      for (const c of q.rubric.essayCriteria) {
        pointLabelMap[`${qKey}|essay_criterion|${c.criterionId}`] = c.label;
      }
    }),
  );

  const initialTab = params.tab === "notebook" ? "notebook" : "errors";

  return (
    <ReviewCenterView
      manifest={manifest}
      errorItems={errorItems}
      pointLabelMap={pointLabelMap}
      starredAnnotations={starredAnnotations}
      initialTab={initialTab}
    />
  );
}
