"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { completeEntry, validateForCompletion } from "@/domain/entry-rules";
import type { DiaryScreenshot, Entry, Project } from "@/domain/models";
import { toProofOfProgress } from "@/domain/proof-of-progress";
import { useRepositories } from "@/lib/storage/repository-context";

import { CaptureStep } from "./capture-step";
import { CloseStep } from "./close-step";
import { ProofCard } from "./proof-card";
import { ReflectStep } from "./reflect-step";

type Stage = "capture" | "reflect" | "close";
type SaveState = "idle" | "saving" | "saved" | "failed";

function createEntry(): Entry {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    projectId: "",
    entryDate: now.slice(0, 10),
    status: "draft",
    roughNotes: "",
    gitSummary: "",
    mood: null,
    energy: null,
    progressNarrative: "",
    productImpact: "",
    decisions: "",
    friction: "",
    nextStep: "",
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

export function TodayRitual({ entryId }: { entryId?: string }) {
  const repositories = useRepositories();
  const [entry, setEntry] = useState(createEntry);
  const [projects, setProjects] = useState<Project[]>([]);
  const [screenshots, setScreenshots] = useState<DiaryScreenshot[]>([]);
  const [stage, setStage] = useState<Stage>("capture");
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [completedMessage, setCompletedMessage] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      repositories.projects.list(),
      entryId ? repositories.entries.get(entryId) : Promise.resolve(undefined),
      entryId ? repositories.screenshots.listByEntry(entryId) : Promise.resolve([]),
    ]).then(([availableProjects, existingEntry, existingScreenshots]) => {
      if (!active) return;
      setProjects(availableProjects);
      if (existingEntry) setEntry(existingEntry);
      setScreenshots(existingScreenshots);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [entryId, repositories]);

  useEffect(() => {
    if (!loaded || !dirty) return;
    setSaveState("saving");
    const timeout = window.setTimeout(() => {
      const updated = { ...entry, updatedAt: new Date().toISOString() };
      repositories.entries.save(updated).then(
        () => {
          setEntry(updated);
          setDirty(false);
          setSaveState("saved");
        },
        () => setSaveState("failed"),
      );
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [dirty, entry, loaded, repositories]);

  function updateEntry<K extends keyof Entry>(field: K, value: Entry[K]) {
    setEntry((current) => ({ ...current, [field]: value }));
    setDirty(true);
    setCompletedMessage(false);
  }

  async function addScreenshot(file: File) {
    const evidence: DiaryScreenshot = {
      id: crypto.randomUUID(),
      entryId: entry.id,
      blob: file,
      mimeType: file.type,
      caption: file.name,
      sortOrder: screenshots.length,
      createdAt: new Date().toISOString(),
    };
    await repositories.screenshots.save(evidence);
    setScreenshots((current) => [...current, evidence]);
  }

  const selectedProject =
    projects.find((project) => project.id === entry.projectId) ?? projects[0];
  const proof = useMemo(
    () =>
      selectedProject
        ? toProofOfProgress(entry, screenshots, selectedProject)
        : null,
    [entry, screenshots, selectedProject],
  );

  async function finish() {
    const now = new Date().toISOString();
    const completed = completeEntry(entry, now);
    await repositories.entries.save(completed);
    setEntry(completed);
    setDirty(false);
    setSaveState("saved");
    setCompletedMessage(true);
  }

  if (!loaded) return <p role="status">Opening today’s ritual…</p>;

  if (projects.length === 0) {
    return (
      <main className="page">
        <EmptyState
          title="Create a project before closing your first day"
          description="A project gives today’s evidence somewhere to accumulate."
          action={<Link className="button button--primary" href="/projects">Create a project</Link>}
        />
      </main>
    );
  }

  const errors = validateForCompletion(entry);

  return (
    <main className="ritual-page">
      <div className="ritual-topbar">
        <span>{entry.entryDate} · {selectedProject?.name ?? "Choose a project"}</span>
        <StatusMessage>
          {saveState === "saving" ? "Saving…" : null}
          {saveState === "saved" ? "Saved locally" : null}
          {saveState === "failed" ? "Couldn’t save — your latest changes are still on this screen." : null}
        </StatusMessage>
      </div>
      <div className="ritual-layout">
        <section className="ritual-workspace">
          <p className="eyebrow">
            {stage === "capture" ? "01 / 03 · Capture" : null}
            {stage === "reflect" ? "02 / 03 · Reflect" : null}
            {stage === "close" ? "03 / 03 · Close" : null}
          </p>
          <h1>{stage === "capture" ? "Close the loop." : stage === "reflect" ? "Name what mattered." : "See what counted."}</h1>
          <p className="ritual-lede">Give today’s work the weight it deserves.</p>

          {stage === "capture" ? (
            <CaptureStep entry={entry} onAddScreenshot={addScreenshot} onUpdate={updateEntry} projects={projects} screenshots={screenshots} />
          ) : null}
          {stage === "reflect" ? <ReflectStep entry={entry} onUpdate={updateEntry} /> : null}
          {stage === "close" && proof ? <CloseStep errors={errors} onComplete={finish} proof={proof} /> : null}

          <div className="ritual-actions">
            {stage !== "capture" ? <Button type="button" variant="secondary" onClick={() => setStage(stage === "close" ? "reflect" : "capture")}>Back</Button> : null}
            {stage === "capture" ? <Button type="button" onClick={() => setStage("reflect")}>Continue to reflect</Button> : null}
            {stage === "reflect" ? <Button type="button" onClick={() => setStage("close")}>Review proof</Button> : null}
          </div>
          {completedMessage ? <p className="completion-message" role="status">Today’s proof is complete.</p> : null}
        </section>
        {stage !== "close" ? (
          <aside className="ritual-preview">
            {proof ? <ProofCard proof={proof} /> : null}
            <p>Proof updates as you move through the ritual.</p>
          </aside>
        ) : null}
      </div>
    </main>
  );
}
