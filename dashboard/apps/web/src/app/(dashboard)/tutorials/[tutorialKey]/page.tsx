import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { TutorialCourseDetail } from "@/components/tutorial/tutorial-course-detail";
import { getTutorialDefinition } from "@kg/tutorial";
import { getTutorialIndex } from "@/lib/tutorial";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}): Promise<Metadata> {
  const { tutorialKey } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  return {
    title: definition
      ? `${definition.title} · 教程`
      : "教程",
    description: definition?.subtitle ?? undefined,
  };
}

/**
 * /tutorials/[tutorialKey]：课程详情页（M35.1）
 *
 * 未知 key → notFound()（Next 16 PPR 下为 404 UI，HTTP 可能 200）；
 * 无内容 → EmptyState + 构建命令；有内容 → 章节/页行/双进度/来源折叠。
 * 阅读路由仍由 /tutorials/[tutorialKey]/[pageId] 承担。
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

  const index = getTutorialIndex(tutorialKey);
  const catalog = await buildTutorialLearningCatalog([tutorialKey]);
  const tutorial =
    catalog.tutorials.find((entry) => entry.tutorialKey === tutorialKey) ??
    null;

  if (!index || index.pages.length === 0 || !tutorial) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden />}
          title="教程内容尚未导入"
          description={
            <span>
              运行{" "}
              <code className="text-muted">
                {tutorial?.buildCommand ??
                  (tutorialKey === "ziliaofenxi"
                    ? "npm run tutorial:import -- --all"
                    : `npm run tutorial:build -- --tutorial ${tutorialKey} --all`)}
              </code>{" "}
              后再回到本页。
            </span>
          }
        />
      </section>
    );
  }

  return (
    <TutorialCourseDetail
      tutorial={tutorial}
      index={index}
      sourceLabel={definition.sourceLabel}
      sourceNote={definition.sourceNote ?? null}
      reviewHref="/tutorials/review"
    />
  );
}
