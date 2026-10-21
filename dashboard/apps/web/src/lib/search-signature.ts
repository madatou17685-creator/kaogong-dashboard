/**
 * 搜索索引缓存签名（纯函数）
 *
 * 不能只看 mtime：抓取器可能在同一秒重写页面，或 manifest 已更新但目录
 * mtime 没变。签名同时覆盖 manifest.fetchedAt / 计数 / 文件数 / mtime。
 */
export interface SearchSignatureInput {
  manifestFetchedAt: string | null;
  pageCount: number;
  fileCount: number;
  outlineMtimeMs: number;
  pagesDirMtimeMs: number;
}

export function buildSearchSignature(input: SearchSignatureInput): string {
  return [
    input.manifestFetchedAt ?? "none",
    input.pageCount,
    input.fileCount,
    Math.trunc(input.outlineMtimeMs),
    Math.trunc(input.pagesDirMtimeMs),
  ].join("|");
}

export function searchSignatureChanged(
  previous: string | null,
  next: string,
): boolean {
  return previous !== next;
}
