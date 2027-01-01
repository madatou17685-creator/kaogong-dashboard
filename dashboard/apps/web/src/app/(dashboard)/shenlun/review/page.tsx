import type { Metadata } from "next";
import { io } from "next/cache";
import {
  getShenlunEssayStudioSnapshot,
  listShenlunAnnotations,
  listShenlunErrorArchive,
  listShenlunLatestRevisionTexts,
  listShenlunRevisionGrowthMap,
  type ShenlunRevisionGrowthSummary,
} from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ReviewCenterView } from "@/components/shenlun/review-center-view";
import {
  readCachedShenlunOverviewSnapshot,
  withLearningReader,
} from "@/lib/learning-db";
import { getShenlunBankQuestion } from "@/lib/shenlun-bank";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import {
  buildShenlunExpectedItemCounts,
  isShenlunTrackFilter,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "精修复盘 · 申论工坊",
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

  const expectedItemCounts = buildShenlunExpectedItemCounts(manifest);
  const overview = readCachedShenlunOverviewSnapshot(expectedItemCounts);

  const {
    errorItems,
    starredAnnotations,
    initialPromotedAnnIds,
    growthByQuestion,
    revisionTextsByQuestion,
    initialCollectedGoldTexts,
  } = withLearningReader(
    (db) => {
      const essaySnap = getShenlunEssayStudioSnapshot(db);
      const promotedIds = essaySnap.assets
        .filter((a) => a.id.startsWith("ann-"))
        .map((a) => a.id.slice(4));
      const collectedTexts: string[] = [];
      for (const a of essaySnap.assets) {
        try {
          const parsed = JSON.parse(a.payloadJson) as { text?: string };
          if (typeof parsed.text === "string" && parsed.text.trim()) {
            collectedTexts.push(parsed.text.trim());
          }
        } catch {
          if (a.payloadJson.trim()) collectedTexts.push(a.payloadJson.trim());
        }
      }
      return {
        errorItems: listShenlunErrorArchive(db),
        starredAnnotations: listShenlunAnnotations(db, { starredOnly: true }),
        initialPromotedAnnIds: promotedIds,
        growthByQuestion: listShenlunRevisionGrowthMap(db),
        revisionTextsByQuestion: listShenlunLatestRevisionTexts(db),
        initialCollectedGoldTexts: collectedTexts,
      };
    },
    {
      errorItems: [],
      starredAnnotations: [],
      initialPromotedAnnIds: [] as string[],
      growthByQuestion: {} as Record<string, ShenlunRevisionGrowthSummary>,
      revisionTextsByQuestion: {} as Record<
        string,
        {
          attemptId: string;
          mode: string;
          answerText: string;
          submittedAt: number;
        }
      >,
      initialCollectedGoldTexts: [] as string[],
    },
  );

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

  const initialTab =
    params.tab === "revised"
      ? "revised"
      : params.tab === "errors" || params.tab === "notebook"
        ? "errors"
        : "pending";

  // 无显式 URL province 参数时默认展示全部考区，避免刚写的外省作答被历史省份偏好隐藏
  const initialProvince: ShenlunTrackFilter = isShenlunTrackFilter(
    params.province,
  )
    ? params.province
    : "all";

  return (
    <ReviewCenterView
      manifest={manifest}
      overview={overview}
      errorItems={errorItems}
      pointLabelMap={pointLabelMap}
      growthByQuestion={growthByQuestion}
      revisionTextsByQuestion={revisionTextsByQuestion}
      initialCollectedGoldTexts={initialCollectedGoldTexts}
      starredAnnotations={starredAnnotations}
      initialPromotedAnnIds={initialPromotedAnnIds}
      initialProvince={initialProvince}
      initialTab={initialTab}
    />
  );
}
