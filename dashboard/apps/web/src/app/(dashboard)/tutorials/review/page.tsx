import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { ReviewCenter } from "@/components/tutorial/review-center";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";
import type { TutorialReviewKind } from "@/lib/tutorial-learning";

export const metadata: Metadata = {
  title: "教程复习中心",
};

export const instant = false;

const REVIEW_TABS: readonly TutorialReviewKind[] = [
  "pending",
  "scheduled",
  "favorite",
  "note",
  "bookmark",
];

const SHENLUN_KEYS = new Set(["shenlun", "shenlun-fangfa"]);

function readTab(value: string | string[] | undefined): TutorialReviewKind {
  return typeof value === "string" &&
    (REVIEW_TABS as readonly string[]).includes(value)
    ? (value as TutorialReviewKind)
    : "pending";
}

export default async function TutorialReviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const params = await searchParams;
  const rawTutorial =
    typeof params.tutorial === "string" ? params.tutorial.trim() : null;
  const tab = readTab(params.tab);

  // 申论方法论复习继续保留原 ReviewCenter，保证申论学习体验 0 受影响
  if (rawTutorial && SHENLUN_KEYS.has(rawTutorial)) {
    const catalog = await buildTutorialLearningCatalog();
    return (
      <ReviewCenter
        catalog={catalog}
        initialTutorial={rawTutorial}
        initialTab={tab}
      />
    );
  }

  // 行测旧复习中心入口统一平滑分流至 Tutorial 2.0 刷题引擎与个人讲义夹
  const courseParam = rawTutorial ? `&course=${encodeURIComponent(rawTutorial)}` : "";
  if (tab === "favorite") {
    redirect(`/tutorials/notebook?tab=favorites${courseParam}`);
  }
  if (tab === "note" || tab === "bookmark") {
    redirect(`/tutorials/notebook?tab=notes${courseParam}`);
  }
  const modeParam = tab === "scheduled" ? "due" : "due";
  redirect(`/tutorials/practice?mode=${modeParam}${courseParam}`);
}
