import type { Metadata } from "next";
import { io } from "next/cache";
import { readShenlunMethodModelManifest } from "@kg/tutorial/shenlun-method-model-io";
import { getExamPreset } from "@kg/db/exam-presets";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { PracticeDirectory } from "@/components/shenlun/practice-directory";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { readCachedShenlunOverviewSnapshot } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  resolveActiveExamBlueprintId,
  resolveDefaultShenlunProvince,
} from "@/lib/shenlun-province-pref";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "真题考场 · 申论工坊",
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

  const expectedItemCounts = buildShenlunExpectedItemCounts(manifest);

  const overview = readCachedShenlunOverviewSnapshot(expectedItemCounts);
  const mm = readShenlunMethodModelManifest();
  const methodModelKeys = mm.data?.models.map((m) => m.questionKey) ?? [];

  const initialView =
    params.view === "questions"
      ? "questions"
      : params.view === "outline"
        ? "outline"
        : "papers";
  const rawType = typeof params.type === "string" ? params.type : "all";
  const normalizedType = rawType === "浙江短评" ? "新闻短评" : rawType;
  const validTypes = new Set([
    "all",
    "归纳概括",
    "综合分析",
    "提出对策",
    "公文写作",
    "新闻短评",
    "综合写作",
  ]);
  const initialType = (
    validTypes.has(normalizedType) ? normalizedType : "all"
  ) as
    | "all"
    | "归纳概括"
    | "综合分析"
    | "提出对策"
    | "公文写作"
    | "新闻短评"
    | "综合写作";
  const rawStage = typeof params.stage === "string" ? params.stage : "all";
  const initialStage = (
    rawStage === "not-started" ||
    rawStage === "drafting" ||
    rawStage === "needs-revision" ||
    rawStage === "done"
      ? rawStage
      : "all"
  ) as "all" | "not-started" | "drafting" | "needs-revision" | "done";
  const initialProvince = resolveDefaultShenlunProvince(
    params.province,
    overview.prefs.province,
  );
  const initialHighlightPaper =
    typeof params.paper === "string" ? params.paper : undefined;
  const rawOutlines = overview.prefs.drills_essay_outlines;
  const initialOutlineDrafts: Record<string, SavedEssayOutlineDraft> =
    rawOutlines && typeof rawOutlines === "object" && !Array.isArray(rawOutlines)
      ? (rawOutlines as Record<string, SavedEssayOutlineDraft>)
      : {};

  const activePresetId = resolveActiveExamBlueprintId();
  const activePresetLabel = activePresetId
    ? (getExamPreset(activePresetId)?.shortLabel ?? null)
    : null;

  return (
    <PracticeDirectory
      manifest={manifest}
      overview={overview}
      methodModelKeys={methodModelKeys}
      initialView={initialView}
      initialType={initialType}
      initialStage={initialStage}
      initialProvince={initialProvince}
      initialHighlightPaper={initialHighlightPaper}
      initialOutlineDrafts={initialOutlineDrafts}
      activePresetId={activePresetId}
      activePresetLabel={activePresetLabel}
    />
  );
}
