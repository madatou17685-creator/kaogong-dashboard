import type { Metadata } from "next";
import { io } from "next/cache";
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
  const [params, catalog] = await Promise.all([
    searchParams,
    buildTutorialLearningCatalog(),
  ]);
  return (
    <ReviewCenter
      catalog={catalog}
      initialTutorial={
        typeof params.tutorial === "string" ? params.tutorial : null
      }
      initialTab={readTab(params.tab)}
    />
  );
}
