import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunEssayStudioSnapshot,
  getShenlunEssayStudioSnapshot,
  getShenlunQuestionWorkspaceData,
  listShenlunSubmittedQuestionKeys,
} from "@kg/db";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import {
  EssayStudio,
  type EssayStudioItem,
  type EssayStudioStep,
  type EssayStudioSummary,
} from "@/components/shenlun/essay/essay-studio";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  isActiveBlueprintGuokao,
  resolveDefaultShenlunProvince,
} from "@/lib/shenlun-province-pref";
import { loadShenlunUnifiedQuestion } from "@/lib/shenlun2-projection";
import { matchesShenlunTrackFilter } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "大作文专项 · 申论工坊",
  description: "江浙粤 17 道大作文真题写前精拆工坊：3 分钟快拆防跑题、3/4 分论点提纲模板、冲刺素材库，一键直入申论工坊成文。",
};

export const instant = false;

export default async function ShenlunEssayRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const params = await searchParams;

  const orderedDrills = [...SHENLUN_ESSAY_DRILLS].sort(
    (a, b) => b.year - a.year || a.questionKey.localeCompare(b.questionKey),
  );
  const summaries: EssayStudioSummary[] = orderedDrills
    .map((drill) => {
      const [paperId, questionId] = drill.questionKey.split("/");
      if (!paperId || !questionId) return null;
      return {
        questionKey: drill.questionKey,
        paperId,
        questionId,
        year: drill.year,
        province: drill.province,
        keywordA: drill.keywords.a,
        themeType: drill.themeType,
      };
    })
    .filter((entry): entry is EssayStudioSummary => entry !== null);

  const initialProvinceFilter = resolveDefaultShenlunProvince(params.province);

  const requestedKey =
    typeof params.question === "string" &&
    summaries.some((s) => s.questionKey === params.question)
      ? params.question
      : (summaries.find((s) =>
          matchesShenlunTrackFilter(s, initialProvinceFilter),
        )?.questionKey ?? summaries[0]?.questionKey);

  const initialDrill = orderedDrills.find((d) => d.questionKey === requestedKey);
  const [initialPaperId, initialQuestionId] = requestedKey
    ? requestedKey.split("/")
    : [];

  const initialLoaded =
    initialPaperId && initialQuestionId && initialDrill
      ? await loadShenlunUnifiedQuestion(initialPaperId, initialQuestionId)
      : { data: null, error: null };

  if (!initialLoaded.data || !initialDrill || summaries.length === 0) {
    return (
      <Panel title="大作文题库未就绪">
        <EmptyState
          title="还没有可训练的大作文题"
          description={
            <span>
              请先运行{" "}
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

  const initialQuestion = initialLoaded.data;

  const { snapshot, initialWorkspace, submittedKeys } = withLearningReader(
    (db) => {
      const snap = getShenlunEssayStudioSnapshot(db);
      const submitted = listShenlunSubmittedQuestionKeys(db);
      const workspace = getShenlunQuestionWorkspaceData(
        db,
        initialQuestion.questionKey,
        initialQuestion.paperId,
      );
      return {
        snapshot: snap,
        initialWorkspace: workspace,
        submittedKeys: submitted,
      };
    },
    {
      snapshot: emptyShenlunEssayStudioSnapshot(),
      initialWorkspace: {
        questionKey: initialQuestion.questionKey,
        draft: null,
        attempts: [],
        reviewsByAttempt: {},
        aiFeedbackByAttempt: {},
        annotations: [],
        paperAnnotations: [],
        smallWork: null,
        essayWork: null,
        activePaperSession: null,
      },
      submittedKeys: [],
    },
  );

  const initialItem: EssayStudioItem = {
    question: initialQuestion,
    drill: initialDrill,
    workspace: initialWorkspace,
  };

  const rawStep = typeof params.step === "string" ? params.step : "drill";
  const initialStep: EssayStudioStep =
    rawStep === "template" ? "template" : "drill";
  const initialOpenMaterials = params.materials === "1";
  const isGuokaoBlueprint = isActiveBlueprintGuokao();

  return (
    <EssayStudio
      summaries={summaries}
      initialItem={initialItem}
      initialSubmittedKeys={submittedKeys}
      initialSnapshot={snapshot}
      initialStep={initialStep}
      initialOpenMaterials={initialOpenMaterials}
      initialProvinceFilter={initialProvinceFilter}
      isGuokaoBlueprint={isGuokaoBlueprint}
    />
  );
}
