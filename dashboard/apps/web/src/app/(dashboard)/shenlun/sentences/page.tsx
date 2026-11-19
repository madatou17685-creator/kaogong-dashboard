import type { Metadata } from "next";
import { io } from "next/cache";
import { SentenceBankPage } from "@/components/shenlun/sentence-bank-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
} from "@/lib/shenlun-province";

export const metadata: Metadata = {
  title: "大作文句库 · 申论",
  description:
    "申论大作文句式与短句：按标题、开头、过渡、分论点、论证、结尾、影响筛选，支持搜索。",
};

export const instant = false;

export default async function ShenlunSentencesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, bank] = await Promise.all([
    searchParams,
    getShenlunBankManifest(),
  ]);
  const province = readShenlunProvince(params.province);
  const provinceOptions = bank.data
    ? buildShenlunProvinceSwitchOptions(
        bank.data,
        province,
        "/shenlun/sentences",
      )
    : [];
  return (
    <SentenceBankPage
      province={province}
      provinceOptions={provinceOptions}
    />
  );
}
