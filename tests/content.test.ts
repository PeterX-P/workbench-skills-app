import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { quizVsTestSimilarity } from "@/lib/content";

type MCQ = { text: string; options: string[]; correct: number };
const dir = path.join(process.cwd(), "content/seed");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "posts.json");
const questions: (MCQ & { id: string })[] = [];
const quizzes: (MCQ & { key: string })[] = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  questions.push(...d.questions);
  for (const l of d.lessons) l.quiz.forEach((q: MCQ, i: number) => quizzes.push({ ...q, key: `${l.id}#${i + 1}` }));
}

/** How much the correct option stands out by length. */
function lengthTells(items: MCQ[]) {
  let longest = 0;
  const outliers: string[] = [];
  for (const q of items) {
    const c = q.options[q.correct].length;
    const others = q.options.filter((_, i) => i !== q.correct).map((o) => o.length);
    if (c > Math.max(...others)) longest++;
    if (c > 1.15 * Math.max(...others) || Math.min(...others) < 0.4 * c) outliers.push(q.text.slice(0, 60));
  }
  return { longestShare: longest / items.length, outliers };
}

describe("seed lessons", () => {
  it("each have a 4-question quiz (pass = 3 of 4)", () => {
    for (const f of files) for (const l of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).lessons) expect([l.id, l.quiz.length]).toEqual([l.id, 4]);
  });
});

describe("seed content: answer options don't give the answer away", () => {
  // Picking the longest option should do little better than chance (25%).
  it("test questions", () => {
    const r = lengthTells(questions);
    expect(r.outliers).toEqual([]);
    expect(r.longestShare).toBeLessThanOrEqual(0.35);
  });
  it("lesson quiz questions", () => {
    const r = lengthTells(quizzes);
    expect(r.outliers).toEqual([]);
    expect(r.longestShare).toBeLessThanOrEqual(0.35);
  });
});

describe("quiz vs test similarity check", () => {
  it("flags paraphrased scenarios found in the launch review", () => {
    // Pairs from the original seed: same scenario reworded, same fix.
    const pairs: [MCQ, MCQ][] = [
      [{ text: "Your team wants an AI assistant connected to the shared drive so it can answer questions about any project. What's the best first step?", options: ["Connect the whole drive; it's faster", "Ask the AI which folders it should access", "Connect it read-write", "Scope the connection to projects whose contracts and classification allow it, and add others only after checking"], correct: 3 },
       { text: "Your firm wants to connect its approved AI workspace to the company file server so engineers can ask questions across all projects. The file server includes projects for clients whose contracts restrict sharing data with third-party processors. What is the best plan?", options: ["Connect the whole server; the AI workspace is approved", "Connect project folders selectively, only where the client contract and data classification allow it, keep restricted projects out, and review the scope as projects are added", "Connect the whole server but tell engineers not to ask about restricted projects", "Don't connect anything, ever"], correct: 1 }],
      [{ text: "Some files use semicolons as separators and others use commas. What should a good script do?", options: ["Assume commas", "Skip the semicolon files without saying so", "Convert them all by hand first", "Detect the format per file, process it correctly, and log which format each file had"], correct: 3 },
       { text: "Your AI-written script summarizes 1,100 batch records from a reactor. You later learn 140 older records use a different column order. What is the most likely issue and fix?", options: ["The reactor got faster; no fix needed", "The script misread or silently skipped the older format; it should detect the format per file, validate expected columns and value ranges, and log records it couldn't process", "The average should be replaced with the median", "Delete the older records"], correct: 1 }],
      [{ text: "A parameter sweep of 60 simulation runs finishes much faster than expected. What should you check first?", options: ["Nothing; faster is better", "Whether your licence expired", "Whether the script changed mesh, solver or convergence settings from your baseline", "Whether the results are colorful"], correct: 2 },
       { text: "You asked an AI coding agent to speed up a batch of 80 finite-element runs. Peak stresses are now 8–15% lower. What should you do?", options: ["Accept the faster runs", "Ask the agent whether the results are still valid", "Average the old and new results", "Compare the solver, mesh and element settings to the baseline, and run a mesh-convergence check on a representative case before accepting any results"], correct: 3 }],
    ];
    for (const [quiz, test] of pairs) expect(quizVsTestSimilarity(quiz, test).warn).toBe(true);
  });

  // Pairs a reviewer read and judged to be different scenarios on the same concept (allowed).
  // A new warning on the seed content fails this test until someone rewrites the quiz or adds it here.
  const REVIEWED = new Set([
    "data-f1#2|q-data-03", "data-f2#2|q-data-09", "data-p2#2|q-data-04", "data-a1#2|q-data-10", "data-a1#3|q-data-09",
    "data-a1#3|q-data-10", "verifying-f1#1|q-verifying-02", "agents-p1#3|q-agents-03", "workflow-a2#1|q-workflow-08",
    "prompting-a2#3|q-prompting-09", "data-f1#4|q-data-03",
  ]);
  it("seed quizzes raise no unreviewed similarity warnings", () => {
    const warnings: string[] = [];
    for (const qq of quizzes) for (const t of questions) if (quizVsTestSimilarity(qq, t).warn) warnings.push(`${qq.key}|${t.id}`);
    expect(warnings.filter((w) => !REVIEWED.has(w))).toEqual([]);
    // Keep the reviewed list honest: drop entries that no longer warn.
    expect([...REVIEWED].filter((r) => !warnings.includes(r))).toEqual([]);
  });
});
