import type { Metadata } from "next";
import { io } from "next/cache";
import { TutorialHome } from "@/components/tutorial/tutorial-home";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "教程 · 考公仪表盘",
};

// 本地快照在请求时读取；不做静态预渲染，避免 build 时把内容烤进 HTML。
export const instant = false;

export default async function TutorialsPage() {
  await io();
  const catalog = await buildTutorialLearningCatalog();

  return <TutorialHome catalog={catalog} reviewHref="/tutorials/review" />;
}
