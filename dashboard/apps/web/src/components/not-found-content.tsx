import Link from "next/link";

/**
 * 404 共享内容。
 *
 * 根级 app/not-found.tsx 与 (dashboard)/not-found.tsx 共用同一份文案，
 * 只在外层决定是否放进仪表盘壳层。
 */
export function NotFoundContent() {
  return (
    <div className="w-full max-w-md rounded-card border border-line bg-surface px-6 py-10 text-center">
      <p className="font-mono text-3xl font-normal num text-subtle">404</p>
      <h1 className="mt-4 font-display text-2xl font-normal tracking-tight text-ink">
        页面不存在
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        这个页面可能已被删除，或链接写错了。
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
        <Link
          href="/sessions"
          className="tap-control inline-flex min-h-10 items-center justify-center rounded-control border border-line bg-surface-2 px-3.5 py-2 text-ink transition-colors hover:border-line-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          ← 返回套卷列表
        </Link>
        <Link
          href="/overview"
          className="tap-control inline-flex min-h-10 items-center justify-center rounded-control border border-line bg-surface px-3.5 py-2 text-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          去总览
        </Link>
      </div>
    </div>
  );
}
