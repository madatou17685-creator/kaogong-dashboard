import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunPapersPage } from "@/components/shenlun/papers-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";

export const metadata: Metadata = {
  title: "整卷 · 申论 · 考公仪表盘",
};

export const instant = false;

export default async function ShenlunPapersRoute() {
  await io();
  const result = await getShenlunBankManifest();
  return <ShenlunPapersPage manifest={result.data} error={result.error} />;
}
