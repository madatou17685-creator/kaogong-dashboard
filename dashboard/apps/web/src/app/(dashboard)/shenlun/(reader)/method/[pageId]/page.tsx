import type { Metadata } from "next";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";
import { MethodReadTracker } from "@/components/shenlun/method-read-tracker";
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
    title: page ? `${page.title} · 申论方法手册` : "申论方法手册",
  };
}

export default async function ShenlunMethodPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  return (
    <>
      <MethodReadTracker lessonId={pageId} />
      <TutorialReaderPage
        tutorialKey="shenlun-fangfa"
        pageId={pageId}
        backHref="/shenlun/method"
        backLabel="方法手册"
      />
    </>
  );
}
