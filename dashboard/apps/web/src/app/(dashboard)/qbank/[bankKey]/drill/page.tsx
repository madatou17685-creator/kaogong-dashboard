import { io } from "next/cache";
import { notFound } from "next/navigation";
import { QbankDrillWorkbench } from "@/components/qbank/qbank-drill-workbench";
import {
  loadQbankDrillPageData,
  type QbankDrillMode,
  type QbankReviewTab,
} from "@/lib/queries/qbank";

export const instant = false;

export default async function QbankDrillPage({
  params,
  searchParams,
}: {
  params: Promise<{ bankKey: string }>;
  searchParams: Promise<{ mode?: string; category?: string; tab?: string }>;
}) {
  await io();
  const { bankKey } = await params;
  const { mode: rawMode, category, tab } = await searchParams;

  const mode: QbankDrillMode =
    rawMode === "category"
      ? "category"
      : rawMode === "review"
        ? "review"
        : "pitfall";
  const reviewTab: QbankReviewTab =
    tab === "wrong" ? "wrong" : tab === "favorite" ? "favorite" : "due";

  const data = loadQbankDrillPageData(bankKey, {
    mode,
    category: category ?? null,
    reviewTab,
  });
  if (!data) {
    notFound();
  }

  return (
    <QbankDrillWorkbench
      key={`${bankKey}:${mode}:${data.category ?? ""}:${reviewTab}`}
      initialData={data}
    />
  );
}
