import { render, screen } from "@testing-library/react";

import RootLayout from "./layout";

test("renders the Dev Diary identity", () => {
  render(
    <RootLayout>
      <main>Today</main>
    </RootLayout>,
  );

  expect(screen.getByText("Dev Diary")).toBeInTheDocument();
});
