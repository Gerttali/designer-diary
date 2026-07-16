import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { ScreenshotInput } from "./screenshot-input";

test("reports unsupported screenshot formats without calling persistence", async () => {
  const user = userEvent.setup({ applyAccept: false });
  const onAdd = vi.fn();
  render(<ScreenshotInput onAdd={onAdd} />);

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
  render(<ScreenshotInput onAdd={onAdd} />);
  const file = new File(["png"], "evidence.png", { type: "image/png" });

  await user.upload(screen.getByLabelText("Screenshots"), file);

  expect(onAdd).toHaveBeenCalledWith(file);
});
