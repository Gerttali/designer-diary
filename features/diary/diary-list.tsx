"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { DiaryScreenshot, Entry, Project } from "@/domain/models";
import { toProofOfProgress } from "@/domain/proof-of-progress";
import { ProofCard } from "@/features/ritual/proof-card";
import { useRepositories } from "@/lib/storage/repository-context";

interface DiaryItem {
  entry: Entry;
  project: Project;
  screenshots: DiaryScreenshot[];
}

export function DiaryList() {
  const repositories = useRepositories();
  const [items, setItems] = useState<DiaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadItems = useCallback(async () => {
    const [projects, entries] = await Promise.all([
      repositories.projects.list({ includeArchived: true }),
      repositories.entries.listAll(),
    ]);
    const projectsById = new Map(projects.map((project) => [project.id, project]));
    const sortedEntries = [...entries].sort(
      (a, b) =>
        b.entryDate.localeCompare(a.entryDate) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
    const hydrated = await Promise.all(
      sortedEntries.map(async (entry) => ({
        entry,
        project: projectsById.get(entry.projectId),
        screenshots: await repositories.screenshots.listByEntry(entry.id),
      })),
    );

    return hydrated.filter(
      (item): item is DiaryItem => item.project !== undefined,
    );
  }, [repositories]);

  const refresh = useCallback(async () => {
    setItems(await loadItems());
    setLoading(false);
  }, [loadItems]);

  useEffect(() => {
    let active = true;
    loadItems().then((nextItems) => {
      if (active) {
        setItems(nextItems);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [loadItems]);

  async function removeEntry(id: string) {
    if (
      !window.confirm(
        "Delete this entry and its screenshots? This cannot be undone.",
      )
    ) {
      return;
    }
    await repositories.entries.remove(id);
    await refresh();
  }

  if (loading) return <p role="status">Loading your diary…</p>;

  if (items.length === 0) {
    return (
      <main className="page">
        <EmptyState
          title="Your proof will collect here"
          description="Close one workday and the diary will start telling the longer story."
          action={<Link className="button button--primary" href="/today">Start today’s entry</Link>}
        />
      </main>
    );
  }

  return (
    <main className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Proof, not busywork</p>
          <h1>Diary</h1>
          <p>A chronological record of what moved and why it mattered.</p>
        </div>
      </header>
      <div className="timeline">
        {items.map(({ entry, project, screenshots }) => (
          <section className="timeline-entry" key={entry.id}>
            <div className="timeline-entry__meta">
              <time dateTime={entry.entryDate}>{entry.entryDate}</time>
              <span>{project.name}</span>
              <span>{entry.status}</span>
            </div>
            {entry.status === "completed" ? (
              <ProofCard proof={toProofOfProgress(entry, screenshots, project)} />
            ) : (
              <article className="draft-card">
                <p className="eyebrow">Draft</p>
                <h2>{entry.progressNarrative || entry.roughNotes || "Untitled progress"}</h2>
                <Link href={`/today?entry=${entry.id}`}>Continue entry</Link>
              </article>
            )}
            <div className="timeline-entry__actions">
              {entry.status === "completed" ? (
                <Link href={`/today?entry=${entry.id}`}>Edit entry</Link>
              ) : null}
              <Button
                aria-label="Delete entry"
                type="button"
                variant="danger"
                onClick={() => void removeEntry(entry.id)}
              >
                Delete
              </Button>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
