import type { ReactNode } from "react";
import type {
  RawRichParagraph,
  RawRichToken,
  RawTableCell,
  RawTableCellObject,
  RawTableData,
  RawTableHeader,
  RawTableHeaderCell,
} from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichText } from "@/components/tutorial/rich-text";
import { normalizeTokens } from "@/components/tutorial/rich-text-styles";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";

/**
 * 数据表格（T9.5 / T9.6）
 *
 * 兼容站方三种形态：
 *  1. columns + rows（常规）
 *  2. headerRows + rows，无 columns（c3-p4 题干表：两级表头）
 *  3. sections[]，每节自带 columns + rows（c2 汽车产销表）
 *
 * renderText 允许例题块注入客户端高亮渲染器（hintTerms 联动）；
 * 普通块不传，保持 RSC。
 */

export type TableTextRenderer = (tokens: RawRichToken[]) => ReactNode;

function isCellObject(cell: RawTableCell | undefined): cell is RawTableCellObject {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function cellContent(cell: RawTableCell | undefined): string | RawRichToken[] | undefined {
  if (cell === undefined) return undefined;
  if (isCellObject(cell)) return cell.content;
  return cell;
}

function isNumericText(value: string): boolean {
  const text = value.trim();
  if (text === "" || text === "—" || text === "-") return false;
  return /^[−+-]?[\d,]+(?:\.\d+)?(?:%|％)?$/.test(text);
}

function isNumericCell(cell: RawTableCell | undefined): boolean {
  const content = cellContent(cell);
  if (content === undefined) return false;
  if (typeof content === "string") return isNumericText(content);
  return content.length > 0 && isNumericText(content.map((token) => token.text).join(""));
}

function plainText(
  value: string | RawTableData["caption"] | undefined,
): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return normalizeTokens(value)
    .map((token) => token.text)
    .join("");
}

function plainTitle(
  title: string | RawRichParagraph | RawRichParagraph[] | undefined,
): string | null {
  if (!title) return null;
  if (typeof title === "string") return title;
  return normalizeTokens(title)
    .map((token) => token.text)
    .join("");
}

function renderTitle(
  title: string | RawRichParagraph | RawRichParagraph[] | undefined,
  renderText: TableTextRenderer,
): ReactNode {
  if (!title) return null;
  if (typeof title === "string") return title;
  return renderText(normalizeTokens(title));
}

function HeaderCell({
  cell,
  align,
  renderText,
  sticky,
  stickyLeft = false,
}: {
  cell: RawTableHeader;
  align: string;
  renderText: TableTextRenderer;
  sticky: boolean;
  stickyLeft?: boolean;
}) {
  const base = cn(
    "border-b border-line bg-surface-2 px-2 py-3 text-xs leading-5 font-medium text-muted lg:py-2",
    sticky ? "sticky top-0 z-10" : "",
    stickyLeft ? "sticky left-0 z-20 border-r border-line" : "",
  );

  if (typeof cell === "string") {
    return (
      <th scope="col" className={cn(base, align)}>
        {renderText([{ text: cell }])}
      </th>
    );
  }

  if (Array.isArray(cell)) {
    return (
      <th scope="col" className={cn(base, align)}>
        {renderText(cell)}
      </th>
    );
  }

  const header = cell as RawTableHeaderCell;
  if (header.hidden) return null;

  const content =
    typeof header.content === "string" ? (
      renderText([{ text: header.content }])
    ) : Array.isArray(header.content) ? (
      renderText(header.content)
    ) : null;

  return (
    <th
      scope={header.colSpan && header.colSpan > 1 ? "colgroup" : "col"}
      colSpan={header.colSpan}
      rowSpan={header.rowSpan}
      className={cn(
        base,
        header.colSpan && header.colSpan > 1 ? "text-center" : align,
      )}
    >
      {content}
    </th>
  );
}

function BodyRows({
  rows,
  columnCount,
  cellClass,
  renderText,
  stickyFirstCol = false,
  transposedRowHeaders = false,
}: {
  rows: RawTableCell[][];
  columnCount: number;
  cellClass: (index: number) => string;
  renderText: TableTextRenderer;
  stickyFirstCol?: boolean;
  transposedRowHeaders?: boolean;
}) {
  const remaining = new Array<number>(columnCount).fill(0);

  return (
    <>
      {rows.map((row, rowIndex) => {
        const occupied = remaining.map((count) => count > 0);
        const newSpans = new Array<number>(columnCount).fill(0);
        let cursor = 0;

        const cells = row.map((cell, cellIndex) => {
          const object = isCellObject(cell) ? cell : undefined;
          if (object?.hidden) return null;

          while (cursor < columnCount && occupied[cursor]) cursor += 1;

          let span = object?.colSpan ?? 1;
          if (
            cellIndex === 0 &&
            row.length < columnCount &&
            object &&
            typeof object.colSpan !== "number" &&
            cursor === 0
          ) {
            span += columnCount - row.length;
          }

          const classIndex = cursor;
          for (let offset = 0; offset < span; offset += 1) {
            if (cursor + offset < columnCount) {
              occupied[cursor + offset] = true;
              if (object?.rowSpan && object.rowSpan > 1) {
                newSpans[cursor + offset] = object.rowSpan - 1;
              }
            }
          }
          cursor += span;

          const content = cellContent(cell);
          const isStickyFirst = stickyFirstCol && classIndex === 0 && span === 1;
          const isRowHeader = transposedRowHeaders && cellIndex === 0;
          const sharedClass = cn(
            "border-b border-line px-2 py-3 align-top text-ink lg:py-2",
            cellClass(classIndex),
            object?.noWrap ? "whitespace-nowrap" : "",
            isStickyFirst
              ? "sticky left-0 z-[1] border-r border-line bg-surface font-medium"
              : "",
            isRowHeader ? "bg-surface-2 font-medium text-muted" : "",
          );
          const renderedContent =
            content === undefined
              ? null
              : typeof content === "string"
                ? renderText([{ text: content }])
                : renderText(content);

          if (isRowHeader) {
            return (
              <th
                key={cellIndex}
                scope="row"
                colSpan={span > 1 ? span : undefined}
                rowSpan={object?.rowSpan}
                className={sharedClass}
              >
                {renderedContent}
              </th>
            );
          }

          return (
            <td
              key={cellIndex}
              colSpan={span > 1 ? span : undefined}
              rowSpan={object?.rowSpan}
              className={sharedClass}
            >
              {renderedContent}
            </td>
          );
        });

        for (let index = 0; index < columnCount; index += 1) {
          remaining[index] =
            newSpans[index] > 0
              ? newSpans[index]
              : Math.max(0, remaining[index] - 1);
        }

        return (
          <tr key={rowIndex} className="odd:bg-table-stripe">
            {cells}
          </tr>
        );
      })}
    </>
  );
}

interface TableShape {
  title?: string | RawRichParagraph | RawRichParagraph[];
  intro?: string | RawRichParagraph | RawRichParagraph[];
  columns?: string[];
  columnWidths?: string[];
  centerColumns?: number[];
  noWrapColumns?: number[];
  rows?: RawTableCell[][];
  headerRows?: RawTableHeader[][];
  caption?: RawTableData["caption"];
  maxWidth?: string;
}

function TableCore({
  table,
  renderText,
}: {
  table: TableShape;
  renderText: TableTextRenderer;
}) {
  const columns = table.columns ?? [];
  const rows = table.rows ?? [];
  const headerRows = table.headerRows ?? [];
  const centerColumns = new Set(table.centerColumns ?? []);
  const noWrapColumns = new Set(table.noWrapColumns ?? []);

  const columnCount = Math.max(
    columns.length,
    ...rows.map((row) => row.length),
    ...headerRows.map((row) => row.length),
    1,
  );

  const numericColumns = Array.from({ length: columnCount }, (_, index) =>
    rows.some((row) => isNumericCell(row[index])),
  );

  const alignFor = (index: number): string => {
    if (centerColumns.has(index)) return "text-center";
    if (numericColumns[index]) return "text-right";
    return "text-left";
  };

  const numericClass = (index: number): string =>
    numericColumns[index] ? "num" : "";

  const cellClass = (index: number): string =>
    cn(
      alignFor(index),
      numericClass(index),
      noWrapColumns.has(index) ? "whitespace-nowrap" : "break-words",
    );

  const showColumnRow = columns.length > 0;
  const transposedRowHeaders = columns.length === 0 && headerRows.length === 0;
  const stickyFirstCol = columnCount >= 5 && !transposedRowHeaders;
  const minWidth =
    columnCount >= 6
      ? `${Math.max(640, columnCount * 80)}px`
      : columnCount >= 4
        ? `${Math.max(520, columnCount * 76)}px`
        : undefined;

  return (
    <div
      className="min-w-0 space-y-2"
      style={{ maxWidth: clampMaxWidth(table.maxWidth) }}
    >
      {table.caption ? (
        <p className="text-right text-xs leading-5 text-muted">
          {typeof table.caption === "string"
            ? table.caption
            : renderText(normalizeTokens(table.caption))}
        </p>
      ) : null}

      {table.intro ? (
        <p className="text-[13.5px] leading-[1.8] text-muted">
          {typeof table.intro === "string"
            ? table.intro
            : renderText(normalizeTokens(table.intro))}
        </p>
      ) : null}

      <div
        className="w-full overflow-x-auto rounded-card border border-line"
        data-wide-table={columnCount >= 6 ? "true" : undefined}
      >
        <table
          className="w-full table-fixed border-collapse text-[13px]"
          style={minWidth ? { minWidth } : undefined}
        >
          <caption className="sr-only">
            {plainTitle(table.title)?.trim() ||
              plainText(table.caption).trim() ||
              "数据表格"}
          </caption>

          {table.columnWidths && table.columnWidths.length > 0 ? (
            <colgroup>
              {Array.from({ length: columnCount }, (_, index) => (
                <col
                  key={index}
                  style={{ width: table.columnWidths?.[index] }}
                />
              ))}
            </colgroup>
          ) : null}

          {headerRows.length > 0 || showColumnRow ? (
            <thead>
              {headerRows.map((row, rowIndex) => {
                const sticky =
                  !showColumnRow && rowIndex === headerRows.length - 1;
                return (
                  <tr key={`header-${rowIndex}`}>
                    {row.map((cell, cellIndex) => {
                      const isFirstSingle =
                        stickyFirstCol &&
                        rowIndex === 0 &&
                        cellIndex === 0 &&
                        !(
                          typeof cell === "object" &&
                          cell !== null &&
                          !Array.isArray(cell) &&
                          (cell.colSpan ?? 1) > 1
                        );
                      return (
                        <HeaderCell
                          key={`header-${rowIndex}-${cellIndex}`}
                          cell={cell}
                          align={alignFor(cellIndex)}
                          renderText={renderText}
                          sticky={sticky}
                          stickyLeft={isFirstSingle}
                        />
                      );
                    })}
                  </tr>
                );
              })}

              {showColumnRow ? (
                <tr>
                  {columns.map((column, index) => (
                    <th
                      key={`column-${index}`}
                      scope="col"
                      className={cn(
                        "sticky top-0 z-10 border-b border-line bg-surface-2 px-2 py-3 text-xs leading-5 font-medium text-muted lg:py-2",
                        alignFor(index),
                        numericClass(index),
                        noWrapColumns.has(index)
                          ? "whitespace-nowrap"
                          : "break-words",
                        stickyFirstCol && index === 0
                          ? "left-0 z-20 border-r border-line"
                          : "",
                      )}
                    >
                      {renderText([{ text: column }])}
                    </th>
                  ))}
                </tr>
              ) : null}
            </thead>
          ) : null}

          <tbody>
            <BodyRows
              rows={rows}
              columnCount={columnCount}
              cellClass={cellClass}
              renderText={renderText}
              stickyFirstCol={stickyFirstCol}
              transposedRowHeaders={transposedRowHeaders}
            />
          </tbody>
        </table>
      </div>
      {columnCount >= 6 ? (
        <p className="text-right text-2xs text-subtle">
          宽表已固定首列，可左右滑动查看全部 {columnCount} 列
        </p>
      ) : columnCount >= 4 ? (
        <p className="text-right text-2xs text-subtle sm:hidden">
          可左右滑动查看完整 {columnCount} 列
        </p>
      ) : null}
    </div>
  );
}

function SectionsTable({
  table,
  renderText,
}: {
  table: RawTableData;
  renderText: TableTextRenderer;
}) {
  return (
    <section
      className="min-w-0 space-y-3"
      style={{ maxWidth: clampMaxWidth(table.maxWidth) }}
    >
      {table.title ? (
        <BlockHeading>{renderTitle(table.title, renderText)}</BlockHeading>
      ) : null}

      <div className="space-y-5">
        {table.sections?.map((section, index) => (
          <div key={index} className="space-y-2">
            {section.title ? (
              <h3 className="text-sm font-semibold text-ink">
                {renderTitle(section.title, renderText)}
              </h3>
            ) : null}
            <TableCore table={section} renderText={renderText} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function DataTable({
  table,
  renderText,
}: {
  table: RawTableData;
  renderText?: TableTextRenderer;
}) {
  const render: TableTextRenderer =
    renderText ?? ((tokens) => <RichText tokens={tokens} />);

  const hasColumns = (table.columns?.length ?? 0) > 0;
  const hasSections = (table.sections?.length ?? 0) > 0;

  if (!hasColumns && hasSections) {
    return <SectionsTable table={table} renderText={render} />;
  }

  return (
    <section className="min-w-0 space-y-2">
      {table.title ? (
        <BlockHeading>{renderTitle(table.title, render)}</BlockHeading>
      ) : null}
      <TableCore table={table} renderText={render} />
    </section>
  );
}
