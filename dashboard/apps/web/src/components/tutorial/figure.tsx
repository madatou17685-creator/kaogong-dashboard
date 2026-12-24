import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { RichText } from "@/components/tutorial/rich-text";
import { ZoomableImage } from "@/components/tutorial/zoomable-image";
import { cn } from "@/lib/cn";
import { clampMaxWidth } from "@/lib/media";

/**
 * 图片 / 图表统一容器（任务书 §8.1.2 / §8.6 / M14.1）
 *
 * 页面仍是深色；只有图片卡片是浅色内容介质：
 * 白底图表放进去可读，不反色、不加滤镜、不做 next/image 二次优化。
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
            src={toAssetUrl(media.src, tutorialKey)}
            alt={media.alt}
            loading={
              media.mediaType === "image/svg+xml" || media.src.endsWith(".svg")
                ? "eager"
                : "lazy"
            }
            decoding="async"
            className="mx-auto block h-auto max-w-full"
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
