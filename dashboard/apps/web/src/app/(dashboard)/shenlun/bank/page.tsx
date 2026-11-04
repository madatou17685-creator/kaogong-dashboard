import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunBankPage } from "@/components/shenlun/bank-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { SHENLUN_BANK_QUESTION_TYPES } from "@/lib/shenlun-bank-stats";

export const metadata: Metadata = {
  title: "题型专项 · 申论 · 考公仪表盘",
};

export const instant = false;

function readType(
  value: string | string[] | undefined,
): string | null {
  if (typeof value !== "string") return null;
  return (SHENLUN_BANK_QUESTION_TYPES as readonly string[]).includes(value)
    ? value
    : null;
}

function readYear(
  value: string | string[] | undefined,
): number | null {
  if (typeof value !== "string") return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null;
}

export default async function ShenlunBankRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, result] = await Promise.all([
    searchParams,
    getShenlunBankManifest(),
  ]);
  return (
    <ShenlunBankPage
      manifest={result.data}
      error={result.error}
      activeType={readType(params.type)}
      activeYear={readYear(params.year)}
    />
  );
}
