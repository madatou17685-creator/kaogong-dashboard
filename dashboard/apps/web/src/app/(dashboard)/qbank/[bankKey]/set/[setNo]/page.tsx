import { io } from "next/cache";
import { notFound } from "next/navigation";
import { QbankSetWorkbench } from "@/components/qbank/qbank-set-workbench";
import { loadQbankSetPageData } from "@/lib/queries/qbank";

export const instant = false;

export default async function QbankSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ bankKey: string; setNo: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  await io();
  const { bankKey, setNo: rawSetNo } = await params;
  const { mode: rawMode } = await searchParams;
  const setNo = Number(rawSetNo);
  if (!Number.isInteger(setNo) || setNo < 1) {
    notFound();
  }

  const data = loadQbankSetPageData(bankKey, setNo);
  if (!data) {
    notFound();
  }

  const initialMode = rawMode === "material" ? "material" : "mock";
  return <QbankSetWorkbench initialData={data} initialMode={initialMode} />;
}
