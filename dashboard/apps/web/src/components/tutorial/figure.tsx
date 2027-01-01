import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { RichText } from "@/components/tutorial/rich-text";
import { ZoomableImage } from "@/components/tutorial/zoomable-image";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";

const BITMAP_EXT_RE = /\.(?:png|jpe?g|webp)(?:[?#].*)?$/iu;

function isBlendableBitmap(media: RawMedia, resolvedSrc: string): boolean {
  if (media.mediaType === "image/svg+xml") return false;
  if (/\.svg(?:[?#].*)?$/iu.test(resolvedSrc)) return false;
  if (
    media.mediaType === "image/png" ||
    media.mediaType === "image/jpeg" ||
    media.mediaType === "image/webp"
  ) {
    return true;
  }
  return BITMAP_EXT_RE.test(resolvedSrc);
}

/**
 * 图片 / 图表统一容器（任务书 §8.1.2 / §8.6 / M14.1 / B5）
 *
 * 页面仍是深色；图片容器采用护眼内容底纸（Light 暖棉纸 / Dark 柔和暖灰）：
 * - 仅对兼容白底位图（.png/.jpg/.jpeg/.webp）启用 `.media-bitmap-blend`（mix-blend-multiply）
 *   消除“底板贴白贴纸”双重补丁；绝不对 SVG 或透明矢量图误加；
 * - 严禁 CSS invert（图推黑白块翻转会破坏逻辑语义），不做 next/image 二次优化。
 *
 * - `tutorialKey` 默认 `ziliaofenxi`，旧教程不传时行为不变
 * - `zoomable` 默认 `false`；图推题干图传 true
 */
export function Figure({
  media,
  className,
  tutorialKey = "ziliaofenxi",
  zoomable = false,
}: {
  media: RawMedia;
  className?: string;
  tutorialKey?: string;
  zoomable?: boolean;
}) {
  const src = toAssetUrl(media.src, tutorialKey);
  const blendBitmap = isBlendableBitmap(media, src);

  return (
    <figure
      className={cn("mx-auto w-full", className)}
      style={{ maxWidth: clampMaxWidth(media.maxWidth) }}
    >
      <div className="riso-sheet bg-media-paper p-2">
        {zoomable ? (
          <ZoomableImage media={media} tutorialKey={tutorialKey} />
        ) : (
          <img
            src={src}
            alt={media.alt}
            loading={
              media.mediaType === "image/svg+xml" || media.src.endsWith(".svg")
                ? "eager"
                : "lazy"
            }
            decoding="async"
            className={cn(
              "mx-auto block h-auto max-w-full",
              blendBitmap && "media-bitmap-blend",
            )}
          />
        )}
      </div>
      {media.caption ? (
        <figcaption className="mt-2 text-center text-xs leading-5 text-muted">
          {typeof media.caption === "string" ? (
            media.caption
          ) : (
            <RichText tokens={media.caption} courseKey={tutorialKey} />
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
