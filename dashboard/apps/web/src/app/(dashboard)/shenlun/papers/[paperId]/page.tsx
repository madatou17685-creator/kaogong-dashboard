import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ShenlunPaperOverview } from "@/components/shenlun/paper-overview";
import { PageHeader } from "@/components/ui/page-header";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { buildShenlunProvinceSwitchOptions } from "@/lib/shenlun-province";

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
      ? `${paper.title} · 申论整卷`
      : "申论整卷",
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
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 整卷"
          title="整卷"
          description={result.error ?? "题库未就绪。"}
        />
      </div>
    );
  }
  if (!result.data.papers.some((paper) => paper.paperId === paperId)) {
    notFound();
  }
  const paper = result.data.papers.find((item) => item.paperId === paperId);
  const province = paper?.province ?? "jiangsu-a";
  const provinceOptions = buildShenlunProvinceSwitchOptions(
    result.data,
    province,
    "/shenlun/papers",
  );
  return (
    <ShenlunPaperOverview
      manifest={result.data}
      paperId={paperId}
      provinceOptions={provinceOptions}
    />
  );
}
