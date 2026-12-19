import { redirect } from "next/navigation";
import { resolveShenlunCurriculumSlug } from "@kg/tutorial/shenlun-curriculum";

export const instant = false;

/**
 * 旧版 /shenlun/course/[slug] 路由兼容跳转至新版按题型 23 讲工作台 /shenlun/learn/[slug]
 */
export default async function ShenlunLegacyCourseRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const canonical = resolveShenlunCurriculumSlug(slug);
  if (canonical) {
    redirect(`/shenlun/learn/${canonical}`);
  }
  redirect("/shenlun");
}
