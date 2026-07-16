import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { screenshot, topic } from "@/test/fixtures";

import { TopicCard } from "./topic-card";

test("edits every topic field independently", async () => {
  const user = userEvent.setup();
  const onUpdate = vi.fn();
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={vi.fn()}
      onRemoveScreenshot={vi.fn()}
      onUpdate={onUpdate}
      screenshots={[]}
      topic={topic({ title: "", problem: "", wentWrong: "", learned: "", nextStep: "" })}
      topicCount={1}
    />,
  );

  await user.type(screen.getByLabelText("Topic 1 title"), "G");
  expect(onUpdate).toHaveBeenCalledWith("title", "G");

  await user.type(screen.getByLabelText("What problem was I solving?"), "P");
  expect(onUpdate).toHaveBeenCalledWith("problem", "P");

  await user.type(screen.getByLabelText("What went wrong / feels off?"), "W");
  expect(onUpdate).toHaveBeenCalledWith("wentWrong", "W");

  await user.type(screen.getByLabelText("What I learned"), "L");
  expect(onUpdate).toHaveBeenCalledWith("learned", "L");

  await user.type(screen.getByLabelText("Next step"), "N");
  expect(onUpdate).toHaveBeenCalledWith("nextStep", "N");
});

test("removes a topic immediately when it has no screenshots", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[]}
      topic={topic()}
      topicCount={1}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(onRemove).toHaveBeenCalled();
});

test("confirms before removing a topic that has screenshots", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[screenshot()]}
      topic={topic()}
      topicCount={1}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(window.confirm).toHaveBeenCalledWith(
    "Delete this topic and its screenshots? This cannot be undone.",
  );
  expect(onRemove).toHaveBeenCalled();
});

test("does not remove a topic with screenshots when the confirmation is declined", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(false);
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[screenshot()]}
      topic={topic()}
      topicCount={1}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(onRemove).not.toHaveBeenCalled();
});

test("moves a topic up and down with accessible controls", async () => {
  const user = userEvent.setup();
  const onMove = vi.fn();
  render(
    <TopicCard
      index={1}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={onMove}
      onMoveScreenshot={vi.fn()}
      onRemove={vi.fn()}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[]}
      topic={topic()}
      topicCount={3}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Move topic up" }));
  await user.click(screen.getByRole("button", { name: "Move topic down" }));

  expect(onMove).toHaveBeenCalledWith("up");
  expect(onMove).toHaveBeenCalledWith("down");
  expect(screen.getByRole("button", { name: "Move topic up" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Move topic down" })).toBeEnabled();
});

test("disables move up on the first topic and move down on the last", () => {
  const { rerender } = render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={vi.fn()}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[]}
      topic={topic()}
      topicCount={2}
    />,
  );

  expect(screen.getByRole("button", { name: "Move topic up" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Move topic down" })).toBeEnabled();

  rerender(
    <TopicCard
      index={1}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMove={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={vi.fn()}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[]}
      topic={topic()}
      topicCount={2}
    />,
  );

  expect(screen.getByRole("button", { name: "Move topic up" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Move topic down" })).toBeDisabled();
});
