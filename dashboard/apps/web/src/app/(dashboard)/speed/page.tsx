import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "速度习惯 · 考公仪表盘",
};

export default function SpeedPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">速度习惯</h1>
        <p className="text-sm text-muted">
          秒/题、时段分布、弃卷率、连续学习
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
