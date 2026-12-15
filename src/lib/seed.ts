import fs from "node:fs";
import path from "node:path";
import { getDb, nowIso } from "./db";
import { importContent, type LessonInput, type QuestionInput } from "./content";
import { ensureRelease, getChangelog, saveChangelog } from "./releases";

/** True when the database has no questions yet (a fresh preview instance). */
export function databaseIsEmpty(): boolean {
  return (getDb().prepare("SELECT COUNT(*) AS n FROM questions").get() as { n: number }).n === 0;
}

/**
 * Imports content/seed/*.json: launch lessons and questions in a published "Launch" release, example posts, and the
 * December 2026 "What changed" template in a draft release. Idempotent (existing ids are updated).
 * Returns warnings; throws if the import fails validation.
 */
export function seedLaunchContent(root = process.cwd(), log: (m: string) => void = () => {}): string[] {
  const db = getDb();
  const dir = path.join(root, "content/seed");
  const lessons: LessonInput[] = [], questions: QuestionInput[] = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "posts.json").sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    lessons.push(...(d.lessons || []));
    questions.push(...(d.questions || []));
  }

  // Launch release: the published baseline.
  const launch = ensureRelease("launch", "Launch content");
  if (launch.status !== "published") db.prepare("UPDATE releases SET status = 'published', published_at = ? WHERE id = ?").run(nowIso(), launch.id);

  const r = importContent({ lessons, questions }, { releaseId: launch.id, status: "active" });
  if (r.errors.length) throw new Error("Import failed:\n" + r.errors.join("\n"));
  log(`Imported ${r.lessons} lessons and ${r.questions} questions. Flagged needs_review: ${r.flagged.join(", ") || "none"}`);


  // Example use-case posts.
  const posts = JSON.parse(fs.readFileSync(path.join(dir, "posts.json"), "utf8"));
  const ins = db.prepare(`INSERT INTO posts (id, user_id, title, discipline, areas, task, tools, workflow, link, result, time_before_min, time_after_min, watch_out, affiliation_ok, no_proprietary_ok, is_example, status, created_at)
    VALUES (@id, NULL, @title, @discipline, @areas, @task, @tools, @workflow, NULL, @result, @time_before_min, @time_after_min, @watch_out, 1, 1, 1, 'published', @created_at)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, task=excluded.task, tools=excluded.tools, workflow=excluded.workflow, result=excluded.result, watch_out=excluded.watch_out`);
  for (const p of posts.posts) ins.run({ ...p, areas: JSON.stringify(p.areas), created_at: nowIso() });
  log(`Upserted ${posts.posts.length} example posts.`);

  // December 2026 "What changed" template in a draft release.
  const cl = posts.changelog;
  const dec = ensureRelease(cl.release_slug, "December 2026");
  if (!getChangelog(dec.id)) saveChangelog(dec.id, cl.title, cl.body, cl.featured_post_ids, false);
  log(`Draft release ${dec.title} has the "What changed" template (fill in placeholders before publishing).`);
  return r.warnings;
}
