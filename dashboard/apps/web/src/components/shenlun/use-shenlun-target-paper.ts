"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ShenlunBankProvince } from "@kg/tutorial";
import {
  JIANGSU_TARGET_PAPER_CONTEXT,
  parseShenlunTargetPaper,
  resolveShenlunTargetPaperWrite,
  serializeShenlunTargetPaper,
  shenlunDefaultPaperId,
  shenlunTargetPaperKey,
  type ShenlunTargetPaperContext,
} from "@/lib/shenlun-target-paper";

export const SHENLUN_TARGET_PAPER_EVENT = "kg:shenlun-hub:target";

export interface ShenlunTargetPaperEventDetail {
  key: string;
}

export interface ShenlunTargetPaperController {
  ready: boolean;
  targetPaperId: string | null;
  storageError: string | null;
  setTarget: (paperId: string) => void;
  reload: () => void;
}

export interface ShenlunTargetPaperOptions {
  /** 当前视图省份；缺省保持旧行为（江苏）。 */
  province?: ShenlunBankProvince;
  /** 当前省完整卷；缺省用江苏 5 套旧常量（方法页等无 manifest 场景）。 */
  completePaperIds?: readonly string[];
}

interface TargetState {
  key: string;
  paperId: string | null;
  ready: boolean;
  error: string | null;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * 目标卷 React 读写层（M24.9 / M31）
 *
 * - 状态带 key：province 变化后、新 key 读取完成前返回 ready:false，
 *   不会短暂沿用另一省 target；
 * - storage 事件只处理当前省 key；其他省变化不触发本省状态；
 * - setTarget 的依赖包含当前 context，切省后旧闭包不会写回前一省。
 */
export function useShenlunTargetPaper(
  options: ShenlunTargetPaperOptions = {},
): ShenlunTargetPaperController {
  const province = options.province ?? JIANGSU_TARGET_PAPER_CONTEXT.province;
  const completePaperIds =
    options.completePaperIds ?? JIANGSU_TARGET_PAPER_CONTEXT.completePaperIds;
  const completeSignature = completePaperIds.join("|");

  const context = useMemo<ShenlunTargetPaperContext>(
    () => ({ province, completePaperIds }),
    // completePaperIds 在调用方通常是 useMemo 常量；用签名避免数组字面量抖动。
    [province, completeSignature],
  );
  const key = shenlunTargetPaperKey(province);
  const [state, setState] = useState<TargetState>({
    key,
    paperId: null,
    ready: false,
    error: null,
  });

  const readStored = useCallback(
    (current: ShenlunTargetPaperContext): void => {
      const currentKey = shenlunTargetPaperKey(current.province);
      try {
        const parsed = parseShenlunTargetPaper(
          window.localStorage.getItem(currentKey),
          current,
        );
        setState({
          key: currentKey,
          paperId: parsed,
          ready: true,
          error: null,
        });
      } catch (error) {
        setState({
          key: currentKey,
          paperId: null,
          ready: true,
          error: `无法读取目标卷（${describeError(error)}）；已回退 ${shenlunDefaultPaperId(current)}。`,
        });
      }
    },
    [],
  );

  useEffect(() => {
    readStored(context);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === key) {
        readStored(context);
      }
    };
    const onLocal = (event: Event): void => {
      const detail = (event as CustomEvent<ShenlunTargetPaperEventDetail>)
        .detail;
      if (detail?.key === undefined || detail.key === key) {
        readStored(context);
      }
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_TARGET_PAPER_EVENT, onLocal);
    window.addEventListener("focus", onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_TARGET_PAPER_EVENT, onLocal);
      window.removeEventListener("focus", onLocal);
    };
  }, [context, key, readStored]);

  const setTarget = useCallback(
    (paperId: string): void => {
      const write = resolveShenlunTargetPaperWrite(paperId, context);
      if (write === null) return;
      setState({
        key: write.key,
        paperId: write.paperId,
        ready: true,
        error: null,
      });
      try {
        window.localStorage.setItem(
          write.key,
          serializeShenlunTargetPaper(write.paperId),
        );
        setState({
          key: write.key,
          paperId: write.paperId,
          ready: true,
          error: null,
        });
        window.dispatchEvent(
          new CustomEvent<ShenlunTargetPaperEventDetail>(
            SHENLUN_TARGET_PAPER_EVENT,
            { detail: { key: write.key } },
          ),
        );
      } catch (error) {
        setState({
          key: write.key,
          paperId: write.paperId,
          ready: true,
          error: `保存目标卷失败（${describeError(error)}）；当前页面仍使用 ${write.paperId}。`,
        });
      }
    },
    [context],
  );

  const reload = useCallback((): void => readStored(context), [context, readStored]);

  const visible = state.key === key ? state : null;

  return {
    ready: visible?.ready ?? false,
    targetPaperId: visible?.paperId ?? null,
    storageError: visible?.error ?? null,
    setTarget,
    reload,
  };
}
