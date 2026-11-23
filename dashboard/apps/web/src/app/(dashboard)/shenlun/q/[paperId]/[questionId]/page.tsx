import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  getShenlunQuestionWorkspaceData,
  listMigratedStorageKeys,
} from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { SplitWorkspace } from "@/components/shenlun/workspace/split-workspace";
import { withLearningReader } from "@/lib/learning-db";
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
      ? `${result.data.title} · 申论精练`
      : "申论精练工作台",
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
  const { initialData, migratedKeys } = withLearningReader(
    (db) => ({
      initialData: getShenlunQuestionWorkspaceData(
        db,
        question.questionKey,
        question.paperId,
      ),
      migratedKeys: listMigratedStorageKeys(db),
    }),
    {
      initialData: {
        questionKey: question.questionKey,
        draft: null,
        attempts: [],
        reviewsByAttempt: {},
        annotations: [],
        activePaperSession: null,
      },
      migratedKeys: [] as string[],
    },
  );

  const stageParam =
    query.stage === "revise" || query.stage === "review"
      ? query.stage
      : undefined;

  return (
    <SplitWorkspace
      question={question}
      initialData={initialData}
      migratedKeys={migratedKeys}
      initialStage={stageParam}
    />
  );
}
