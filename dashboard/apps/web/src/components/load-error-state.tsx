import Link from "next/link";
import { BlueprintMissingState, DbErrorState } from "@/components/db-states";
import { ErrorState } from "@/components/states";
import type { LoadFailure } from "@/lib/queries/load-failure";

/**
 * 读库失败按 kind 渲染（M38.3）
 *
 * - db-unavailable → 建库/同步引导；
 * - blueprint-missing → 迁移引导；
 * - query-error → 「查询失败」+ detail，**不**说数据库不可用。
 */
export function LoadErrorState({ failure }: { failure: LoadFailure }) {
  if (failure.kind === "db-unavailable") {
    return <DbErrorState detail={failure.detail} />;
  }

  if (failure.kind === "blueprint-missing") {
    return <BlueprintMissingState />;
  }

  return (
    <ErrorState
      title="查询失败"
      message="页面查询执行出错；数据库本身可用，请查看错误详情。"
      detail={failure.detail}
      retry={
        <Link
          href="/overview"
          className="inline-flex h-9 items-center rounded-control border border-line bg-surface px-3 text-xs text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          回总览
        </Link>
      }
    />
  );
}
