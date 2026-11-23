import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";
import { IrTeachContent } from "@/components/tutorial/workbench/ir-teach-renderer";
import { LessonWorkbench } from "@/components/tutorial/workbench/lesson-workbench";
import { getTutorialDefinition } from "@kg/tutorial";
import { getShenlunGuidedPageData } from "@/lib/shenlun-guided";
import { getCourseManifestIR, getLessonIR } from "@/lib/tutorial-ir";
import { loadLessonWorkbenchData } from "@/lib/queries/tutorial-workbench";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}): Promise<Metadata> {
  const { tutorialKey, pageId } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return { title: "教程" };

  if (definition.moduleName !== null) {
    const lesson = getLessonIR(tutorialKey, pageId);
    const manifest = getCourseManifestIR(tutorialKey);
    if (lesson && manifest) {
      return { title: `${lesson.title} · ${manifest.title}` };
    }
  }

  return {
    title: `${definition.title} · ${pageId}`,
  };
}

/**
 * /tutorials/[tutorialKey]/[pageId]：
 * - 行测 7 门课走双模学习工作台（LessonIR + learning.db + fenbi.db）
 * - 申论保持独立阅读页，彻底解耦
 */
export default async function TutorialPage({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}) {
  const { tutorialKey, pageId } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) notFound();

  if (definition.moduleName !== null) {
    await io();
    const data = loadLessonWorkbenchData(tutorialKey, pageId);
    if (!data) notFound();
    return (
      <LessonWorkbench
        manifest={data.manifest}
        lesson={data.lesson}
        prevLesson={data.prevLesson}
        nextLesson={data.nextLesson}
        initialSnapshot={data.snapshot}
        lessonDiagnostics={data.lessonDiagnostics}
        courseDiagnostic={data.courseDiagnostic}
        teachSlot={<IrTeachContent lesson={data.lesson} />}
      />
    );
  }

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
