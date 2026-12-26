import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const WEB_SRC_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

interface CacheSpyState {
  revalidatedPaths: string[];
  updatedTags: string[];
}

const cacheSpies: CacheSpyState = {
  revalidatedPaths: [],
  updatedTags: [],
};

export function resetNextCacheSpies(): void {
  cacheSpies.revalidatedPaths.length = 0;
  cacheSpies.updatedTags.length = 0;
}

export function getNextCacheSpies(): {
  revalidatedPaths: readonly string[];
  updatedTags: readonly string[];
} {
  return {
    revalidatedPaths: [...cacheSpies.revalidatedPaths],
    updatedTags: [...cacheSpies.updatedTags],
  };
}

// 供测试桩模块通过全局引用写入，无需依赖虚拟模块导出绑定
(
  globalThis as typeof globalThis & {
    __kgNextCacheSpies?: CacheSpyState;
  }
).__kgNextCacheSpies = cacheSpies;

function resolveWithExtensions(basePath: string): string | null {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

let installed = false;

/**
 * 在 Node 24 `node --test` 中为 Next.js Route Handlers 与 Server Actions
 * 提供 `@/*` 路径别名、无扩展名相对导入解析以及最小 Next 运行时桩（`server-only` / `next/cache` / `next/server` / `react`）。
 */
export function installNextRouteTestHooks(): void {
  if (installed) return;
  installed = true;

  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier === "server-only" ||
        specifier === "next/cache" ||
        specifier === "next/server" ||
        specifier === "react"
      ) {
        return {
          url: `kg-test-stub:///${specifier}`,
          shortCircuit: true,
        };
      }

      if (specifier.startsWith("@/")) {
        const target = path.join(WEB_SRC_DIR, specifier.slice(2));
        const resolved = resolveWithExtensions(target);
        if (resolved) {
          return { url: resolved, shortCircuit: true };
        }
      }

      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file://")
      ) {
        const parentFile = fileURLToPath(context.parentURL);
        if (parentFile.startsWith(WEB_SRC_DIR)) {
          const target = path.resolve(path.dirname(parentFile), specifier);
          const resolved = resolveWithExtensions(target);
          if (resolved) {
            return { url: resolved, shortCircuit: true };
          }
        }
      }

      return nextResolve(specifier, context);
    },

    load(url, context, nextLoad) {
      if (url === "kg-test-stub:///server-only") {
        return {
          format: "module",
          source: "export {};",
          shortCircuit: true,
        };
      }
      if (url === "kg-test-stub:///next/cache") {
        return {
          format: "module",
          source: `
            const spies = globalThis.__kgNextCacheSpies;
            export function revalidatePath(p) { spies?.revalidatedPaths.push(String(p)); }
            export function updateTag(t) { spies?.updatedTags.push(String(t)); }
            export function revalidateTag(t) { spies?.updatedTags.push(String(t)); }
          `,
          shortCircuit: true,
        };
      }
      if (url === "kg-test-stub:///next/server") {
        return {
          format: "module",
          source: `
            export class NextResponse extends Response {
              static json(data, init = {}) {
                const headers = new Headers(init.headers);
                if (!headers.has("content-type")) {
                  headers.set("content-type", "application/json");
                }
                return new NextResponse(JSON.stringify(data), { ...init, headers });
              }
            }
          `,
          shortCircuit: true,
        };
      }
      if (url === "kg-test-stub:///react") {
        return {
          format: "module",
          source: "export function cache(fn) { return fn; }",
          shortCircuit: true,
        };
      }
      return nextLoad(url, context);
    },
  });
}
