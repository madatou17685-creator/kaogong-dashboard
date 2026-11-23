import type { Metadata } from "next";
import { io } from "next/cache";
import { listShenlunAnnotations, listShenlunErrorArchive } from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ReviewCenterView } from "@/components/shenlun/review-center-view";
import { withLearningReader } from "@/lib/learning-db";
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

  const initialTab = params.tab === "notebook" ? "notebook" : "errors";

  return (
    <ReviewCenterView
      manifest={manifest}
      errorItems={errorItems}
      starredAnnotations={starredAnnotations}
      initialTab={initialTab}
    />
  );
}
