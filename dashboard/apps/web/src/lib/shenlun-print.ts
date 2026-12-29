import {
  createDefaultProfile,
  layoutBlock,
  withProfile,
  type ParagraphMeta,
} from "@kg/tutorial/shenlun-layout";

export const SHENLUN_PRINT_COLUMNS = 25;

const PRINT_GRID_PROFILE = withProfile(createDefaultProfile(), {
  columns: SHENLUN_PRINT_COLUMNS,
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface PrintGridSheetOptions {
  title?: string;
  subtitle?: string;
  wordLimitMax?: number | null;
  wordLimitLabel?: string | null;
  blankSheet: boolean;
  text?: string;
  paragraphs?: Array<Partial<ParagraphMeta>>;
  minRows?: number;
}

/**
 * 构建标准 A4 25 格申论答题纸 HTML（含试卷题号抬头、红线格标示与超格警示底色）。
 */
export function buildShenlunPrintSheetHtml(
  options: PrintGridSheetOptions,
): string {
  const limit =
    typeof options.wordLimitMax === "number" && options.wordLimitMax > 0
      ? options.wordLimitMax
      : 1000;
  const capacity = limit;
  const layout =
    !options.blankSheet && options.text && options.text.trim().length > 0
      ? layoutBlock(
          {
            blockId: "shenlun-print",
            blockTitle: options.title ?? "申论作答",
            text: options.text,
            capacity,
            paragraphs: options.paragraphs,
          },
          PRINT_GRID_PROFILE,
        )
      : null;

  const contentRows = layout?.rows.length ?? 0;
  const totalRows = Math.max(
    options.minRows ?? 12,
    Math.ceil(limit / SHENLUN_PRINT_COLUMNS) + 2,
    contentRows,
  );
  const sourceRows = layout?.rows ?? [];

  const rowsHtml = Array.from({ length: totalRows })
    .map((_, rIdx) => {
      const rowEndCell = (rIdx + 1) * SHENLUN_PRINT_COLUMNS;
      const rowStartCell = rIdx * SHENLUN_PRINT_COLUMNS + 1;
      const rowData = sourceRows[rIdx];
      const cells = Array.from({ length: SHENLUN_PRINT_COLUMNS })
        .map((__, cIdx) => {
          const absPos = rIdx * SHENLUN_PRINT_COLUMNS + cIdx + 1;
          const cell = rowData?.cells[cIdx];
          const ch = !cell || cell.empty ? "" : cell.display;
          const classes = ["cell"];
          if (absPos === limit) classes.push("limit-cell");
          if (absPos > limit) {
            classes.push(ch ? "overflow-filled" : "overflow-blank");
          }
          return `<td class="${classes.join(" ")}">${escapeHtml(ch)}</td>`;
        })
        .join("");

      const isLimitRow = rowStartCell <= limit && rowEndCell >= limit;
      const isHundredMark = rowEndCell % 100 === 0;
      const markText = isLimitRow
        ? `▲ 红线第 ${limit} 格${isHundredMark ? `（本行末 ${rowEndCell} 格）` : ""}`
        : isHundredMark
          ? `${rowEndCell} 格`
          : "";
      const markRowClass = isLimitRow ? "mark-row limit-mark" : "mark-row";
      return `<tr>${cells}</tr>${
        markText
          ? `<tr class="${markRowClass}"><td colspan="${SHENLUN_PRINT_COLUMNS}">${escapeHtml(markText)}</td></tr>`
          : ""
      }`;
    })
    .join("");

  const headerTitle = options.title?.trim()
    ? options.title.trim()
    : "申论标准 25 格答题纸";
  const modeLabel = options.subtitle?.trim()
    ? options.subtitle.trim()
    : options.blankSheet
      ? "空白手写练习纸"
      : "已填作答复核稿";
  const limitText = options.wordLimitLabel?.trim() || `${limit} 字`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(headerTitle)} · 申论 25 格答题纸</title>
<style>
  @page { size: A4 portrait; margin: 13mm 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif;
    color: #1a1a1a;
    background: #ffffff;
    margin: 0;
    padding: 8px;
  }
  .sheet-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1.5px solid #1e1b3a;
    padding-bottom: 6px;
    margin-bottom: 8px;
  }
  .sheet-title { font-size: 14px; font-weight: 700; margin: 0; }
  .sheet-meta { font-size: 11px; color: #474368; }
  table { border-collapse: collapse; width: 100%; table-layout: fixed; }
  td.cell {
    border: 1px solid #8c8c8c;
    height: 25px;
    text-align: center;
    vertical-align: middle;
    font-size: 13px;
    line-height: 1;
    padding: 0;
  }
  td.limit-cell {
    border-right: 2.5px dashed #b83428;
    border-bottom: 2px dashed #b83428;
  }
  td.overflow-blank {
    background: #fff7f6;
  }
  td.overflow-filled {
    background: #fde2df;
    color: #b83428;
    font-weight: 700;
  }
  tr.mark-row td {
    border: none;
    text-align: right;
    font-size: 10px;
    color: #555;
    padding: 2px 2px 5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  tr.limit-mark td {
    color: #b83428;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="sheet-head">
    <h1 class="sheet-title">${escapeHtml(headerTitle)}</h1>
    <span class="sheet-meta">${escapeHtml(modeLabel)} · 25 格/行 · 要求：${escapeHtml(limitText)}</span>
  </div>
  <table><tbody>${rowsHtml}</tbody></table>
</body>
</html>`;
}

/**
 * 触发标准 A4 25 格答题纸打印：优先新窗口，若被浏览器拦截弹窗则自动降级隐藏 iframe 打印。
 */
export function printShenlunGridSheet(
  options: PrintGridSheetOptions,
): { ok: boolean; method: "popup" | "iframe" | "failed" } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { ok: false, method: "failed" };
  }
  const html = buildShenlunPrintSheetHtml(options);

  try {
    const popup = window.open("", "_blank", "width=920,height=1040");
    if (popup && popup.document) {
      popup.document.open();
      popup.document.write(
        html.replace(
          "</body>",
          `<script>window.onload=function(){window.focus();window.print();};</script></body>`,
        ),
      );
      popup.document.close();
      return { ok: true, method: "popup" };
    }
  } catch {
    // 弹窗被拦截时走 iframe 兜底
  }

  try {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      iframe.remove();
      return { ok: false, method: "failed" };
    }
    doc.open();
    doc.write(html);
    doc.close();
    const cleanup = () => {
      window.setTimeout(() => {
        iframe.remove();
      }, 1000);
    };
    win.addEventListener("afterprint", cleanup, { once: true });
    window.setTimeout(() => {
      win.focus();
      win.print();
      cleanup();
    }, 120);
    return { ok: true, method: "iframe" };
  } catch {
    return { ok: false, method: "failed" };
  }
}
