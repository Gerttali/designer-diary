"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import {
  OPTIONAL_SECTIONS,
  addOptionalSection,
  removeOptionalSection,
} from "@/domain/entry-rules";
import type { DiaryScreenshot, Entry, OptionalSectionKey } from "@/domain/models";
import { ScreenshotField } from "@/features/entry/screenshot-field";
import { useRepositories } from "@/lib/storage/repository-context";

type SaveState = "idle" | "saving" | "saved" | "failed";

const AUTOSAVE_MS = 500;
const SAVED_FLASH_MS = 1600;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatEntryDateDisplay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return `${day} ${MONTHS_SHORT[month - 1]} ${year}`;
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      className="diary-doc__date-icon"
      fill="none"
      height="14"
      viewBox="0 0 16 16"
      width="14"
    >
      <rect
        height="12"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.25"
        width="12.5"
        x="1.75"
        y="2.5"
      />
      <path
        d="M5 1.5v2.5M11 1.5v2.5M1.75 6h12.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.25"
      />
    </svg>
  );
}

function EntryDateControl({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const display = formatEntryDateDisplay(value);

  function openPicker() {
    const input = inputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") {
        input.showPicker();
        return;
      }
    } catch {
      // Fall through to focus/click for browsers that block showPicker.
    }
    input.focus();
    input.click();
  }

  return (
    <div className="diary-doc__date-control">
      <button
        aria-controls={inputId}
        aria-haspopup="dialog"
        aria-label={`Date, ${display}. Change date`}
        className="diary-doc__date-trigger"
        onClick={openPicker}
        type="button"
      >
        <CalendarIcon />
        <time dateTime={value}>{display}</time>
      </button>
      <input
        className="diary-doc__date-input"
        id={inputId}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
        }}
        ref={inputRef}
        tabIndex={-1}
        type="date"
        value={value}
      />
    </div>
  );
}

function createScreenshot(
  entryId: string,
  file: File,
  sortOrder: number,
): DiaryScreenshot {
  return {
    id: crypto.randomUUID(),
    entryId,
    blob: file,
    mimeType: file.type,
    caption: "",
    sortOrder,
    createdAt: new Date().toISOString(),
  };
}

function SectionMenu({
  label,
  items,
  quiet = false,
}: {
  label: string;
  items: Array<{ label: string; onSelect: () => void }>;
  quiet?: boolean;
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

  if (items.length === 0) return null;

  return (
    <div
      className={`section-menu${quiet ? " section-menu--quiet" : ""}`}
      ref={rootRef}
    >
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className={`section-menu__trigger${quiet ? " section-menu__trigger--quiet" : ""}`}
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {quiet ? "•••" : label}
      </button>
      {open ? (
        <div className="section-menu__panel" role="menu">
          {items.map((item) => (
            <button
              className="section-menu__item"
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

function EditableSection({
  id,
  heading,
  value,
  onChange,
  prominent = false,
  removable = false,
  onRemove,
  rows = 2,
  placeholder,
}: {
  id: string;
  heading: string;
  value: string;
  onChange: (value: string) => void;
  prominent?: boolean;
  removable?: boolean;
  onRemove?: () => void;
  rows?: number;
  placeholder?: string;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const headingId = `${id}-heading`;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <section
      className={`diary-section diary-section--editable${prominent ? " diary-section--primary" : ""}`}
      aria-labelledby={headingId}
    >
      <div className="diary-section__heading">
        <h2 id={headingId}>{heading}</h2>
        {removable && onRemove ? (
          <SectionMenu
            items={[{ label: "Remove section", onSelect: onRemove }]}
            label="Section options"
            quiet
          />
        ) : null}
      </div>
      <textarea
        id={id}
        aria-labelledby={headingId}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        ref={textareaRef}
        rows={rows}
        value={value}
      />
    </section>
  );
}

export function EntryView({ entryId }: { entryId: string }) {
  const repositories = useRepositories();
  const router = useRouter();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [screenshots, setScreenshots] = useState<DiaryScreenshot[]>([]);
  const [removedScreenshotIds, setRemovedScreenshotIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFlashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistingRef = useRef(false);
  const pendingPersistRef = useRef(false);
  const latestRef = useRef({
    entry: null as Entry | null,
    screenshots: [] as DiaryScreenshot[],
    removedScreenshotIds: [] as string[],
  });

  useEffect(() => {
    latestRef.current = { entry, screenshots, removedScreenshotIds };
  }, [entry, screenshots, removedScreenshotIds]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const existing = await repositories.entries.get(entryId);
      if (!active) return;
      if (!existing) {
        setEntry(null);
        setLoaded(true);
        return;
      }
      const shots = await repositories.screenshots.listByEntry(entryId);
      if (!active) return;
      setEntry(existing);
      setScreenshots(shots);
      setRemovedScreenshotIds([]);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [entryId, repositories]);

  const persist = useCallback(async () => {
    if (persistingRef.current) {
      pendingPersistRef.current = true;
      return;
    }

    persistingRef.current = true;
    setSaveState("saving");

    try {
      do {
        pendingPersistRef.current = false;
        const {
          entry: current,
          screenshots: currentShots,
          removedScreenshotIds: removed,
        } = latestRef.current;
        if (!current) break;

        const now = new Date().toISOString();
        const nextEntry: Entry = { ...current, updatedAt: now };
        await repositories.entries.save(nextEntry);

        for (const id of removed) {
          await repositories.screenshots.remove(id);
        }

        for (const screenshot of currentShots) {
          await repositories.screenshots.save({
            ...screenshot,
            entryId: nextEntry.id,
          });
        }

        if (!pendingPersistRef.current) {
          setEntry(nextEntry);
          setRemovedScreenshotIds([]);
          setSaveState("saved");
          if (savedFlashTimer.current) clearTimeout(savedFlashTimer.current);
          savedFlashTimer.current = setTimeout(() => {
            setSaveState((state) => (state === "saved" ? "idle" : state));
          }, SAVED_FLASH_MS);
        }
      } while (pendingPersistRef.current);
    } catch {
      setSaveState("failed");
    } finally {
      persistingRef.current = false;
    }
  }, [repositories]);

  const schedulePersist = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void persist();
    }, AUTOSAVE_MS);
  }, [persist]);

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (savedFlashTimer.current) clearTimeout(savedFlashTimer.current);
    };
  }, []);

  function updateEntry(updater: (current: Entry) => Entry) {
    setEntry((current) => (current ? updater(current) : current));
    setSaveState((state) => (state === "failed" ? "failed" : "idle"));
    schedulePersist();
  }

  async function handleDelete() {
    if (!window.confirm("Delete this diary entry? This cannot be undone.")) {
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await repositories.entries.remove(entryId);
    router.push("/diary");
  }

  if (!loaded) return <p role="status">Loading entry…</p>;

  if (!entry) {
    return (
      <main className="diary-doc">
        <p role="status">This entry could not be found.</p>
        <Link className="button button--primary" href="/new">
          Write a new entry
        </Link>
      </main>
    );
  }

  const missingOptional = OPTIONAL_SECTIONS.filter(
    (section) => entry[section.key] === null,
  );

  return (
    <article className="diary-doc diary-doc--editable">
      <header className="diary-doc__header">
        <EntryDateControl
          onChange={(entryDate) =>
            updateEntry((current) => ({ ...current, entryDate }))
          }
          value={entry.entryDate}
        />
        <div className="diary-doc__toolbar">
          <p aria-live="polite" className="diary-doc__save-status">
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : null}
          </p>
          {saveState === "failed" ? (
            <StatusMessage>Couldn’t save. Keep editing to retry.</StatusMessage>
          ) : null}
          <button
            className="diary-doc__delete"
            onClick={() => void handleDelete()}
            type="button"
          >
            Delete
          </button>
        </div>
      </header>

      <EditableSection
        id="entry-solving"
        heading="What did you work on?"
        onChange={(value) =>
          updateEntry((current) => ({ ...current, solving: value }))
        }
        placeholder="The main problem, feature, or question you were wrestling with…"
        prominent
        rows={2}
        value={entry.solving}
      />

      <section className="diary-section diary-section--editable">
        <ScreenshotField
          onAdd={async (files, atIndex) => {
            setScreenshots((current) => {
              const insertAt = atIndex ?? current.length;
              const added = files.map((file, index) =>
                createScreenshot(entry.id, file, insertAt + index),
              );
              const next = [
                ...current.slice(0, insertAt),
                ...added,
                ...current.slice(insertAt),
              ];
              return next.map((shot, sortOrder) => ({ ...shot, sortOrder }));
            });
            setSaveState("idle");
            schedulePersist();
          }}
          onCaption={(id, caption) => {
            setScreenshots((current) =>
              current.map((item) => (item.id === id ? { ...item, caption } : item)),
            );
            schedulePersist();
          }}
          onRemove={(id) => {
            setScreenshots((current) =>
              current
                .filter((item) => item.id !== id)
                .map((shot, sortOrder) => ({ ...shot, sortOrder })),
            );
            setRemovedScreenshotIds((current) =>
              current.includes(id) ? current : [...current, id],
            );
            schedulePersist();
          }}
          onReorder={(id, toIndex) => {
            setScreenshots((current) => {
              const fromIndex = current.findIndex((item) => item.id === id);
              if (fromIndex < 0 || fromIndex === toIndex) return current;
              if (toIndex < 0 || toIndex >= current.length) return current;
              const next = [...current];
              const [item] = next.splice(fromIndex, 1);
              next.splice(toIndex, 0, item);
              return next.map((shot, sortOrder) => ({ ...shot, sortOrder }));
            });
            schedulePersist();
          }}
          onReplace={async (id, file) => {
            setScreenshots((current) =>
              current.map((item) =>
                item.id === id
                  ? { ...item, blob: file, mimeType: file.type }
                  : item,
              ),
            );
            setSaveState("idle");
            schedulePersist();
          }}
          screenshots={screenshots}
        />
      </section>

      <EditableSection
        id="entry-next-step"
        heading="Next step"
        onChange={(value) =>
          updateEntry((current) => ({ ...current, nextStep: value }))
        }
        placeholder="The single most useful next move…"
        rows={2}
        value={entry.nextStep}
      />

      {OPTIONAL_SECTIONS.map((section) => {
        const value = entry[section.key];
        if (value === null) return null;
        return (
          <EditableSection
            id={`entry-${section.key}`}
            key={section.key}
            heading={section.label}
            onChange={(next) =>
              updateEntry((current) => ({ ...current, [section.key]: next }))
            }
            onRemove={() =>
              updateEntry((current) => removeOptionalSection(current, section.key))
            }
            placeholder="Optional reflection…"
            removable
            value={value}
          />
        );
      })}

      {missingOptional.length > 0 ? (
        <div className="diary-doc__add-section">
          <SectionMenu
            items={missingOptional.map((section) => ({
              label: section.label,
              onSelect: () =>
                updateEntry((current) =>
                  addOptionalSection(current, section.key as OptionalSectionKey),
                ),
            }))}
            label="+ Add optional section"
          />
        </div>
      ) : null}

      <p className="diary-doc__back">
        <Link href="/diary">← All entries</Link>
      </p>
    </article>
  );
}
