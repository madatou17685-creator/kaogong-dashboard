import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ShenlunPaperOverview } from "@/components/shenlun/paper-overview";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ paperId: string }>;
}): Promise<Metadata> {
  const { paperId } = await params;
  const result = await getShenlunBankManifest();
  const paper = result.data?.papers.find((item) => item.paperId === paperId);
  return {
    title: paper
      ? `${paper.title} · 申论整卷 · 考公仪表盘`
      : "申论整卷 · 考公仪表盘",
  };
}

export default async function ShenlunPaperRoute({
  params,
}: {
  params: Promise<{ paperId: string }>;
}) {
  await io();
  const [{ paperId }, result] = await Promise.all([
    params,
    getShenlunBankManifest(),
  ]);
  if (result.data === null) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold tracking-tight text-ink">整卷</h1>
        <p className="text-sm text-muted">{result.error}</p>
      </div>
    );
  }
  if (!result.data.papers.some((paper) => paper.paperId === paperId)) {
    notFound();
  }
  return <ShenlunPaperOverview manifest={result.data} paperId={paperId} />;
}
