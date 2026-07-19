import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

vi.mock("next/font/google", () => {
  const createFont = () => ({
    className: "mock-font",
    style: { fontFamily: "mock-font" },
    variable: "--mock-font",
  });

  return {
    Source_Sans_3: createFont,
    Literata: createFont,
  };
});
