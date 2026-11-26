import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { IrTeachContent } from "@/components/tutorial/workbench/ir-teach-renderer";
import { LessonWorkbench } from "@/components/tutorial/workbench/lesson-workbench";
import { getCourseManifestIR, getLessonIR } from "@/lib/tutorial-ir";
import { loadLessonWorkbenchData } from "@/lib/queries/tutorial-workbench";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pageId: string }>;
}): Promise<Metadata> {
  const { pageId } = await params;
  const lesson = getLessonIR("ziliaofenxi", pageId);
  const manifest = getCourseManifestIR("ziliaofenxi");
  if (lesson && manifest) {
    return { title: `${lesson.title} · ${manifest.title}` };
  }
  return { title: "资料分析（小P）· 教程" };
}

export const instant = false;

/** 资料分析旧路由 URL 保持兼容，内容全面切至行测 2.0 双模工作台 */
export default async function ZiliaofenxiTutorialPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  await io();
  const { pageId } = await params;
  if (pageId === "drills") {
    redirect("/tutorials/practice?mode=recognize&course=ziliaofenxi");
  }
  const data = loadLessonWorkbenchData("ziliaofenxi", pageId);
  if (!data) notFound();
  const workbenchLesson = {
    ...data.lesson,
    teachBlocks: [],
    triggerCard: null,
  };
  return (
    <LessonWorkbench
      manifest={data.manifest}
      lesson={workbenchLesson}
      prevLesson={data.prevLesson}
      nextLesson={data.nextLesson}
      initialSnapshot={data.snapshot}
      lessonDiagnostics={data.lessonDiagnostics}
      courseDiagnostic={data.courseDiagnostic}
      teachSlot={<IrTeachContent lesson={data.lesson} />}
    />
  );
}
