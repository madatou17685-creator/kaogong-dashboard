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

/**
 * 只读部署里，是否允许写入 learning.db（教程 / 申论学习记录）。
 *
 * 线上快照的 /app 只读，但平台提供可写的 $DATA_DIR；start.sh 会把
 * learning.db 指到那里，并设置 KG_ALLOW_LEARNING_WRITES=1。
 * 采集同步（fenbi.db）与设置保存不受此开关影响，仍然只读。
 */
export function isLearningWritable(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const raw = env.KG_ALLOW_LEARNING_WRITES?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

/** 学习记录写入是否应被拒绝（只读站且未显式放行 learning.db）。 */
export function isLearningWriteBlocked(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return isReadonlySite(env) && !isLearningWritable(env);
}
