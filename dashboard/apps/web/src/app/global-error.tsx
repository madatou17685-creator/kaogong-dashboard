"use client";

/**
 * 根布局崩溃兜底（M38.3）
 *
 * global-error 会替换 root layout，globals.css 不保证生效，
 * 因此这里用内联样式自带 html/body 与最小可读对比。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          background: "#0a0a0a",
          color: "#f2f2f2",
          fontFamily:
            '"Avenir Next", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
        }}
      >
        <main
          style={{
            maxWidth: 560,
            margin: "0 auto",
            padding: "16vh 24px 0",
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24, lineHeight: 1.3 }}>
            页面出错了
          </h1>
          <p style={{ marginTop: 12, color: "#a3a3a3", lineHeight: 1.7 }}>
            应用根布局渲染失败。可以重试；如果持续失败，先回总览或重启本机服务。
          </p>
          {error.digest ? (
            <pre
              style={{
                marginTop: 16,
                overflow: "auto",
                borderRadius: 8,
                background: "#171717",
                padding: 12,
                color: "#82828b",
                fontSize: 12,
              }}
            >
              digest: {error.digest}
            </pre>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: 36,
                borderRadius: 8,
                border: "1px solid transparent",
                background: "#2dd4bf",
                color: "#042f2e",
                padding: "0 12px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              重试
            </button>
            <a
              href="/overview"
              style={{
                minHeight: 36,
                display: "inline-flex",
                alignItems: "center",
                borderRadius: 8,
                border: "1px solid rgb(255 255 255 / 16%)",
                color: "#f2f2f2",
                padding: "0 12px",
                fontSize: 13,
                textDecoration: "none",
              }}
            >
              回总览
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
