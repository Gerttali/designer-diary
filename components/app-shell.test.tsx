import { render, screen } from "@testing-library/react";

import { AppShell } from "./app-shell";

test("offers home, new entry and diary navigation", () => {
  render(<AppShell>Content</AppShell>);

  expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: "New entry" })).toHaveAttribute("href", "/new");
  expect(screen.getByRole("link", { name: "Diary" })).toHaveAttribute("href", "/diary");
  expect(screen.getAllByRole("link", { name: /Dev Diary/ })[0]).toHaveAttribute("href", "/");
});
