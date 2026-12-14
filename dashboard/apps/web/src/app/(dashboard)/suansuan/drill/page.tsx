import crypto from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  parseSuansuanConfig,
  selectSuansuanSession,
  type SuansuanQuestion,
} from "@kg/suansuan";
import { ErrorState } from "@/components/states";
import { SuansuanDrill } from "@/components/suansuan/suansuan-drill";
import {
  SUANSUAN_BUILD_COMMAND,
  getSuansuanData,
} from "@/lib/suansuan";

export const metadata: Metadata = {
  title: "速算练习 · 答题",
};

export const instant = false;

interface DrillRouteProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function DrillError({
  title,
  message,
  detail,
  showBuild,
}: {
  title: string;
  message: string;
  detail?: string;
  showBuild: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        href="/suansuan"
        className="text-xs text-muted transition-colors hover:text-ink"
      >
        ← 返回速算首页
      </Link>
      <ErrorState
        titleAs="h1"
        title={title}
        message={message}
        detail={detail}
        retry={
          showBuild ? (
            <div className="space-y-2">
              <p className="text-2xs text-muted">构建命令</p>
              <code className="block break-all rounded-control bg-surface-2 px-3 py-2 font-mono text-2xs leading-5 text-muted">
                {SUANSUAN_BUILD_COMMAND}
              </code>
            </div>
          ) : (
            <Link href="/suansuan" className="text-xs text-accent hover:underline">
              回到速算首页选择练习范围
            </Link>
          )
        }
      />
    </div>
  );
}

/**
 * drill 路由：读 searchParams → 解析配置 → 按题库选题。
 *
 * 只把选中的题（整套 47 / 单题型 ≤50 / 重练 ≤50）传给客户端；
 * 首页只传索引。无效参数或题库不可用时渲染错误卡，不写 mock 题。
 */
export default async function SuansuanDrillRoute({
  searchParams,
}: DrillRouteProps) {
  await connection();
  const rawParams = await searchParams;
  const seedRaw = Array.isArray(rawParams.seed)
    ? rawParams.seed[0]
    : rawParams.seed;
  const params =
    seedRaw === "random"
      ? { ...rawParams, seed: crypto.randomBytes(6).toString("hex") }
      : rawParams;

  const data = await getSuansuanData();
  if (data.bank === null || data.index === null) {
    return (
      <DrillError
        title="题库尚未生成"
        message="练习页需要题库才能选题；当前没有可读的 bank.json。"
        detail={data.error ?? undefined}
        showBuild
      />
    );
  }

  const parsed = parseSuansuanConfig(params);
  if (!parsed.ok) {
    return (
      <DrillError
        title="练习参数无效"
        message="链接里的模式、期数、题型或题量不合法，页面没有开始计分。"
        detail={parsed.error}
        showBuild={false}
      />
    );
  }

  const selection = selectSuansuanSession(data.index, parsed.config);
  if (!selection.ok) {
    return (
      <DrillError
        title="没有可用的题目"
        message="当前参数在题库里选不到题；可能是错题重练的题已不在题库。"
        detail={selection.error}
        showBuild={false}
      />
    );
  }

  const byId = new Map<string, SuansuanQuestion>(
    data.bank.questions.map((question) => [question.id, question]),
  );
  const questions = selection.ids
    .map((id) => byId.get(id))
    .filter((question): question is SuansuanQuestion => question !== undefined);

  if (questions.length === 0) {
    return (
      <DrillError
        title="没有可用的题目"
        message="选中的题 id 都不在当前题库里，页面没有开始计分。"
        showBuild={false}
      />
    );
  }

  return (
    <SuansuanDrill
      key={`${parsed.config.mode}-${parsed.config.seed}-${selection.ids.join(",")}`}
      config={parsed.config}
      questions={questions}
      droppedUnknown={selection.droppedUnknown.length}
    />
  );
}
