import type { Metadata } from "next";
import { io } from "next/cache";
import { ShenlunPapersPage } from "@/components/shenlun/papers-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
  sliceManifestForProvince,
} from "@/lib/shenlun-province";

export const metadata: Metadata = {
  title: "整卷 · 申论 · 考公仪表盘",
};

export const instant = false;

export default async function ShenlunPapersRoute({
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
  const provinceOptions = fullManifest
    ? buildShenlunProvinceSwitchOptions(
        fullManifest,
        province,
        "/shenlun/papers",
      )
    : [];
  return (
    <ShenlunPapersPage
      manifest={manifest}
      error={result.error}
      province={province}
      provinceOptions={provinceOptions}
    />
  );
}
