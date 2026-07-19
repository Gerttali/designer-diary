import { ChevronRight, ImageIcon } from "lucide-react";
import Link from "next/link";

import type { Entry } from "@/domain/models";

export type DiaryEntryRowItem = Entry & { imageCount: number };

function formatRowDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function snippet(text: string, max = 120): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

export function entryTitle(item: Entry): string {
  if (item.solving.trim()) return item.solving;
  if (item.decisions != null && item.decisions.trim()) return item.decisions;
  if (item.learned != null && item.learned.trim()) return item.learned;
  if (item.nextStep.trim()) return item.nextStep;
  if (item.wentWrong != null && item.wentWrong.trim()) return item.wentWrong;
  return "Untitled entry";
}

export function entryPreview(item: Entry): string | null {
  const titleSource = entryTitle(item);
  const candidates = [
    item.solving,
    item.nextStep,
    item.decisions,
    item.wentWrong,
    item.learned,
  ];

  for (const candidate of candidates) {
    if (candidate == null) continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (trimmed === titleSource.trim()) continue;
    return trimmed;
  }

  return null;
}

export function DiaryEntryRow({ item }: { item: DiaryEntryRowItem }) {
  const title = entryTitle(item);
  const preview = entryPreview(item);

  return (
    <Link className="diary-archive__row" href={`/diary/${item.id}`}>
      <time className="diary-archive__date" dateTime={item.entryDate}>
        {formatRowDate(item.entryDate)}
      </time>
      <div className="diary-archive__body">
        <span className="diary-archive__title">{title}</span>
        {preview ? (
          <span className="diary-archive__preview">{snippet(preview)}</span>
        ) : null}
      </div>
      <span className="diary-archive__trail">
        {item.imageCount > 0 ? (
          <span
            aria-label={
              item.imageCount === 1 ? "1 image" : `${item.imageCount} images`
            }
            className="diary-archive__images"
          >
            <ImageIcon aria-hidden="true" size={13} strokeWidth={1.75} />
            {item.imageCount}
          </span>
        ) : null}
        <ChevronRight
          aria-hidden="true"
          className="diary-archive__chevron"
          size={15}
          strokeWidth={1.75}
        />
      </span>
    </Link>
  );
}
