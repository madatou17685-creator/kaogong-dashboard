"use client";

export function ArsenalCreateForm({
  newTitle,
  newTheme,
  newBody,
  savingAsset,
  onChangeTitle,
  onChangeTheme,
  onChangeBody,
  onCancel,
  onSubmit,
}: {
  newTitle: string;
  newTheme: string;
  newBody: string;
  savingAsset: boolean;
  onChangeTitle: (value: string) => void;
  onChangeTheme: (value: string) => void;
  onChangeBody: (value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <section className="riso-sheet space-y-3 p-4">
      <h2 className="font-display text-sm font-bold text-ink">
        新建个人专属素材 / 精修好句（同步至写作工作台侧栏与 SRS 闪卡）
      </h2>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder="标题（如：社区嵌入式养老论证段 / 某省政策案例）"
          className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
        />
        <input
          type="text"
          value={newTheme}
          onChange={(e) => onChangeTheme(e.target.value)}
          placeholder="领域标签（如：政治民生 / 基层治理 / 规范词）"
          className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
        />
      </div>
      <textarea
        value={newBody}
        onChange={(e) => onChangeBody(e.target.value)}
        rows={4}
        placeholder="写下你的个人素材、精修好句或自总结的规范词……"
        className="w-full rounded-control border border-line bg-surface p-3 text-xs leading-6 text-ink placeholder:text-subtle"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="riso-tool px-3 py-1.5 text-xs text-muted hover:text-ink"
        >
          取消
        </button>
        <button
          type="button"
          disabled={savingAsset || !newTitle.trim() || !newBody.trim()}
          onClick={onSubmit}
          className="riso-pill bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
        >
          {savingAsset ? "保存中…" : "存入素材武器库"}
        </button>
      </div>
    </section>
  );
}
