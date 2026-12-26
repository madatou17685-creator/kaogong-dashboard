/**
 * 本地题库图片资产路由
 *
 *   /qbank/{bankKey}/assets/{sha256}.{ext}
 *
 * 安全：
 *  - bankKey 必须在 @kg/qbank registry 中
 *  - 只允许单段、64 位小写 hex + 白名单扩展名，天然拒绝 `../`
 *  - realpath 后仍必须位于该题库 assets 目录内
 */
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { getQbankDefinition, qbankContentDir } from "@kg/qbank";

const SAFE_NAME = /^[a-f0-9]{64}\.(png|jpe?g|gif|svg|webp|avif)$/;

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

function notFound(): Response {
  return new Response(null, { status: 404 });
}

export async function GET(
  _request: Request,
  context: {
    params: Promise<{ bankKey: string; path: string[] }>;
  },
): Promise<Response> {
  const { bankKey, path: segments } = await context.params;

  const def = getQbankDefinition(bankKey);
  if (!def) return notFound();
  if (!Array.isArray(segments) || segments.length !== 1) return notFound();

  const name = segments[0] ?? "";
  if (!SAFE_NAME.test(name)) return notFound();

  const contentDir = qbankContentDir(bankKey);
  if (!contentDir) return notFound();

  const assetsDir = path.join(contentDir, "assets");
  const resolved = path.resolve(assetsDir, name);
  if (!resolved.startsWith(`${assetsDir}${path.sep}`)) return notFound();

  try {
    const realAssetsDir = await realpath(assetsDir);
    const realResolved = await realpath(resolved);
    if (!realResolved.startsWith(`${realAssetsDir}${path.sep}`)) {
      return notFound();
    }

    const info = await stat(realResolved);
    if (!info.isFile()) return notFound();

    const bytes = await readFile(realResolved);
    const type =
      CONTENT_TYPES[path.extname(name).toLowerCase()] ??
      "application/octet-stream";

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": type,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
