import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "错题 · 考公仪表盘",
};

export default function ErrorsPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">错题</h1>
        <p className="text-sm text-muted">
          849 道错题的模块分布、账龄、周新增/清除
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
