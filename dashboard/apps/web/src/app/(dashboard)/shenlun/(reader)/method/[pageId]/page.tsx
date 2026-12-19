import { redirect } from "next/navigation";
import { resolveShenlunCurriculumSlug } from "@kg/tutorial/shenlun-curriculum";

export const instant = false;

export default async function ShenlunLegacyMethodDetailPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  const canonical = resolveShenlunCurriculumSlug(pageId);
  if (canonical) {
    redirect(`/shenlun/learn/${canonical}`);
  }
  redirect("/shenlun");
}
