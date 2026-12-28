import crypto from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { parseInfiniteDrillConfig } from "@kg/suansuan";
import { ErrorState } from "@/components/states";
import { SuansuanInfiniteDrill } from "@/components/suansuan/suansuan-infinite-drill";

export const metadata: Metadata = {
  title: "高频速算无限练 · 答题",
};

export const instant = false;

interface InfiniteRouteProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SuansuanInfiniteRoute({
  searchParams,
}: InfiniteRouteProps) {
  await connection();
  const rawParams = await searchParams;
  const parsed = parseInfiniteDrillConfig(rawParams);

  if (!parsed.ok) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <Link
          href="/suansuan"
          className="text-xs text-muted transition-colors hover:text-ink"
        >
          ← 返回速算首页
        </Link>
        <ErrorState
          titleAs="h1"
          title="高频速算参数无效"
          message="链接里的题型、题量或模式参数不合法，页面没有开始计分。"
          detail={parsed.error}
          retry={
            <Link
              href="/suansuan"
              className="text-xs text-accent hover:underline"
            >
              回到速算首页重新选择
            </Link>
          }
        />
      </div>
    );
  }

  const seed =
    parsed.config.seed === "random"
      ? crypto.randomBytes(6).toString("hex")
      : parsed.config.seed;

  return <SuansuanInfiniteDrill config={{ ...parsed.config, seed }} />;
}
