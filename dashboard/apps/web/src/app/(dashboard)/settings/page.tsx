import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "设置 · 考公仪表盘",
};

export default function SettingsPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">设置</h1>
        <p className="text-sm text-muted">
          蓝图编辑、考期、同步状态、数据口径说明
        </p>
      </div>
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        建设中：数据将在 M4 接入
      </div>
    </section>
  );
}
