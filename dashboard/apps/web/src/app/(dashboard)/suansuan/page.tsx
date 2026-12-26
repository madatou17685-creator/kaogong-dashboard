import type { Metadata } from "next";
import { io } from "next/cache";
import { getSuansuanSummary, type SuansuanSummary } from "@kg/db";
import { SuansuanHome } from "@/components/suansuan/suansuan-home";
import { withLearningReader } from "@/lib/learning-db";
import { getSuansuanData } from "@/lib/suansuan";

export const metadata: Metadata = {
  title: "速算练习",
  description:
    "四海速算提升训练营 61/62 期的本机练习：整套计时、单题型专项、错题重练。",
};

// 题库在本机 content/ 下，按请求读取，不做静态预渲染。
export const instant = false;

const EMPTY_LEARNING_SUMMARY: SuansuanSummary = {
  totalRuns: 0,
  totalQuestions: 0,
  totalCorrect: 0,
  last7dRuns: 0,
  last7dQuestions: 0,
  last7dCorrect: 0,
  lastRunAt: null,
};

export default async function SuansuanRoute() {
  await io();
  const data = await getSuansuanData();
  const learningSummary = withLearningReader(
    (db) => getSuansuanSummary(db),
    EMPTY_LEARNING_SUMMARY,
  );

  return (
    <SuansuanHome
      index={data.index}
      sourceLabel={data.sourceLabel}
      generatedAt={data.generatedAt}
      error={data.error}
      learningSummary={learningSummary}
    />
  );
}
