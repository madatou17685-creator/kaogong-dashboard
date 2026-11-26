/**
 * 判断当前是否运行于只读展示部署模式（如 ZCode Site 等公网/半公网只读快照）。
 * 本机日常运行不设置 KG_READONLY_SITE，返回 false。
 */
export function isReadonlySite(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const raw = env.KG_READONLY_SITE?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}
