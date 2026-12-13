import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getCourseManifestIR } from "@/lib/tutorial-ir";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  const { tutorialKey } = await params;
  const manifest = getCourseManifestIR(tutorialKey);
  return {
    title: manifest ? `${manifest.title} · 专项刷题` : "专项刷题",
  };
}

/**
 * Tutorial 2.0：原单课受限 drills 路由统一收敛到支持全 7 门行测的 /tutorials/practice 识别训练场。
 */
export default async function TutorialDrillsPage({
  params,
}: {
  params: Promise<{ tutorialKey: string }>;
}) {
  await io();
  const { tutorialKey } = await params;
  if (
    tutorialKey === "xingshi" ||
    tutorialKey === "lunzheng" ||
    tutorialKey === "dingyi" ||
    tutorialKey === "leibi" ||
    tutorialKey === "yituowu"
  ) {
    redirect("/tutorials/practice?mode=recognize&course=panduan");
  }
  const manifest = getCourseManifestIR(tutorialKey);
  if (!manifest) notFound();

  redirect(`/tutorials/practice?mode=recognize&course=${encodeURIComponent(manifest.courseKey)}`);
}
