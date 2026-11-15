import { ChevronDown } from "lucide-react";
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

function isDigitalLine(line: ProjectionLine): boolean {
  return line.module === "数字推理" && line.parentModule === "数量关系";
}

function sampleLabel(line: ProjectionLine): string {
  if (isDigitalLine(line)) {
    return line.n === null ? "子项报告未提供 n" : `子项 n=${line.n}`;
  }
  return line.n === null ? "报告未提供 n" : `报告 n=${line.n}`;
}

export function ScoreComposition({
  projection,
}: {
  projection: ProjectionResult;
}) {
  return (
    <details
      data-score-composition
      className="group mt-4 border-t border-line pt-3"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md text-xs text-accent transition-colors hover:text-accent-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <span>
          查看构成 · {projection.lines.length} 行 /{" "}
          <span className="num">{formatInt(projection.totalQuestions)}</span> 题
        </span>
        <ChevronDown
          className="size-3.5 shrink-0 transition-transform motion-reduce:transition-none group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <ul className="mt-3 divide-y divide-line" aria-label="折算分构成">
        {projection.lines.map((line) => (
          <li
            key={`${line.parentModule ?? ""}:${line.module}`}
            data-score-line={line.module}
            className="py-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 text-xs text-ink">
                {line.module}
                {line.residual ? "（剩余）" : ""}
              </span>
              <span className="shrink-0 text-2xs num text-muted">
                {formatInt(line.questionCount)} 题
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-2xs text-subtle">
              <span className="num">{sampleLabel(line)}</span>
              <span className="num">
                正确率 {formatPercent(line.accuracy, 1)}
              </span>
              <span>来源 {SOURCE_LABEL[line.source]}</span>
            </div>
            {line.note ? (
              <p className="mt-1 text-2xs leading-4 text-subtle">
                {line.note}
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      <p className="mt-2 border-t border-line pt-2 text-2xs leading-4 text-subtle">
        各模块报告 n 不同，不合计为总分样本；数字推理为数量关系子项。
      </p>
    </details>
  );
}
