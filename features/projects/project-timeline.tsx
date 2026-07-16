"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import type { DiaryScreenshot, Entry, Project } from "@/domain/models";
import { toProofOfProgress } from "@/domain/proof-of-progress";
import { ProofCard } from "@/features/ritual/proof-card";
import { useRepositories } from "@/lib/storage/repository-context";

interface ProjectEntry {
  entry: Entry;
  screenshots: DiaryScreenshot[];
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
          screenshots: await repositories.screenshots.listByEntry(entry.id),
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
          description="Start today’s ritual and choose this project."
          action={<Link className="button button--primary" href="/today">Start today’s entry</Link>}
        />
      ) : (
        <div className="timeline">
          {items.map(({ entry, screenshots }) => (
            <section className="timeline-entry" key={entry.id}>
              <div className="timeline-entry__meta">
                <time dateTime={entry.entryDate}>{entry.entryDate}</time>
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
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
