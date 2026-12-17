import { redirect } from "next/navigation";
import { getShenlunCourseLesson } from "@kg/tutorial/shenlun-course";

export const instant = false;

export default async function ShenlunLegacyMethodDetailPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  const mapped = getShenlunCourseLesson(pageId);
  if (mapped) {
    redirect(`/shenlun/course/${mapped.slug}`);
  }
  redirect("/shenlun");
}
