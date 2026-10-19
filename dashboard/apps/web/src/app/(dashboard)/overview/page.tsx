import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "总览 · 考公仪表盘",
};

export default function OverviewPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">总览</h1>
        <p className="text-sm text-muted">
          预测分、广东折算分、覆盖率、连续天数、本周题量、错题负债
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
