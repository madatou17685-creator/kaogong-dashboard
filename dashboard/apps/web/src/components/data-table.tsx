import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  hideBelow?: "sm" | "md" | "lg";
  cell: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  sort: { key: string; dir: "asc" | "desc" } | null;
  page: number;
  pageSize: number;
  total: number;
  hrefFor: (next: {
    sort?: string;
    dir?: "asc" | "desc";
    page?: number;
  }) => string;
  empty?: ReactNode;
  caption?: string;
  className?: string;
  /** 追加到每个 <tr> 的类名（例：整行点击需要 "relative"） */
  rowClassName?: string;
  /** 表格最小宽度类；窄屏列少的表可以调小 */
  minWidthClass?: string;
}

const ALIGN_CLASS = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
} as const;

const HIDE_CLASS = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
} as const;

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  sort,
  page,
  pageSize,
  total,
  hrefFor,
  empty,
  caption,
  className,
  rowClassName,
  minWidthClass = "min-w-[560px]",
}: DataTableProps<T>) {
  const pageSizeSafe = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(total / pageSizeSafe));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  return (
    <div className={cn("w-full", className)}>
      <div className="w-full overflow-x-auto">
        <table
          className={cn(
            "w-full border-collapse text-sm",
            minWidthClass,
          )}
        >
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="bg-surface-2">
            <tr>
              {columns.map((column) => {
                const active = sort?.key === column.key;
                const ariaSort: "ascending" | "descending" | "none" = active
                  ? sort.dir === "asc"
                    ? "ascending"
                    : "descending"
                  : "none";
                const nextDir =
                  active && sort?.dir === "desc" ? "asc" : "desc";

                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={column.sortable ? ariaSort : undefined}
                    className={cn(
                      "whitespace-nowrap px-3 py-2 text-xs font-medium text-muted",
                      ALIGN_CLASS[column.align ?? "left"],
                      column.hideBelow
                        ? HIDE_CLASS[column.hideBelow]
                        : undefined,
                    )}
                  >
                    {column.sortable ? (
                      <Link
                        href={hrefFor({
                          sort: column.key,
                          dir: nextDir,
                          page: 1,
                        })}
                        className="inline-flex items-center gap-1 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {column.header}
                        <span aria-hidden>
                          {active ? (sort?.dir === "asc" ? "↑" : "↓") : "↕"}
                        </span>
                      </Link>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-6 text-center text-sm text-muted"
                >
                  {empty ?? "暂无数据"}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={cn(
                    "border-b border-line last:border-0",
                    rowClassName,
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-3 py-2 align-middle text-ink",
                        ALIGN_CLASS[column.align ?? "left"],
                        column.hideBelow
                          ? HIDE_CLASS[column.hideBelow]
                          : undefined,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-subtle">
        <span className="tabular-nums">共 {total} 条</span>
        <div className="flex items-center gap-3">
          {currentPage > 1 ? (
            <Link
              href={hrefFor({ page: currentPage - 1 })}
              className="text-muted hover:text-ink"
            >
              上一页
            </Link>
          ) : (
            <span className="text-subtle/50" aria-disabled="true">
              上一页
            </span>
          )}
          <span className="tabular-nums">
            第 {currentPage} / {totalPages} 页
          </span>
          {currentPage < totalPages ? (
            <Link
              href={hrefFor({ page: currentPage + 1 })}
              className="text-muted hover:text-ink"
            >
              下一页
            </Link>
          ) : (
            <span className="text-subtle/50" aria-disabled="true">
              下一页
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
