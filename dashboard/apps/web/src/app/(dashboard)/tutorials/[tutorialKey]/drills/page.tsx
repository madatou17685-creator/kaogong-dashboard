import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "@/components/states";
import { DrillCenter } from "@/components/tutorial/drill-center";
import { buildShuliangDrillData } from "@/lib/shuliang-drills";

export const instant = false;

export async function generateMetadata() {
  return { title: "数量关系训练场" };
}

/** /tutorials/shuliang/drills：识别 / 限时 / 回炉（M56.3） */
export default async function ShuliangDrillsPage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  await io();
  const { tutorialKey } = await params;
  if (tutorialKey !== "shuliang") notFound();

  const data = buildShuliangDrillData(tutorialKey);
  if (!data) {
    return (
      <div className="space-y-4">
        <Link
          href="/tutorials/shuliang"
          className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          返回课程
        </Link>
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            title="训练场还没有题目"
            description="先构建数量关系教程内容，再回到本页。"
          />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/tutorials/shuliang"
        className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        返回课程
      </Link>
      <DrillCenter tutorialKey={tutorialKey} data={data} />
    </div>
  );
}
