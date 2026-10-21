import { Lightbulb } from "lucide-react";
import type { RawTipBlock } from "@kg/tutorial";
import { RichParagraphs } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

type Tone = "accent" | "warning" | "positive" | "negative";

const VARIANT_TONE: Record<string, Tone> = {
  info: "accent",
  note: "accent",
  default: "accent",
  tip: "accent",
  warning: "warning",
  caution: "warning",
  danger: "negative",
  error: "negative",
  success: "positive",
};

const TONE_BOX: Record<Tone, string> = {
  accent: "border-accent/25 bg-surface",
  warning: "border-warning/30 bg-warning/5",
  positive: "border-positive/30 bg-positive/5",
  negative: "border-negative/30 bg-negative/5",
};

const TONE_TEXT: Record<Tone, string> = {
  accent: "text-accent",
  warning: "text-warning",
  positive: "text-positive",
  negative: "text-negative",
};

export function TipBlock({ block }: { block: RawTipBlock }) {
  const tone = VARIANT_TONE[block.variant] ?? "accent";

  return (
    <aside className={cn("rounded-card border p-4", TONE_BOX[tone])}>
      <div className="flex gap-2">
        <Lightbulb
          className={cn("mt-0.5 size-4 shrink-0", TONE_TEXT[tone])}
          aria-hidden
        />
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-semibold text-ink">
            {block.title ?? "提示"}
          </p>
          <RichParagraphs paragraphs={block.content} compact />
        </div>
      </div>
    </aside>
  );
}
