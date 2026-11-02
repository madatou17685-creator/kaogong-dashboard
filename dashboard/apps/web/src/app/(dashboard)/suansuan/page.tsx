import type { Metadata } from "next";
import { io } from "next/cache";
import { SuansuanHome } from "@/components/suansuan/suansuan-home";
import { getSuansuanData } from "@/lib/suansuan";

export const metadata: Metadata = {
  title: "速算练习 · 考公仪表盘",
  description:
    "四海速算提升训练营 61/62 期的本机练习：整套计时、单题型专项、错题重练。",
};

// 题库在本机 content/ 下，按请求读取，不做静态预渲染。
export const instant = false;

export default async function SuansuanRoute() {
  await io();
  const data = await getSuansuanData();

  return (
    <SuansuanHome
      index={data.index}
      sourceLabel={data.sourceLabel}
      generatedAt={data.generatedAt}
      error={data.error}
    />
  );
}
