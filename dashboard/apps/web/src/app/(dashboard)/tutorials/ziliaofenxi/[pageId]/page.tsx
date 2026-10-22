import type { Metadata } from "next";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";

export const metadata: Metadata = {
  title: "资料分析（小P）· 教程 · 考公仪表盘",
};

// 动态 pageId 无法在构建期得知；允许该段阻塞在服务端渲染。
export const instant = false;

/** 资料分析旧路由：URL / 书签 / 进度 key 全部保持不变（T10.1） */
export default async function ZiliaofenxiTutorialPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  return <TutorialReaderPage tutorialKey="ziliaofenxi" pageId={pageId} />;
}
