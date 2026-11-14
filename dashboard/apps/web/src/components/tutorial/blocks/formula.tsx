import katex from "katex";
import type { RawFormulaBlock } from "@kg/tutorial";
import { applyFormulaColorVars } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";

/**
 * 公式块（T9.5）
 *
 * 只服务端渲染：KaTeX 不进客户端 bundle。
 * 先做暗色适配，再交给 KaTeX；trust 允许 `\textcolor`。
 */
export function FormulaBlock({ block }: { block: RawFormulaBlock }) {
  return (
    <section className="space-y-3">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      {block.items.map((item, index) => (
        <div
          key={index}
          className="rounded-card border border-line bg-surface px-4 py-3"
        >
          {item.label ? (
            <p className="text-xs text-subtle">{item.label}</p>
          ) : null}

          <div
            className="mt-1 overflow-x-auto text-ink"
            // KaTeX 输出的是受控 HTML；latex 来自本地只读快照
            dangerouslySetInnerHTML={{
              __html: applyFormulaColorVars(
                katex.renderToString(item.formula, {
                  throwOnError: false,
                  strict: false,
                  trust: true,
                  displayMode: true,
                }),
              ),
            }}
          />

          {item.note ? (
            <RichParagraph
              tokens={item.note}
              className="mt-2 text-[13.5px] leading-[1.8] text-muted"
            />
          ) : null}
        </div>
      ))}
    </section>
  );
}
