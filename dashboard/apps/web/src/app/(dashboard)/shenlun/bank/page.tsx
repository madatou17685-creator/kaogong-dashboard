import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunBankPage } from "@/components/shenlun/bank-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { SHENLUN_BANK_QUESTION_TYPES } from "@/lib/shenlun-bank-stats";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
  sliceManifestForProvince,
} from "@/lib/shenlun-province";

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
  const province = readShenlunProvince(params.province);
  const fullManifest = result.data;
  const manifest = fullManifest
    ? sliceManifestForProvince(fullManifest, province)
    : null;
  const activeType = readType(params.type);
  const activeYear = readYear(params.year);
  const provinceOptions = fullManifest
    ? buildShenlunProvinceSwitchOptions(
        fullManifest,
        province,
        "/shenlun/bank",
        { type: activeType, year: activeYear },
      )
    : [];
  return (
    <ShenlunBankPage
      manifest={manifest}
      error={result.error}
      province={province}
      provinceOptions={provinceOptions}
      activeType={activeType}
      activeYear={activeYear}
    />
  );
}
