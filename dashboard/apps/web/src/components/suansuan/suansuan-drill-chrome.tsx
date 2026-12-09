"use client";

import { useEffect, useState } from "react";
import {
  SUANSUAN_RUBRIC,
  SUANSUAN_SECTION_LABELS,
  type SuansuanSection,
} from "@kg/suansuan";
import { formatSuansuanDuration } from "@/components/suansuan/duration";

export function SuansuanElapsedClock({
  running,
  baseActiveMs,
  syncToken,
}: {
  running: boolean;
  baseActiveMs: number;
  syncToken: string;
}) {
  const clockKey = `${syncToken}:${running ? "1" : "0"}:${baseActiveMs}`;
  const [prevKey, setPrevKey] = useState(clockKey);
  const [liveDeltaMs, setLiveDeltaMs] = useState(0);

  if (prevKey !== clockKey) {
    setPrevKey(clockKey);
    setLiveDeltaMs(0);
  }

  useEffect(() => {
    if (!running) return;
    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      setLiveDeltaMs(performance.now() - startedAt);
    }, 250);
    return () => window.clearInterval(timer);
  }, [running, syncToken, baseActiveMs]);

  const elapsedDisplay = baseActiveMs + (running ? liveDeltaMs : 0);

  return (
    <span
      aria-live="off"
      className="inline-flex min-w-16 justify-end rounded-control border border-line bg-surface-2 px-2 py-1 text-sm num text-ink"
      title="有效用时：暂停与切后台不计"
    >
      {formatSuansuanDuration(elapsedDisplay)}
    </span>
  );
}

export function SuansuanRubricTable({
  rubricSection,
  total,
}: {
  rubricSection: SuansuanSection | null;
  total: number;
}) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <caption className="text-left text-xs leading-5 text-muted">
          网页作答 = 材料建议时间（作业 PDF 第 2 页）+ 每题输入补偿（基础/除法
          5s、比较 1s、假设分配 10s）；小字为材料原值与补偿。只有题量与分节一致时才评级。
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="py-2 pr-2 font-medium">
              分节
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">
              题量
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">
              优秀（网页）
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              及格（网页）
            </th>
          </tr>
        </thead>
        <tbody>
          {SUANSUAN_RUBRIC.map((row) => {
            const highlighted =
              rubricSection !== null &&
              rubricSection === row.section &&
              total === row.questionCount;
            return (
              <tr
                key={row.section}
                className={`border-b border-line/60 ${highlighted ? "text-ink" : "text-muted"}`}
              >
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  {SUANSUAN_SECTION_LABELS[row.section]}
                  {highlighted ? (
                    <span className="ml-1 text-2xs text-accent">本组</span>
                  ) : null}
                </th>
                <td className="py-2 pr-2 text-right num">
                  {row.questionCount}
                </td>
                <td className="py-2 pr-2 text-right num">
                  {formatSuansuanDuration(row.web.excellent.seconds * 1000)}
                  <span className="block text-2xs text-subtle">
                    材料{" "}
                    {formatSuansuanDuration(row.material.excellent.seconds * 1000)}{" "}
                    +
                    {formatSuansuanDuration(
                      (row.web.excellent.seconds - row.material.excellent.seconds) *
                        1000,
                    )}
                  </span>
                  <span className="block text-2xs text-subtle">
                    错≤{row.web.excellent.maxWrong}
                  </span>
                </td>
                <td className="py-2 text-right num">
                  {formatSuansuanDuration(row.web.pass.seconds * 1000)}
                  <span className="block text-2xs text-subtle">
                    材料{" "}
                    {formatSuansuanDuration(row.material.pass.seconds * 1000)} +
                    {formatSuansuanDuration(
                      (row.web.pass.seconds - row.material.pass.seconds) * 1000,
                    )}
                  </span>
                  <span className="block text-2xs text-subtle">
                    错≤{row.web.pass.maxWrong}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
