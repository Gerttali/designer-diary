import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { project } from "@/test/fixtures";

import { DayPage } from "./day-page";

function createRepositories(
  initialEntries: Entry[] = [],
  initialTopics: Topic[] = [],
) {
  const entries = [...initialEntries];
  const topics = [...initialTopics];
  const screenshots: DiaryScreenshot[] = [];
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
        topics.filter((item) => item.entryId === entryId),
      remove: async (id) => {
        const index = topics.findIndex((item) => item.id === id);
        if (index >= 0) topics.splice(index, 1);
      },
    },
    screenshots: {
      save: async (value) => {
        screenshots.push(value);
      },
      listByTopic: async (topicId) =>
        screenshots.filter((item) => item.topicId === topicId),
      remove: async () => undefined,
    },
    healthcheck: async () => undefined,
    deleteProject: async () => undefined,
    close: () => undefined,
  };

  return { entries, topics, repositories };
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
    topics.find((topic) => topic.title === "Group sidebar cleanup")?.problem,
  ).toBe("Sidebar turned into a management surface.");
  expect(topics.find((topic) => topic.title === "4K scaling")?.problem).toBe("");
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
    expect(topics.find((topic) => topic.id === "existing-topic")?.title).toBe(
      "Calendar sync flow updates",
    ),
  );
  expect(topics).toHaveLength(1);
});
