import { cn } from "@/lib/cn";

export const BRAND_NAME = "岸标";

/** 岸标 Risograph 圆形印章灯塔徽标：薄荷绿底 + 珊瑚橙灯室与光束 + 深墨塔身与外圈。 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex items-center justify-center rounded-full border-2 border-line-strong bg-riso-mint shadow-control",
        className,
      )}
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="size-[82%] text-riso-ink"
      >
        {/* 灯塔塔身（上下两段梯形） */}
        <path d="M11.2 10H15.2L16.1 15.6H10.3Z" fill="currentColor" />
        <path d="M9.93 17.6H16.47L17.4 23.5H9Z" fill="currentColor" />
        {/* 珊瑚橙灯室与光束 */}
        <rect
          x="11.2"
          y="6"
          width="4"
          height="2.5"
          rx="0.6"
          className="fill-riso-coral stroke-riso-ink"
          strokeWidth="1.2"
        />
        <path
          d="M16.8 6.8L27.5 4.2V12.2L16.8 8.8Z"
          className="fill-riso-coral stroke-riso-ink"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* 海岸基准线 */}
        <rect
          x="5"
          y="25"
          width="22"
          height="2.2"
          rx="1.1"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
