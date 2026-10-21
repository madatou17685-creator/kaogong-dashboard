import { searchTutorial } from "@/lib/tutorial-search";

/**
 * 教程全文搜索（T9.10）
 * GET /api/tutorials/search?q=比重
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();

  if (query.length === 0) {
    return Response.json(
      { query, results: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const results = searchTutorial(query);

  return Response.json(
    { query, results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
