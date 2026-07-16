"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Entry, Project, Topic } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

interface DiaryItem {
  entry: Entry;
  project: Project;
  topics: Topic[];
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
        topics: await repositories.topics.listByEntry(entry.id),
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
        "Delete this day and its topics? This cannot be undone.",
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
          title="Your days will collect here"
          description="Start today’s entry and the diary will start telling the longer story."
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
        {items.map(({ entry, project, topics }) => (
          <section className="timeline-entry" key={entry.id}>
            <div className="timeline-entry__meta">
              <time dateTime={entry.entryDate}>{entry.entryDate}</time>
              <span>{project.name}</span>
            </div>
            <div className="timeline-entry__topics">
              {entry.gitSummary ? (
                <p className="timeline-entry__git-summary">{entry.gitSummary}</p>
              ) : null}
              {topics.length > 0 ? (
                topics.map((topic) => (
                  <article className="day-topic-summary" key={topic.id}>
                    <h2>{topic.title || "Untitled topic"}</h2>
                    {topic.problem ? <p>{topic.problem}</p> : null}
                  </article>
                ))
              ) : (
                <p className="day-topic-summary--empty">No topics recorded yet.</p>
              )}
              <div className="timeline-entry__actions">
                <Link href={`/today?entry=${entry.id}`}>Edit day</Link>
                <Button
                  aria-label="Delete entry"
                  type="button"
                  variant="danger"
                  onClick={() => void removeEntry(entry.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
