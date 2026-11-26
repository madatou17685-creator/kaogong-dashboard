import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import { readShenlunMethodModelManifest } from "@kg/tutorial/shenlun-method-model-io";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { PracticeDirectory } from "@/components/shenlun/practice-directory";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { isShenlunBankProvince, type ShenlunProvinceFilter } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "真题与整卷 · 申论",
};

export const instant = false;

export default async function ShenlunPracticeRoute({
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
    );
  }

  const expectedItemCounts: Record<string, number> = {};
  for (const q of manifest.questions) {
    expectedItemCounts[q.questionKey] =
      q.questionType === "综合写作"
        ? Math.max(5, q.criterionIds.length)
        : q.pointIds.length;
  }

  const overview = withLearningReader(
    (db) => getShenlunOverviewSnapshot(db, { expectedItemCounts }),
    emptyShenlunOverviewSnapshot(),
  );
  const mm = readShenlunMethodModelManifest();
  const methodModelKeys = mm.data?.models.map((m) => m.questionKey) ?? [];

  const initialView = params.view === "questions" ? "questions" : "papers";
  const rawType = typeof params.type === "string" ? params.type : "all";
  const validTypes = new Set([
    "all",
    "归纳概括",
    "综合分析",
    "提出对策",
    "公文写作",
    "浙江短评",
    "综合写作",
  ]);
  const initialType = (
    validTypes.has(rawType) ? rawType : "all"
  ) as
    | "all"
    | "归纳概括"
    | "综合分析"
    | "提出对策"
    | "公文写作"
    | "浙江短评"
    | "综合写作";
  const rawStage = typeof params.stage === "string" ? params.stage : "all";
  const initialStage = (
    rawStage === "not-started" ||
    rawStage === "needs-revision" ||
    rawStage === "done"
      ? rawStage
      : "all"
  ) as "all" | "not-started" | "needs-revision" | "done";
  const rawProv = typeof params.province === "string" ? params.province : undefined;
  const initialProvince: ShenlunProvinceFilter | undefined =
    rawProv === "all" || isShenlunBankProvince(rawProv) ? rawProv : undefined;

  return (
    <PracticeDirectory
      manifest={manifest}
      overview={overview}
      methodModelKeys={methodModelKeys}
      initialView={initialView}
      initialType={initialType}
      initialStage={initialStage}
      initialProvince={initialProvince}
    />
  );
}
