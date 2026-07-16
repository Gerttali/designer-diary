import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { screenshot } from "@/test/fixtures";

import { ScreenshotInput } from "./screenshot-input";

test("reports unsupported screenshot formats without calling persistence", async () => {
  const user = userEvent.setup({ applyAccept: false });
  const onAdd = vi.fn();
  render(
    <ScreenshotInput
      onAdd={onAdd}
      onCaption={vi.fn()}
      onMove={vi.fn()}
      onRemove={vi.fn()}
      screenshots={[]}
    />,
  );

  await user.upload(
    screen.getByLabelText("Screenshots"),
    new File(["gif"], "evidence.gif", { type: "image/gif" }),
  );

  expect(
    await screen.findByText("Choose a JPEG, PNG, or WebP image."),
  ).toBeInTheDocument();
  expect(onAdd).not.toHaveBeenCalled();
});

test("passes prepared screenshot evidence to persistence", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn(async () => undefined);
  render(
    <ScreenshotInput
      onAdd={onAdd}
      onCaption={vi.fn()}
      onMove={vi.fn()}
      onRemove={vi.fn()}
      screenshots={[]}
    />,
  );
  const file = new File(["png"], "evidence.png", { type: "image/png" });

  await user.upload(screen.getByLabelText("Screenshots"), file);

  expect(onAdd).toHaveBeenCalledWith(file);
});

test("edits, reorders, and removes persisted screenshot evidence", async () => {
  const user = userEvent.setup();
  const onCaption = vi.fn();
  const onMove = vi.fn();
  const onRemove = vi.fn();
  render(
    <ScreenshotInput
      onAdd={vi.fn()}
      onCaption={onCaption}
      onMove={onMove}
      onRemove={onRemove}
      screenshots={[
        screenshot({ caption: "Profile screen" }),
        screenshot({ id: "screenshot-2", caption: "Groups screen", sortOrder: 1 }),
      ]}
    />,
  );

  const caption = screen.getByLabelText("Caption for screenshot 1");
  fireEvent.change(caption, { target: { value: "Updated profile screen" } });
  await user.click(screen.getByRole("button", { name: "Move screenshot 1 down" }));
  await user.click(screen.getByRole("button", { name: "Remove screenshot 1" }));

  expect(onCaption).toHaveBeenLastCalledWith("screenshot-1", "Updated profile screen");
  expect(onMove).toHaveBeenCalledWith("screenshot-1", "down");
  expect(onRemove).toHaveBeenCalledWith("screenshot-1");
});
