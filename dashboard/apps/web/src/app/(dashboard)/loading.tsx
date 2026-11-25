import { Skeleton } from "@/components/states";

/**
 * (dashboard) 路由级加载骨架（M38.3）
 *
 * 骨架保持 aria-hidden，不播报；容器只标 aria-busy。
 * 不要加 role="status" / aria-live。
 */
export default function DashboardLoading() {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="space-y-3 border-b border-line pb-6">
        <Skeleton className="h-3 w-24 rounded-[5px]" />
        <Skeleton className="h-8 w-56 rounded-control" />
        <Skeleton className="h-3.5 w-80 max-w-full rounded-[5px]" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="rounded-card border border-line bg-surface p-6 shadow-card"
          >
            <Skeleton variant="text" lines={1} className="w-24" />
            <Skeleton className="mt-6 h-12 w-36 rounded-control" />
            <Skeleton variant="text" lines={2} className="mt-4" />
          </div>
        ))}
      </div>
      <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line shadow-card sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="bg-surface p-5 sm:p-6">
            <Skeleton variant="text" lines={1} className="w-20" />
            <Skeleton className="mt-5 h-8 w-24 rounded-control" />
            <Skeleton variant="text" lines={1} className="mt-4 w-32" />
          </div>
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
