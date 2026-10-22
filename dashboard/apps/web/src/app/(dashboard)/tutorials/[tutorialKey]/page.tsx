import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { getTutorialDefinition } from "@kg/tutorial";
import { getTutorialIndex } from "@/lib/tutorial";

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
      ? `${definition.title} · 教程 · 考公仪表盘`
      : "教程 · 考公仪表盘",
  };
}

/** /tutorials/[tutorialKey] → 跳到默认页；未知 key → 404 */
export default async function TutorialEntryPage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  await connection();

  const { tutorialKey } = await params;
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) notFound();

  const index = getTutorialIndex(tutorialKey);

  if (!index || index.pages.length === 0) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden />}
          title="教程内容尚未导入"
          description={
            <span>
              运行{" "}
              <code className="text-muted">
                {tutorialKey === "ziliaofenxi"
                  ? "npm run tutorial:import -- --all"
                  : `npm run tutorial:build -- --tutorial ${tutorialKey} --all`}
              </code>{" "}
              后再回到本页。
            </span>
          }
        />
      </section>
    );
  }

  redirect(`${definition.basePath}/${index.defaultPageId}`);
}
