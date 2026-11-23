import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunEssayStudioSnapshot,
  getShenlunEssayStudioSnapshot,
  getShenlunQuestionWorkspaceData,
} from "@kg/db";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import {
  EssayStudio,
  type EssayStudioItem,
  type EssayStudioStep,
} from "@/components/shenlun/essay/essay-studio";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunUnifiedQuestion } from "@/lib/shenlun2-projection";

export const metadata: Metadata = {
  title: "大作文专项 · 申论",
  description: "江浙 11 道大作文真题冲刺兜底工坊：快拆题、填兜底模板、四合一素材库与上手精批。",
};

export const instant = false;

export default async function ShenlunEssayRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const params = await searchParams;

  const loaded = await Promise.all(
    SHENLUN_ESSAY_DRILLS.map(async (drill) => {
      const [paperId, questionId] = drill.questionKey.split("/");
      if (!paperId || !questionId) return null;
      const res = await loadShenlunUnifiedQuestion(paperId, questionId);
      if (!res.data) return null;
      return { question: res.data, drill };
    }),
  );

  const valid = loaded
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.question.year - a.question.year);

  if (valid.length === 0) {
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

  const { snapshot, items } = withLearningReader(
    (db) => {
      const snap = getShenlunEssayStudioSnapshot(db);
      const list: EssayStudioItem[] = valid.map((entry) => ({
        question: entry.question,
        drill: entry.drill,
        workspace: getShenlunQuestionWorkspaceData(
          db,
          entry.question.questionKey,
          entry.question.paperId,
        ),
      }));
      return { snapshot: snap, items: list };
    },
    {
      snapshot: emptyShenlunEssayStudioSnapshot(),
      items: valid.map((entry) => ({
        question: entry.question,
        drill: entry.drill,
        workspace: {
          questionKey: entry.question.questionKey,
          draft: null,
          attempts: [],
          reviewsByAttempt: {},
          annotations: [],
          activePaperSession: null,
        },
      })),
    },
  );

  const rawStep = typeof params.step === "string" ? params.step : "drill";
  const initialStep: EssayStudioStep =
    rawStep === "template" || rawStep === "write" ? rawStep : "drill";
  const initialQuestion =
    typeof params.question === "string" ? params.question : null;
  const initialOpenMaterials = params.materials === "1";

  return (
    <EssayStudio
      items={items}
      initialSnapshot={snapshot}
      initialQuestionKey={initialQuestion}
      initialStep={initialStep}
      initialOpenMaterials={initialOpenMaterials}
    />
  );
}
