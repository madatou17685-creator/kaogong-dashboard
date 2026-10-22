import { searchTutorial } from "@/lib/tutorial-search";

/**
 * 教程全文搜索（T9.10 / T10.1）
 * GET /api/tutorials/search?key=yanyu&q=主题词
 * 缺省 key 仍按 ziliaofenxi，保持旧行为。
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const key = (url.searchParams.get("key") ?? "ziliaofenxi").trim();

  if (query.length === 0) {
    return Response.json(
      { query, key, results: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const results = searchTutorial({ tutorialKey: key, query });

  return Response.json(
    { query, key, results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
