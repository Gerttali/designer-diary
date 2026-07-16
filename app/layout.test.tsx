import { render, screen } from "@testing-library/react";

import RootLayout from "./layout";

test("renders the Designer Diary identity", () => {
  render(
    <RootLayout>
      <main>Today</main>
    </RootLayout>,
  );

  expect(screen.getByText("Designer Diary")).toBeInTheDocument();
});
