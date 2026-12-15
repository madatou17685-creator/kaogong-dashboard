import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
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
  /** 静态小表（二级构成、未接触考点）隐藏分页脚 */
  hideFooter?: boolean;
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
  hideFooter = false,
}: DataTableProps<T>) {
  const pageSizeSafe = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(total / pageSizeSafe));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  return (
    <div className={cn("w-full", className)}>
      <div
        tabIndex={0}
        role="region"
        aria-label={caption ?? "数据表格（可左右滚动）"}
        className="w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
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
                const SortIcon = active
                  ? sort?.dir === "asc"
                    ? ArrowUp
                    : ArrowDown
                  : ArrowUpDown;

                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={column.sortable ? ariaSort : undefined}
                    className={cn(
                      "whitespace-nowrap border-b-2 border-line-strong/30 px-4 py-3 text-xs font-bold tracking-wide text-ink",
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
                        className="tap-control inline-flex items-center gap-1.5 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {column.header}
                        <SortIcon
                          className={cn(
                            "size-3.5 shrink-0",
                            active ? "text-accent" : "text-subtle",
                          )}
                          aria-hidden
                        />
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
                  className="px-4 py-8 text-center text-sm text-muted"
                >
                  {empty ?? "暂无数据"}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={cn(
                    "border-b border-line transition-[background-color] duration-[140ms] last:border-0 hover:bg-riso-butter/20",
                    rowClassName,
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-4 py-3 align-middle text-ink",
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

      {hideFooter ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-line bg-surface-2/40 px-4 py-3 text-xs text-muted">
          <span className="font-mono font-medium num">共 {total} 条</span>
          <div className="flex items-center gap-2">
            {currentPage > 1 ? (
              <Link
                href={hrefFor({ page: currentPage - 1 })}
                className="riso-pill tap-control inline-flex h-8 items-center bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
              >
                上一页
              </Link>
            ) : (
              <span className="inline-flex h-8 items-center rounded-full border-2 border-line px-3.5 text-xs font-medium text-subtle opacity-45">
                上一页
              </span>
            )}
            <span className="font-mono num px-1.5 font-medium text-ink">
              {currentPage} / {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link
                href={hrefFor({ page: currentPage + 1 })}
                className="riso-pill tap-control inline-flex h-8 items-center bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
              >
                下一页
              </Link>
            ) : (
              <span className="inline-flex h-8 items-center rounded-full border-2 border-line px-3.5 text-xs font-medium text-subtle opacity-45">
                下一页
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
