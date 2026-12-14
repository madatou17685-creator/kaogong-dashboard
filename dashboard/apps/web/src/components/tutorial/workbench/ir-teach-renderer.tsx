import { Compass, ShieldAlert } from "lucide-react";
import type {
  LessonIR,
  TeachBlockIR,
  TriggerCardIR,
} from "@kg/tutorial/ir-types";
import { AccordionBlock } from "@/components/tutorial/blocks/accordion";
import { CalloutBlock } from "@/components/tutorial/blocks/callout";
import { CardGridBlock } from "@/components/tutorial/blocks/card-grid";
import { ChecklistBlock } from "@/components/tutorial/blocks/checklist";
import { CompareBlock } from "@/components/tutorial/blocks/compare";
import { CtaPanelBlock } from "@/components/tutorial/blocks/cta-panel";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { FlowBlock } from "@/components/tutorial/blocks/flow";
import { FormulaBlock } from "@/components/tutorial/blocks/formula";
import { KeyPointBlock } from "@/components/tutorial/blocks/key-point";
import { MediaBlock } from "@/components/tutorial/blocks/media";
import { MindMapBlock } from "@/components/tutorial/blocks/mind-map";
import { ProseBlock } from "@/components/tutorial/blocks/prose";
import { SectionHeadingBlock } from "@/components/tutorial/blocks/section-heading";
import { StepDrillBlock } from "@/components/tutorial/blocks/step-drill";
import { TipBlock } from "@/components/tutorial/blocks/tip";
import { VisualLabBlock } from "@/components/tutorial/blocks/visual-lab-block";
import { WorkedExampleBlock } from "@/components/tutorial/blocks/worked-example";
import { ArgumentSortBlock } from "@/components/tutorial/argument-sort";
import { ArgumentStructureBlock } from "@/components/tutorial/argument-structure";
import { MaterialHighlightBlock } from "@/components/tutorial/material-highlight";
import { RichParagraph } from "@/components/tutorial/rich-text";

/**
 * 30 秒识别卡（Trigger Card）：回答「看到什么信号 → 用哪招 → 什么时候别用」
 */
function TriggerCard({ card }: { card: TriggerCardIR }) {
  return (
    <section
      data-trigger-card
      className="rounded-card border border-mark/35 bg-surface p-4"
    >
      <div className="flex items-start gap-2.5">
        <Compass className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] bg-mark px-1.5 py-0.5 font-mono text-2xs tracking-wide text-mark-ink">
              30 秒识别卡
            </span>
          </div>
          <p className="text-sm font-medium leading-6 text-ink">
            {card.summary}
          </p>

          {card.signals.length > 0 ? (
            <div className="space-y-1 border-t border-line pt-2">
              <p className="text-2xs font-medium text-subtle">识别信号</p>
              <ul className="space-y-1 text-xs leading-5 text-muted">
                {card.signals.map((sig, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="font-mono text-accent">•</span>
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {card.redLines.length > 0 ? (
            <div className="rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-ink">
              <p className="flex items-center gap-1 font-medium text-warning">
                <ShieldAlert className="size-3.5" strokeWidth={1.5} aria-hidden />
                避坑红线
              </p>
              <ul className="mt-1 space-y-0.5 text-muted">
                {card.redLines.map((line, idx) => (
                  <li key={idx}>• {line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function TeachBlockItem({
  block,
  courseKey,
  hasPracticeQuestions,
}: {
  block: TeachBlockIR;
  courseKey: string;
  hasPracticeQuestions: boolean;
}) {
  const zoomable = true;

  switch (block.type) {
    case "heading":
      return (
        <SectionHeadingBlock
          block={{
            id: block.id,
            type: "section-heading",
            title: block.title,
            ...(block.subtitle ? { subtitle: block.subtitle } : {}),
          }}
        />
      );

    case "prose":
      return (
        <ProseBlock
          block={{
            id: block.id,
            type: "prose",
            ...(block.title ? { title: block.title } : {}),
            paragraphs: block.paragraphs,
          }}
        />
      );

    case "callout": {
      if (block.tone === "key-point" || block.points || block.sections) {
        return (
          <KeyPointBlock
            tutorialKey={courseKey}
            zoomable={zoomable}
            block={{
              id: block.id,
              type: "key-point",
              title: block.title ?? "核心要点",
              ...(block.points ? { points: block.points } : {}),
              ...(block.sections ? { sections: block.sections } : {}),
              ...(block.revealVariant ? { revealVariant: block.revealVariant } : {}),
              ...(block.showBullet !== undefined ? { showBullet: block.showBullet } : {}),
            }}
          />
        );
      }
      if (block.tone === "checklist" && block.checklistItems) {
        return (
          <ChecklistBlock
            block={{
              id: block.id,
              type: "checklist",
              ...(block.title ? { title: block.title } : {}),
              items: block.checklistItems,
            }}
          />
        );
      }
      if (block.tone === "tip") {
        return (
          <TipBlock
            block={{
              id: block.id,
              type: "tip",
              variant: "tip",
              ...(block.title ? { title: block.title } : {}),
              content: block.content ?? [],
            }}
          />
        );
      }
      return (
        <CalloutBlock
          block={{
            id: block.id,
            type: "callout",
            variant: block.tone,
            ...(block.title ? { title: block.title } : {}),
            content: block.content ?? [],
          }}
        />
      );
    }

    case "formula":
      return (
        <FormulaBlock
          block={{
            id: block.id,
            type: "formula",
            ...(block.title ? { title: block.title } : {}),
            items: block.items,
          }}
        />
      );

    case "table":
      return (
        <DataTable
          table={{
            ...block.table,
            ...(block.title ? { title: block.title } : {}),
          }}
        />
      );

    case "compare":
      return (
        <CompareBlock
          tutorialKey={courseKey}
          zoomable={zoomable}
          block={{
            id: block.id,
            type: "compare",
            ...(block.title ? { title: block.title } : {}),
            ...(block.layout ? { layout: block.layout } : {}),
            leftTitle: block.leftTitle,
            rightTitle: block.rightTitle,
            ...(block.keyPointRevealVariant
              ? { keyPointRevealVariant: block.keyPointRevealVariant }
              : {}),
            ...(block.leftItems ? { leftItems: block.leftItems } : {}),
            ...(block.rightItems ? { rightItems: block.rightItems } : {}),
            ...(block.leftPoints ? { leftPoints: block.leftPoints } : {}),
            ...(block.rightPoints ? { rightPoints: block.rightPoints } : {}),
            ...(block.leftMedia ? { leftMedia: block.leftMedia } : {}),
            ...(block.rightMedia ? { rightMedia: block.rightMedia } : {}),
          }}
        />
      );

    case "diagram": {
      if (block.diagramKind === "flow") {
        return (
          <FlowBlock
            block={{
              id: block.id,
              type: "flow",
              title: block.title ?? "做题步骤",
              ...(block.layout ? { layout: block.layout } : {}),
              steps: block.steps ?? [],
            }}
          />
        );
      }
      if (block.diagramKind === "mind-map") {
        return (
          <MindMapBlock
            block={{
              id: block.id,
              type: "mind-map",
              ...(block.title ? { title: block.title } : {}),
              rootTitle: block.rootTitle ?? block.title ?? "思维导图",
              ...(block.rootSubtitle ? { rootSubtitle: block.rootSubtitle } : {}),
              ...(block.rootTone ? { rootTone: block.rootTone } : {}),
              ...(block.maxWidth ? { maxWidth: block.maxWidth } : {}),
              branches: block.branches ?? [],
              ...(block.footerFlow ? { footerFlow: block.footerFlow } : {}),
              ...(block.modeToggle ? { modeToggle: block.modeToggle } : {}),
            }}
          />
        );
      }
      if (block.diagramKind === "card-grid") {
        return (
          <CardGridBlock
            tutorialKey={courseKey}
            zoomable={zoomable}
            block={{
              id: block.id,
              type: "card-grid",
              ...(block.title ? { title: block.title } : {}),
              ...(block.columns !== undefined ? { columns: block.columns } : {}),
              cards: block.cards ?? [],
            }}
          />
        );
      }
      return (
        <AccordionBlock
          tutorialKey={courseKey}
          zoomable={zoomable}
          block={{
            id: block.id,
            type: "accordion",
            ...(block.title ? { title: block.title } : {}),
            ...(block.allowMultiple !== undefined
              ? { allowMultiple: block.allowMultiple }
              : {}),
            items: block.items ?? [],
          }}
        />
      );
    }

    case "media":
      return (
        <MediaBlock
          tutorialKey={courseKey}
          zoomable={zoomable}
          block={{
            id: block.id,
            type: "media",
            ...(block.title ? { title: block.title } : {}),
            src: block.src,
            alt: block.alt,
            ...(block.caption ? { caption: block.caption } : {}),
            ...(block.maxWidth ? { maxWidth: block.maxWidth } : {}),
            ...(block.ratio ? { ratio: block.ratio } : {}),
            ...(block.mediaType ? { mediaType: block.mediaType } : {}),
          }}
        />
      );

    case "interactive-drill": {
      const p = block.payload;
      if (p.type === "argument-structure") {
        return <ArgumentStructureBlock block={p} />;
      }
      if (p.type === "argument-sort") {
        return <ArgumentSortBlock block={p} />;
      }
      if (p.type === "material-highlight") {
        return <MaterialHighlightBlock block={p} />;
      }
      if (p.type === "step-drill") {
        return <StepDrillBlock block={p} />;
      }
      if (p.type === "visual-lab") {
        return <VisualLabBlock labKind={p.labKind} />;
      }
      if (p.type === "cta-panel") {
        // 本节已有盲测练时，隐藏「进入下一节」避免抢流，但保留站内跨模块联动（如 /suansuan）
        const hasCrossModuleHref = p.actions.some((a) => Boolean(a.href));
        if (hasPracticeQuestions && !hasCrossModuleHref) return null;
        return (
          <CtaPanelBlock
            block={p}
            tutorialKey={courseKey}
            onlyHrefActions={hasPracticeQuestions}
          />
        );
      }
      return null;
    }

    case "worked-example":
      return (
        <WorkedExampleBlock
          block={block}
          courseKey={courseKey}
          zoomable={zoomable}
        />
      );
  }
}

/**
 * 纯行测 IR 「学方法」服务端渲染槽位：
 * KaTeX 与全部静态表格/脑图保留在服务端，零客户端打包开销。
 */
export function IrTeachContent({ lesson }: { lesson: LessonIR }) {
  const hasPracticeQuestions = lesson.practiceQuestions.length > 0;
  const visibleBlocks = hasPracticeQuestions
    ? lesson.teachBlocks.filter(
        (b) =>
          !(
            b.type === "interactive-drill" &&
            b.drillKind === "cta-panel" &&
            b.payload.type === "cta-panel" &&
            !b.payload.actions.some((a) => Boolean(a.href))
          ),
      )
    : lesson.teachBlocks;

  const sectionNav = lesson.sectionNav ?? [];

  return (
    <div className="space-y-6">
      {sectionNav.length >= 2 ? (
        <nav
          aria-label="本节小节目录"
          className="flex flex-wrap items-center gap-1.5 rounded-card border border-line bg-surface px-3.5 py-2.5 text-xs"
        >
          <span className="mr-1 font-mono text-2xs text-subtle">本节导航：</span>
          {sectionNav.map((item) => (
            <a
              key={item.id}
              href={`#ir-block-${item.targetBlockId}`}
              className="rounded-control border border-line bg-surface-2/70 px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent"
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}

      {lesson.triggerCard ? (
        <TriggerCard card={lesson.triggerCard} />
      ) : lesson.intro ? (
        <div className="rounded-card border border-line bg-surface p-4">
          <RichParagraph tokens={lesson.intro} courseKey={lesson.courseKey} />
        </div>
      ) : null}

      {visibleBlocks.length === 0 ? (
        <div className="rounded-card border border-line bg-surface p-5 text-sm text-muted">
          本节以专项刷题巩固为主，可直接切换至「盲测练」开始作答。
        </div>
      ) : (
        <div className="space-y-6">
          {visibleBlocks.map((block) => (
            <div key={block.id} id={`ir-block-${block.id}`} className="scroll-mt-40">
              <TeachBlockItem
                block={block}
                courseKey={lesson.courseKey}
                hasPracticeQuestions={hasPracticeQuestions}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
