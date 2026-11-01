import type { RawShenlunMaterialBlock } from "@kg/tutorial";
import { ShenlunReturnLink } from "@/components/tutorial/shenlun-return-link";

/**
 * 申论材料页（M18.1）
 *
 * 只读原文；每段显示稳定 paragraphId 锚点，题目证据可跳回
 * `#shenlun-paragraph-{paragraphId}`。
 */
export function ShenlunMaterialBlock({
  block,
}: {
  block: RawShenlunMaterialBlock;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
        <div>
          <p className="text-[11px] tracking-wide text-subtle">
            {block.label} · {block.materialId}
          </p>
          {block.title ? (
            <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
              {block.title}
            </h2>
          ) : null}
          <p className="mt-1 text-[11px] leading-5 text-subtle">
            只读原文 · {block.paragraphs.length} 个自然段 · 段落左侧编号为题目证据锚点
          </p>
        </div>
        <ShenlunReturnLink />
      </header>

      <div className="mt-4 space-y-4">
        {block.paragraphs.map((paragraph) => (
          <div
            key={paragraph.paragraphId}
            id={`shenlun-paragraph-${paragraph.paragraphId}`}
            className="scroll-mt-40"
          >
            <p className="text-[15px] leading-[1.9] text-ink">
              <span
                className="mr-2 inline-block select-all align-baseline text-[10px] tabular-nums text-subtle"
                title={`段落锚点 ${paragraph.paragraphId}`}
              >
                {paragraph.paragraphId}
              </span>
              {paragraph.text}
            </p>
          </div>
        ))}
      </div>

      {block.sourceLabel ? (
        <footer className="mt-4 border-t border-line pt-2 text-[11px] leading-5 text-subtle">
          来源：{block.sourceLabel}
        </footer>
      ) : null}
    </section>
  );
}
