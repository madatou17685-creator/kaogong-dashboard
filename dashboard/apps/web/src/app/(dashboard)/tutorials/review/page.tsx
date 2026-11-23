import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation";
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

  if (rawTutorial && SHENLUN_KEYS.has(rawTutorial)) {
    redirect("/shenlun/review");
  }

  const courseParam = rawTutorial
    ? `&course=${encodeURIComponent(rawTutorial)}`
    : "";
  if (tab === "favorite") {
    redirect(`/tutorials/notebook?tab=favorites${courseParam}`);
  }
  if (tab === "note" || tab === "bookmark") {
    redirect(`/tutorials/notebook?tab=notes${courseParam}`);
  }
  redirect(`/tutorials/practice?mode=due${courseParam}`);
}
