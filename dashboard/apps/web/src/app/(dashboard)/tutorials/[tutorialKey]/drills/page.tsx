import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "@/components/states";
import { DrillCenter } from "@/components/tutorial/drill-center";
import { buildShuliangDrillData } from "@/lib/shuliang-drills";
import { buildTuxingDrillData } from "@/lib/tuxing-drills";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  const { tutorialKey } = await params;
  return {
    title:
      tutorialKey === "tuxing" ? "图形推理训练场" : "数量关系训练场",
  };
}

/** 教程训练场：shuliang（M56.3）/ tuxing（M60） */
export default async function TutorialDrillsPage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  await io();
  const { tutorialKey } = await params;
  if (tutorialKey !== "shuliang" && tutorialKey !== "tuxing") notFound();

  const data =
    tutorialKey === "tuxing"
      ? buildTuxingDrillData(tutorialKey)
      : buildShuliangDrillData(tutorialKey);
  const backHref = `/tutorials/${tutorialKey}`;
  const emptyDescription =
    tutorialKey === "tuxing"
      ? "先构建图形推理教程内容，再回到本页。"
      : "先构建数量关系教程内容，再回到本页。";

  if (!data) {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          返回课程
        </Link>
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState title="训练场还没有题目" description={emptyDescription} />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href={backHref}
        className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        返回课程
      </Link>
      <DrillCenter tutorialKey={tutorialKey} data={data} />
    </div>
  );
}
