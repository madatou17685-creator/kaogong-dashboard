import type { Metadata } from "next";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";
import { getShenlunGuidedPageData } from "@/lib/shenlun-guided";
import { getTutorialPage } from "@/lib/tutorial";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pageId: string }>;
}): Promise<Metadata> {
  const { pageId } = await params;
  const page = getTutorialPage("shenlun-fangfa", pageId);
  return {
    title: page
      ? `${page.title} · 申论方法论 · 考公仪表盘`
      : "申论方法论 · 考公仪表盘",
  };
}

/** /shenlun/method/[pageId]：复用教程阅读页，返回入口改为申论学习中心 */
export default async function ShenlunMethodPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  const guided = await getShenlunGuidedPageData(pageId);
  return (
    <TutorialReaderPage
      tutorialKey="shenlun-fangfa"
      pageId={pageId}
      backHref="/shenlun"
      backLabel="申论学习中心"
      guided={guided}
    />
  );
}
