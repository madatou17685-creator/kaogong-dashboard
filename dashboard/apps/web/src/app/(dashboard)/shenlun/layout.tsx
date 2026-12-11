import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import {
  getShenlunOverviewSnapshot,
  getShenlunPaperQuestionStages,
  listMigratedStorageKeys,
} from "@kg/db";
import {
  ShenlunLayoutBanner,
  type ShenlunActiveExamSummary,
} from "@/components/shenlun/shenlun-layout-banner";
import { withLearningReader } from "@/lib/learning-db";
import { getShenlunBankPaper } from "@/lib/shenlun-bank";

async function ShenlunLayoutBannerLoader() {
  await io();
  const { migratedKeys, activeSession } = withLearningReader(
    (db) => {
      const overview = getShenlunOverviewSnapshot(db);
      const running =
        overview.sessions.find(
          (session) =>
            session.examMode &&
            session.completedAt === null &&
            session.abandonedAt === null,
        ) ?? null;
      return {
        migratedKeys: listMigratedStorageKeys(db),
        activeSession: running,
      };
    },
    {
      migratedKeys: [] as string[],
      activeSession: null,
    },
  );

  let activeExam: ShenlunActiveExamSummary | null = null;
  if (activeSession) {
    const paperRes = await getShenlunBankPaper(activeSession.paperId);
    if (paperRes.data && paperRes.data.questionKeys.length > 0) {
      const stages = withLearningReader(
        (db) =>
          getShenlunPaperQuestionStages(db, activeSession.paperId, {
            paperSessionId: activeSession.id,
          }),
        {} as Record<string, "submitted" | "draft" | "none">,
      );
      const firstUnansweredKey =
        paperRes.data.questionKeys.find((qk) => stages[qk] !== "submitted") ??
        paperRes.data.questionKeys[0]!;
      const firstQuestionId = firstUnansweredKey.split("/")[1] ?? "q1";
      activeExam = {
        paperId: activeSession.paperId,
        paperTitle: paperRes.data.title,
        firstQuestionId,
        startedAt: activeSession.startedAt,
        durationLimitSec: activeSession.durationLimitSec,
      };
    }
  }

  return (
    <ShenlunLayoutBanner
      migratedKeys={migratedKeys}
      activeExam={activeExam}
    />
  );
}

export default function ShenlunSectionLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <ShenlunLayoutBannerLoader />
      </Suspense>
      {children}
    </>
  );
}
