"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addShenlunAnnotation,
  annotationsForQuestion,
  emptyShenlunAnnotations,
  parseShenlunAnnotations,
  removeShenlunAnnotation,
  SHENLUN_ANNOTATION_KEY,
  SHENLUN_ANNOTATION_MAX_NOTE,
  SHENLUN_ANNOTATION_MAX_PER_QUESTION,
  updateShenlunAnnotation,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
  type ShenlunAnnotationPatch,
  type ShenlunAnnotationV1,
} from "@/lib/shenlun-annotation";

export const SHENLUN_ANNOTATION_EVENT = "kg:shenlun-annotation:storage";

export interface ShenlunAnnotationInput {
  materialId: string;
  paragraphId: string;
  start: number;
  end: number;
  quote: string;
  color: ShenlunAnnotationColor;
  note: string;
}

export interface ShenlunAnnotationController {
  questionKey: string;
  ready: boolean;
  storageError: string | null;
  annotations: readonly ShenlunAnnotation[];
  add: (input: ShenlunAnnotationInput) => ShenlunAnnotation | null;
  update: (annotationId: string, patch: ShenlunAnnotationPatch) => void;
  remove: (annotationId: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

function createAnnotationId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `ann-${uuid}`;
  return `ann-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * `kg:shenlun-annotation:v1` 的 React 读写层（M28）
 *
 * - 只存本机，不写 DB、不请求服务端；
 * - 同页 `CustomEvent` + 跨 Tab `storage` 同步；
 * - 写入失败保留内存态，页面继续可读，错误在材料栏显示；
 * - 批注按 `paperId/questionId` 隔离，不做跨题聚合。
 */
export function useShenlunAnnotations(
  questionKey: string,
): ShenlunAnnotationController {
  const [store, setStore] = useState<ShenlunAnnotationV1>(
    emptyShenlunAnnotations,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const storeRef = useRef<ShenlunAnnotationV1>(store);

  const readStored = useCallback((): void => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_ANNOTATION_KEY);
    } catch (error) {
      const empty = emptyShenlunAnnotations();
      storeRef.current = empty;
      setStore(empty);
      setStorageError(
        `无法读取本机批注（${describeError(error)}）；本次仍可阅读材料。`,
      );
      return;
    }
    const parsed = parseShenlunAnnotations(raw);
    storeRef.current = parsed;
    setStore(parsed);
    setStorageError(null);
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_ANNOTATION_KEY) sync();
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_ANNOTATION_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_ANNOTATION_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunAnnotationV1): void => {
    storeRef.current = next;
    setStore(next);
    try {
      window.localStorage.setItem(
        SHENLUN_ANNOTATION_KEY,
        JSON.stringify(next),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_ANNOTATION_EVENT));
    } catch (error) {
      setStorageError(
        `批注只存本机，当前写入失败（${describeError(error)}）；刷新后可能丢失。`,
      );
    }
  }, []);

  const add = useCallback(
    (input: ShenlunAnnotationInput): ShenlunAnnotation | null => {
      const current = storeRef.current.questions[questionKey] ?? [];
      if (current.length >= SHENLUN_ANNOTATION_MAX_PER_QUESTION) {
        setStorageError(
          `本题批注已达 ${SHENLUN_ANNOTATION_MAX_PER_QUESTION} 条上限，请先删除不用的批注。`,
        );
        return null;
      }
      const now = Date.now();
      const annotation: ShenlunAnnotation = {
        annotationId: createAnnotationId(),
        questionKey,
        materialId: input.materialId,
        paragraphId: input.paragraphId,
        start: input.start,
        end: input.end,
        quote: input.quote,
        color: input.color,
        note: input.note.slice(0, SHENLUN_ANNOTATION_MAX_NOTE),
        createdAt: now,
        updatedAt: now,
      };
      const next = addShenlunAnnotation(storeRef.current, annotation);
      if (next === storeRef.current) {
        setStorageError("批注内容无效，未保存。");
        return null;
      }
      persist(next);
      return annotation;
    },
    [persist, questionKey],
  );

  const update = useCallback(
    (annotationId: string, patch: ShenlunAnnotationPatch): void => {
      const next = updateShenlunAnnotation(
        storeRef.current,
        questionKey,
        annotationId,
        patch,
        Date.now(),
      );
      if (next === storeRef.current) return;
      persist(next);
    },
    [persist, questionKey],
  );

  const remove = useCallback(
    (annotationId: string): void => {
      const next = removeShenlunAnnotation(
        storeRef.current,
        questionKey,
        annotationId,
      );
      if (next === storeRef.current) return;
      persist(next);
    },
    [persist, questionKey],
  );

  const annotations = useMemo(
    () => annotationsForQuestion(store, questionKey),
    [store, questionKey],
  );

  return {
    questionKey,
    ready,
    storageError,
    annotations,
    add,
    update,
    remove,
    reload: readStored,
  };
}
