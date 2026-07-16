"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";
import { hasSavableContent } from "@/domain/topic-rules";
import { useRepositories } from "@/lib/storage/repository-context";

import { TopicCard } from "./topic-card";

type SaveState = "idle" | "saving" | "saved" | "failed";

function createEntry(): Entry {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    projectId: "",
    entryDate: now.slice(0, 10),
    gitSummary: "",
    createdAt: now,
    updatedAt: now,
  };
}

function createTopic(entryId: string, sortOrder: number): Topic {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    entryId,
    title: "",
    problem: "",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder,
    createdAt: now,
    updatedAt: now,
  };
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function pickTodaysEntry(entries: Entry[]): Entry | undefined {
  const today = todayDate();
  return entries
    .filter((item) => item.entryDate === today)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export function DayPage({ entryId }: { entryId?: string }) {
  const repositories = useRepositories();
  const [entry, setEntry] = useState(createEntry);
  const [projects, setProjects] = useState<Project[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [screenshotsByTopic, setScreenshotsByTopic] = useState<
    Record<string, DiaryScreenshot[]>
  >({});
  const [loaded, setLoaded] = useState(false);
  const [entryDirty, setEntryDirty] = useState(false);
  const [dirtyTopicIds, setDirtyTopicIds] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const editVersionRef = useRef(0);
  const entryIdRef = useRef(entry.id);
  entryIdRef.current = entry.id;

  useEffect(() => {
    let active = true;
    void (async () => {
      // Next.js syncs history.replaceState into searchParams. When the URL catches
      // up to the in-memory entry, skip re-hydration so unsaved topics are not wiped.
      if (entryId && entryId === entryIdRef.current) {
        setLoaded(true);
        return;
      }

      const availableProjects = await repositories.projects.list();
      let existingEntry: Entry | undefined;
      let existingTopics: Topic[] = [];

      if (entryId) {
        existingEntry = await repositories.entries.get(entryId);
        existingTopics = await repositories.topics.listByEntry(entryId);
      } else {
        const todaysEntry = pickTodaysEntry(await repositories.entries.listAll());
        if (todaysEntry) {
          existingEntry = todaysEntry;
          existingTopics = await repositories.topics.listByEntry(todaysEntry.id);
          window.history.replaceState(null, "", `/today?entry=${todaysEntry.id}`);
        }
      }

      const screenshotEntries = await Promise.all(
        existingTopics.map(
          async (topic) =>
            [topic.id, await repositories.screenshots.listByTopic(topic.id)] as const,
        ),
      );
      if (!active) return;
      setProjects(availableProjects);
      if (existingEntry) {
        entryIdRef.current = existingEntry.id;
        setEntry(existingEntry);
      }
      setTopics(existingTopics);
      setScreenshotsByTopic(Object.fromEntries(screenshotEntries));
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [entryId, repositories]);

  useEffect(() => {
    if (!loaded || (!entryDirty && dirtyTopicIds.size === 0)) return;
    const timeout = window.setTimeout(() => {
      const generationAtSave = editVersionRef.current;
      const dirtyIdsSnapshot = new Set(dirtyTopicIds);
      const shouldSaveEntry = entryDirty;
      const entrySnapshot = entry;
      const topicsSnapshot = topics;
      const screenshotsSnapshot = screenshotsByTopic;
      const now = new Date().toISOString();
      const savableTopics = topicsSnapshot.filter(
        (topic) =>
          dirtyIdsSnapshot.has(topic.id) &&
          (hasSavableContent(topic) || (screenshotsSnapshot[topic.id]?.length ?? 0) > 0),
      );
      const writes: Promise<unknown>[] = [];

      if (shouldSaveEntry) {
        const updatedEntry = { ...entrySnapshot, updatedAt: now };
        writes.push(
          repositories.entries.save(updatedEntry).then(() => {
            if (editVersionRef.current === generationAtSave) {
              setEntry(updatedEntry);
            }
          }),
        );
      }
      writes.push(
        ...savableTopics.map((topic) =>
          repositories.topics.save({ ...topic, updatedAt: now }),
        ),
      );

      Promise.all(writes).then(
        () => {
          // Keep the URL in sync without remounting (router.replace would remount
          // via the App Router and wipe in-progress topic edits mid-save).
          if (!entryId) {
            window.history.replaceState(null, "", `/today?entry=${entrySnapshot.id}`);
          }
          if (editVersionRef.current !== generationAtSave) {
            // Newer edits arrived mid-flight (or a newer save already cleared dirty).
            // Re-mark the snapshot dirty so a follow-up save writes the latest state.
            setEntryDirty(true);
            setDirtyTopicIds((current) => {
              const next = new Set(current);
              for (const id of dirtyIdsSnapshot) next.add(id);
              return next;
            });
            setSaveState("saving");
            return;
          }
          setEntryDirty(false);
          setDirtyTopicIds(new Set());
          setSaveState("saved");
        },
        () => setSaveState("failed"),
      );
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [dirtyTopicIds, entry, entryDirty, entryId, loaded, repositories, screenshotsByTopic, topics]);

  function markEdited() {
    editVersionRef.current += 1;
    setSaveState("saving");
  }

  function updateEntry<K extends keyof Entry>(field: K, value: Entry[K]) {
    setEntry((current) => ({ ...current, [field]: value }));
    setEntryDirty(true);
    markEdited();
  }

  function addTopic() {
    const newTopic = createTopic(entry.id, topics.length);
    setTopics((current) => [...current, newTopic]);
    setScreenshotsByTopic((current) => ({ ...current, [newTopic.id]: [] }));
  }

  function updateTopic<K extends keyof Topic>(topicId: string, field: K, value: Topic[K]) {
    setTopics((current) =>
      current.map((topic) => (topic.id === topicId ? { ...topic, [field]: value } : topic)),
    );
    setDirtyTopicIds((current) => new Set(current).add(topicId));
    setEntryDirty(true);
    markEdited();
  }

  function moveTopic(topicId: string, direction: "up" | "down") {
    const index = topics.findIndex((topic) => topic.id === topicId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= topics.length) return;

    const reordered = [...topics];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const updated = reordered.map((topic, sortOrder) => ({ ...topic, sortOrder }));
    setTopics(updated);
    setDirtyTopicIds((current) => {
      const next = new Set(current);
      next.add(updated[index].id);
      next.add(updated[target].id);
      return next;
    });
    setEntryDirty(true);
    markEdited();
  }

  async function removeTopic(topicId: string) {
    await repositories.topics.remove(topicId);
    setTopics((current) => current.filter((topic) => topic.id !== topicId));
    setScreenshotsByTopic((current) => {
      const next = { ...current };
      delete next[topicId];
      return next;
    });
  }

  async function addScreenshot(topicId: string, file: File) {
    const evidence: DiaryScreenshot = {
      id: crypto.randomUUID(),
      topicId,
      blob: file,
      mimeType: file.type,
      caption: file.name,
      sortOrder: screenshotsByTopic[topicId]?.length ?? 0,
      createdAt: new Date().toISOString(),
    };
    const topic = topics.find((item) => item.id === topicId);
    const now = new Date().toISOString();
    const updatedEntry = { ...entry, updatedAt: now };
    await repositories.screenshots.save(evidence);
    // Persist entry + topic immediately so a blank topic with screenshots is not orphaned.
    await repositories.entries.save(updatedEntry);
    if (topic) {
      await repositories.topics.save({ ...topic, updatedAt: now });
    }
    setEntry(updatedEntry);
    if (!entryId) {
      window.history.replaceState(null, "", `/today?entry=${updatedEntry.id}`);
    }
    setScreenshotsByTopic((current) => ({
      ...current,
      [topicId]: [...(current[topicId] ?? []), evidence],
    }));
  }

  function captionScreenshot(topicId: string, id: string, caption: string) {
    setScreenshotsByTopic((current) => ({
      ...current,
      [topicId]: (current[topicId] ?? []).map((screenshot) => {
        if (screenshot.id !== id) return screenshot;
        const updated = { ...screenshot, caption };
        void repositories.screenshots.save(updated);
        return updated;
      }),
    }));
  }

  function moveScreenshot(topicId: string, id: string, direction: "up" | "down") {
    setScreenshotsByTopic((current) => {
      const list = current[topicId] ?? [];
      const index = list.findIndex((screenshot) => screenshot.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= list.length) return current;

      const reordered = [...list];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      const updated = reordered.map((screenshot, sortOrder) => ({ ...screenshot, sortOrder }));
      void Promise.all(updated.map(repositories.screenshots.save));
      return { ...current, [topicId]: updated };
    });
  }

  function removeScreenshot(topicId: string, id: string) {
    void repositories.screenshots.remove(id).then(() => {
      setScreenshotsByTopic((current) => {
        const list = (current[topicId] ?? [])
          .filter((screenshot) => screenshot.id !== id)
          .map((screenshot, sortOrder) => ({ ...screenshot, sortOrder }));
        void Promise.all(list.map(repositories.screenshots.save));
        return { ...current, [topicId]: list };
      });
    });
  }

  if (!loaded) return <p role="status">Opening today…</p>;

  if (projects.length === 0) {
    return (
      <main className="page">
        <EmptyState
          title="Create a project before starting today’s entry"
          description="A project gives today’s topics somewhere to accumulate."
          action={<Link className="button button--primary" href="/projects">Create a project</Link>}
        />
      </main>
    );
  }

  return (
    <main className="day-page">
      <div className="day-page__topbar">
        <span>{entry.entryDate}</span>
        <StatusMessage>
          {saveState === "saving" ? "Saving…" : null}
          {saveState === "saved" ? "Saved locally" : null}
          {saveState === "failed" ? "Couldn’t save — your latest changes are still on this screen." : null}
        </StatusMessage>
      </div>
      <div className="day-page__body">
        <Field id="entry-project" label="Project">
          <select
            id="entry-project"
            onChange={(event) => updateEntry("projectId", event.target.value)}
            value={entry.projectId}
          >
            <option value="">Choose a project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
        </Field>
        <Field id="entry-git-summary" label="Git summary" optional>
          <textarea
            id="entry-git-summary"
            onChange={(event) => updateEntry("gitSummary", event.target.value)}
            placeholder="Paste commits or a short change summary."
            value={entry.gitSummary}
          />
        </Field>
        <div className="day-page__topics">
          {topics.map((topic, index) => (
            <TopicCard
              index={index}
              key={topic.id}
              onAddScreenshot={(file) => addScreenshot(topic.id, file)}
              onCaptionScreenshot={(id, caption) => captionScreenshot(topic.id, id, caption)}
              onMove={(direction) => moveTopic(topic.id, direction)}
              onMoveScreenshot={(id, direction) => moveScreenshot(topic.id, id, direction)}
              onRemove={() => void removeTopic(topic.id)}
              onRemoveScreenshot={(id) => removeScreenshot(topic.id, id)}
              onUpdate={(field, value) => updateTopic(topic.id, field, value)}
              screenshots={screenshotsByTopic[topic.id] ?? []}
              topic={topic}
              topicCount={topics.length}
            />
          ))}
        </div>
        <Button type="button" onClick={addTopic}>Add topic</Button>
      </div>
    </main>
  );
}
