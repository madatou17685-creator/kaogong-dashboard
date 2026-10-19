import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "套卷 · 考公仪表盘",
};

export default function SessionsPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">套卷</h1>
        <p className="text-sm text-muted">
          26 套真题/模考、分数与全站百分位、完成度
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
