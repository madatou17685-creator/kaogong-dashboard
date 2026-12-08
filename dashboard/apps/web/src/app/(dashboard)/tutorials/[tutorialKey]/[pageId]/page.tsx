import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { IrTeachContent } from "@/components/tutorial/workbench/ir-teach-renderer";
import { LessonWorkbench } from "@/components/tutorial/workbench/lesson-workbench";
import { getTutorialDefinition } from "@kg/tutorial";
import { getCourseManifestIR, getLessonIR } from "@/lib/tutorial-ir";
import { loadLessonWorkbenchData } from "@/lib/queries/tutorial-workbench";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}): Promise<Metadata> {
  const { tutorialKey, pageId } = await params;
  if (tutorialKey === "shenlun-fangfa") {
    return { title: "方法手册 · 申论" };
  }
  if (tutorialKey === "shenlun") {
    return { title: "申论精练台" };
  }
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
 * - 行测全部课程走双模学习工作台（LessonIR + learning.db + fenbi.db）
 * - 申论旧路由永久重定向到 /shenlun
 */
export default async function TutorialPage({
  params,
  searchParams,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ tutorialKey, pageId }, sp] = await Promise.all([
    params,
    searchParams,
  ]);
  if (tutorialKey === "shenlun-fangfa") {
    permanentRedirect("/shenlun/method");
  }
  if (tutorialKey === "shenlun") {
    permanentRedirect("/shenlun");
  }
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) notFound();

  if (definition.moduleName !== null) {
    await io();
    const data = loadLessonWorkbenchData(tutorialKey, pageId);
    if (!data) notFound();
    const workbenchLesson = {
      ...data.lesson,
      teachBlocks: [],
      triggerCard: null,
    };
    const initialTab = sp.tab === "practice" ? "practice" : "study";
    const initialQuestionId =
      typeof sp.q === "string" && sp.q.trim().length > 0 ? sp.q.trim() : null;
    const rawSp = typeof sp.sourcePage === "string" ? Number(sp.sourcePage) : NaN;
    const initialSourcePage =
      Number.isInteger(rawSp) && rawSp > 0 ? rawSp : null;
    return (
      <LessonWorkbench
        manifest={data.manifest}
        lesson={workbenchLesson}
        prevLesson={data.prevLesson}
        nextLesson={data.nextLesson}
        initialSnapshot={data.snapshot}
        lessonDiagnostics={data.lessonDiagnostics}
        courseDiagnostic={data.courseDiagnostic}
        initialTab={initialTab}
        initialQuestionId={initialQuestionId}
        initialSourcePage={initialSourcePage}
        teachSlot={<IrTeachContent lesson={data.lesson} />}
      />
    );
  }

  if (tutorialKey === "shenlun-fangfa") {
    permanentRedirect(`/shenlun/method/${pageId}`);
  }
  permanentRedirect("/shenlun");
}
