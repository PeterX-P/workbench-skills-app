import { describe, it, expect } from "vitest";
import { computeStreak } from "@/lib/streak";
import { addDays } from "@/lib/time";

const run = (end: string, n: number, skip: number[] = []) =>
  Array.from({ length: n }, (_, i) => addDays(end, -i)).filter((_, i) => !skip.includes(i));

describe("streak", () => {
  it("counts consecutive days", () => expect(computeStreak(run("2026-12-14", 5), "2026-12-14")).toBe(5));
  it("today not done yet does not break it", () => expect(computeStreak(run("2026-12-13", 5), "2026-12-14")).toBe(5));
  it("one missed day in a week is allowed", () => expect(computeStreak(run("2026-12-14", 10, [3]), "2026-12-14")).toBe(9));
  it("two missed days within 7 days resets", () => expect(computeStreak(run("2026-12-14", 10, [2, 5]), "2026-12-14")).toBe(2));
  it("two misses more than 7 days apart are fine", () => expect(computeStreak(run("2026-12-14", 20, [2, 10]), "2026-12-14")).toBe(18));
  it("two missed days in a row resets to 0", () => expect(computeStreak(run("2026-12-11", 5), "2026-12-14")).toBe(0));
  it("empty", () => expect(computeStreak([], "2026-12-14")).toBe(0));
});
