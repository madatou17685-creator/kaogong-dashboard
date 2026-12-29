import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  getShenlunEssayStudioSnapshot,
  getShenlunPaperQuestionStages,
  getShenlunQuestionWorkspaceData,
  listMigratedStorageKeys,
  type ShenlunEssayAssetRecord,
} from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { SplitWorkspace } from "@/components/shenlun/workspace/split-workspace";
import {
  readCachedShenlunOverviewSnapshot,
  withLearningReader,
} from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunUnifiedQuestion } from "@/lib/shenlun2-projection";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
}): Promise<Metadata> {
  const { paperId, questionId } = await params;
  const result = await loadShenlunUnifiedQuestion(paperId, questionId);
  return {
    title: result.data
      ? `${result.data.title} · 申论工坊`
      : "申论工坊",
  };
}

export default async function ShenlunQuestionRoute({
  params,
  searchParams,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [{ paperId, questionId }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const result = await loadShenlunUnifiedQuestion(paperId, questionId);

  if (!result.data) {
    if (result.error?.includes("未构建")) {
      return (
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {result.error}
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
    notFound();
  }

  const question = result.data;
  const overview = readCachedShenlunOverviewSnapshot();
  const rawStars = overview.prefs.arsenal_stars;
  const starredArsenalIds = Array.isArray(rawStars)
    ? rawStars.filter((x): x is string => typeof x === "string")
    : [];
  const rawOutlines = overview.prefs.drills_essay_outlines;
  const drillId = question.essayDrill?.drillId;
  const savedOutlineForQuestion =
    drillId &&
    rawOutlines &&
    typeof rawOutlines === "object" &&
    !Array.isArray(rawOutlines)
      ? ((rawOutlines as Record<string, SavedEssayOutlineDraft>)[drillId] ??
        null)
      : null;
  const rawExamPauses = overview.prefs.exam_session_pauses;
  const examPausesMap =
    rawExamPauses &&
    typeof rawExamPauses === "object" &&
    !Array.isArray(rawExamPauses)
      ? (rawExamPauses as Record<
          string,
          { pauseCount?: number; pausedTotalSec?: number; pausedAt?: number | null }
        >)
      : {};

  const {
    initialData,
    migratedKeys,
    paperQuestionStages,
    personalAssets,
  } = withLearningReader(
    (db) => {
      const data = getShenlunQuestionWorkspaceData(
        db,
        question.questionKey,
        question.paperId,
      );
      const stages: Record<string, "submitted" | "draft" | "none"> = {};
      if (data.activePaperSession && question.paperQuestions) {
        const paperStages = getShenlunPaperQuestionStages(db, question.paperId, {
          paperSessionId: data.activePaperSession.id,
        });
        for (const pq of question.paperQuestions) {
          stages[pq.questionKey] = paperStages[pq.questionKey] ?? "none";
        }
      }
      const essaySnap = getShenlunEssayStudioSnapshot(db);
      return {
        initialData: data,
        migratedKeys: listMigratedStorageKeys(db),
        paperQuestionStages: stages,
        personalAssets: essaySnap.assets,
      };
    },
    {
      initialData: {
        questionKey: question.questionKey,
        draft: null,
        attempts: [],
        reviewsByAttempt: {},
        aiFeedbackByAttempt: {},
        annotations: [],
        paperAnnotations: [],
        activePaperSession: null,
        smallWork: null,
        essayWork: null,
      },
      migratedKeys: [] as string[],
      paperQuestionStages: {} as Record<string, "submitted" | "draft" | "none">,
      personalAssets: [] as ShenlunEssayAssetRecord[],
    },
  );

  const stageParam =
    query.stage === "revise" || query.stage === "review"
      ? query.stage
      : undefined;
  const initialShowDiff = query.diff === "1" || query.diff === "true";
  const rawTargetMin =
    typeof query.targetMin === "string" ? Number(query.targetMin) : NaN;
  const initialTargetMin =
    Number.isFinite(rawTargetMin) && rawTargetMin >= 5 && rawTargetMin <= 240
      ? Math.round(rawTargetMin)
      : null;
  const initialImportedOutline =
    query.fromOutline === "1" ? savedOutlineForQuestion : null;
  const backHref =
    typeof query.returnTo === "string" &&
    (query.returnTo === "/shenlun" || query.returnTo.startsWith("/shenlun/"))
      ? query.returnTo
      : "/shenlun/practice";

  const activeSessionPauseRaw = initialData.activePaperSession
    ? examPausesMap[initialData.activePaperSession.id]
    : undefined;
  const initialExamPause = activeSessionPauseRaw
    ? {
        pauseCount:
          typeof activeSessionPauseRaw.pauseCount === "number" &&
          Number.isFinite(activeSessionPauseRaw.pauseCount)
            ? Math.max(0, Math.round(activeSessionPauseRaw.pauseCount))
            : 0,
        pausedTotalSec:
          typeof activeSessionPauseRaw.pausedTotalSec === "number" &&
          Number.isFinite(activeSessionPauseRaw.pausedTotalSec)
            ? Math.max(0, Math.round(activeSessionPauseRaw.pausedTotalSec))
            : 0,
        pausedAt:
          typeof activeSessionPauseRaw.pausedAt === "number" &&
          Number.isFinite(activeSessionPauseRaw.pausedAt)
            ? activeSessionPauseRaw.pausedAt
            : null,
      }
    : null;

  return (
    <SplitWorkspace
      key={question.questionKey}
      question={question}
      initialData={initialData}
      migratedKeys={migratedKeys}
      initialStage={stageParam}
      initialShowDiff={initialShowDiff}
      initialTargetMin={initialTargetMin}
      initialImportedOutline={initialImportedOutline}
      initialExamPause={initialExamPause}
      backHref={backHref}
      paperQuestionStages={paperQuestionStages}
      personalAssets={personalAssets}
      starredArsenalIds={starredArsenalIds}
    />
  );
}
