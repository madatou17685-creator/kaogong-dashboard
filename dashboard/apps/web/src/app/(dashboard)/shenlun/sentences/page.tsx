import type { Metadata } from "next";
import { SentenceBankPage } from "@/components/shenlun/sentence-bank-page";

export const metadata: Metadata = {
  title: "大作文句库 · 申论 · 考公仪表盘",
  description:
    "申论大作文句式与短句：按标题、开头、过渡、分论点、论证、结尾、影响筛选，支持搜索。",
};

export default function ShenlunSentencesRoute() {
  return <SentenceBankPage />;
}
