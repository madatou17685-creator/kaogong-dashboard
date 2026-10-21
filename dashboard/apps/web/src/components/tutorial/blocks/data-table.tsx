import type {
  RawTableData,
  RawTableCell,
  RawTableHeader,
  RawTableHeaderCell,
} from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph, RichText } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

/**
 * 数据表格（T9.5）
 *
 * - 外层 overflow-x-auto；宽表在 390 内部横滚，页面本身不溢出
 * - 表头 sticky、surface-2 不透明背景
 * - 数字列右对齐 + tabular-nums；centerColumns 优先
 * - 支持 columns / columnWidths / centerColumns / noWrapColumns /
 *   rows / headerRows / sections / caption / maxWidth
 * - 单元格 string | RichToken[]；token 带 media 时由 RichText 渲染浅色图卡
 */

function cellText(cell: RawTableCell | undefined): string {
  if (cell === undefined) return "";
  if (typeof cell === "string") return cell;
  return cell.map((token) => token.text).join("");
}

function isNumericText(value: string): boolean {
  const text = value.trim();
  if (text === "" || text === "—" || text === "-") return false;
  return /^[−+-]?[\d,]+(?:\.\d+)?(?:%|％)?$/.test(text);
}

function isNumericCell(cell: RawTableCell | undefined): boolean {
  if (cell === undefined) return false;
  if (typeof cell === "string") return isNumericText(cell);
  return cell.length > 0 && isNumericText(cell.map((token) => token.text).join(""));
}

function plainText(tokens: RawTableData["caption"]): string {
  return tokens?.map((token) => token.text).join("") ?? "";
}

function HeaderCell({
  cell,
  align,
}: {
  cell: RawTableHeader;
  align: string;
}) {
  if (typeof cell === "string") {
    return (
      <th
        scope="col"
        className={cn(
          "border-b border-line bg-surface-2 px-2 py-2 text-xs font-medium text-muted",
          align,
        )}
      >
        {cell}
      </th>
    );
  }

  if (Array.isArray(cell)) {
    return (
      <th
        scope="col"
        className={cn(
          "border-b border-line bg-surface-2 px-2 py-2 text-xs font-medium text-muted",
          align,
        )}
      >
        <RichText tokens={cell} />
      </th>
    );
  }

  const header = cell as RawTableHeaderCell;
  if (header.hidden) return null;

  const content =
    typeof header.content === "string" ? (
      header.content
    ) : Array.isArray(header.content) ? (
      <RichText tokens={header.content} />
    ) : null;

  return (
    <th
      scope={header.colSpan && header.colSpan > 1 ? "colgroup" : "col"}
      colSpan={header.colSpan}
      rowSpan={header.rowSpan}
      className={cn(
        "border-b border-line bg-surface-2 px-2 py-2 text-xs font-medium text-muted",
        header.colSpan && header.colSpan > 1 ? "text-center" : align,
      )}
    >
      {content}
    </th>
  );
}

function BodyRows({
  rows,
  columns,
  cellClass,
}: {
  rows: RawTableCell[][];
  columns: string[];
  cellClass: (index: number) => string;
}) {
  return (
    <>
      {rows.map((row, rowIndex) => (
        <tr key={rowIndex} className="odd:bg-white/[0.02]">
          {columns.map((_, columnIndex) => (
            <td
              key={columnIndex}
              className={cn(
                "border-b border-line px-2 py-2 align-top text-ink",
                cellClass(columnIndex),
              )}
            >
              {row[columnIndex] !== undefined ? (
                typeof row[columnIndex] === "string" ? (
                  row[columnIndex]
                ) : (
                  <RichText tokens={row[columnIndex]} />
                )
              ) : null}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function DataTable({ table }: { table: RawTableData }) {
  const columns = table.columns;
  const centerColumns = new Set(table.centerColumns ?? []);
  const noWrapColumns = new Set(table.noWrapColumns ?? []);
  const numericColumns = columns.map((_, index) =>
    table.rows.some((row) => isNumericCell(row[index])),
  );

  const alignFor = (index: number): string => {
    if (centerColumns.has(index)) return "text-center";
    if (numericColumns[index]) return "text-right";
    return "text-left";
  };

  const numericClass = (index: number): string =>
    numericColumns[index] ? "tabular-nums" : "";

  const cellClass = (index: number): string =>
    cn(
      alignFor(index),
      numericClass(index),
      noWrapColumns.has(index) ? "whitespace-nowrap" : "break-words",
    );

  const minWidth =
    columns.length > 4 ? `${Math.max(720, columns.length * 92)}px` : undefined;

  return (
    <section
      className="min-w-0 space-y-2"
      style={table.maxWidth ? { maxWidth: table.maxWidth } : undefined}
    >
      {table.title ? <BlockHeading>{table.title}</BlockHeading> : null}

      {table.caption ? (
        <p className="text-right text-[11px] leading-5 text-muted">
          <RichText tokens={table.caption} />
        </p>
      ) : null}

      {table.intro ? (
        <RichParagraph
          tokens={table.intro}
          className="text-[13.5px] leading-[1.8] text-muted"
        />
      ) : null}

      <div className="w-full overflow-x-auto rounded-card border border-line">
        <table
          className="w-full table-fixed border-collapse text-[13px]"
          style={minWidth ? { minWidth } : undefined}
        >
          <caption className="sr-only">
            {table.title ?? plainText(table.caption) ?? "数据表格"}
          </caption>

          {table.columnWidths && table.columnWidths.length > 0 ? (
            <colgroup>
              {columns.map((_, index) => (
                <col
                  key={index}
                  style={{ width: table.columnWidths?.[index] }}
                />
              ))}
            </colgroup>
          ) : null}

          <thead>
            {table.headerRows?.map((row, rowIndex) => (
              <tr key={`header-${rowIndex}`}>
                {row.map((cell, cellIndex) => (
                  <HeaderCell
                    key={`header-${rowIndex}-${cellIndex}`}
                    cell={cell}
                    align={alignFor(cellIndex)}
                  />
                ))}
              </tr>
            ))}

            <tr>
              {columns.map((column, index) => (
                <th
                  key={`column-${index}`}
                  scope="col"
                  className={cn(
                    "sticky top-0 z-10 border-b border-line bg-surface-2 px-2 py-2 text-xs font-medium text-muted",
                    alignFor(index),
                    numericClass(index),
                    noWrapColumns.has(index) ? "whitespace-nowrap" : "break-words",
                  )}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            <BodyRows
              rows={table.rows}
              columns={columns}
              cellClass={cellClass}
            />
          </tbody>

          {table.sections?.map((section, sectionIndex) => (
            <tbody key={`section-${sectionIndex}`}>
              {section.title ? (
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={columns.length}
                    className="border-b border-line bg-surface-2 px-2 py-2 text-left text-xs font-medium text-muted"
                  >
                    {section.title}
                  </th>
                </tr>
              ) : null}

              {section.headerRows?.map((row, rowIndex) => (
                <tr key={`section-${sectionIndex}-header-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <HeaderCell
                      key={`section-${sectionIndex}-header-${rowIndex}-${cellIndex}`}
                      cell={cell}
                      align={alignFor(cellIndex)}
                    />
                  ))}
                </tr>
              ))}

              <BodyRows
                rows={section.rows}
                columns={columns}
                cellClass={cellClass}
              />
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}
