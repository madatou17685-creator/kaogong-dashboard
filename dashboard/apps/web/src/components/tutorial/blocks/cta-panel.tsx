import Link from "next/link";
import type { RawCtaPanelBlock } from "@kg/tutorial";
import { tutorialBasePath } from "@kg/tutorial/asset-url";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraphs } from "@/components/tutorial/rich-text";

function resolveActionHref(
  basePath: string,
  action: RawCtaPanelBlock["actions"][number],
): string {
  if (action.href) return action.href;
  const pageHref = `${basePath}/${action.targetPageId ?? ""}`;
  if (!action.targetBlockId) return pageHref;
  if (/-q\d+$/u.test(action.targetBlockId)) {
    return `${pageHref}?tab=practice&q=${encodeURIComponent(action.targetBlockId)}`;
  }
  return `${pageHref}#ir-block-${encodeURIComponent(action.targetBlockId)}`;
}

export function CtaPanelBlock({
  block,
  tutorialKey = "ziliaofenxi",
  onlyHrefActions = false,
}: {
  block: RawCtaPanelBlock;
  tutorialKey?: string;
  onlyHrefActions?: boolean;
}) {
  const basePath = tutorialBasePath(tutorialKey);
  const actions = onlyHrefActions
    ? block.actions.filter((a) => Boolean(a.href))
    : block.actions;
  if (onlyHrefActions && actions.length === 0) return null;

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div className="mt-2">
        <RichParagraphs paragraphs={block.content} compact />
      </div>

      {block.embeddedMedia ? (
        <Figure
          media={block.embeddedMedia}
          tutorialKey={tutorialKey}
          className="mt-3"
        />
      ) : null}
      {block.embeddedMediaItems?.map((media, index) => (
        <Figure
          key={index}
          media={media}
          tutorialKey={tutorialKey}
          className="mt-3"
        />
      ))}

      {actions.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {actions.map((action) => {
            const href = resolveActionHref(basePath, action);
            const isExternalModule = Boolean(action.href);
            return (
              <Link
                key={`${href}-${action.label}`}
                href={href}
                prefetch={false}
                className={
                  isExternalModule
                    ? "riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3 py-1.5 text-xs font-bold text-riso-ink transition-colors hover:bg-riso-coral"
                    : "tap-control inline-flex items-center rounded-control border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
                }
              >
                {action.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
