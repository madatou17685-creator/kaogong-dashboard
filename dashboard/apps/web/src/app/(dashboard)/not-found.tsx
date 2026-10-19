import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "页面不存在 · 考公仪表盘",
};

export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md rounded-card border border-line bg-surface px-6 py-10 text-center">
        <p className="font-mono text-4xl font-semibold tabular-nums text-subtle">
          404
        </p>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
          页面不存在
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          这个练习或页面可能已被删除，或链接写错了。
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
          <Link
            href="/sessions"
            className="rounded-card border border-line bg-surface-2 px-3 py-2 text-ink hover:border-accent/40 hover:text-accent"
          >
            ← 返回套卷列表
          </Link>
          <Link
            href="/overview"
            className="rounded-card border border-line px-3 py-2 text-muted hover:border-accent/40 hover:text-accent"
          >
            去总览
          </Link>
        </div>
      </div>
    </div>
  );
}
