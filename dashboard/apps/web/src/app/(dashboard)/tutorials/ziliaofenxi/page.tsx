import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { getTutorialIndex } from "@/lib/tutorial";

export const metadata: Metadata = {
  title: "资料分析（小P）· 教程 · 考公仪表盘",
};

// 默认页由本地快照决定，必须在请求时读取。
export const instant = false;

/**
 * /tutorials/ziliaofenxi → 跳到默认页
 *
 * 默认页优先用 outline.defaultPageId；该页尚未导入时退到第一个已导入页。
 * 一页都没有时显示空态，不跳到不存在的 URL。
 */
export default async function ZiliaofenxiEntryPage() {
  await connection();

  const index = getTutorialIndex();

  if (!index || index.pages.length === 0) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden />}
          title="教程内容尚未导入"
          description="先运行 npm run tutorial:import -- --page ziliaofenxi-c1-p2，或 --all 抓取全部页面。"
        />
      </section>
    );
  }

  redirect(`/tutorials/ziliaofenxi/${index.defaultPageId}`);
}
