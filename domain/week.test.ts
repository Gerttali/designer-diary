import { expect, test } from "vitest";

import {
  addDays,
  formatISODate,
  mondayOf,
  parseISODate,
  shiftWeek,
  weekDays,
} from "./week";

test("mondayOf returns the Monday for a Sunday date", () => {
  // 2026-07-19 is Sunday
  expect(formatISODate(mondayOf(parseISODate("2026-07-19")))).toBe("2026-07-13");
});

test("mondayOf returns the same day when already Monday", () => {
  expect(formatISODate(mondayOf(parseISODate("2026-07-13")))).toBe("2026-07-13");
});

test("weekDays returns Mon–Sun ISO dates", () => {
  expect(weekDays(parseISODate("2026-07-13"))).toEqual([
    "2026-07-13",
    "2026-07-14",
    "2026-07-15",
    "2026-07-16",
    "2026-07-17",
    "2026-07-18",
    "2026-07-19",
  ]);
});

test("shiftWeek moves by seven days", () => {
  const monday = parseISODate("2026-07-13");
  expect(formatISODate(shiftWeek(monday, 1))).toBe("2026-07-20");
  expect(formatISODate(shiftWeek(monday, -1))).toBe("2026-07-06");
});

test("addDays preserves local calendar dates", () => {
  expect(formatISODate(addDays(parseISODate("2026-07-19"), 1))).toBe("2026-07-20");
});
