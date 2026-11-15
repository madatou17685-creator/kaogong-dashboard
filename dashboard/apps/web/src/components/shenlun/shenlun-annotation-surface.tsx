"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { scrollIntoViewSafe } from "@/lib/motion";
import {
  resolveShenlunAnnotationRange,
  SHENLUN_ANNOTATION_MAX_QUOTE,
  trimShenlunSelection,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
  type ShenlunAnnotationParagraphMeta,
} from "@/lib/shenlun-annotation";
import {
  ShenlunAnnotationProvider,
  type PendingShenlunAnnotationSelection,
  type ShenlunAnnotationPresentation,
} from "@/components/shenlun/shenlun-annotation-context";
import { ShenlunAnnotationPopover } from "@/components/shenlun/shenlun-annotation-popover";
import type { ShenlunAnnotationController } from "@/components/shenlun/use-shenlun-annotations";

const COMPACT_QUERY = "(max-width: 767px)";

function subscribeCompact(callback: () => void): () => void {
  const media = window.matchMedia(COMPACT_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getCompactSnapshot(): boolean {
  return window.matchMedia(COMPACT_QUERY).matches;
}

function getCompactServerSnapshot(): boolean {
  return false;
}

function closestAnnotatableParagraph(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const element =
    node.nodeType === Node.TEXT_NODE
      ? node.parentElement
      : node instanceof Element
        ? node
        : null;
  return (
    element?.closest<HTMLElement>("[data-shenlun-annotation-paragraph]") ?? null
  );
}

function readSelection(
  root: HTMLElement,
): PendingShenlunAnnotationSelection | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const startElement = closestAnnotatableParagraph(range.startContainer);
  const endElement = closestAnnotatableParagraph(range.endContainer);
  if (
    !startElement ||
    !endElement ||
    startElement !== endElement ||
    !root.contains(startElement)
  ) {
    return null;
  }

  const paragraphId = startElement.dataset.shenlunAnnotationParagraph;
  const materialId = startElement.dataset.shenlunAnnotationMaterial;
  if (!paragraphId || !materialId) return null;

  const text = startElement.textContent ?? "";
  if (text.length === 0) return null;

  const before = document.createRange();
  before.selectNodeContents(startElement);
  before.setEnd(range.startContainer, range.startOffset);
  const rawStart = before.toString().length;
  const rawEnd = rawStart + range.toString().length;
  const trimmed = trimShenlunSelection(text, rawStart, rawEnd);
  if (!trimmed) return null;

  const quote = text.slice(trimmed.start, trimmed.end);
  if (quote.length === 0 || quote.length > SHENLUN_ANNOTATION_MAX_QUOTE) {
    return null;
  }

  const rect = range.getBoundingClientRect();
  const visible = rect.width > 0 || rect.height > 0;
  return {
    materialId,
    paragraphId,
    start: trimmed.start,
    end: trimmed.end,
    quote,
    rect: visible ? rect : null,
  };
}

function findParagraph(
  root: HTMLElement,
  paragraphId: string,
): HTMLElement | null {
  const nodes = root.querySelectorAll<HTMLElement>(
    "[data-shenlun-annotation-paragraph]",
  );
  for (const node of nodes) {
    if (node.dataset.shenlunAnnotationParagraph === paragraphId) return node;
  }
  return null;
}

function findMark(root: HTMLElement, annotationId: string): HTMLElement | null {
  const nodes = root.querySelectorAll<HTMLElement>("[data-shenlun-annotation]");
  for (const node of nodes) {
    if (node.dataset.shenlunAnnotation === annotationId) return node;
  }
  return null;
}

function focusParagraph(root: HTMLElement, paragraphId: string): void {
  const paragraph = findParagraph(root, paragraphId);
  if (!paragraph) return;
  if (!paragraph.hasAttribute("tabindex")) {
    paragraph.setAttribute("tabindex", "-1");
  }
  paragraph.focus({ preventScroll: true });
}

/**
 * 给定资料批注层（M28）
 *
 * 同一套组件用于：
 *  - `/shenlun/q` 的桌面 aside / 移动抽屉；
 *  - 方法论「真题带做」的材料区。
 *
 * 只把 `[data-shenlun-annotation-paragraph]` 内的选区当成批注目标；
 * 题干、答案、按钮文字都不会被误标。
 */
export function ShenlunAnnotationSurface({
  controller,
  paragraphMeta,
  presentation = "auto",
  className,
  children,
}: {
  controller: ShenlunAnnotationController;
  paragraphMeta: ReadonlyMap<string, ShenlunAnnotationParagraphMeta>;
  presentation?: ShenlunAnnotationPresentation;
  className?: string;
  children: ReactNode;
}) {
  const compact = useSyncExternalStore(
    subscribeCompact,
    getCompactSnapshot,
    getCompactServerSnapshot,
  );
  const resolvedPresentation: Exclude<ShenlunAnnotationPresentation, "auto"> =
    presentation === "auto"
      ? compact
        ? "bottom"
        : "anchored"
      : presentation;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [pending, setPending] =
    useState<PendingShenlunAnnotationSelection | null>(null);
  const [editor, setEditor] = useState<{
    annotationId: string;
    anchor: DOMRect | null;
  } | null>(null);
  const editorOpenRef = useRef(false);

  const byParagraph = useMemo(() => {
    const map = new Map<string, ShenlunAnnotation[]>();
    for (const annotation of controller.annotations) {
      const list = map.get(annotation.paragraphId);
      if (list) list.push(annotation);
      else map.set(annotation.paragraphId, [annotation]);
    }
    return map;
  }, [controller.annotations]);

  const editorAnnotation = useMemo(
    () =>
      editor
        ? (controller.annotations.find(
            (annotation) => annotation.annotationId === editor.annotationId,
          ) ?? null)
        : null,
    [controller.annotations, editor],
  );

  const editorActive = editor !== null && editorAnnotation !== null;

  useEffect(() => {
    editorOpenRef.current = editorActive;
  }, [editorActive]);

  const openEditor = useCallback(
    (annotationId: string): void => {
      const annotation = controller.annotations.find(
        (item) => item.annotationId === annotationId,
      );
      if (!annotation) return;
      const root = rootRef.current;
      const mark = root ? findMark(root, annotationId) : null;
      setPending(null);
      setEditor({
        annotationId,
        anchor: mark ? mark.getBoundingClientRect() : null,
      });
    },
    [controller.annotations],
  );

  const locateAnnotation = useCallback(
    (annotationId: string): boolean => {
      const annotation = controller.annotations.find(
        (item) => item.annotationId === annotationId,
      );
      if (!annotation) return false;
      const root = rootRef.current;
      if (!root) return false;
      const paragraph = findParagraph(root, annotation.paragraphId);
      if (!paragraph) return false;

      let node: HTMLElement | null = paragraph;
      while (node) {
        if (node instanceof HTMLDetailsElement) node.open = true;
        node = node.parentElement;
      }
      window.requestAnimationFrame(() => {
        scrollIntoViewSafe(paragraph, { block: "center" });
        if (!paragraph.hasAttribute("tabindex")) {
          paragraph.setAttribute("tabindex", "-1");
        }
        paragraph.focus({ preventScroll: true });
        paragraph.animate(
          [
            { boxShadow: "0 0 0 2px var(--accent)" },
            { boxShadow: "0 0 0 2px transparent" },
          ],
          { duration: 1_100, easing: "ease-out" },
        );
      });
      return true;
    },
    [controller.annotations],
  );

  const editorStale = useMemo(() => {
    if (!editor || !editorAnnotation) return false;
    const meta = paragraphMeta.get(editorAnnotation.paragraphId);
    if (!meta) return true;
    return (
      resolveShenlunAnnotationRange(meta.text, editorAnnotation) === null
    );
  }, [editor, editorAnnotation, paragraphMeta]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let selectionTimer: ReturnType<typeof setTimeout> | null = null;

    const readAndOpen = (): void => {
      const next = readSelection(root);
      if (!next || editorOpenRef.current) return;
      setEditor(null);
      setPending(next);
    };

    const onPointerUp = (event: PointerEvent): void => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("[data-shenlun-annotation-ui]")
      ) {
        return;
      }
      window.setTimeout(() => {
        const next = readSelection(root);
        if (next) {
          if (editorOpenRef.current) return;
          setEditor(null);
          setPending(next);
          return;
        }
        if (!editorOpenRef.current) setPending(null);
      }, 0);
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      if (!event.shiftKey) return;
      window.setTimeout(readAndOpen, 0);
    };

    const onSelectionChange = (): void => {
      if (resolvedPresentation !== "bottom") return;
      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        selectionTimer = null;
        readAndOpen();
      }, 120);
    };

    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("selectionchange", onSelectionChange);
      if (selectionTimer) clearTimeout(selectionTimer);
    };
  }, [resolvedPresentation]);

  const closeAll = useCallback((): void => {
    setPending(null);
    setEditor(null);
  }, []);

  useEffect(() => {
    if (!pending && !editor) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-shenlun-annotation-ui]")) return;
      if (target.closest("[data-shenlun-annotation]")) {
        setPending(null);
        return;
      }
      closeAll();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAll();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pending, editor, closeAll]);

  useEffect(() => {
    if (resolvedPresentation !== "anchored" || (!pending && !editor)) return;
    const onScroll = (event: Event): void => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("[data-shenlun-annotation-ui]")
      ) {
        return;
      }
      closeAll();
    };
    const onResize = (): void => closeAll();
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [resolvedPresentation, pending, editor, closeAll]);

  const handleCreate = useCallback(
    (input: { color: ShenlunAnnotationColor; note: string }): void => {
      if (!pending) return;
      const added = controller.add({
        materialId: pending.materialId,
        paragraphId: pending.paragraphId,
        start: pending.start,
        end: pending.end,
        quote: pending.quote,
        color: input.color,
        note: input.note,
      });
      if (!added) return;
      setPending(null);
      setEditor(null);
      const root = rootRef.current;
      if (root) {
        window.requestAnimationFrame(() =>
          focusParagraph(root, added.paragraphId),
        );
      }
    },
    [controller, pending],
  );

  const handleUpdate = useCallback(
    (patch: { color: ShenlunAnnotationColor; note: string }): void => {
      if (!editor) return;
      const annotation = controller.annotations.find(
        (item) => item.annotationId === editor.annotationId,
      );
      controller.update(editor.annotationId, patch);
      setEditor(null);
      const root = rootRef.current;
      if (root && annotation) {
        window.requestAnimationFrame(() =>
          focusParagraph(root, annotation.paragraphId),
        );
      }
    },
    [controller, editor],
  );

  const handleDelete = useCallback((): void => {
    if (!editor) return;
    const annotation = controller.annotations.find(
      (item) => item.annotationId === editor.annotationId,
    );
    controller.remove(editor.annotationId);
    setEditor(null);
    const root = rootRef.current;
    if (root && annotation) {
      window.requestAnimationFrame(() =>
        focusParagraph(root, annotation.paragraphId),
      );
    }
  }, [controller, editor]);

  const value = useMemo(
    () => ({
      ready: controller.ready,
      storageError: controller.storageError,
      annotations: controller.annotations,
      byParagraph,
      openEditor,
      locateAnnotation,
    }),
    [
      controller.ready,
      controller.storageError,
      controller.annotations,
      byParagraph,
      openEditor,
      locateAnnotation,
    ],
  );

  return (
    <>
      <ShenlunAnnotationProvider value={value}>
        <div
          ref={rootRef}
          data-shenlun-annotation-surface
          className={className}
        >
          {children}
        </div>
      </ShenlunAnnotationProvider>
      {pending ? (
        <ShenlunAnnotationPopover
          key={`create-${pending.paragraphId}-${pending.start}-${pending.end}`}
          mode="create"
          presentation={resolvedPresentation}
          pending={pending}
          annotation={null}
          stale={false}
          anchor={pending.rect}
          storageError={controller.storageError}
          onClose={closeAll}
          onCreate={handleCreate}
          onUpdate={() => undefined}
          onDelete={() => undefined}
        />
      ) : null}
      {editor && editorAnnotation ? (
        <ShenlunAnnotationPopover
          key={`edit-${editor.annotationId}`}
          mode="edit"
          presentation={resolvedPresentation}
          pending={null}
          annotation={editorAnnotation}
          stale={editorStale}
          anchor={editor.anchor}
          storageError={controller.storageError}
          onClose={closeAll}
          onCreate={() => undefined}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
        />
      ) : null}
    </>
  );
}
