import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunMethodCatalog } from "@/components/shenlun/method-catalog";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "申论方法论",
  description: "申论方法论 4 章 17 节：通用方法、小题、大作文与训练闭环。",
};

export const instant = false;

export default async function ShenlunMethodRoute() {
  await io();
  const catalog = await buildTutorialLearningCatalog(["shenlun-fangfa"]);
  const methodCatalog = {
    tutorials: catalog.tutorials.filter(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ),
  };
  return <ShenlunMethodCatalog catalog={methodCatalog} />;
}
