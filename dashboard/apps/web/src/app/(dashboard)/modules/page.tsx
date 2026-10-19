import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "模块考点 · 考公仪表盘",
};

export default function ModulesPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">模块考点</h1>
        <p className="text-sm text-muted">
          六模块覆盖率与缺口、考点 ROI、Treemap 下钻
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
