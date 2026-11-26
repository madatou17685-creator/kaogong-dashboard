import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { CourseWorkbenchOverview } from "@/components/tutorial/workbench/course-workbench-overview";
import { getTutorialDefinition } from "@kg/tutorial";
import { loadCourseWorkbenchData } from "@/lib/queries/tutorial-workbench";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}): Promise<Metadata> {
  const { tutorialKey } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  return {
    title: definition ? `${definition.title} · 教程` : "教程",
    description: definition?.subtitle ?? undefined,
  };
}

/**
 * /tutorials/[tutorialKey]：
 * - 7 门行测课程走诊断化课程工作台（IR + fenbi.db + learning.db）
 * - 申论（shenlun / shenlun-fangfa）保留原课程组件，领域彻底解耦
 */
export default async function TutorialCoursePage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  await connection();

  const { tutorialKey } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) notFound();

  if (definition.moduleName !== null) {
    const data = loadCourseWorkbenchData(tutorialKey);
    if (!data) {
      return (
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            icon={<BookOpen className="size-6" aria-hidden />}
            title="教程内容尚未构建"
            description={
              <span>
                请先在 dashboard 下执行{" "}
                <code className="text-muted">npm run tutorial:ir</code>{" "}
                后刷新本页。
              </span>
            }
          />
        </section>
      );
    }
    return <CourseWorkbenchOverview data={data} />;
  }

  if (tutorialKey === "shenlun-fangfa") {
    permanentRedirect("/shenlun/method");
  }
  permanentRedirect("/shenlun");
}
