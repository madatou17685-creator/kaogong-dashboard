import { cn } from "@/lib/cn";

export const BRAND_NAME = "岸标";

/** 岸标几何灯塔徽标：纯平涂三色（塔身 ink + 黄铜光束 mark + 海岸基准线 accent），无渐变无阴影。 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("text-shell-ink", className)}
    >
      {/* 灯塔塔身（上下两段梯形，中间自然镂空） */}
      <path d="M11.2 9.5H15.2L16.1 15.2H10.3Z" fill="currentColor" />
      <path d="M9.93 17.6H16.47L17.4 23.5H9Z" fill="currentColor" />
      {/* 黄铜灯室与光束 */}
      <rect
        x="11.2"
        y="5.6"
        width="4"
        height="2.4"
        rx="0.5"
        className="fill-mark"
      />
      <path d="M16.8 6.4L28 3.6V12.2L16.8 8.6Z" className="fill-mark" />
      {/* 普鲁士蓝海岸基准线 */}
      <rect
        x="4"
        y="25.5"
        width="24"
        height="2.2"
        rx="1"
        className="fill-accent"
      />
    </svg>
  );
}
