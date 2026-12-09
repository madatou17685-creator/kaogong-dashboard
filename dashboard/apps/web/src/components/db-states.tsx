import Link from "next/link";
import { Database, RefreshCw, TerminalSquare } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/states";

/**
 * 库不可用 / 库为空 / 局部为空 的三种兜底。
 *
 * 原则（AGENTS §2.5）：库为空就显示空态与引导，**不许造假数字**。
 * 因此这里只给「下一步做什么」，不给 0、不给示例数据。
 */

const SYNC_COMMANDS = [
  "npm run db:migrate",
  "npm run sync -- --history",
  "npm run sync -- --reports",
  "npm run sync -- --details",
  "npm run sync -- --errors",
  "npm run sync -- --report-snapshot",
  "npm run sync -- --rollup",
] as const;

function CommandList({ commands }: { commands: readonly string[] }) {
  return (
    <ol className="mx-auto mt-4 w-full max-w-lg overflow-hidden rounded-card border-2 border-line-strong bg-surface-2 text-left shadow-card-sm">
      {commands.map((command, index) => (
        <li
          key={command}
          className="flex items-baseline gap-2.5 border-b border-line px-3.5 py-2.5 font-mono text-xs leading-5 text-muted transition-colors duration-[140ms] last:border-b-0 hover:bg-surface/70"
        >
          <span className="w-4 shrink-0 text-subtle">{index + 1}.</span>
          <code className="break-all text-ink">{command}</code>
        </li>
      ))}
    </ol>
  );
}

export function DbErrorState({ detail }: { detail?: string }) {
  return (
    <ErrorState
      title="数据库不可用"
      message="页面没有读库，因为库文件不存在或无法打开。先建库并回填，再刷新本页。"
      detail={detail}
      retry={
        <div className="space-y-3">
          <CommandList commands={SYNC_COMMANDS.slice(0, 2)} />
          <Link
            href="/settings"
            className="riso-pill inline-flex h-9 items-center bg-surface px-4 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
          >
            查看设置与数据口径
          </Link>
        </div>
      }
    />
  );
}

export function BlueprintMissingState() {
  return (
    <section className="rounded-card border-2 border-line-strong bg-surface px-5 py-10 shadow-card">
      <EmptyState
        icon={<Database className="size-5" aria-hidden />}
        title="蓝图未初始化"
        description="blueprints 没有 active 行；先运行迁移或前往设置选择目标考情预设。"
        action={
          <code className="rounded-full border-2 border-line-strong bg-surface-2 px-3.5 py-1.5 font-mono text-2xs font-medium text-ink shadow-control">
            npm run db:migrate
          </code>
        }
      />
    </section>
  );
}

export function NoDataGuide({ scope }: { scope: string }) {
  return (
    <section className="rounded-card border-2 border-line-strong bg-surface px-5 py-10 shadow-card">
      <EmptyState
        icon={<Database className="size-5" aria-hidden />}
        title="还没有学习数据"
        description={
          <>
            数据库已经建好，但 <span className="font-semibold text-ink">{scope}</span>{" "}
            还没有任何记录。按下面顺序跑一遍采集（约 2-3 分钟，150ms 串行限速）：
          </>
        }
      />
      <CommandList commands={SYNC_COMMANDS} />
      <p className="mt-5 text-center text-xs text-subtle">
        只需回填一次；之后用{" "}
        <code className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-ink">
          npm run sync -- --incremental
        </code>{" "}
        增量更新。
      </p>
    </section>
  );
}

export function SectionEmpty({
  title,
  description,
  command,
}: {
  title: string;
  description: string;
  command?: string;
}) {
  return (
    <EmptyState
      compact
      icon={<RefreshCw className="size-4" aria-hidden />}
      title={title}
      description={
        <>
          {description}
          {command ? (
            <span className="mt-2 flex items-center justify-center gap-1 font-mono text-xs text-subtle">
              <TerminalSquare className="size-3" aria-hidden />
              {command}
            </span>
          ) : null}
        </>
      }
    />
  );
}
