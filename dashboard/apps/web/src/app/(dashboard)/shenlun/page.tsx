import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunHubPage } from "@/components/shenlun/hub-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "申论 · 考公仪表盘",
  description: "江苏 A 类申论真题题库：题型专项、整卷、一站式作答。",
};

// 题库与个人进度都在本机，按请求读取，不做静态预渲染。
export const instant = false;

export default async function ShenlunRoute() {
  await io();
  const [result, catalog] = await Promise.all([
    getShenlunBankManifest(),
    buildTutorialLearningCatalog(),
  ]);
  const methodCatalog = {
    tutorials: catalog.tutorials.filter(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ),
  };
  return (
    <ShenlunHubPage
      manifest={result.data}
      error={result.error}
      methodCatalog={methodCatalog}
    />
  );
}
