import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunHubPage } from "@/components/shenlun-hub/hub-page";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "申论学习中心 · 考公仪表盘",
};

// 本机内容在请求时读取，不做静态预渲染。
export const instant = false;

const HUB_TUTORIAL_KEYS = new Set(["shenlun", "shenlun-fangfa"]);

/** 聚合页：不是第 9 个教程，不注册 TUTORIAL_REGISTRY，也不伪造 moduleName */
export default async function ShenlunHubRoute() {
  await io();
  const catalog = await buildTutorialLearningCatalog();
  const tutorials = catalog.tutorials.filter((tutorial) =>
    HUB_TUTORIAL_KEYS.has(tutorial.tutorialKey),
  );

  return <ShenlunHubPage catalog={{ tutorials }} />;
}
