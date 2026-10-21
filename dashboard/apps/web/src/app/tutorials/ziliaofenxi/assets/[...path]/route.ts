/**
 * 本地教程图片（T9.2）
 *
 * 只提供 dashboard/content/ziliaofenxi/assets/ 下的哈希命名文件：
 *   /tutorials/ziliaofenxi/assets/{sha256}.{ext}
 *
 * 安全：
 *  - 只允许单段、64 位小写 hex + 白名单扩展名，天然拒绝 `../`
 *  - 解析后仍校验必须位于 assets 目录内
 *  - 不存在或非法 → 404（不泄露目录结构）
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_CONTENT_DIR } from "@kg/tutorial";

const ASSETS_DIR = path.join(DEFAULT_CONTENT_DIR, "assets");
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
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path: segments } = await context.params;

  if (!Array.isArray(segments) || segments.length !== 1) return notFound();

  const name = segments[0] ?? "";
  if (!SAFE_NAME.test(name)) return notFound();

  const resolved = path.resolve(ASSETS_DIR, name);
  if (!resolved.startsWith(`${ASSETS_DIR}${path.sep}`)) return notFound();

  try {
    const info = await stat(resolved);
    if (!info.isFile()) return notFound();

    const bytes = await readFile(resolved);
    const type = CONTENT_TYPES[path.extname(name).toLowerCase()] ?? "application/octet-stream";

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
