/**
 * 本地教程图片（T10.1）
 *
 *   /tutorials/{tutorialKey}/assets/{sha256}.{ext}
 *
 * 安全：
 *  - tutorialKey 必须在 registry
 *  - 只允许单段、64 位小写 hex + 白名单扩展名，天然拒绝 `../`
 *  - realpath 后仍必须位于该教程 assets 目录内
 *  - 不存在或非法 → 404（不泄露目录结构）
 */
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { getTutorialDefinition, tutorialContentDir } from "@kg/tutorial";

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
    params: Promise<{ tutorialKey: string; path: string[] }>;
  },
): Promise<Response> {
  const { tutorialKey, path: segments } = await context.params;

  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return notFound();
  if (!Array.isArray(segments) || segments.length !== 1) return notFound();

  const name = segments[0] ?? "";
  if (!SAFE_NAME.test(name)) return notFound();

  const assetsDir = path.join(tutorialContentDir(definition), "assets");
  const resolved = path.resolve(assetsDir, name);
  if (!resolved.startsWith(`${assetsDir}${path.sep}`)) return notFound();

  try {
    const realAssetsDir = await realpath(assetsDir);
    const realResolved = await realpath(resolved);
    if (!realResolved.startsWith(`${realAssetsDir}${path.sep}`)) return notFound();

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
