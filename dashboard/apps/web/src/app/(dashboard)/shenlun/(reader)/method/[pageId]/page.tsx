import type { Metadata } from "next";
import Link from "next/link";
import { TutorialReaderPage } from "@/components/tutorial/tutorial-reader-page";
import { ShenlunProvinceProvider } from "@/components/shenlun/shenlun-province-context";
import { getShenlunGuidedPageData } from "@/lib/shenlun-guided";
import {
  buildProvinceHref,
  readShenlunProvince,
} from "@/lib/shenlun-province";
import { getTutorialPage } from "@/lib/tutorial";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pageId: string }>;
}): Promise<Metadata> {
  const { pageId } = await params;
  const page = getTutorialPage("shenlun-fangfa", pageId);
  return {
    title: page
      ? `${page.title} · 申论方法论`
      : "申论方法论",
  };
}

/** /shenlun/method/[pageId]：复用教程阅读页，返回方法论目录 */
export default async function ShenlunMethodPage({
  params,
  searchParams,
}: {
  params: Promise<{ pageId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ pageId }, query] = await Promise.all([params, searchParams]);
  const province = readShenlunProvince(query.province);
  const guided = await getShenlunGuidedPageData(pageId);
  const provinceLinkClass = (active: boolean): string =>
    active
      ? "rounded-[2px] border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-accent"
      : "rounded-[2px] border border-line px-1.5 py-0.5 text-muted hover:text-ink";
  return (
    <ShenlunProvinceProvider province={province}>
      <nav
        aria-label="申论省份"
        data-method-province-switch
        className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-3 py-2 text-2xs"
      >
        <span className="text-subtle">省份</span>
        <Link
          href={`/shenlun/method/${pageId}`}
          aria-current={province === "jiangsu-a" ? "page" : undefined}
          className={provinceLinkClass(province === "jiangsu-a")}
        >
          江苏 A
        </Link>
        <Link
          href={`/shenlun/method/${pageId}?province=zhejiang-a`}
          aria-current={province === "zhejiang-a" ? "page" : undefined}
          className={provinceLinkClass(province === "zhejiang-a")}
        >
          浙江 A
        </Link>
        <span className="ml-auto text-subtle">
          方法论共用；错题与 4 周计划仅江苏可用
        </span>
      </nav>
      <TutorialReaderPage
        tutorialKey="shenlun-fangfa"
        pageId={pageId}
        backHref={buildProvinceHref("/shenlun/method", province)}
        backLabel="方法论目录"
        guided={guided}
        province={province}
      />
    </ShenlunProvinceProvider>
  );
}
