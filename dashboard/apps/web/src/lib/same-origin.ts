/**
 * 同源请求校验（仅本机 loopback）：
 * 1. 只接受 127.0.0.1 / localhost / [::1] Host（防 DNS Rebinding）；
 * 2. Next.js 16 app-route 运行时在内部构造 `request.url` 时可能丢弃端口
 *    （例如实际监听 `127.0.0.1:3108`，但 `request.url` 为 `http://127.0.0.1/api/learning`），
 *    因此优先依据请求头中的 `Host` 校验，缺失时再回退 `request.url`；
 * 3. 不再信任 X-Forwarded-Host（无反向代理）；
 * 4. 校验 Origin / Referer 与允许的 loopback Host 一致，同时放行无 Origin/Referer 的本机 CLI 请求。
 */
const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

function normalizeHostCandidate(rawHost: string | null): string | null {
  if (!rawHost) return null;
  const first = rawHost.split(",")[0]?.trim().toLowerCase();
  if (!first) return null;
  try {
    const parsed = new URL(`http://${first}`);
    if (!LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.host.toLowerCase();
  } catch {
    return null;
  }
}

function collectExpectedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  const headerHost = request.headers.get("host");
  if (headerHost !== null) {
    const normalized = normalizeHostCandidate(headerHost);
    if (normalized) hosts.add(normalized);
    return hosts;
  }

  try {
    const fallbackHost = normalizeHostCandidate(new URL(request.url).host);
    if (fallbackHost) hosts.add(fallbackHost);
  } catch {
    // Ignore malformed internal request.url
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
    return expectedHosts.has(actualHost);
  } catch {
    return false;
  }
}

/**
 * 校验写入请求是否同源，防止跨站请求伪造与 DNS Rebinding，同时放行不带 Origin/Referer 的本地 CLI 请求。
 */
export function isSameOrigin(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return false;
  }

  const expectedHosts = collectExpectedHosts(request);
  if (expectedHosts.size === 0) {
    return false;
  }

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
