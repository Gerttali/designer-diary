"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { hasUserIntent } from "@/domain/entry-rules";
import { useRepositories } from "@/lib/storage/repository-context";

import {
  DiaryEntryRow,
  type DiaryEntryRowItem,
} from "./diary-entry-row";
import { DiaryTransfer } from "./diary-transfer";

type MonthGroup = {
  key: string;
  label: string;
  entries: DiaryEntryRowItem[];
};

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return `${MONTH_LABELS[month - 1]} ${year}`;
}

function groupByMonth(items: DiaryEntryRowItem[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  const indexByKey = new Map<string, number>();

  for (const item of items) {
    const key = monthKey(item.entryDate);
    const existing = indexByKey.get(key);
    if (existing !== undefined) {
      groups[existing]!.entries.push(item);
      continue;
    }
    indexByKey.set(key, groups.length);
    groups.push({ key, label: monthLabel(key), entries: [item] });
  }

  return groups;
}

export function DiaryList() {
  const repositories = useRepositories();
  const [items, setItems] = useState<DiaryEntryRowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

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
  }, [repositories, revision]);

  if (loading) return <p role="status">Loading your diary…</p>;

  function refreshAfterImport() {
    setLoading(true);
    setRevision((value) => value + 1);
  }

  if (items.length === 0) {
    return (
      <main className="page diary-archive">
        <DiaryTransfer onImported={refreshAfterImport} />
        <EmptyState
          title="Your diary is empty"
          description="Write today’s entry — structured fields, no formatting busywork."
          action={
            <Link className="button button--primary" href="/new">
              Write today’s entry
            </Link>
          }
        />
      </main>
    );
  }

  const groups = groupByMonth(items);

  return (
    <main className="page diary-archive">
      <DiaryTransfer onImported={refreshAfterImport} />
      <div className="diary-archive__list">
        {groups.map((group, index) => (
          <section aria-labelledby={`month-${group.key}`} key={group.key}>
            <div className="diary-archive__month-row">
              <h2 className="diary-archive__month" id={`month-${group.key}`}>
                {group.label}
              </h2>
              {index === 0 ? (
                <Link className="diary-archive__new" href="/new">
                  + New entry
                </Link>
              ) : null}
            </div>
            <div className="diary-archive__rows">
              {group.entries.map((item) => (
                <DiaryEntryRow item={item} key={item.id} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
