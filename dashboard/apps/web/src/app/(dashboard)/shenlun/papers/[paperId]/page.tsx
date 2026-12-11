import { io } from "next/cache";
import { permanentRedirect } from "next/navigation";

export const instant = false;

export default async function RetiredShenlunPaperDetailRoute({
  params,
}: {
  params: Promise<{ paperId: string }>;
}): Promise<never> {
  const { paperId } = await params;
  await io();
  permanentRedirect(`/shenlun/practice?view=papers&paper=${encodeURIComponent(paperId)}`);
}
