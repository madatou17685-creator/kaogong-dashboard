import type { SuansuanMethodCard } from "@kg/suansuan";

/**
 * 方法速查卡（M20 SS3）
 *
 * 6 类各一张 `<details>`：何时用 / 3–5 条要点 / 微例子 / 来源。
 * 例子显式标注「示例」，不是题库统计。
 */
export function MethodSheet({
  cards,
}: {
  cards: readonly SuansuanMethodCard[];
}) {
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {cards.map((card) => (
        <details
          key={card.type}
          data-suansuan-method={card.type}
          className="group rounded-[6px] border border-line bg-surface-2 px-3 py-2 open:border-accent/40"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink">
            <span>{card.title}</span>
            <span className="text-[11px] text-subtle">
              {card.steps.length} 条要点
            </span>
          </summary>
          <p className="mt-1 text-xs leading-5 text-muted">
            何时用：{card.whenToUse}
          </p>
          <ol className="mt-2 space-y-1 pl-4 text-xs leading-5 text-ink">
            {card.steps.map((step, index) => (
              <li key={step} className="list-decimal">
                {step}
              </li>
            ))}
          </ol>
          <div className="mt-2 rounded-[4px] border border-line bg-surface px-2.5 py-2 text-xs leading-5">
            <p className="text-[10px] tracking-wide text-accent">示例</p>
            <p className="mt-0.5 font-mono tabular-nums text-ink">
              {card.example.prompt} → {card.example.answer}
            </p>
            <p className="mt-1 text-muted">{card.example.note}</p>
          </div>
          <p className="mt-2 text-[10px] leading-4 text-subtle">
            来源：{card.source}
          </p>
        </details>
      ))}
    </div>
  );
}
