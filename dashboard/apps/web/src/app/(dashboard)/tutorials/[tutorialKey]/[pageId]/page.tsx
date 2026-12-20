import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { IrTeachContent } from "@/components/tutorial/workbench/ir-teach-renderer";
import { LessonWorkbench } from "@/components/tutorial/workbench/lesson-workbench";
import { getTutorialDefinition } from "@kg/tutorial";
import { resolveShenlunCurriculumSlug } from "@kg/tutorial/shenlun-curriculum";
import { getCourseManifestIR, getLessonIR } from "@/lib/tutorial-ir";
import { loadLessonWorkbenchData } from "@/lib/queries/tutorial-workbench";

export const instant = false;

const LEGACY_PANDUAN_PAGE_REDIRECTS: Record<string, string> = {
  xingshi: "/tutorials/panduan/panduan-c1-p1",
  lunzheng: "/tutorials/panduan/panduan-c2-p1",
  dingyi: "/tutorials/panduan/panduan-c4-p1",
  leibi: "/tutorials/panduan/panduan-c5-p1",
  yituowu: "/tutorials/panduan/panduan-c6-p1",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string; pageId: string }>;
}): Promise<Metadata> {
  const { tutorialKey, pageId } = await params;
  if (tutorialKey === "shenlun-fangfa") {
    return { title: "方法手册 · 申论工坊" };
  }
  if (tutorialKey === "shenlun") {
    return { title: "申论工坊" };
  }
  if (tutorialKey in LEGACY_PANDUAN_PAGE_REDIRECTS) {
    return { title: "判断推理（程意＋薛睿＋聂佳） · 教程" };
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
    const canonical = resolveShenlunCurriculumSlug(pageId);
    permanentRedirect(canonical ? `/shenlun/learn/${canonical}` : "/shenlun");
  }
  if (tutorialKey === "shenlun") {
    permanentRedirect("/shenlun");
  }
  const legacyTarget = LEGACY_PANDUAN_PAGE_REDIRECTS[tutorialKey];
  if (legacyTarget) {
    permanentRedirect(legacyTarget);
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

  permanentRedirect("/shenlun");
}
