import type { Metadata } from "next";
import { io } from "next/cache";
import { ReviewCenter } from "@/components/tutorial/review-center";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "教程复习中心 · 考公仪表盘",
};

export const instant = false;

export default async function TutorialReviewPage() {
  await io();
  const catalog = await buildTutorialLearningCatalog();
  return <ReviewCenter catalog={catalog} />;
}
