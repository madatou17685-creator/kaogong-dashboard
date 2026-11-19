import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunMethodCatalog } from "@/components/shenlun/method-catalog";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";
import { readShenlunProvince } from "@/lib/shenlun-province";

export const metadata: Metadata = {
  title: "申论方法论",
  description: "申论方法论 4 章 17 节：通用方法、小题、大作文与训练闭环。",
};

export const instant = false;

export default async function ShenlunMethodRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [query, catalog] = await Promise.all([
    searchParams,
    buildTutorialLearningCatalog(["shenlun-fangfa"]),
  ]);
  const province = readShenlunProvince(query.province);
  const methodCatalog = {
    tutorials: catalog.tutorials.filter(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ),
  };
  return <ShenlunMethodCatalog catalog={methodCatalog} province={province} />;
}
