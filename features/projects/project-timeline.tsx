"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import type { Entry, Project, Topic } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

interface ProjectEntry {
  entry: Entry;
  topics: Topic[];
}

export function ProjectTimeline({ projectId }: { projectId: string }) {
  const repositories = useRepositories();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [items, setItems] = useState<ProjectEntry[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      repositories.projects.get(projectId),
      repositories.entries.listByProject(projectId),
    ]).then(async ([project, entries]) => {
      const hydrated = await Promise.all(
        entries.map(async (entry) => ({
          entry,
          topics: await repositories.topics.listByEntry(entry.id),
        })),
      );
      if (active) {
        setProject(project ?? null);
        setItems(hydrated);
      }
    });
    return () => {
      active = false;
    };
  }, [projectId, repositories]);

  if (project === undefined) return <p role="status">Loading project…</p>;

  if (project === null) {
    return (
      <main className="page">
        <EmptyState
          title="This project could not be found."
          description="It may have been deleted from this browser."
          action={<Link className="button button--secondary" href="/projects">View projects</Link>}
        />
      </main>
    );
  }

  const countLabel = `${items.length} progress ${items.length === 1 ? "entry" : "entries"}`;

  return (
    <main className="page">
      <header className="project-hero">
        <span className="project-card__color" style={{ background: project.color }} />
        <p className="eyebrow">Project timeline</p>
        <h1>{project.name}</h1>
        <p>{project.description}</p>
        <p>{countLabel}{project.archivedAt ? " · Archived" : ""}</p>
      </header>
      {items.length === 0 ? (
        <EmptyState
          title="No proof here yet"
          description="Start today’s entry and choose this project."
          action={<Link className="button button--primary" href="/today">Start today’s entry</Link>}
        />
      ) : (
        <div className="timeline">
          {items.map(({ entry, topics }) => (
            <section className="timeline-entry" key={entry.id}>
              <div className="timeline-entry__meta">
                <time dateTime={entry.entryDate}>{entry.entryDate}</time>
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
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
