export interface SourceRailPage {
  blockId: string;
  pageNumber: number;
}

/**
 * 本页原稿侧栏（M41）
 *
 * 只做锚点跳转，不复制原稿内容；原稿图仍由页面里的 pdf-page 块呈现。
 * 没有原稿页时返回 null，不占位、不造假。
 */
export function SourceRail({ pages }: { pages: SourceRailPage[] }) {
  if (pages.length === 0) return null;

  return (
    <section
      aria-label="本页原稿"
      data-source-rail
      className="mb-3 rounded-card border border-line bg-surface p-3"
    >
      <p className="catalog-no text-2xs text-subtle">本页原稿</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {pages.map((page) => (
          <a
            key={page.blockId}
            href={`#tutorial-block-${page.blockId}`}
            className="inline-flex items-center rounded-control border border-line bg-surface px-2 py-1 text-2xs text-muted transition-colors hover:border-mark/40 hover:bg-mark-soft hover:text-mark"
            title={`跳到原稿 p.${page.pageNumber}`}
          >
            p.{page.pageNumber}
          </a>
        ))}
      </div>
      <p className="mt-2 text-2xs leading-5 text-subtle">
        原稿默认折叠；点页码跳到对应扫描页。
      </p>
    </section>
  );
}
