import type {
  ProjectionLine,
  ProjectionResult,
  ProjectionSource,
} from "@kg/db";
import { formatInt, formatPercent } from "@/lib/format";

const SOURCE_LABEL: Record<ProjectionSource, string> = {
  report: "报告",
  session: "单场回退",
  zero: "无数据（按 0）",
  scenario: "情景",
};

function isChildLine(line: ProjectionLine): boolean {
  return line.parentModule !== null;
}

function sampleLabel(line: ProjectionLine): string {
  if (isChildLine(line)) {
    return line.n === null ? "子项报告未提供 n" : `子项 n=${line.n}`;
  }
  return line.n === null ? "报告未提供 n" : `报告 n=${line.n}`;
}

export function ScoreComposition({
  projection,
}: {
  projection: ProjectionResult;
}) {
  const childLines = projection.lines.filter(isChildLine);
  return (
    <section
      data-score-composition
      data-score-composition-panel
      aria-label="折算分构成"
      className="riso-card-sm overflow-hidden"
    >
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-line bg-surface-2/60 px-6 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-[18px] font-bold tracking-tight text-ink">
            折算分构成
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            {projection.lines.length} 行 /{" "}
            <span className="num">{formatInt(projection.totalQuestions)}</span>{" "}
            题 · 各模块 n 不同，不合计为总分样本
          </p>
        </div>
        <p className="catalog-no shrink-0">
          来源：蓝图加权 + 报告模块正确率
        </p>
      </header>

      <ul className="divide-y divide-line" aria-label="折算分构成明细">
        {projection.lines.map((line) => (
          <li
            key={`${line.parentModule ?? ""}:${line.module}`}
            data-score-line={line.module}
            className="grid gap-1.5 px-6 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-baseline sm:gap-4"
          >
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-ink">
                {line.module}
                {line.residual ? "（剩余）" : ""}
              </p>
              {line.note ? (
                <p className="mt-0.5 break-words text-2xs leading-4 text-subtle">
                  {line.note}
                </p>
              ) : null}
            </div>
            <span className="font-mono text-2xs num text-muted">
              {formatInt(line.questionCount)} 题
            </span>
            <span className="font-mono text-2xs num text-subtle">
              {sampleLabel(line)}
            </span>
            <span className="font-mono text-2xs num text-subtle">
              正确率 {formatPercent(line.accuracy, 1)} · 来源{" "}
              {SOURCE_LABEL[line.source]}
            </span>
          </li>
        ))}
      </ul>

      <p className="border-t border-line bg-surface-2/40 px-6 py-3 text-2xs leading-4 text-subtle">
        各模块报告 n 不同，不合计为总分样本
        {childLines.length > 0
          ? `；${childLines.map((line) => `${line.module}为${line.parentModule}子项`).join("、")}`
          : ""}
        。
      </p>
    </section>
  );
}
