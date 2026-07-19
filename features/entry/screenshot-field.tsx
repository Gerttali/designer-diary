"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";

import type { DiaryScreenshot } from "@/domain/models";
import { compressImage } from "@/lib/storage/image-processing";
import { useObjectUrl } from "@/lib/use-object-url";

interface ScreenshotFieldProps {
  onAdd(files: File[], atIndex?: number): Promise<void>;
  onCaption(id: string, caption: string): void;
  onRemove(id: string): void;
  onReorder(id: string, toIndex: number): void;
  onReplace(id: string, file: File): Promise<void>;
  screenshots: DiaryScreenshot[];
}

/** Map a gap index (0…n) to the destination array index after removing `fromIndex`. */
function dropIndexFromGap(fromIndex: number, gap: number): number {
  return gap > fromIndex ? gap - 1 : gap;
}

function ScreenshotPreview({ screenshot }: { screenshot: DiaryScreenshot }) {
  const src = useObjectUrl(screenshot.blob);
  if (!src) return <div className="screenshot-preview screenshot-preview--loading" />;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={screenshot.caption || "Diary screenshot"}
      className="screenshot-preview"
      draggable={false}
      src={src}
    />
  );
}

function ImageMenu({
  label,
  items,
  onPointerActiveChange,
}: {
  label: string;
  items: Array<{ label: string; onSelect: () => void; danger?: boolean }>;
  onPointerActiveChange?: (active: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div
      className={`section-menu section-menu--quiet screenshot-item__menu${open ? " screenshot-item__menu--open" : ""}`}
      onPointerDown={() => onPointerActiveChange?.(true)}
      onPointerUp={() => onPointerActiveChange?.(false)}
      onPointerCancel={() => onPointerActiveChange?.(false)}
      ref={rootRef}
    >
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className="section-menu__trigger section-menu__trigger--quiet"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        •••
      </button>
      {open ? (
        <div className="section-menu__panel" role="menu">
          {items.map((item) => (
            <button
              className={`section-menu__item${item.danger ? " section-menu__item--danger" : ""}`}
              key={item.label}
              onClick={() => {
                item.onSelect();
                setOpen(false);
              }}
              role="menuitem"
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CaptionField({
  id,
  index,
  value,
  onChange,
}: {
  id: string;
  index: number;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputId = `screenshot-caption-${id}`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <div className="screenshot-item__caption">
      <label className="sr-only" htmlFor={inputId}>
        Caption for screenshot {index + 1}
      </label>
      <textarea
        id={inputId}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Add a caption…"
        ref={textareaRef}
        rows={1}
        value={value}
      />
    </div>
  );
}

function DragHandle({
  label,
  onDragEnd,
  onDragStart,
}: {
  label: string;
  onDragEnd: () => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      aria-label={label}
      className="screenshot-item__handle"
      draggable
      onDragEnd={onDragEnd}
      onDragStart={onDragStart}
      type="button"
    >
      <svg aria-hidden="true" fill="currentColor" height="16" viewBox="0 0 10 16" width="10">
        <circle cx="2.5" cy="2.5" r="1.35" />
        <circle cx="7.5" cy="2.5" r="1.35" />
        <circle cx="2.5" cy="8" r="1.35" />
        <circle cx="7.5" cy="8" r="1.35" />
        <circle cx="2.5" cy="13.5" r="1.35" />
        <circle cx="7.5" cy="13.5" r="1.35" />
      </svg>
    </button>
  );
}

function beginBlockDrag(
  event: DragEvent<HTMLElement>,
  screenshotId: string,
  block: HTMLElement | undefined,
  index: number,
  setDragging: (id: string) => void,
  setInsertAt: (index: number) => void,
  draggingIdRef: { current: string | null },
  suppress: boolean,
) {
  if (suppress || (event.target as HTMLElement).closest(".screenshot-item__menu")) {
    event.preventDefault();
    return;
  }

  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", screenshotId);
  if (block) {
    const rect = block.getBoundingClientRect();
    event.dataTransfer.setDragImage(
      block,
      Math.min(40, rect.width / 5),
      Math.min(40, rect.height / 8),
    );
  }
  draggingIdRef.current = screenshotId;
  setDragging(screenshotId);
  setInsertAt(index);
}

function AddImageControl({
  busy,
  dragging,
  inputId,
  onFiles,
  onDraggingChange,
}: {
  busy: boolean;
  dragging: boolean;
  inputId: string;
  onFiles: (files: FileList | File[] | null) => void;
  onDraggingChange: (dragging: boolean) => void;
}) {
  return (
    <label
      aria-label="Add image"
      className={`screenshot-add${dragging ? " screenshot-add--active" : ""}`}
      htmlFor={inputId}
      onDragEnter={(event) => {
        event.preventDefault();
        onDraggingChange(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          onDraggingChange(false);
        }
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDraggingChange(false);
        onFiles(event.dataTransfer.files);
      }}
    >
      <span>{busy ? "Adding…" : "+ Add image"}</span>
      <input
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        id={inputId}
        multiple
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
        type="file"
      />
    </label>
  );
}

function InsertIndicator({ active }: { active: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`screenshot-insert${active ? " screenshot-insert--active" : ""}`}
    />
  );
}

export function ScreenshotField({
  onAdd,
  onCaption,
  onRemove,
  onReorder,
  onReplace,
  screenshots,
}: ScreenshotFieldProps) {
  const baseId = useId();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [addDraggingAt, setAddDraggingAt] = useState<number | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetId = useRef<string | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const draggingIdRef = useRef<string | null>(null);
  const pointerOnMenuRef = useRef(false);

  const draggingIndex =
    draggingId === null ? -1 : screenshots.findIndex((shot) => shot.id === draggingId);

  const visibleInsertAt =
    insertAt === null || draggingIndex < 0
      ? null
      : dropIndexFromGap(draggingIndex, insertAt) === draggingIndex
        ? null
        : insertAt;

  async function prepareAndRun(
    files: FileList | File[] | null,
    action: (prepared: File[]) => Promise<void>,
  ) {
    const list = files ? Array.from(files) : [];
    if (list.length === 0) return;

    setBusy(true);
    setError("");

    try {
      const prepared: File[] = [];
      for (const file of list) {
        prepared.push(await compressImage(file));
      }
      await action(prepared);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This screenshot could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(files: FileList | File[] | null, atIndex?: number) {
    await prepareAndRun(files, async (prepared) => {
      await onAdd(prepared, atIndex);
    });
  }

  async function handleReplace(files: FileList | File[] | null) {
    const targetId = replaceTargetId.current;
    replaceTargetId.current = null;
    if (!targetId) return;

    await prepareAndRun(files, async (prepared) => {
      const [file] = prepared;
      if (!file) return;
      await onReplace(targetId, file);
    });
  }

  function openReplace(id: string) {
    replaceTargetId.current = id;
    replaceInputRef.current?.click();
  }

  function clearDrag() {
    draggingIdRef.current = null;
    setDraggingId(null);
    setInsertAt(null);
  }

  function commitDrop(fromId: string, gap: number | null) {
    if (gap === null) {
      clearDrag();
      return;
    }
    const fromIndex = screenshots.findIndex((shot) => shot.id === fromId);
    if (fromIndex < 0) {
      clearDrag();
      return;
    }
    const toIndex = dropIndexFromGap(fromIndex, gap);
    clearDrag();
    if (toIndex === fromIndex) return;
    onReorder(fromId, toIndex);
  }

  function updateInsertGap(clientY: number, index: number, element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    setInsertAt(clientY < mid ? index : index + 1);
  }

  return (
    <div className={`screenshot-field${draggingId ? " screenshot-field--reordering" : ""}`}>
      <input
        accept="image/jpeg,image/png,image/webp"
        className="screenshot-field__hidden-input"
        disabled={busy}
        onChange={(event) => {
          void handleReplace(event.target.files);
          event.target.value = "";
        }}
        ref={replaceInputRef}
        type="file"
      />

      {error ? <p className="field__error">{error}</p> : null}

      {screenshots.length === 0 ? (
        <AddImageControl
          busy={busy}
          dragging={addDraggingAt === 0}
          inputId={`${baseId}-add-0`}
          onDraggingChange={(next) => setAddDraggingAt(next ? 0 : null)}
          onFiles={(files) => void handleAdd(files, 0)}
        />
      ) : (
        <ol
          className="screenshot-gallery"
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setInsertAt(null);
            }
          }}
        >
          {screenshots.map((screenshot, index) => (
            <li key={screenshot.id}>
              <InsertIndicator active={visibleInsertAt === index} />

              <div
                className={[
                  "screenshot-item",
                  draggingId === screenshot.id ? "screenshot-item--dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onDragOver={(event) => {
                  const activeId = draggingIdRef.current;
                  if (!activeId || activeId === screenshot.id) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  updateInsertGap(event.clientY, index, event.currentTarget);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const fromId =
                    draggingIdRef.current ??
                    draggingId ??
                    event.dataTransfer.getData("text/plain");
                  const gap =
                    insertAt ??
                    (() => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      return event.clientY < rect.top + rect.height / 2
                        ? index
                        : index + 1;
                    })();
                  if (!fromId) {
                    clearDrag();
                    return;
                  }
                  commitDrop(fromId, gap);
                }}
                ref={(node) => {
                  if (node) itemRefs.current.set(screenshot.id, node);
                  else itemRefs.current.delete(screenshot.id);
                }}
              >
                <DragHandle
                  label={`Reorder screenshot ${index + 1}`}
                  onDragEnd={clearDrag}
                  onDragStart={(event) => {
                    beginBlockDrag(
                      event,
                      screenshot.id,
                      itemRefs.current.get(screenshot.id),
                      index,
                      setDraggingId,
                      setInsertAt,
                      draggingIdRef,
                      false,
                    );
                  }}
                />

                <div className="screenshot-item__content">
                  <div
                    className="screenshot-item__frame"
                    draggable
                    onDragEnd={clearDrag}
                    onDragStart={(event) => {
                      beginBlockDrag(
                        event,
                        screenshot.id,
                        itemRefs.current.get(screenshot.id),
                        index,
                        setDraggingId,
                        setInsertAt,
                        draggingIdRef,
                        pointerOnMenuRef.current,
                      );
                    }}
                  >
                    <ScreenshotPreview screenshot={screenshot} />
                    <ImageMenu
                      items={[
                        {
                          label: "Replace image",
                          onSelect: () => openReplace(screenshot.id),
                        },
                        {
                          label: "Remove",
                          onSelect: () => onRemove(screenshot.id),
                          danger: true,
                        },
                      ]}
                      label={`Image options for screenshot ${index + 1}`}
                      onPointerActiveChange={(active) => {
                        pointerOnMenuRef.current = active;
                      }}
                    />
                  </div>

                  <CaptionField
                    id={screenshot.id}
                    index={index}
                    onChange={(caption) => onCaption(screenshot.id, caption)}
                    value={screenshot.caption}
                  />
                </div>
              </div>

              {index === screenshots.length - 1 ? (
                <InsertIndicator active={visibleInsertAt === screenshots.length} />
              ) : null}

              {!draggingId ? (
                <AddImageControl
                  busy={busy}
                  dragging={addDraggingAt === index + 1}
                  inputId={`${baseId}-add-${index + 1}`}
                  onDraggingChange={(next) => setAddDraggingAt(next ? index + 1 : null)}
                  onFiles={(files) => void handleAdd(files, index + 1)}
                />
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
