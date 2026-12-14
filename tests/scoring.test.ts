import { describe, it, expect } from "vitest";
import { estimateEAP, thetaToScore, selectNextItem, fullTestAreaSequence, compareRetake, seToPoints } from "@/lib/scoring";

describe("scoring", () => {
  it("prior only gives theta 0, SE near 1.5 (truncated grid)", () => {
    const e = estimateEAP([]);
    expect(Math.abs(e.theta)).toBeLessThan(1e-9);
    expect(e.se).toBeGreaterThan(1.2);
    expect(e.se).toBeLessThan(1.5);
  });
  it("all correct on hard items can reach Advanced (>70)", () => {
    const e = estimateEAP([{ difficulty: 1, correct: true }, { difficulty: 1.5, correct: true }, { difficulty: 2, correct: true }]);
    expect(thetaToScore(e.theta)).toBeGreaterThan(70);
  });
  it("all wrong on easy items lands in Foundation (<=40)", () => {
    const e = estimateEAP([{ difficulty: -1, correct: false }, { difficulty: -1.5, correct: false }, { difficulty: 0, correct: false }]);
    expect(thetaToScore(e.theta)).toBeLessThanOrEqual(40);
  });
  it("score clamps to 0-100", () => {
    expect(thetaToScore(5)).toBe(100);
    expect(thetaToScore(-5)).toBe(0);
    expect(thetaToScore(0)).toBe(50);
    expect(seToPoints(1)).toBe(16.7);
  });
  it("selects unseen first, closest difficulty", () => {
    const now = new Date("2026-12-14");
    const items = [
      { id: "a", difficulty: 0.1, lastSeenAt: "2026-12-01" },
      { id: "b", difficulty: 1.5, lastSeenAt: null },
      { id: "c", difficulty: -0.5, lastSeenAt: null },
    ];
    expect(selectNextItem(items, 0, new Set(), now)?.id).toBe("c");
    expect(selectNextItem(items, 0, new Set(["b", "c"]), now)).toBeNull(); // "a" seen < 60 days ago
    const old = [{ id: "x", difficulty: 0, lastSeenAt: "2026-08-01" }, { id: "y", difficulty: 0, lastSeenAt: "2026-06-01" }];
    expect(selectNextItem(old, 0, new Set(), now)?.id).toBe("y");
  });
  it("full test sequence: 20 items, 3-4 per area, no back-to-back repeats", () => {
    const areas = ["a", "b", "c", "d", "e", "f"];
    for (const seed of ["s1", "s2", "s3", "x"]) {
      const seq = fullTestAreaSequence(areas, 20, seed);
      expect(seq.length).toBe(20);
      for (const a of areas) { const n = seq.filter((s) => s === a).length; expect(n >= 3 && n <= 4).toBe(true); }
      for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    }
  });
  it("retake comparison treats small changes as noise", () => {
    expect(compareRetake({ score: 34, sePoints: 15 }, { score: 38, sePoints: 14 }).verdict).toBe("same");
    expect(compareRetake({ score: 34, sePoints: 15 }, { score: 52, sePoints: 14 }).verdict).toBe("up");
  });
});
