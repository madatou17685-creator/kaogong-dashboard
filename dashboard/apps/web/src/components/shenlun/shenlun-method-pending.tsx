/**
 * 浙江共享方法页的只读待补卡（M62.3）
 *
 * 只渲染说明，不调用任何写入 hook；避免浙江用户误写江苏 2025 错题/计划。
 */
export function ShenlunMethodPendingCard({
  title,
  description,
  testId,
}: {
  title: string;
  description: string;
  testId: string;
}) {
  return (
    <section
      data-shenlun-method-pending={testId}
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <p className="text-xs tracking-wide text-accent">待补</p>
      <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
        {title}
      </h2>
      <p className="mt-2 text-xs leading-5 text-muted">{description}</p>
      <p className="mt-1 text-2xs leading-5 text-subtle">
        当前不会写入江苏数据；切回江苏 A 后可继续使用。
      </p>
    </section>
  );
}
