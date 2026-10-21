import type { RawUnknownBlock } from "@kg/tutorial";

/**
 * 未知块兜底（任务书 §8.7）
 * 不抛错、不白屏；原始 JSON 折叠展示，便于发现站方 schema 变化。
 */
export function UnknownBlock({ block }: { block: RawUnknownBlock }) {
  return (
    <details className="rounded-card border border-dashed border-line bg-surface px-4 py-3">
      <summary className="cursor-pointer text-xs text-muted">
        未支持的块：{block.type}（{block.id}）
      </summary>
      <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-5 text-subtle">
        {JSON.stringify(block, null, 2)}
      </pre>
    </details>
  );
}
