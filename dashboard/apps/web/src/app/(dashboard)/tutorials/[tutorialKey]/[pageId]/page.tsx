import type { Metadata } from "next";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";
import { getTutorialDefinition } from "@kg/tutorial";
import { getShenlunGuidedPageData } from "@/lib/shenlun-guided";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}): Promise<Metadata> {
  const { tutorialKey, pageId } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  return {
    title: definition
      ? `${definition.title} · ${pageId} · 考公仪表盘`
      : "教程 · 考公仪表盘",
  };
}

/** /tutorials/[tutorialKey]/[pageId]：与资料分析共用阅读页（T10.1） */
export default async function TutorialPage({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}) {
  const { tutorialKey, pageId } = await params;
  const guided =
    tutorialKey === "shenlun-fangfa"
      ? await getShenlunGuidedPageData(pageId)
      : null;
  return (
    <TutorialReaderPage
      tutorialKey={tutorialKey}
      pageId={pageId}
      guided={guided}
    />
  );
}
