"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import {
  SHENLUN_SENTENCES,
} from "@kg/tutorial/shenlun-sentences";
import type { ShenlunBankProvince } from "@kg/tutorial/shenlun-bank";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import {
  SentenceFilterBar,
  SentenceResults,
  useSentenceExplorer,
} from "@/components/shenlun/sentence-explorer";
import { buildProvinceHref } from "@/lib/shenlun-province";

export function EssayTrainPhrasePanel({
  drills,
  drill,
  province,
}: {
  drills: readonly ShenlunEssayDrill[];
  drill: ShenlunEssayDrill | null;
  province: ShenlunBankProvince;
}) {
  const explorer = useSentenceExplorer({ drills, drill });

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-2xs tracking-wide text-accent">句库</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            {SHENLUN_SENTENCES.length} 句，按用法与主题找
          </h2>
          <p className="mt-1 text-xs text-muted">
            同一篇不超过 3 句；句库是表达参考，不是评分标准。
          </p>
        </div>
        <Link
          href={buildProvinceHref("/shenlun/sentences", province)}
          prefetch={false}
          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
        >
          完整句库
          <ExternalLink className="size-3" aria-hidden />
        </Link>
      </div>

      <div className="mt-3">
        <SentenceFilterBar
          layout="embedded"
          explorer={explorer}
          drill={drill}
        />
      </div>

      <p className="mt-3 text-2xs text-subtle" role="status">
        {explorer.onlyThis && drill ? `本题相关 · ${drill.year} 年 · ` : ""}
        {explorer.results.length} 句
      </p>

      <div className="mt-2">
        <SentenceResults layout="embedded" explorer={explorer} />
      </div>
    </section>
  );
}
