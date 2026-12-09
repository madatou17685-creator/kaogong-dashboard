export interface Args {
  history: boolean;
  reports: boolean;
  details: boolean;
  reportSnapshot: boolean;
  errors: boolean;
  incremental: boolean;
  rollup: boolean;
  status: boolean;
  watch: boolean;
  verbose: boolean;
  json: boolean;
  force: boolean;
  cursor?: string;
  ids?: string;
  budget?: number;
  intervalMs?: number;
}

export interface WatchInterval {
  value: number;
  source: string;
}

function printHelp(): void {
  console.log(
    [
      "用法：npm run sync -- <命令>",
      "",
      "采集（写库）",
      "  --history              全量回填练习历史，游标翻页到 cursor=null        [写]",
      "  --reports              补 report_fetched_at IS NULL 的场次（不刷新过期） [写]",
      "  --reports --force      全部 status=1 场次重拉（怀疑数据过期时用）      [写]",
      "  --reports --ids a,b,c  只拉指定 exerciseId（不在库的记 absent，不建行）[写]",
      "  --details              补 detail_fetched_at IS NULL 的练习明细         [写]",
      "  --details --force      全部练习重拉明细（无 report 闸门）             [写]",
      "  --details --ids a,b,c  只补指定 exerciseId 的明细                     [写]",
      "  --report-snapshot      拉一次用户报告，写快照 + 考点树（append-only） [写]",
      "  --errors               同步错题清单与生命周期（按自然日判定清除）      [写]",
      "  --incremental          日常增量：history→reports→details，可反复重入  [写]",
      "  --incremental --budget N  每类最多处理 N 场（默认 40）               [写]",
      "  --incremental --json   单行 JSON 结果（进度日志走 stderr）          [写]",
      "  --watch                常驻增量：每轮结束再睡，Ctrl-C 优雅退出       [写]",
      "  --watch --interval-ms N  轮询间隔（默认 SYNC_INTERVAL_MS 或 300000） [写]",
      "  --rollup               全量重算 daily_rollup（手动修复入口）          [写]",
      "",
      "  --history / --reports / --details / --incremental 成功后会自动重算",
      "  daily_rollup；--rollup 保留为手动修复入口。",
      "",
      "只读",
      "  --status               运维面板：库大小 / 行数 / 待处理 / 新鲜度      [只读]",
      "  --status --verbose     加上状态分布与最近 5 次同步（含 duration）     [只读]",
      "  --status --json        单行 JSON（stdout 无符号、无日志）              [只读]",
      "  --help                 本帮助                                          [只读]",
      "",
      "日常用 --incremental；--reports 只补「从没拉过」的，不刷新过期数据。",
      "常驻用 --watch；它隐含 --incremental，不支持 --json，也不与单次采集命令混用。",
      "",
      "退出码",
      '  0 = ok / 被锁跳过（--incremental / --watch；JSON 里 status="locked"）',
      "  1 = failed / auth_error",
      "  2 = locked（单发写命令：--history/--reports/--details/--report-snapshot/--errors/--rollup）",
    ].join("\n"),
  );
}

export function parseArgs(argv: string[]): Args {
  const args: Args = {
    history: false,
    reports: false,
    details: false,
    reportSnapshot: false,
    errors: false,
    incremental: false,
    rollup: false,
    status: false,
    watch: false,
    verbose: false,
    json: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--history") args.history = true;
    else if (a === "--reports") args.reports = true;
    else if (a === "--details") args.details = true;
    else if (a === "--report-snapshot") args.reportSnapshot = true;
    else if (a === "--errors") args.errors = true;
    else if (a === "--incremental") args.incremental = true;
    else if (a === "--watch") args.watch = true;
    else if (a === "--rollup") args.rollup = true;
    else if (a === "--interval-ms") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--interval-ms 需要一个数字");
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error(`--interval-ms 非法：${v}`);
      }
      args.intervalMs = n;
      i += 1;
    } else if (a === "--budget") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--budget 需要一个数字");
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error(`--budget 非法：${v}`);
      }
      args.budget = n;
      i += 1;
    } else if (a === "--status") args.status = true;
    else if (a === "--json") args.json = true;
    else if (a === "--force") args.force = true;
    else if (a === "--verbose" || a === "-v") args.verbose = true;
    else if (a === "--cursor") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--cursor 需要一个值");
      args.cursor = v;
      i += 1;
    } else if (a === "--ids") {
      const v = argv[i + 1];
      if (v === undefined) {
        throw new Error("--ids 需要一个值（逗号分隔的 exerciseId）");
      }
      args.ids = v;
      i += 1;
    } else if (a === "--help" || a === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`未知参数：${a}`);
    }
  }
  // --ids 隐含对应命令：给了 --details 就走明细，否则默认 --reports
  if (args.ids && !args.reports && !args.details && !args.history) {
    args.reports = true;
  }
  return args;
}

/**
 * 轮询间隔优先级：--interval-ms > SYNC_INTERVAL_MS > 300000，最小 1000。
 */
export function resolveWatchInterval(
  cliValue: number | undefined,
): WatchInterval {
  let value: number;
  let source: string;

  if (cliValue !== undefined) {
    value = cliValue;
    source = "--interval-ms";
  } else {
    const rawEnv = process.env.SYNC_INTERVAL_MS;
    if (rawEnv !== undefined && rawEnv.trim() !== "") {
      value = Number(rawEnv);
      source = "SYNC_INTERVAL_MS";
    } else {
      value = 300_000;
      source = "默认 300000";
    }
  }

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${source} 必须是正整数毫秒，当前为 ${String(value)}`);
  }

  if (value < 1000) {
    console.log(`⚠ ${source}=${value}ms 小于最小值，按 1000ms 执行`);
    value = 1000;
  }

  return { value, source };
}
