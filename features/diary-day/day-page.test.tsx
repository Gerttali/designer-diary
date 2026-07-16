import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project, screenshot, topic } from "@/test/fixtures";

import { DayPage } from "./day-page";

function createRepositories(
  initialEntries: Entry[] = [],
  initialTopics: Topic[] = [],
  initialScreenshots: DiaryScreenshot[] = [],
) {
  const entries = [...initialEntries];
  const topics = [...initialTopics];
  const screenshots = [...initialScreenshots];
  const projects: Project[] = [project()];

  const repositories: RepositoryBundle = {
    projects: {
      save: async () => undefined,
      get: async (id) => projects.find((item) => item.id === id),
      list: async () => projects,
      archive: async () => undefined,
      remove: async () => undefined,
    },
    entries: {
      save: async (value) => {
        const index = entries.findIndex((item) => item.id === value.id);
        if (index >= 0) entries[index] = value;
        else entries.push(value);
      },
      get: async (id) => entries.find((item) => item.id === id),
      listAll: async () => entries,
      listByProject: async (projectId) =>
        entries.filter((item) => item.projectId === projectId),
      remove: async () => undefined,
    },
    topics: {
      save: async (value) => {
        const index = topics.findIndex((item) => item.id === value.id);
        if (index >= 0) topics[index] = value;
        else topics.push(value);
      },
      get: async (id) => topics.find((item) => item.id === id),
      listByEntry: async (entryId) =>
        topics
          .filter((item) => item.entryId === entryId)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      remove: async (id) => {
        const index = topics.findIndex((item) => item.id === id);
        if (index >= 0) topics.splice(index, 1);
      },
    },
    screenshots: {
      save: async (value) => {
        const index = screenshots.findIndex((item) => item.id === value.id);
        if (index >= 0) screenshots[index] = value;
        else screenshots.push(value);
      },
      listByTopic: async (topicId) =>
        screenshots
          .filter((item) => item.topicId === topicId)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      remove: async (id) => {
        const index = screenshots.findIndex((item) => item.id === id);
        if (index >= 0) screenshots.splice(index, 1);
      },
    },
    healthcheck: async () => undefined,
    deleteProject: async () => undefined,
    close: () => undefined,
  };

  return { entries, topics, screenshots, repositories };
}

test("adds two topics with independent fields and persists them after autosave", async () => {
  const user = userEvent.setup();
  const { entries, topics, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await user.selectOptions(await screen.findByLabelText("Project"), "project-1");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.click(screen.getByRole("button", { name: "Add topic" }));

  await user.type(screen.getByLabelText("Topic 1 title"), "Group sidebar cleanup");
  const problemFields = screen.getAllByLabelText("What problem was I solving?");
  await user.type(problemFields[0], "Sidebar turned into a management surface.");
  await user.type(screen.getByLabelText("Topic 2 title"), "4K scaling");

  await waitFor(() => expect(topics).toHaveLength(2));
  expect(
    topics.find((item) => item.title === "Group sidebar cleanup")?.problem,
  ).toBe("Sidebar turned into a management surface.");
  expect(topics.find((item) => item.title === "4K scaling")?.problem).toBe("");
  expect(entries).toHaveLength(1);
  expect(entries[0].projectId).toBe("project-1");
});

test("removes a topic immediately when it has no screenshots", async () => {
  const user = userEvent.setup();
  const { topics, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await screen.findByLabelText("Project");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.type(screen.getByLabelText("Topic 1 title"), "Group sidebar cleanup");
  await waitFor(() => expect(topics).toHaveLength(1));

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(screen.queryByLabelText("Topic 1 title")).not.toBeInTheDocument();
});

test("asks for a project before showing the day", async () => {
  const { repositories } = createRepositories();
  repositories.projects.list = async () => [];
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("heading", {
      name: "Create a project before starting today’s entry",
    }),
  ).toBeInTheDocument();
});

test("loads an existing day's topics without replacing their identity", async () => {
  const existingEntry: Entry = {
    id: "existing-entry",
    projectId: "project-1",
    entryDate: "2026-07-15",
    gitSummary: "",
    createdAt: "2026-07-15T18:00:00.000Z",
    updatedAt: "2026-07-15T18:00:00.000Z",
  };
  const existingTopic: Topic = {
    id: "existing-topic",
    entryId: "existing-entry",
    title: "Calendar sync flow",
    problem: "Needs proper confirmation states.",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder: 0,
    createdAt: "2026-07-15T18:05:00.000Z",
    updatedAt: "2026-07-15T18:05:00.000Z",
  };
  const { topics, repositories } = createRepositories([existingEntry], [existingTopic]);

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage entryId="existing-entry" />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Calendar sync flow")).toBeInTheDocument();
  await userEvent.setup().type(screen.getByLabelText("Topic 1 title"), " updates");

  await waitFor(() =>
    expect(topics.find((item) => item.id === "existing-topic")?.title).toBe(
      "Calendar sync flow updates",
    ),
  );
  expect(topics).toHaveLength(1);
});

test("persists a blank topic when a screenshot is attached", async () => {
  const user = userEvent.setup();
  const { entries, topics, screenshots, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await screen.findByLabelText("Project");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.upload(
    screen.getByLabelText("Screenshots"),
    new File(["png"], "evidence.png", { type: "image/png" }),
  );

  await waitFor(() => expect(screenshots).toHaveLength(1));
  expect(topics).toHaveLength(1);
  expect(topics[0].title).toBe("");
  expect(screenshots[0].topicId).toBe(topics[0].id);
  expect(entries).toHaveLength(1);
  expect(entries[0].id).toBe(topics[0].entryId);
});

test("autosave keeps the latest edits when typing continues mid-flight", async () => {
  const user = userEvent.setup();
  let releaseFirstSave!: () => void;
  const firstSaveGate = new Promise<void>((resolve) => {
    releaseFirstSave = resolve;
  });
  let saveCalls = 0;

  const { topics, repositories } = createRepositories();
  const originalSave = repositories.topics.save;
  repositories.topics.save = async (value) => {
    saveCalls += 1;
    if (saveCalls === 1) await firstSaveGate;
    await originalSave(value);
  };

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await user.selectOptions(await screen.findByLabelText("Project"), "project-1");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.type(screen.getByLabelText("Topic 1 title"), "Hello");

  await waitFor(() => expect(saveCalls).toBe(1));
  await user.type(screen.getByLabelText("Topic 1 title"), " world");
  releaseFirstSave();

  await waitFor(() =>
    expect(topics.find((item) => item.title === "Hello world")).toBeTruthy(),
  );
  expect(topics).toHaveLength(1);
});

test("reopens today's existing day shell without an entry id", async () => {
  const replaceState = vi.spyOn(window.history, "replaceState");
  const today = new Date().toISOString().slice(0, 10);
  const todaysEntry = entry({
    id: "today-entry",
    entryDate: today,
    updatedAt: "2026-07-16T18:00:00.000Z",
  });
  const todaysTopic = topic({
    id: "today-topic",
    entryId: "today-entry",
    title: "Morning layout pass",
  });
  const { repositories } = createRepositories([todaysEntry], [todaysTopic]);

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Morning layout pass")).toBeInTheDocument();
  expect(replaceState).toHaveBeenCalledWith(null, "", "/today?entry=today-entry");
});

test("reorders topics and persists updated sortOrder", async () => {
  const user = userEvent.setup();
  const today = new Date().toISOString().slice(0, 10);
  const todaysEntry = entry({ id: "today-entry", entryDate: today });
  const first = topic({
    id: "topic-a",
    entryId: "today-entry",
    title: "First topic",
    sortOrder: 0,
  });
  const second = topic({
    id: "topic-b",
    entryId: "today-entry",
    title: "Second topic",
    sortOrder: 1,
  });
  const { topics, repositories } = createRepositories([todaysEntry], [first, second]);

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage entryId="today-entry" />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("First topic")).toBeInTheDocument();
  await user.click(screen.getAllByRole("button", { name: "Move topic down" })[0]);

  await waitFor(() => {
    expect(topics.find((item) => item.id === "topic-a")?.sortOrder).toBe(1);
    expect(topics.find((item) => item.id === "topic-b")?.sortOrder).toBe(0);
  });
  expect(screen.getByLabelText("Topic 1 title")).toHaveValue("Second topic");
  expect(screen.getByLabelText("Topic 2 title")).toHaveValue("First topic");
});

test("persists reorder for a screenshot-only blank topic", async () => {
  const user = userEvent.setup();
  const today = new Date().toISOString().slice(0, 10);
  const todaysEntry = entry({ id: "today-entry", entryDate: today });
  const blank = topic({
    id: "topic-blank",
    entryId: "today-entry",
    title: "",
    sortOrder: 0,
  });
  const titled = topic({
    id: "topic-titled",
    entryId: "today-entry",
    title: "Named topic",
    sortOrder: 1,
  });
  const { topics, repositories } = createRepositories(
    [todaysEntry],
    [blank, titled],
    [screenshot({ id: "shot-1", topicId: "topic-blank", sortOrder: 0 })],
  );

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage entryId="today-entry" />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Named topic")).toBeInTheDocument();
  await user.click(screen.getAllByRole("button", { name: "Move topic down" })[0]);

  await waitFor(() => {
    expect(topics.find((item) => item.id === "topic-blank")?.sortOrder).toBe(1);
    expect(topics.find((item) => item.id === "topic-titled")?.sortOrder).toBe(0);
  });
});

test("mirrors e2e: two topics with screenshot persist across reload load", async () => {
  const user = userEvent.setup();
  const { entries, topics, screenshots, repositories } = createRepositories();
  const { rerender } = render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await user.selectOptions(await screen.findByLabelText("Project"), "project-1");
  await user.type(screen.getByLabelText("Git summary"), "feat: improve profile and groups");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.type(screen.getByLabelText("Topic 1 title"), "Group sidebar cleanup");
  await user.type(
    screen.getByLabelText("What problem was I solving?"),
    "The group sidebar had turned into a management surface.",
  );
  await user.upload(
    screen.getByLabelText("Screenshots"),
    new File(["png"], "evidence.png", { type: "image/png" }),
  );
  await screen.findByLabelText("Caption for screenshot 1");

  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.type(screen.getByLabelText("Topic 2 title"), "4K scaling");

  await waitFor(() => expect(topics.filter((t) => t.title === "4K scaling")).toHaveLength(1), {
    timeout: 3000,
  });
  expect(topics).toHaveLength(2);
  expect(screenshots).toHaveLength(1);
  expect(entries).toHaveLength(1);

  const entryId = entries[0].id;
  rerender(
    <RepositoryProvider repositories={repositories}>
      <DayPage entryId={entryId} />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Group sidebar cleanup")).toBeInTheDocument();
  expect(screen.getByDisplayValue("4K scaling")).toBeInTheDocument();
});

