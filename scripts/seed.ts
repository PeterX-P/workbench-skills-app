/**
 * Seed the database with launch content.
 *   npm run seed            -> import content/seed/*.json (idempotent; existing ids are updated)
 *   npm run seed -- --reset -> delete the database first
 *
 * Launch content goes into a published "Launch" release (the baseline). Items flagged needs_review
 * (including every mention of a real code or standard) stay out of the live bank until an admin approves them.
 * The December 2026 "What changed" post is created as a TEMPLATE in a draft release; it can't be published
 * until its placeholders are filled in.
 */
import fs from "node:fs";
import path from "node:path";
import { seedLaunchContent } from "../src/lib/seed";

const root = process.cwd();
if (process.argv.includes("--reset")) {
  const file = process.env.DATABASE_PATH || path.join(root, "data/app.db");
  for (const f of [file, file + "-wal", file + "-shm"]) if (fs.existsSync(f)) fs.unlinkSync(f);
  console.log("Deleted", file);
}
try {
  for (const w of seedLaunchContent(root, console.log)) console.warn("WARNING:", w);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
