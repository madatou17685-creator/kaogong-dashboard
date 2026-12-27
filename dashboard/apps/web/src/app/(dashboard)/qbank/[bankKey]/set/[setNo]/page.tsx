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
  searchParams: Promise<{ mode?: string; view?: string; sessionId?: string }>;
}) {
  await io();
  const { bankKey, setNo: rawSetNo } = await params;
  const { mode: rawMode, view, sessionId } = await searchParams;
  const setNo = Number(rawSetNo);
  if (!Number.isInteger(setNo) || setNo < 1) {
    notFound();
  }

  const data = loadQbankSetPageData(bankKey, setNo, {
    view: view ?? null,
    sessionId: sessionId ?? null,
  });
  if (!data) {
    notFound();
  }

  const initialMode = rawMode === "material" ? "material" : "mock";
  return (
    <QbankSetWorkbench
      key={`${bankKey}:${setNo}:${initialMode}:${view ?? ""}:${sessionId ?? ""}:${data.activeMockSession?.id ?? ""}`}
      initialData={data}
      initialMode={initialMode}
    />
  );
}
