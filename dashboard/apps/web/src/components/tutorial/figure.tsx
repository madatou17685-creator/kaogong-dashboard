import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { RichText } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

/**
 * 图片 / 图表统一容器（任务书 §8.1.2 / §8.6）
 *
 * 页面仍是深色；只有图片卡片是浅色内容介质：
 * 白底图表放进去可读，不反色、不加滤镜、不做 next/image 二次优化。
 */
export function Figure({
  media,
  className,
}: {
  media: RawMedia;
  className?: string;
}) {
  return (
    <figure
      className={cn("mx-auto w-full", className)}
      style={media.maxWidth ? { maxWidth: media.maxWidth } : undefined}
    >
      <div className="rounded-xl border border-line bg-[#F8FAFC] p-2">
        <img
          src={toAssetUrl(media.src)}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          className="mx-auto block h-auto max-w-full"
        />
      </div>
      {media.caption ? (
        <figcaption className="mt-2 text-center text-[11px] leading-5 text-muted">
          {typeof media.caption === "string" ? (
            media.caption
          ) : (
            <RichText tokens={media.caption} />
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
