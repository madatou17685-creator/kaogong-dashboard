"use client";

/**
 * 根布局崩溃兜底（M38.3）
 *
 * global-error 会替换 root layout，globals.css 不保证生效，
 * 因此这里用内联样式自带 html/body 与暖白可读对比。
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
          background: "#faf9f5",
          color: "#141413",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif',
        }}
      >
        <main
          style={{
            maxWidth: 560,
            margin: "0 auto",
            padding: "16vh 24px 0",
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: 28,
              lineHeight: 1.25,
              fontWeight: 500,
              fontFamily:
                '"Iowan Old Style", Georgia, "Songti SC", "Noto Serif CJK SC", serif',
            }}
          >
            页面出错了
          </h1>
          <p style={{ marginTop: 12, color: "#5e5d59", lineHeight: 1.7 }}>
            应用根布局渲染失败。可以重试；如果持续失败，先回总览或重启本机服务。
          </p>
          {error.digest ? (
            <pre
              style={{
                marginTop: 16,
                overflow: "auto",
                borderRadius: 12,
                border: "1px solid rgb(20 20 19 / 9%)",
                background: "#ffffff",
                padding: 12,
                color: "#73726c",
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
                minHeight: 38,
                borderRadius: 8,
                border: "1px solid transparent",
                background: "#d97757",
                color: "#ffffff",
                padding: "0 14px",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              重试
            </button>
            <a
              href="/overview"
              style={{
                minHeight: 38,
                display: "inline-flex",
                alignItems: "center",
                borderRadius: 8,
                border: "1px solid rgb(20 20 19 / 17%)",
                background: "#ffffff",
                color: "#141413",
                padding: "0 14px",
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
