"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { hasUserIntent } from "@/domain/entry-rules";
import type { Entry } from "@/domain/models";
import {
  formatISODate,
  mondayOf,
  shiftWeek,
  todayISO,
  weekDays,
} from "@/domain/week";
import {
  DiaryEntryRow,
  entryTitle,
  type DiaryEntryRowItem,
} from "@/features/diary/diary-entry-row";
import { useRepositories } from "@/lib/storage/repository-context";

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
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

function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return `${day} ${MONTHS_SHORT[month - 1]}`;
}

function snippet(text: string, max = 160): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function compareEntriesNewestFirst(a: Entry, b: Entry): number {
  return (
    b.entryDate.localeCompare(a.entryDate) ||
    b.updatedAt.localeCompare(a.updatedAt) ||
    b.id.localeCompare(a.id)
  );
}

function latestForDay(
  entries: DiaryEntryRowItem[],
  isoDate: string,
): DiaryEntryRowItem | undefined {
  return entries
    .filter((item) => item.entryDate === isoDate)
    .sort(compareEntriesNewestFirst)[0];
}

function dayHref(
  isoDate: string,
  today: string,
  entry: DiaryEntryRowItem | undefined,
): string | null {
  if (entry) return `/diary/${entry.id}`;
  if (isoDate === today) return "/new";
  return null;
}

function dayLabel(isoDate: string, index: number): string {
  const dayNum = Number(isoDate.slice(-2));
  return `${DAY_NAMES[index]} ${dayNum}`;
}

export function HomePage() {
  const repositories = useRepositories();
  const [items, setItems] = useState<DiaryEntryRowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekMonday, setWeekMonday] = useState(() => mondayOf(new Date()));

  useEffect(() => {
    let active = true;
    void (async () => {
      const entries = await repositories.entries.listAll();
      if (!active) return;
      const visible: DiaryEntryRowItem[] = [];
      for (const item of entries) {
        const shots = await repositories.screenshots.listByEntry(item.id);
        if (!active) return;
        if (hasUserIntent(item, shots)) {
          visible.push({ ...item, imageCount: shots.length });
        }
      }
      if (active) {
        setItems(visible);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [repositories]);

  const today = todayISO();
  const days = weekDays(weekMonday);
  const weekEntries = items
    .filter((item) => days.includes(item.entryDate))
    .sort(compareEntriesNewestFirst);
  const latestOverall = [...items].sort(compareEntriesNewestFirst)[0];
  const entryCount = weekEntries.length;
  const summary =
    entryCount === 1 ? "1 entry this week" : `${entryCount} entries this week`;

  if (loading) return <p role="status">Loading home…</p>;

  return (
    <main className="page home">
      <section aria-labelledby="this-week-heading" className="home-week">
        <div className="home-week__top">
          <div className="home-week__heading">
            <h2 id="this-week-heading">This week</h2>
            <p className="home-week__summary">{summary}</p>
          </div>
          <Link className="button button--primary home-week__new" href="/new">
            New entry
          </Link>
        </div>

        <nav aria-label="Week" className="week-strip">
          <button
            aria-label="Previous week"
            className="week-strip__nav"
            onClick={() => setWeekMonday((current) => shiftWeek(current, -1))}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={18} />
          </button>

          <div className="week-strip__days">
            {days.map((isoDate, index) => {
              const dayEntry = latestForDay(items, isoDate);
              const href = dayHref(isoDate, today, dayEntry);
              const label = dayLabel(isoDate, index);
              const dayNum = String(Number(isoDate.slice(-2)));
              const isToday = isoDate === today;
              const hasEntry = Boolean(dayEntry);
              const className = [
                "week-day",
                isToday ? "week-day--today" : "",
                hasEntry ? "week-day--has-entry" : "",
              ]
                .filter(Boolean)
                .join(" ");

              const body = (
                <>
                  <span className="week-day__date">{dayNum}</span>
                  <span className="week-day__letter">{DAY_LETTERS[index]}</span>
                  <span className="week-day__pill" aria-hidden="true">
                    {hasEntry ? <span className="week-day__dot" /> : null}
                  </span>
                </>
              );

              if (href) {
                return (
                  <Link
                    aria-label={label}
                    className={className}
                    data-has-entry={hasEntry ? "true" : undefined}
                    data-today={isToday ? "true" : undefined}
                    href={href}
                    key={isoDate}
                  >
                    {body}
                  </Link>
                );
              }

              return (
                <span
                  aria-label={label}
                  className={`${className} week-day--inert`}
                  data-today={isToday ? "true" : undefined}
                  key={isoDate}
                >
                  {body}
                </span>
              );
            })}
          </div>

          <button
            aria-label="Next week"
            className="week-strip__nav"
            onClick={() => setWeekMonday((current) => shiftWeek(current, 1))}
            type="button"
          >
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </nav>
        <p className="home-week__range sr-only">
          Week of {formatISODate(weekMonday)}
        </p>
      </section>

      {latestOverall ? (
        <section
          aria-label="Continue where you left off"
          className="home-continue"
        >
          <div className="home-continue__identity">
            <p className="home-continue__title">
              {snippet(entryTitle(latestOverall), 72)}
            </p>
            <p className="home-continue__meta">
              <time dateTime={latestOverall.entryDate}>
                {formatShortDate(latestOverall.entryDate)}
              </time>
            </p>
          </div>
          <Link className="home-continue__cta" href={`/diary/${latestOverall.id}`}>
            Continue →
          </Link>
        </section>
      ) : null}

      <section aria-labelledby="weekly-progress-heading" className="home-progress">
        <h2 id="weekly-progress-heading">Weekly progress</h2>
        {weekEntries.length === 0 ? (
          <p className="home-progress__empty">No entries this week yet.</p>
        ) : (
          <div className="diary-archive__rows">
            {weekEntries.map((item) => (
              <DiaryEntryRow item={item} key={item.id} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
