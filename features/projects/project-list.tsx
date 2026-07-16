"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import type { Project } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

const colors = ["#d97757", "#3e6ff2", "#1f8a6f", "#b8860b"];

export function ProjectList() {
  const repositories = useRepositories();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setProjects(await repositories.projects.list());
    setLoading(false);
  }, [repositories]);

  useEffect(() => {
    let active = true;
    repositories.projects.list().then((items) => {
      if (active) {
        setProjects(items);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [repositories]);

  async function createProject() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Give this project a name.");
      return;
    }

    const now = new Date().toISOString();
    await repositories.projects.save({
      id: crypto.randomUUID(),
      name: trimmedName,
      description: description.trim(),
      color: colors[projects.length % colors.length],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    });
    setName("");
    setDescription("");
    setCreating(false);
    setError("");
    await refresh();
  }

  async function archiveProject(project: Project) {
    if (!window.confirm(`Archive ${project.name}?`)) return;
    await repositories.projects.archive(project.id, new Date().toISOString());
    await refresh();
  }

  async function deleteProject(project: Project) {
    const entries = await repositories.entries.listByProject(project.id);
    const label = entries.length === 1 ? "entry" : "entries";
    if (
      !window.confirm(
        `Delete ${project.name} and its ${entries.length} ${label}? This cannot be undone.`,
      )
    ) {
      return;
    }
    await repositories.deleteProject(project.id);
    await refresh();
  }

  if (loading) return <p role="status">Loading projects…</p>;

  return (
    <main className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Your work, over time</p>
          <h1>Projects</h1>
          <p>Give each stream of work a place to accumulate proof.</p>
        </div>
        {projects.length > 0 ? (
          <Button type="button" onClick={() => setCreating(true)}>
            New project
          </Button>
        ) : null}
      </header>

      {projects.length === 0 && !creating ? (
        <EmptyState
          title="Create a project before closing your first day"
          description="Projects connect daily evidence into a longer product story."
          action={
            <Button type="button" onClick={() => setCreating(true)}>
              Create your first project
            </Button>
          }
        />
      ) : null}

      {creating ? (
        <section className="panel project-form" aria-label="Create project">
          <Field id="project-name" label="Project name" error={error}>
            <input
              id="project-name"
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
          </Field>
          <Field id="project-description" label="Description" optional>
            <textarea
              id="project-description"
              onChange={(event) => setDescription(event.target.value)}
              value={description}
            />
          </Field>
          <div className="button-row">
            <Button type="button" onClick={createProject}>Create project</Button>
            <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      <div className="project-grid">
        {projects.map((project) => (
          <article className="project-card" key={project.id}>
            <span className="project-card__color" style={{ background: project.color }} />
            <h2>{project.name}</h2>
            <p>{project.description || "No description yet."}</p>
            <div className="button-row">
              <Button
                aria-label={`Archive ${project.name}`}
                type="button"
                variant="secondary"
                onClick={() => archiveProject(project)}
              >
                Archive
              </Button>
              <Button
                aria-label={`Delete ${project.name}`}
                type="button"
                variant="danger"
                onClick={() => deleteProject(project)}
              >
                Delete
              </Button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
