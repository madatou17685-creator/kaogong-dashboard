import Link from "next/link";

/**
 * 404 共享内容。
 *
 * 根级 app/not-found.tsx 与 (dashboard)/not-found.tsx 共用同一份文案，
 * 只在外层决定是否放进仪表盘壳层。
 */
export function NotFoundContent() {
  return (
    <div className="w-full max-w-md rounded-card border-2 border-line-strong bg-surface px-6 py-10 text-center shadow-card">
      <p className="inline-block rounded-full border-2 border-line-strong bg-riso-butter px-3 py-0.5 font-mono text-lg font-bold num text-riso-ink shadow-control">
        404
      </p>
      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink">
        页面不存在
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        这个页面可能已被删除，或链接写错了。
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
        <Link
          href="/sessions"
          className="riso-pill tap-control inline-flex min-h-10 items-center justify-center bg-riso-butter px-4 py-2 font-semibold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          ← 返回套卷列表
        </Link>
        <Link
          href="/overview"
          className="riso-pill tap-control inline-flex min-h-10 items-center justify-center bg-surface px-4 py-2 font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          去总览
        </Link>
      </div>
    </div>
  );
}
