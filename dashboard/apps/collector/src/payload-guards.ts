/**
 * 采集载荷完整性闸门（M36）
 *
 * 背景：粉笔在风控 / 灰度 / 服务端异常时会返回「HTTP 200 + 结构不完整」的响应 ——
 * 树少一层、节点为 null、cursor 字段消失、明细只回一部分。旧实现只拦「完全为空」，
 * 残缺响应会被当成完整快照写库，随后 `*_fetched_at` 被置位，增量再也不会重拉。
 *
 * 本文件只做**纯判定**：
 *  - 零 IO、零运行期 import（不碰库、不读 env、不打印）
 *  - 调用方负责把判定结果翻译成 ok:false / invalid / throw
 *
 * 为什么单独成文件：collector 与 scripts/verify.ts 共用同一套判定，
 * 单测可以不启库、不联网。
 */

export type GuardResult = { ok: true } | { ok: false; reason: string };

/** 报告树一级模块数的下限（江苏A 口径：371 节点 / depth0=6，见 ADR D31） */
const MIN_DEPTH0 = 6;

/** 收缩闸门阈值：新节点数不得低于上次 catalog 的 50% */
const SHRINK_RATIO = 0.5;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 失败文案里的「实际值」摘要：null / array / typeof，避免 JSON.stringify 大对象 */
function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

// ---------------------------------------------------------------------------
// M36.1 报告树（getReport().tikuReport.keypoints）
// ---------------------------------------------------------------------------

export interface ReportTreeStats {
  /** 可解析节点数（有有限数字 id 的非 null 对象；与 flattenReportTree 的产出一致） */
  flatCount: number;
  /** 一级数组里「非 null 且是对象」的元素个数（null / 原始值不计） */
  depth0Count: number;
  /** 重复出现的 keypointId 个数（= 节点数 − 唯一 id 数，>0 即异常） */
  duplicateIds: number;
  /** 非 null 对象节点中缺少有效有限数字 id 的个数（>0 即异常，防止穿透到事务） */
  missingId: number;
}

/**
 * 统计报告树形状。遍历语义与 `flattenReportTree` 保持一致：
 * 子节点字段名是 `keypoints`（错题树是 `children`），只有 `keypoints` 是非空数组时才下钻。
 *
 * 没有有效有限数字 `id` 的对象节点记入 `missingId` 且不计入 `flatCount`，
 * 提前由 `guardReportTree` 拦截，避免残缺子节点穿透到事务中导致 SQLite 抛错。
 */
export function inspectReportTree(nodes: readonly unknown[]): ReportTreeStats {
  // 非数组输入（接口偶尔会回对象 / 字符串）不抛错，按「一个节点都解析不出来」处理。
  // 调用方的契约是「拿 stats 去 guard」，而不是「先 try/catch 再 guard」；
  // 类型上已经要求数组，这里是运行期兜底。
  if (!Array.isArray(nodes)) {
    return { flatCount: 0, depth0Count: 0, duplicateIds: 0, missingId: 0 };
  }

  const ids = new Set<number>();
  let flatCount = 0;
  let duplicateIds = 0;
  let depth0Count = 0;
  let missingId = 0;

  for (const node of nodes) {
    if (isRecord(node)) depth0Count += 1;
  }

  const walk = (list: readonly unknown[]): void => {
    for (const raw of list) {
      if (!isRecord(raw)) continue;
      const id = raw.id;
      if (typeof id === "number" && Number.isFinite(id)) {
        flatCount += 1;
        if (ids.has(id)) duplicateIds += 1;
        else ids.add(id);
      } else {
        missingId += 1;
      }
      const children = raw.keypoints;
      if (Array.isArray(children) && children.length > 0) walk(children);
    }
  };
  walk(nodes);

  return { flatCount, depth0Count, duplicateIds, missingId };
}

/**
 * 报告树闸门。六条判定按顺序求值，命中即失败：
 *  1. `flatCount > 0`                     —— 非空树但一个节点都解析不出来
 *  2. `depth0Count >= 6`                  —— 一级模块缺失（部分树）
 *  3. `missingId === 0`                   —— 存在缺少有效有限数字 id 的残缺节点
 *  4. `duplicateIds === 0`                —— keypointId 重复
 *  5. `previousCatalogCount === 0`        —— 空库首灌，跳过收缩规则
 *  6. `flatCount >= 上次 * 50%` 或 allowShrink —— 节点数腰斩
 *
 * `allowShrink` 只放开第 6 条，其余五条不可绕过（逃生口语义收窄）。
 */
export function guardReportTree(
  stats: ReportTreeStats,
  previousCatalogCount: number,
  opts: { allowShrink?: boolean } = {},
): GuardResult {
  if (stats.flatCount <= 0) {
    return { ok: false, reason: "报告树非空但没有可解析节点" };
  }
  if (stats.depth0Count < MIN_DEPTH0) {
    return {
      ok: false,
      reason: `一级节点只有 ${stats.depth0Count} 个（期望 >= ${MIN_DEPTH0}），疑似部分树`,
    };
  }
  if (stats.missingId > 0) {
    return {
      ok: false,
      reason: `报告树存在 ${stats.missingId} 个缺少有效数字 id 的节点`,
    };
  }
  if (stats.duplicateIds > 0) {
    return { ok: false, reason: `keypointId 重复 ${stats.duplicateIds} 个` };
  }
  if (previousCatalogCount > 0 && !opts.allowShrink) {
    const floor = previousCatalogCount * SHRINK_RATIO;
    if (stats.flatCount < floor) {
      return {
        ok: false,
        reason: `节点数从 ${previousCatalogCount} 降到 ${stats.flatCount}（<50%），疑似部分树`,
      };
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// M36.2 错题树（getWrongTree()）
// ---------------------------------------------------------------------------

export interface WrongTreeStats {
  /** 去重后的唯一题数（flattenWrongTree 的产出长度） */
  flatCount: number;
  /** 多标签成员数（flattenWrongTags 的产出长度，含父节点） */
  tagCount: number;
  /** 计数接口给的错题总数；null 表示计数接口不可用 */
  apiCount: number | null;
  /** 库内当前活跃错题数（cleared_at IS NULL），事务前读取 */
  previousActiveCount: number;
}

/**
 * 错题树闸门。
 *
 * 关键决策：`apiCount` 不一致从「warning」升级为**失败** —— 部分树会让未出现的题
 * `miss_count + 1`，连续两日就写 `cleared_at`，且没有恢复路径。
 *
 * `apiCount` 拿不到时不直接放行，退化为「与库内活跃错题数比较」的收缩闸门；
 * 两者都拿不到（库为空且计数失败）才放行（首次导入）。
 */
export function guardWrongTree(stats: WrongTreeStats): GuardResult {
  const ctx =
    `apiCount=${stats.apiCount === null ? "null" : stats.apiCount}` +
    ` flatCount=${stats.flatCount}` +
    ` previousActiveCount=${stats.previousActiveCount}`;

  if (stats.flatCount <= 0) {
    return { ok: false, reason: `错题树非空但没有任何可解析的 questionId（${ctx}）` };
  }
  if (stats.tagCount <= 0) {
    return {
      ok: false,
      reason: `错题树没有任何多标签成员，疑似部分树（tagCount=0 ${ctx}）`,
    };
  }
  if (stats.apiCount !== null) {
    if (stats.apiCount !== stats.flatCount) {
      return {
        ok: false,
        reason: `接口总数与解析出的唯一题数不一致（${ctx}）`,
      };
    }
    return { ok: true };
  }
  if (
    stats.previousActiveCount > 0 &&
    stats.flatCount < stats.previousActiveCount * SHRINK_RATIO
  ) {
    return {
      ok: false,
      reason: `计数接口不可用（apiCount=null），且唯一题数腰斩（${ctx}，阈值 ${stats.previousActiveCount * SHRINK_RATIO}）`,
    };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// M36.3 history（combine/exercise/getExerciseBriefHistory）
// ---------------------------------------------------------------------------

export type HistoryPageParse =
  | { ok: true; items: unknown[]; nextCursor: string | null }
  | { ok: false; reason: string };

/**
 * 解析一页 history，严格区分 cursor 的三态（string / null / undefined）。
 *
 * 正常结束是 JSON 字面 `null`；`undefined`（字段缺失）说明接口异常，
 * 必须中止 —— 旧实现用 `?? null` 把两者合并，漏字段被当成「翻到底」。
 */
export function parseHistoryPage(page: unknown): HistoryPageParse {
  if (!isRecord(page)) {
    return { ok: false, reason: `history 响应不是对象（实际 ${describe(page)}）` };
  }
  const items = page.historyItems;
  if (!Array.isArray(items)) {
    return { ok: false, reason: `historyItems 不是数组（实际 ${describe(items)}）` };
  }
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!isRecord(item)) {
      return {
        ok: false,
        reason: `historyItems[${i}] 不是对象（实际 ${describe(item)}）`,
      };
    }
    if (typeof item.exerciseId !== "number" || !Number.isFinite(item.exerciseId)) {
      return {
        ok: false,
        reason: `historyItems[${i}].exerciseId 不是有限数字（实际 ${describe(item.exerciseId)}）`,
      };
    }
    if (item.sheetName !== undefined && typeof item.sheetName !== "string") {
      return {
        ok: false,
        reason: `historyItems[${i}].sheetName 类型非法（实际 ${describe(item.sheetName)}，期望 string）`,
      };
    }
    if (
      item.updatedTime !== undefined &&
      item.updatedTime !== null &&
      (typeof item.updatedTime !== "number" || !Number.isFinite(item.updatedTime))
    ) {
      return {
        ok: false,
        reason: `historyItems[${i}].updatedTime 不是有限数字（实际 ${describe(item.updatedTime)}）`,
      };
    }
    if (
      item.status !== undefined &&
      item.status !== null &&
      (typeof item.status !== "number" || !Number.isFinite(item.status))
    ) {
      return {
        ok: false,
        reason: `historyItems[${i}].status 不是有限数字（实际 ${describe(item.status)}）`,
      };
    }
    if (
      item.sheetType !== undefined &&
      item.sheetType !== null &&
      (typeof item.sheetType !== "number" || !Number.isFinite(item.sheetType))
    ) {
      return {
        ok: false,
        reason: `historyItems[${i}].sheetType 不是有限数字（实际 ${describe(item.sheetType)}）`,
      };
    }
  }
  if (!("cursor" in page) || page.cursor === undefined) {
    return { ok: false, reason: "cursor 字段缺失（undefined），疑似接口异常" };
  }
  const cursor = page.cursor;
  if (cursor === null) {
    return { ok: true, items, nextCursor: null };
  }
  // 注意：0 / "" / false 都是 falsy，绝不能用 `??` 或真假判断放过（cursor: 0 必须失败）
  if (typeof cursor !== "string" || cursor === "") {
    const shown = JSON.stringify(cursor) ?? String(cursor);
    return { ok: false, reason: `cursor 类型非法（实际值 ${shown}，期望 string 或 null）` };
  }
  return { ok: true, items, nextCursor: cursor };
}

// ---------------------------------------------------------------------------
// M36.4 单场 report / detail 元素级完整性
// ---------------------------------------------------------------------------

/**
 * 单场 report 的元素级完整性。
 *
 * 背景：`validateReport` 只查 `chapters` / `keypoints` 是数组，`[null]` 也能过；
 * `applyReport` 再用 `if (!c) continue` 静默跳过，最后仍写 `report_fetched_at`。
 *
 * 口径（与真实数据对齐，勿收紧）：
 *  - `chapters[i].name` **允许 null / 缺失**：实测 127/265 章节靠
 *    `keypoints[i].name` 兜底（实拉 1594820283 等三场 `name === null`）。
 *    只拦「存在且既不是 string 也不是 null」的类型异常。
 *  - `keypoints` **递归**校验（内层节点也写 `session_keypoints`）：
 *    非 null 对象 + `id` 是 number + `name` 是 string（实测 4795/4795 有 name）。
 *  - `chapter.name` 为 null 且 keypoints 为空 **不失败** —— 那是命名兜底问题，
 *    不是本闸门的职责。
 */
export function guardReportPayload(report: unknown): GuardResult {
  if (!isRecord(report)) {
    return { ok: false, reason: `report 不是对象（实际 ${describe(report)}）` };
  }

  const chapters = report.chapters;
  if (!Array.isArray(chapters)) {
    return { ok: false, reason: `chapters 不是数组（实际 ${describe(chapters)}）` };
  }
  for (let i = 0; i < chapters.length; i += 1) {
    const chapter = chapters[i];
    if (!isRecord(chapter)) {
      return { ok: false, reason: `chapters[${i}] 不是对象（实际 ${describe(chapter)}）` };
    }
    const name = chapter.name;
    if (name !== undefined && name !== null && typeof name !== "string") {
      return {
        ok: false,
        reason: `chapters[${i}].name 类型非法（实际 ${describe(name)}，期望 string / null）`,
      };
    }
  }

  const keypoints = report.keypoints;
  if (!Array.isArray(keypoints)) {
    return { ok: false, reason: `keypoints 不是数组（实际 ${describe(keypoints)}）` };
  }
  const badKeypoint = inspectKeypointNodes(keypoints, "keypoints");
  if (badKeypoint !== null) return badKeypoint;

  const questionCount = report.questionCount;
  if (typeof questionCount === "number" && !Number.isFinite(questionCount)) {
    return {
      ok: false,
      reason: `questionCount 不是有限数字（实际 ${String(questionCount)}）`,
    };
  }
  if (
    typeof questionCount === "number" &&
    Number.isFinite(questionCount) &&
    questionCount > 0 &&
    chapters.length === 0
  ) {
    return { ok: false, reason: `questionCount=${questionCount} 但 chapters 为空` };
  }

  return { ok: true };
}

/** 递归校验考点树元素；返回 null 表示全部合法 */
function inspectKeypointNodes(
  list: readonly unknown[],
  path: string,
): { ok: false; reason: string } | null {
  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];
    const at = `${path}[${i}]`;
    if (!isRecord(node)) {
      return { ok: false, reason: `${at} 不是对象（实际 ${describe(node)}）` };
    }
    if (typeof node.id !== "number" || !Number.isFinite(node.id)) {
      return { ok: false, reason: `${at}.id 不是数字（实际 ${describe(node.id)}）` };
    }
    if (typeof node.name !== "string") {
      return { ok: false, reason: `${at}.name 不是字符串（实际 ${describe(node.name)}）` };
    }
    const children = node.keypoints;
    if (Array.isArray(children) && children.length > 0) {
      const nested = inspectKeypointNodes(children, `${at}.keypoints`);
      if (nested !== null) return nested;
    }
  }
  return null;
}

/**
 * 单场 detail 的完整性判定（预授权规则，2026-11-15 探测吻合后落地）。
 *
 * 顺序不可调换：
 *  1. `answerCount === 0` → 通过
 *     —— 实测 6+ 场「一题未答」的合法练习 `userAnswers = {}`，骨架有 5–15 行。
 *        若先判 `existingRows > 0 && entries === 0`，这些场次会被永久标 invalid。
 *  2. `entries === 0 && answerCount > 0` → 失败
 *  3. `entries < answerCount` → 失败
 *  4. 其余 → 通过（`entries > answerCount` 合法：实测存在 `choice: ""` 的空作答记录，
 *     调用方只打 warning，按 entries 计）
 *
 * `existingRows` 只进错误文案，不参与判定（Q2 决议）。
 */
export function guardDetailPayload(
  detail: unknown,
  expected: { answerCount: number; existingRows: number },
): GuardResult {
  if (!isRecord(detail)) {
    return { ok: false, reason: `detail 不是对象（实际 ${describe(detail)}）` };
  }

  const userAnswers = detail.userAnswers;
  let entries: number;
  if (userAnswers === null || userAnswers === undefined) {
    entries = 0;
  } else if (isRecord(userAnswers)) {
    entries = Object.keys(userAnswers).length;
  } else {
    return {
      ok: false,
      reason: `userAnswers 不是对象（实际 ${describe(userAnswers)}）`,
    };
  }

  if (expected.answerCount === 0) return { ok: true };

  const context = `answer_count=${expected.answerCount} answers 骨架 ${expected.existingRows} 行`;
  if (entries === 0) {
    return { ok: false, reason: `明细为空但 ${context}` };
  }
  if (entries < expected.answerCount) {
    return { ok: false, reason: `明细条数 ${entries} < ${context}` };
  }
  return { ok: true };
}
