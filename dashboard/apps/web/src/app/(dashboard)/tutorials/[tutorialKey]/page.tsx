import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { CourseWorkbenchOverview } from "@/components/tutorial/workbench/course-workbench-overview";
import { getTutorialDefinition } from "@kg/tutorial";
import { loadCourseWorkbenchData } from "@/lib/queries/tutorial-workbench";

export const instant = false;

const LEGACY_PANDUAN_REDIRECTS: Record<string, string> = {
  xingshi: "/tutorials/panduan/panduan-c1-p1",
  lunzheng: "/tutorials/panduan/panduan-c2-p1",
  dingyi: "/tutorials/panduan/panduan-c4-p1",
  leibi: "/tutorials/panduan/panduan-c5-p1",
  yituowu: "/tutorials/panduan/panduan-c6-p1",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}): Promise<Metadata> {
  const { tutorialKey } = await params;
  if (tutorialKey === "shenlun-fangfa") {
    return { title: "方法手册 · 申论工坊" };
  }
  if (tutorialKey === "shenlun") {
    return { title: "申论工坊" };
  }
  if (tutorialKey in LEGACY_PANDUAN_REDIRECTS) {
    return { title: "判断推理（程意＋薛睿＋聂佳） · 教程" };
  }
  const definition = getTutorialDefinition(tutorialKey);
  return {
    title: definition ? `${definition.title} · 教程` : "教程",
    description: definition?.subtitle ?? undefined,
  };
}

/**
 * /tutorials/[tutorialKey]：
 * - 11 门行测课程走诊断化课程工作台（IR + fenbi.db + learning.db）
 * - 申论旧路由保留 308 永久重定向至 /shenlun*
 */
export default async function TutorialCoursePage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  const { tutorialKey } = await params;
  if (tutorialKey === "shenlun-fangfa") {
    permanentRedirect("/shenlun/method");
  }
  if (tutorialKey === "shenlun") {
    permanentRedirect("/shenlun");
  }
  const legacyTarget = LEGACY_PANDUAN_REDIRECTS[tutorialKey];
  if (legacyTarget) {
    permanentRedirect(legacyTarget);
  }

  await io();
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

  notFound();
}
