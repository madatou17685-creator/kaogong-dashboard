/**
 * 同源请求校验（默认仅本机 loopback；可通过 KG_ALLOWED_HOSTS 扩展私有组网/反代域名）：
 * 1. 默认只接受 127.0.0.1 / localhost / [::1] Host（防 DNS Rebinding）；
 *    若配置了环境变量 KG_ALLOWED_HOSTS（逗号分隔，例如 Tailscale MagicDNS 域名
 *    `kaogong.tailxxxx.ts.net` 或 `100.x.y.z:3108`），额外放行白名单中的 Host；
 * 2. Next.js 16 app-route 运行时在内部构造 `request.url` 时可能丢弃端口
 *    （例如实际监听 `127.0.0.1:3108`，但 `request.url` 为 `http://127.0.0.1/api/learning`），
 *    因此优先依据请求头中的 `Host` 校验，缺失时再回退 `request.url`；
 * 3. 默认不信任 X-Forwarded-Host；仅当 KG_ALLOWED_HOSTS 非空且 X-Forwarded-Host
 *    精确命中白名单时才纳入同源匹配（适配 `tailscale serve` 等本机反代）；
 * 4. 校验 Origin / Referer 与允许的 Host 一致，同时放行无 Origin/Referer 的本机 CLI 请求。
 */
const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

function stripDefaultPort(host: string): string {
  if (host.endsWith(":443")) return host.slice(0, -4);
  if (host.endsWith(":80")) return host.slice(0, -3);
  return host;
}

function parseHostToken(raw: string | null): { host: string; hostname: string } | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim().toLowerCase();
  if (!first) return null;
  const candidate = first.includes("://") ? first : `http://${first}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname) return null;
    return {
      host: stripDefaultPort(parsed.host.toLowerCase()),
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function parseAllowedHosts(raw: string | undefined): Set<string> {
  const allowed = new Set<string>();
  if (!raw) return allowed;
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const parsed = parseHostToken(trimmed);
    if (parsed) {
      allowed.add(parsed.host);
    }
  }
  return allowed;
}

function normalizeLoopbackOrAllowedHost(
  rawHost: string | null,
  extraAllowedHosts: Set<string>,
): string | null {
  const parsed = parseHostToken(rawHost);
  if (!parsed) return null;
  if (LOOPBACK_HOSTNAMES.has(parsed.hostname)) {
    return parsed.host;
  }
  if (extraAllowedHosts.has(parsed.host)) {
    return parsed.host;
  }
  return null;
}

function collectExpectedHosts(
  request: Request,
  extraAllowedHosts: Set<string>,
): Set<string> {
  const hosts = new Set<string>();
  const headerHost = request.headers.get("host");
  if (headerHost !== null) {
    const normalized = normalizeLoopbackOrAllowedHost(
      headerHost,
      extraAllowedHosts,
    );
    if (normalized) hosts.add(normalized);
  } else {
    try {
      const fallbackHost = normalizeLoopbackOrAllowedHost(
        new URL(request.url).host,
        extraAllowedHosts,
      );
      if (fallbackHost) hosts.add(fallbackHost);
    } catch {
      // Ignore malformed internal request.url
    }
  }

  // 仅当显式配置了 KG_ALLOWED_HOSTS 且 X-Forwarded-Host 精确命中白名单时才采纳
  if (extraAllowedHosts.size > 0) {
    const forwarded = parseHostToken(request.headers.get("x-forwarded-host"));
    if (forwarded && extraAllowedHosts.has(forwarded.host)) {
      hosts.add(forwarded.host);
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
    const actualHost = stripDefaultPort(parsed.host.toLowerCase());
    return expectedHosts.has(actualHost);
  } catch {
    return false;
  }
}

export const DEFAULT_SERVER_ACTION_ORIGINS = [
  "127.0.0.1:3108",
  "localhost:3108",
  "[::1]:3108",
  "127.0.0.1:3107",
  "localhost:3107",
  "[::1]:3107",
] as const;

export function buildServerActionAllowedOrigins(
  extraHostsRaw: string | undefined = process.env.KG_ALLOWED_HOSTS,
): string[] {
  return Array.from(
    new Set([
      ...DEFAULT_SERVER_ACTION_ORIGINS,
      ...parseAllowedHosts(extraHostsRaw),
    ]),
  );
}

/**
 * 校验写入请求是否同源，防止跨站请求伪造与 DNS Rebinding，同时放行不带 Origin/Referer 的本地 CLI 请求。
 */
export function isSameOrigin(
  request: Request,
  extraAllowedHosts: Set<string> = parseAllowedHosts(process.env.KG_ALLOWED_HOSTS),
): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return false;
  }

  const expectedHosts = collectExpectedHosts(request, extraAllowedHosts);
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
