import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "计划 · 考公仪表盘",
};

export default function PlanPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">计划</h1>
        <p className="text-sm text-muted">
          广东 90 题蓝图的周目标、今日任务、情景模拟
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
