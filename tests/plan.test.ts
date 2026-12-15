import { describe, it, expect } from "vitest";
import { buildPlan } from "@/lib/learning";
import type { Lesson } from "@/lib/content";
import { AREA_IDS, LEVELS } from "@/lib/constants";

const mk = (area: string, level: string, n: number, prereq: string[] = []): Lesson => ({
  id: `${area}-${level[0]}${n}`, area, level, title: `${area} ${level} ${n}`, concept: "", examples: { general: "" }, try_it: "", pitfalls: [],
  prerequisites: prereq, needs_review: 0, date_published: null, version: 1, status: "active", release_id: null, updated_at: "",
});
const lessons = AREA_IDS.flatMap((a) => LEVELS.flatMap((l) => [mk(a, l, 1), mk(a, l, 2)]));
const scores = [
  { area: "verifying", score: 30, level: "foundation" as const },
  { area: "data", score: 38, level: "foundation" as const },
  { area: "prompting", score: 50, level: "practitioner" as const },
  { area: "tools", score: 60, level: "practitioner" as const },
  { area: "agents", score: 65, level: "practitioner" as const },
  { area: "workflow", score: 80, level: "advanced" as const },
];

describe("plan generator", () => {
  const plan = buildPlan({ lessons, mastered: new Set(), areaScores: scores, missedLessonReasons: new Map([["tools-p1", "High-volume classification cost"]]), newThisMonth: new Set() });
  it("builds 10 lessons", () => expect(plan.items.length).toBe(10));
  it("weakest area is about 40%", () => expect(plan.items.filter((i) => i.lesson.area === "verifying").length).toBe(4));
  it("never more than two in a row from the same area", () => {
    for (let i = 2; i < plan.items.length; i++) {
      const a = plan.items.slice(i - 2, i + 1).map((x) => x.lesson.area);
      expect(a[0] === a[1] && a[1] === a[2]).toBe(false);
    }
  });
  it("includes missed-question lessons with a reason", () => {
    const it = plan.items.find((i) => i.lesson.id === "tools-p1");
    expect(it?.reason).toBe("Because you missed: High-volume classification cost");
  });
  it("skips mastered lessons and never repeats them", () => {
    const all = new Set(lessons.map((l) => l.id));
    const p = buildPlan({ lessons, mastered: all, areaScores: scores, missedLessonReasons: new Map(), newThisMonth: new Set() });
    expect(p.items.length).toBe(0);
    expect(p.shortMessage).toBe("More lessons arrive with the monthly update.");
  });
  it("respects prerequisites (prereq placed earlier or mastered)", () => {
    const ls = lessons.map((l) => (l.id === "verifying-f2" ? { ...l, prerequisites: ["verifying-f1"] } : l));
    const p = buildPlan({ lessons: ls, mastered: new Set(), areaScores: scores, missedLessonReasons: new Map(), newThisMonth: new Set() });
    const ids = p.items.map((i) => i.lesson.id);
    if (ids.includes("verifying-f2")) expect(ids.indexOf("verifying-f1")).toBeLessThan(ids.indexOf("verifying-f2"));
  });
  it("falls back to next-level lessons when the current level is exhausted", () => {
    const mastered = new Set(lessons.filter((l) => scores.find((s) => s.area === l.area)!.level === l.level).map((l) => l.id));
    const p = buildPlan({ lessons, mastered, areaScores: scores, missedLessonReasons: new Map(), newThisMonth: new Set() });
    expect(p.items.length).toBe(10);
    expect(p.items.every((i) => !mastered.has(i.lesson.id))).toBe(true);
  });
});

describe("prerequisites below the user's level", () => {
  // Practitioner and Advanced lessons that require a Foundation lesson (as in the seed content).
  const ls = AREA_IDS.flatMap((a) => [
    mk(a, "foundation", 1), mk(a, "foundation", 2),
    mk(a, "practitioner", 1, [`${a}-f1`]), mk(a, "practitioner", 2, [`${a}-f1`]),
    mk(a, "advanced", 1, [`${a}-f2`]), mk(a, "advanced", 2, [`${a}-p1`]),
  ]);
  const at = (weak: string, weakLevel: "practitioner" | "advanced", score: number) =>
    AREA_IDS.map((a) => (a === weak ? { area: a, score, level: weakLevel } : { area: a, score: 80, level: "advanced" as const }));

  it("a Practitioner user gets their level's lessons even without the Foundation prerequisite", () => {
    const p = buildPlan({ lessons: ls, mastered: new Set(), areaScores: at("data", "practitioner", 60), missedLessonReasons: new Map(), newThisMonth: new Set() });
    const ids = p.items.map((i) => i.lesson.id);
    expect(ids).toContain("data-p1");
    expect(ids).toContain("data-p2");
    expect(p.items.filter((i) => i.lesson.area === "data").length).toBe(4);
  });
  it("an Advanced user gets Advanced lessons whose prerequisites are lower-level", () => {
    const p = buildPlan({ lessons: ls, mastered: new Set(), areaScores: at("workflow", "advanced", 72), missedLessonReasons: new Map(), newThisMonth: new Set() });
    const ids = p.items.map((i) => i.lesson.id);
    expect(ids).toContain("workflow-a1");
    expect(ids).toContain("workflow-a2");
  });
  it("still enforces a prerequisite at the user's own level", () => {
    const own = [...ls.filter((l) => l.area !== "tools"), mk("tools", "practitioner", 1), mk("tools", "practitioner", 2, ["tools-p1"])];
    const p = buildPlan({ lessons: own, mastered: new Set(), areaScores: at("tools", "practitioner", 50), missedLessonReasons: new Map(), newThisMonth: new Set() });
    const ids = p.items.map((i) => i.lesson.id);
    expect(ids.indexOf("tools-p1")).toBeLessThan(ids.indexOf("tools-p2"));
  });
});
