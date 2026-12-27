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
  searchParams: Promise<{
    mode?: string;
    category?: string;
    tab?: string;
    i?: string;
  }>;
}) {
  await io();
  const { bankKey } = await params;
  const { mode: rawMode, category, tab, i } = await searchParams;

  // 兼容直链 ?mode=wrong 与 ?mode=favorite，不再静默回落到坑题队列
  const mode: QbankDrillMode =
    rawMode === "category"
      ? "category"
      : rawMode === "review" || rawMode === "wrong" || rawMode === "favorite"
        ? "review"
        : "pitfall";
  const reviewTab: QbankReviewTab =
    rawMode === "wrong" || tab === "wrong"
      ? "wrong"
      : rawMode === "favorite" || tab === "favorite"
        ? "favorite"
        : "due";

  const data = loadQbankDrillPageData(bankKey, {
    mode,
    category: category ?? null,
    reviewTab,
  });
  if (!data) {
    notFound();
  }

  const parsedOneBased = i ? Number(i) : 1;
  const initialCursor =
    Number.isInteger(parsedOneBased) && parsedOneBased >= 1
      ? Math.min(Math.max(0, data.items.length - 1), parsedOneBased - 1)
      : 0;

  return (
    <QbankDrillWorkbench
      key={`${bankKey}:${mode}:${data.category ?? ""}:${reviewTab}:${initialCursor}`}
      initialData={data}
      initialCursor={initialCursor}
    />
  );
}
