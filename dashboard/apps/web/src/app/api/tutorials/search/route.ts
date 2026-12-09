import { TUTORIAL_REGISTRY } from "@kg/tutorial";
import { safeErrorMessage } from "@/lib/api-body";
import { searchTutorial, searchTutorials } from "@/lib/tutorial-search";
import { selectGlobalTutorialKeys } from "@/lib/tutorial-search-core";

/**
 * 教程全文搜索（T9.10 / T10.1 / M34.4）
 *
 * GET /api/tutorials/search?key=yanyu&q=主题词
 * GET /api/tutorials/search?scope=all&q=主题词
 *
 * - 缺省 key 仍按 ziliaofenxi，保持旧行为；
 * - `scope=all` 只搜 6 个行测教程（moduleName !== null），不含申论；
 * - 结果带 tutorialKey / tutorialTitle / basePath / match，供跨教程分组。
 */
const GLOBAL_TUTORIAL_KEYS = selectGlobalTutorialKeys(TUTORIAL_REGISTRY);

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") ?? "").trim();
    const scope = url.searchParams.get("scope") === "all" ? "all" : "key";
    const key = (url.searchParams.get("key") ?? "ziliaofenxi").trim();

    if (query.length === 0) {
      return Response.json(
        { query, scope, key: scope === "all" ? null : key, results: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const results =
      scope === "all"
        ? searchTutorials({
            tutorialKeys: GLOBAL_TUTORIAL_KEYS,
            query,
            limit: 30,
          })
        : searchTutorial({ tutorialKey: key, query });

    return Response.json(
      { query, scope, key: scope === "all" ? null : key, results },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return Response.json(
      {
        results: [],
        error: safeErrorMessage(error, "搜索教程失败，请稍后重试"),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
