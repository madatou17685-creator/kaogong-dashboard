"use client";

/**
 * 根布局崩溃兜底（M38.3）
 *
 * global-error 会替换 root layout，globals.css 不保证生效，
 * 因此这里用内联样式自带 html/body 与 Paper-and-Ink Risograph 可读对比。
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
          background: "#faf4e8",
          color: "#1e1b3a",
          fontFamily:
            '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif',
        }}
      >
        <main
          style={{
            maxWidth: 560,
            margin: "0 auto",
            padding: "14vh 24px 0",
          }}
        >
          <div
            style={{
              background: "#fffdf7",
              border: "2px solid #1e1b3a",
              borderRadius: 14,
              padding: 28,
              boxShadow: "4px 4px 0 #1e1b3a",
            }}
          >
            <h1
              style={{
                margin: 0,
                fontSize: 28,
                lineHeight: 1.2,
                fontWeight: 700,
                fontFamily:
                  '"Fraunces", "Songti SC", "Noto Serif CJK SC", Georgia, serif',
              }}
            >
              页面出错了
            </h1>
            <p style={{ marginTop: 12, color: "#474368", lineHeight: 1.7 }}>
              应用根布局渲染失败。可以重试；如果持续失败，先回总览或重启本机服务。
            </p>
            {error.digest ? (
              <pre
                style={{
                  marginTop: 16,
                  overflow: "auto",
                  borderRadius: 10,
                  border: "2px solid #1e1b3a",
                  background: "#f4ecdc",
                  padding: 12,
                  color: "#474368",
                  fontSize: 12,
                }}
              >
                digest: {error.digest}
              </pre>
            ) : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  minHeight: 40,
                  borderRadius: 9999,
                  border: "2px solid #1e1b3a",
                  background: "#ffd66b",
                  color: "#1e1b3a",
                  padding: "0 18px",
                  fontSize: 13,
                  fontWeight: 700,
                  boxShadow: "2px 2px 0 #1e1b3a",
                  cursor: "pointer",
                }}
              >
                重试
              </button>
              <a
                href="/overview"
                style={{
                  minHeight: 40,
                  display: "inline-flex",
                  alignItems: "center",
                  borderRadius: 9999,
                  border: "2px solid #1e1b3a",
                  background: "#fffdf7",
                  color: "#1e1b3a",
                  padding: "0 18px",
                  fontSize: 13,
                  fontWeight: 600,
                  boxShadow: "2px 2px 0 #1e1b3a",
                  textDecoration: "none",
                }}
              >
                回总览
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
