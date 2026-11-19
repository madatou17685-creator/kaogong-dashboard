"use client";

import Link from "next/link";
import { SHENLUN_SENTENCES } from "@kg/tutorial/shenlun-sentences";
import type { ShenlunBankProvince } from "@kg/tutorial";
import { ShenlunEssayTabs } from "@/components/shenlun/essay-tabs";
import {
  SentenceFilterBar,
  SentenceResults,
  useSentenceExplorer,
} from "@/components/shenlun/sentence-explorer";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  buildProvinceHref,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";

export function SentenceBankPage({
  province,
  provinceOptions,
}: {
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
}) {
  const explorer = useSentenceExplorer();

  return (
    <ShenlunPage
      active="essay"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论 / 大作文 / 句库"
      title="大作文句库"
      description={`${SHENLUN_SENTENCES.length} 条句式与短句 · 按类别、主题筛选，搜索正文或用法。`}
      catalog={<>句库只解决「怎么说」，不解决「写什么」；先有分论点和例子，再来找表达。</>}
    >
      <div data-shenlun-sentence-page className="space-y-6">
        <ShenlunEssayTabs active="sentences" province={province} />

        <SentenceFilterBar layout="standalone" explorer={explorer} />

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xs num text-muted" data-shenlun-sentence-count>
            匹配 {explorer.results.length} 条
          </p>
          <p className="text-2xs text-subtle">
            同一篇作文建议不超过 3 句；连续两句只有评价词，就删一句。
          </p>
        </div>

        <SentenceResults layout="standalone" explorer={explorer} />

        <section className="rounded-card border border-line bg-surface p-4 text-2xs leading-5 text-subtle">
          <p>
            句库整理自袁东 2027 大作文专项班复盘笔记（个人学习使用）；句式可改写，不要整段照搬。
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link
              href={buildProvinceHref("/shenlun/essay", province)}
              prefetch={false}
              className="text-accent hover:text-ink"
            >
              去大作文专项练提纲
            </Link>
            <Link
              href={buildProvinceHref("/shenlun/method/slm-14", province)}
              prefetch={false}
              className="text-accent hover:text-ink"
            >
              分论点与论证方法
            </Link>
            <Link
              href={buildProvinceHref("/shenlun/method/slm-15", province)}
              prefetch={false}
              className="text-accent hover:text-ink"
            >
              结尾与 7 天计划
            </Link>
          </div>
        </section>
      </div>
    </ShenlunPage>
  );
}
