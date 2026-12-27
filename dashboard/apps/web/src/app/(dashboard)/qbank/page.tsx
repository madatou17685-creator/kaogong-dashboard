import { io } from "next/cache";
import { QbankHome } from "@/components/qbank/qbank-home";
import { loadQbankHomeData } from "@/lib/queries/qbank";

export const instant = false;

export const metadata = {
  title: "题库刷题 · 考公看板",
};

export default async function QbankPage({
  searchParams,
}: {
  searchParams: Promise<{ bank?: string | string[] }>;
}) {
  await io();
  const sp = await searchParams;
  const rawBank = Array.isArray(sp.bank) ? sp.bank[0] : sp.bank;
  const data = loadQbankHomeData();
  return <QbankHome data={data} initialBankKey={rawBank} />;
}
