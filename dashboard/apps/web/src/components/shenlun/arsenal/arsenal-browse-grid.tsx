"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Star,
  Trash2,
} from "lucide-react";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import {
  isShenlunArsenalCardSrsEligible,
  type ArsenalCategory,
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal-meta";
import {
  getArsenalCardDaysUntilDue,
  getArsenalCardStabilityDays,
  isArsenalCardMastered,
  type ArsenalSrsEntry,
} from "@/lib/shenlun-arsenal-srs";
import type { PersonalSrsReviewItem } from "./shenlun-arsenal-view";
import { cn } from "@/lib/cn";

export const ARSENAL_PAGE_SIZE = 16;
const ARSENAL_LOAD_MORE_STEP = 24;
const PERSONAL_INITIAL_LIMIT = 6;

function parseAssetText(payloadJson: string): string {
  try {
    const parsed = JSON.parse(payloadJson) as { text?: string };
    if (parsed.text) return parsed.text;
  } catch {
    // keep raw
  }
  return payloadJson;
}

export function ArsenalBrowseGrid({
  tab,
  domain,
  filteredBuiltIn,
  visibleCount,
  initialPersonalSrsItems,
  personalAssets,
  starredSet,
  legacyMasteredSet,
  srsMap,
  nowTs,
  initialFocusId,
  copiedId,
  onCopy,
  onToggleStar,
  onToggleMastered,
  onDeleteAsset,
  onOpenPersonalFlashcards,
  onLoadMore,
  onShowAll,
}: {
  tab: ArsenalCategory | "all" | "mine";
  domain: ArsenalDomain | "all";
  filteredBuiltIn: readonly ShenlunArsenalCard[];
  visibleCount: number;
  initialPersonalSrsItems: readonly PersonalSrsReviewItem[];
  personalAssets: readonly ShenlunEssayAssetRecord[];
  starredSet: ReadonlySet<string>;
  legacyMasteredSet: ReadonlySet<string>;
  srsMap: Readonly<Record<string, ArsenalSrsEntry>>;
  nowTs: number;
  initialFocusId: string | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onToggleStar: (id: string) => void;
  onToggleMastered: (id: string) => void;
  onDeleteAsset: (id: string) => void;
  onOpenPersonalFlashcards: () => void;
  onLoadMore: (step: number) => void;
  onShowAll: () => void;
}) {
  const [showAllPersonal, setShowAllPersonal] = useState(false);

  const visibleBuiltIn = filteredBuiltIn.slice(0, visibleCount);
  const remainingBuiltIn = Math.max(
    0,
    filteredBuiltIn.length - visibleBuiltIn.length,
  );
  const visiblePersonal = showAllPersonal
    ? initialPersonalSrsItems.slice(0, 24)
    : initialPersonalSrsItems.slice(0, PERSONAL_INITIAL_LIMIT);

  return (
    <div className="space-y-6">
      {(tab === "mine" || (tab === "all" && domain === "all")) &&
      initialPersonalSrsItems.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-ink">
              我的真题漏点与星标材料好句（{initialPersonalSrsItems.length}）
            </h2>
            <button
              type="button"
              onClick={onOpenPersonalFlashcards}
              className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-mint px-3 py-1 text-2xs font-bold text-riso-ink"
            >
              <Layers className="size-3" aria-hidden />
              专背个人漏点闪卡
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {visiblePersonal.map((item) => (
              <article
                key={item.id}
                className="riso-sheet flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden border-warning/35 p-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-bold",
                        item.kind === "mistake"
                          ? "bg-negative/15 text-negative"
                          : "bg-riso-butter text-riso-ink",
                      )}
                    >
                      {item.kind === "mistake" ? "真题漏点" : "星标好句"} ·{" "}
                      {item.badge}
                    </span>
                    <Link
                      href={`/shenlun/q/${item.questionKey}?returnTo=/shenlun/arsenal`}
                      className="tap-control inline-flex items-center gap-0.5 font-semibold text-mark hover:underline"
                    >
                      回原题
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>
                  <h3 className="break-words text-xs font-bold text-ink">
                    {item.sourceLabel}
                  </h3>
                  <p className="whitespace-pre-line break-words text-xs leading-6 text-muted">
                    {item.back}
                  </p>
                </div>
              </article>
            ))}
          </div>
          {!showAllPersonal &&
          initialPersonalSrsItems.length > PERSONAL_INITIAL_LIMIT ? (
            <button
              type="button"
              onClick={() => setShowAllPersonal(true)}
              className="riso-tool tap-control px-3 py-1.5 text-2xs font-medium text-ink hover:bg-surface-2"
            >
              展开更多个人漏点与好句（剩余{" "}
              {Math.min(24, initialPersonalSrsItems.length) -
                PERSONAL_INITIAL_LIMIT}{" "}
              条）
            </button>
          ) : null}
        </section>
      ) : null}

      {(tab === "mine" || (tab === "all" && domain === "all")) &&
      personalAssets.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-ink">
            我自建的个人素材与好句（{personalAssets.length}）
          </h2>
          <div className="grid gap-3.5 md:grid-cols-2">
            {personalAssets.map((asset) => {
              const text = parseAssetText(asset.payloadJson);
              return (
                <article
                  key={asset.id}
                  className="riso-sheet min-w-0 space-y-2.5 overflow-hidden border-mark/35 p-4"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-2xs font-semibold text-mark">
                        {asset.theme ?? "个人素材"}
                      </span>
                      <h3 className="break-words text-sm font-bold text-ink">
                        {asset.title}
                      </h3>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        data-inline-trigger="true"
                        onClick={() => onCopy(asset.id, text)}
                        className="riso-tool px-2 py-1 text-2xs text-muted hover:text-ink"
                      >
                        {copiedId === asset.id ? "已复制" : "复制"}
                      </button>
                      <button
                        type="button"
                        data-inline-trigger="true"
                        onClick={() => onDeleteAsset(asset.id)}
                        aria-label="删除个人卡片"
                        className="riso-tool p-1 text-subtle hover:text-negative"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line break-words text-xs leading-6 text-ink">
                    {text}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <section
        data-arsenal-built-in-grid
        className="grid gap-3.5 md:grid-cols-2"
      >
        {filteredBuiltIn.length === 0 ? (
          <div className="riso-sheet col-span-full p-8 text-center text-xs text-subtle">
            当前筛选下没有匹配的卡片，换个分类、领域或关键词试试。
          </div>
        ) : (
          visibleBuiltIn.map((card) => {
            const isStarred = starredSet.has(card.id);
            const isMastered = isArsenalCardMastered(
              card.id,
              srsMap,
              legacyMasteredSet,
              nowTs,
            );
            const isSrs = isShenlunArsenalCardSrsEligible(card, starredSet);
            const isFocused = initialFocusId === card.id;
            const srsEntry = srsMap[card.id];
            const stabilityDays = getArsenalCardStabilityDays(srsEntry, nowTs);
            const daysUntilDue = getArsenalCardDaysUntilDue(srsEntry, nowTs);
            return (
              <article
                key={card.id}
                id={`arsenal-${card.id}`}
                data-arsenal-card={card.id}
                className={cn(
                  "riso-sheet flex min-w-0 flex-col justify-between gap-3 overflow-hidden p-4",
                  isFocused && "border-line-strong bg-today-surface",
                )}
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
                        <span className="font-semibold text-mark">
                          {card.master} · {card.subCategory}
                        </span>
                        <span>·</span>
                        <span>{card.domain}</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-2xs font-semibold",
                            isSrs
                              ? "bg-riso-mint/60 text-riso-ink"
                              : "bg-surface-2 text-subtle",
                          )}
                        >
                          {isSrs ? "进 SRS" : "纯速查"}
                        </span>
                        {stabilityDays !== null ? (
                          <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-2xs num text-muted">
                            稳定 {stabilityDays}d
                          </span>
                        ) : null}
                        {srsEntry ? (
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 font-mono text-2xs num",
                              daysUntilDue === 0
                                ? "bg-negative/15 font-semibold text-negative"
                                : "bg-surface-2 text-subtle",
                            )}
                          >
                            {daysUntilDue === 0
                              ? "待复习"
                              : `${daysUntilDue}天后`}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="break-words text-sm font-bold text-ink">
                        {card.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        data-inline-trigger="true"
                        onClick={() => onToggleStar(card.id)}
                        aria-label={isStarred ? "取消星标" : "加入星标"}
                        title={
                          isStarred
                            ? "已星标（同步进 SRS）"
                            : "星标收藏（加入个人 SRS）"
                        }
                        className={cn(
                          "riso-tool p-1.5",
                          isStarred
                            ? "border-line-strong bg-riso-butter text-riso-ink"
                            : "text-subtle hover:text-ink",
                        )}
                      >
                        <Star className="size-3.5" aria-hidden />
                      </button>
                      {isSrs ? (
                        <button
                          type="button"
                          data-inline-trigger="true"
                          onClick={() => onToggleMastered(card.id)}
                          aria-label={isMastered ? "取消记牢" : "标为已记牢"}
                          title={
                            isMastered ? "已记牢（7 天内免复习）" : "标为已记牢"
                          }
                          className={cn(
                            "riso-tool p-1.5",
                            isMastered
                              ? "border-positive bg-positive/15 text-positive"
                              : "text-subtle hover:text-ink",
                          )}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <p className="break-words rounded-control bg-surface-2/80 px-2.5 py-1.5 text-xs font-semibold text-accent">
                    {card.mantra}
                  </p>
                  <p className="whitespace-pre-line break-words text-xs leading-6 text-muted">
                    {card.body}
                  </p>
                </div>

                <div className="space-y-2 border-t border-line pt-2.5">
                  <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs leading-5 text-ink">
                    <span className="text-2xs font-semibold text-mark">
                      考场直接落地：
                    </span>
                    <p className="mt-0.5 whitespace-pre-line break-words">
                      {card.insertText}
                    </p>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-2 text-2xs text-subtle">
                    <span className="min-w-0 flex-1 truncate">
                      {card.usageTip}
                    </span>
                    <button
                      type="button"
                      data-inline-trigger="true"
                      onClick={() => onCopy(card.id, card.insertText)}
                      className="riso-tool inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                    >
                      {copiedId === card.id ? (
                        <>
                          <Check
                            className="size-3 text-positive"
                            aria-hidden
                          />
                          已复制
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" aria-hidden />
                          复制落地句
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      {remainingBuiltIn > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 text-xs">
          <span className="num text-muted">
            当前显示 {visibleBuiltIn.length} / {filteredBuiltIn.length} 张
          </span>
          <button
            type="button"
            data-arsenal-load-more
            onClick={() => onLoadMore(ARSENAL_LOAD_MORE_STEP)}
            className="riso-pill tap-control bg-riso-butter px-4 py-1.5 font-bold text-riso-ink hover:bg-riso-coral"
          >
            加载更多（+{Math.min(ARSENAL_LOAD_MORE_STEP, remainingBuiltIn)} 张）
          </button>
          <button
            type="button"
            data-arsenal-show-all
            onClick={onShowAll}
            className="riso-tool tap-control px-3.5 py-1.5 font-medium text-ink hover:bg-surface-2"
          >
            显示全部 ({filteredBuiltIn.length})
          </button>
        </div>
      ) : filteredBuiltIn.length > ARSENAL_PAGE_SIZE ? (
        <p className="num pt-1 text-center text-2xs text-subtle">
          已显示全部 {filteredBuiltIn.length} 张匹配卡片
        </p>
      ) : null}
    </div>
  );
}
