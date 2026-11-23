/**
 * 同源请求校验：
 * Next.js 16 app-route 运行时在内部构造 `request.url` 时可能丢弃端口
 * （例如实际监听 `127.0.0.1:3108`，但 `request.url` 为 `http://127.0.0.1/api/learning`），
 * 导致直接比对 `new URL(request.url).origin` 与浏览器 `Origin` 误判 403。
 * 改为优先依据请求头中的 `Host` / `X-Forwarded-Host` 校验，缺失时再回退 `request.url`。
 */
function addHeaderHosts(target: Set<string>, rawHeader: string | null): void {
  if (!rawHeader) return;
  const first = rawHeader.split(",")[0]?.trim().toLowerCase();
  if (first) target.add(first);
}

function collectExpectedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  addHeaderHosts(hosts, request.headers.get("host"));
  addHeaderHosts(hosts, request.headers.get("x-forwarded-host"));

  if (hosts.size === 0) {
    try {
      const fallbackHost = new URL(request.url).host.toLowerCase();
      if (fallbackHost) hosts.add(fallbackHost);
    } catch {
      // Ignore malformed internal request.url
    }
  }

  return hosts;
}

function matchesExpectedHost(rawUrl: string, expectedHosts: Set<string>): boolean {
  if (expectedHosts.size === 0) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const actualHost = parsed.host.toLowerCase();
    if (expectedHosts.has(actualHost)) return true;

    for (const candidate of expectedHosts) {
      try {
        if (new URL(`${parsed.protocol}//${candidate}`).host.toLowerCase() === actualHost) {
          return true;
        }
      } catch {
        // Ignore invalid host header candidate
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * 校验写入请求是否同源，防止跨站请求伪造，同时放行不带 Origin/Referer 的本地 CLI 请求。
 */
export function isSameOrigin(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return false;
  }

  const expectedHosts = collectExpectedHosts(request);

  const origin = request.headers.get("origin");
  if (origin !== null) {
    return matchesExpectedHost(origin, expectedHosts);
  }

  const referer = request.headers.get("referer");
  if (referer !== null) {
    return matchesExpectedHost(referer, expectedHosts);
  }

  return true;
}
