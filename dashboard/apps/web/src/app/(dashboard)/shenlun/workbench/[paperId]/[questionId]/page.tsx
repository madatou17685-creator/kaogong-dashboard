import { io } from "next/cache";
import { permanentRedirect } from "next/navigation";

export const instant = false;

export default async function RetiredShenlunWorkbenchQuestionRoute({
  params,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
}): Promise<never> {
  await io();
  const { paperId, questionId } = await params;
  permanentRedirect(`/shenlun/q/${paperId}/${questionId}`);
}
