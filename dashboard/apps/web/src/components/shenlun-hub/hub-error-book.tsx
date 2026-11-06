import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/states";
import { buildHubErrorView } from "@/lib/shenlun-hub-view";
import { SHENLUN_ERROR_CAUSE_LABELS } from "@/lib/shenlun-labels";
import type { ShenlunHubErrorsV1 } from "@/lib/shenlun-hub-storage";
import type { ShenlunCatalogQuestionMeta } from "@/lib/tutorial-learning";
import { formatShenlunHubDateTime } from "@/components/shenlun-hub/storage-controls";
import { tutorialBasePath } from "@kg/tutorial/asset-url";

const SEVERITY_TONE: Record<string, string> = {
  initial: "border-line bg-surface-2 text-muted",
  recurring: "border-warning/40 bg-warning/10 text-warning",
  stubborn: "border-negative/40 bg-negative/10 text-negative",
};

/**
 * hub 错题本（M19.6）
 *
 * 只读 kg:shenlun-hub:v1:errors，与 slm-16 同源；按 errorCode 汇总
 * “涉及几题”，但不跨题合并 occurrences。空态回 slm-16 引导。
 */
export function HubErrorBook({
  errors,
  questions,
  methodAvailable,
  limit = 10,
  compact = false,
}: {
  errors: ShenlunHubErrorsV1;
  questions: readonly ShenlunCatalogQuestionMeta[];
  methodAvailable: boolean;
  /** Hub 摘要只显示最近 N 条；legacy hub 保持 10 条。 */
  limit?: number;
  compact?: boolean;
}) {
  const view = buildHubErrorView(errors, questions, limit);
  const slm16Href = `${tutorialBasePath("shenlun-fangfa")}/slm-16`;

  return (
    <section
      data-hub-error-book
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <p className="text-[11px] tracking-wide text-accent">错题本</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            2025 卷 A–H 错因记录
          </h2>
          <p className="mt-0.5 text-[10px] text-subtle">
            非跨卷 · 只覆盖 2025 江苏 A，不冒充 28 题全量
          </p>
        </div>
        <span className="text-[11px] tabular-nums text-muted">
          共 {view.entryCount} 条 · {view.codeCount} 类错因
        </span>
      </div>

      {view.entryCount === 0 ? (
        <EmptyState
          compact
          icon={<AlertTriangle className="size-5" aria-hidden />}
          title="还没有 2025 卷错因记录"
          description={
            methodAvailable
              ? "去第 16 节按 A–H 勾选；记录只存本机，不进入行测错题本，也不计算正确率。"
              : "方法论尚未导入；先运行 npm run tutorial:build:shenlun-fangfa，再记录错因。"
          }
          action={
            methodAvailable ? (
              <Link
                href={slm16Href}
                prefetch={false}
                className="inline-flex items-center rounded-[4px] border border-accent/40 bg-surface px-2.5 py-1.5 text-[10px] text-accent hover:bg-accent/10"
              >
                去 slm-16 记录错因
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          {!compact ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="text-subtle">按错因汇总：</span>
              {view.groups.map((group) => (
                <span
                  key={group.errorCode}
                  title={`${group.entryCount} 条记录 / ${group.questionCount} 题 / 累计 ${group.totalOccurrences} 次`}
                  className="rounded-[3px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted"
                >
                  <span className="font-medium text-ink">{group.errorCode}</span>{" "}
                  {group.errorLabel} ·{" "}
                  <span className="tabular-nums">{group.questionCount}</span> 题 ·{" "}
                  <span className="tabular-nums">{group.totalOccurrences}</span> 次
                </span>
              ))}
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-subtle">
            <span>
              复发 <span className="tabular-nums text-warning">{view.recurringCount}</span>
            </span>
            <span>
              顽固 <span className="tabular-nums text-negative">{view.stubbornCount}</span>
            </span>
            <span>最近 {view.rows.length} 条（按最近时间）</span>
          </div>

          <ul className="mt-2 space-y-1.5">
            {view.rows.map((row) => (
              <li
                key={row.key}
                data-hub-error-entry={row.key}
                className="rounded-[5px] border border-line bg-surface-2/50 px-2.5 py-2"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
                  <span className="font-medium text-ink">
                    {row.questionLabel}
                  </span>
                  <span className="tabular-nums text-muted">
                    {row.errorCode}
                  </span>
                  <span className="text-muted">{row.errorLabel}</span>
                  <span
                    className={`rounded-[3px] border px-1 py-0.5 ${SEVERITY_TONE[row.severity] ?? SEVERITY_TONE.initial}`}
                  >
                    {row.severityLabel} · 第{" "}
                    <span className="tabular-nums">{row.occurrences}</span> 次
                  </span>
                  <span className="text-subtle">
                    最近 {formatShenlunHubDateTime(row.lastAt)}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-4 text-muted">
                  归因：
                  {row.cause ? SHENLUN_ERROR_CAUSE_LABELS[row.cause] : "未归因"}
                  <span className="mx-1 text-subtle">·</span>
                  备注：{row.note.trim().length > 0 ? row.note : "—"}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-2 border-t border-line pt-2">
            <Link
              href={slm16Href}
              prefetch={false}
              className="text-[10px] text-accent underline decoration-line underline-offset-4 hover:text-ink"
            >
              去 slm-16 新增、修改或撤销错题
            </Link>
          </div>
        </>
      )}

      <p
        className={`mt-2 border-line pt-2 text-[10px] leading-5 text-subtle ${
          compact ? "border-t" : ""
        }`}
      >
        错题只作本机人工训练记录，只覆盖 2025 卷 A–H；不进入行测错题本，不计算正确率或预测分。
        {compact
          ? " 同一错因换题会另起一条。"
          : " 同一错因换题会另起一条；上方“涉及几题”按 errorCode 汇总，不跨题合并复发次数。"}
      </p>
    </section>
  );
}
