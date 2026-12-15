# Workbench (working name): AI skills for engineers

A free, mobile-first web app with three parts: a living, adaptive **AIQ** skills test (0–100, date-stamped), a personal learning plan of 5-minute lessons with spaced review, and a community use-case library. "Workbench" is a placeholder brand set by `NEXT_PUBLIC_APP_NAME`; "AIQ" is only the name of the score.

## Run it

```bash
npm install
cp .env.example .env.local        # set ADMIN_EMAILS to your email, and SHOW_DEV_LOGIN_LINK=1 to sign in without SMTP
npm run seed -- --reset           # creates data/app.db with the launch content
npm run dev                       # http://localhost:3000
npm test                          # scoring, streak and plan-generator unit tests
```

Without SMTP, emails go to the server console and **Admin › Email outbox**. Sign-in links are never stored in the outbox. A sign-in link opens a confirm page, and the token is only used when the person presses the button (so link scanners in mail systems can't burn it); requests are limited to 5 per email and 20 per IP an hour. For local testing, set `SHOW_DEV_LOGIN_LINK=1` (only honoured with no `SMTP_URL` and an `APP_URL` on localhost) to see the link on the sign-in page and in the console. Cron: `POST /api/cron/weekly` (weekly) and `POST /api/cron/review-reminders` (hourly; it also sends a batch of queued emails such as the monthly refresh), header `Authorization: Bearer $CRON_SECRET`. `POST /api/cron/email-queue` sends a batch on demand, e.g. right after publishing a release.

Stack: Next.js 16 (App Router) + TypeScript, SQLite (better-sqlite3), plain CSS with light/dark, nodemailer. Custom magic-link and Google OAuth sign-in.

## Where things live

| Concern | File |
|---|---|
| Schema | `src/lib/schema.sql` |
| Scoring (Rasch, grid EAP, selection, conversion) — the one swappable module | `src/lib/scoring.ts` |
| Test engine (stateless next-question, scoring, persistence) | `src/lib/test-engine.ts` |
| Freshness, new topics, history | `src/lib/scores.ts` |
| Plan generator, mastery, spaced review, retake offers | `src/lib/learning.ts` |
| Streaks | `src/lib/streak.ts` |
| Content import, validation, standards detection, similarity check | `src/lib/content.ts` |
| Releases, publish blockers, monthly email | `src/lib/releases.ts` |
| Library, spam limits | `src/lib/library.ts` |
| Metrics | `src/lib/metrics.ts` |
| Seed content (JSON, also importable from Admin › Import) | `content/seed/*.json` |

## Build summary and assumptions, by step

**1. Data model and admin import.** All content is structured data in SQLite. Admin can create/edit/retire questions and lessons (with per-discipline examples, quizzes, prerequisites) and bulk import JSON (all-or-nothing validation). Activating a question without a live linked lesson is blocked. Anything mentioning a real code or standard body is auto-flagged `needs_review`; flagged items stay out of the live bank until approved in the review queue. Saving or importing a lesson quiz runs a text-similarity check against every test question and warns on look-alikes. It compares both the whole question and the correct answers, because a reworded scenario usually keeps the same fix; it's a heuristic that asks an admin to look, not a block.
*Assumptions:* added a short `topic` field to questions (used in "Because you missed: …" and "new topics"). "Live" = status active **and** not needs_review. Editing content bumps its version and re-runs the standards check.

**2. Test engine and scoring.** Rasch model, grid EAP over −3…+3 (step 0.05), prior N(0, 1.5), SE = posterior SD, score = clamp(round(50 + 16.67θ)), SE in points stored. Selection: unseen first, then seen >60 days ago (least recent first), closest difficulty to θ, never repeated in a test. Full test = 20 questions, 3–4 per area, interleaved with no area twice in a row. Every response is logged with question version, difficulty at the time and time taken.
*Assumptions:* the server keeps no test session; the browser keeps answers in local storage and sends them each step (so anonymous progress survives sign-in). Each step also returns a server-signed token listing the questions actually issued, and scoring only accepts answers to those questions in that order, so a client can't pick its own questions or replay a test. The signing key is `TEST_TOKEN_SECRET`, or one generated and stored in the database if unset. Retakes select from a prior centred on the previous θ but score with a fresh N(0, 1.5) prior.

**3. Results and history.** Overall + six area bars with uncertainty brackets, a table view, "as of Month Year", freshness badges (Current / Aging / Stale by number of releases since), levels, missed questions with explanations and lesson links, the weakest-areas line, "Start my learning plan", score history line chart, and an opt-in shareable score card. Anonymous results are attached to the account on sign-in (within 7 days).

**4. Lessons, plan, review, retakes.** Lesson flow: concept → discipline example (general fallback) → Try it (with "Save as use-case draft") → pitfalls → 4-question check (pass with 3 of 4; fail shows explanations, then the recap, and a retry with questions and options reshuffled). Plan generator follows the spec's priority order, ~40% weakest area, max two in a row per area, prerequisites, fallbacks and the short-plan message. Spaced review at +1, +3, +7 days with a 3-question warm-up; wrong review resets to step 1. Retake offered when all lessons at the current level are mastered, 5+ lessons mastered since the last test, or new topics exist. Retake results show "about the same" when the change is under the larger SE.
*Assumptions:* to reach ~40% when only two current-level lessons exist in the weakest area, next-level lessons in that area are added. The launch release is the baseline and isn't tagged "new this month".

**5. Progress and streaks.** Per area: level, mastered/total at level, score + freshness, history chart. Streak counts active days in the user's time zone; one missed day per rolling 7 is forgiven, a second resets it; today isn't counted as missed until it's over.

**6. Use-case library and moderation.** Structured template with both required checkboxes and the redaction reminder; "Tried it — worked/didn't work" reactions; threaded comments (post authors can mark comments helpful, which feeds public profiles); filters, search, sort; "May be outdated" after 6 months; up to 3 related posts on each lesson. Report button on posts and comments, admin moderation queue, first 2 posts held, no links for accounts <24 h, 5 posts / 30 comments per day.

**7. "What changed", releases, emails.** Releases bundle questions, lessons, retirements and the post. Preview shows the post as users see it plus new/retired items; publishing is blocked by needs_review items, unfilled `[placeholders]`, or questions whose lesson won't be live. Publishing activates content, inserts new lessons near the front of active plans and queues the monthly email (sent in batches by cron, retried on failure). Weekly digest and review reminder (sent from 5 pm local time, only when reviews are due and the user hasn't visited that day). One-click unsubscribe on every email.

**8. Metrics.** WAU (8 weeks), week-4 retention by signup cohort, % who posted, retake rate after each release, lesson pass rates (and first-try), plan completion, average change per area retake, per-question accuracy with too easy / too hard / possibly broken flags (≥20 responses), and bank health by difficulty band with the share of active users with <5 unseen questions left.

**Seed content.** 60 questions (10 per area, difficulty −1.9…+2.0, every discipline tagged ≥13 times, SI and US units), 36 lessons (2 per area per level, examples for general, mechanical, electrical, civil and software at minimum), 7 example posts (one per discipline), and the December 2026 "What changed" post as a template with placeholders in a draft release. Tools are described generically. The two fabricated-citation questions (`q-verifying-03`, `q-verifying-08`) name no real standard, state in the explanation that the clause is fabricated, and are flagged needs_review. No other seed item names a real code or standard.

*Content checks* (`tests/content.test.ts`, run with `npm test`): the correct option must not stand out by length (it may be the longest in at most 35% of questions, never by more than 15%, and no wrong option may be under 40% of its length), and every quiz/test similarity warning on the seed must be one a person has reviewed and listed as a different scenario. `npm run seed` prints those reviewed pairs as warnings; that is expected.

## Not built (out of scope)
Payments, native apps, DMs, feeds, following, public score leaderboards, AI grading of written answers.

## Private preview (Render)

`render.yaml` deploys a private preview on Render's free plan from branch `claude/project-thread-ndyhro`. With `PREVIEW_KEY` set, every page returns 404 until the browser opens `/preview/<PREVIEW_KEY>`, which unlocks the site for 90 days and signs in as a demo admin (`?as=guest` unlocks it signed out). `scripts/start-preview.sh` seeds the database at boot when it's missing; the free plan's disk is wiped on restart, so preview data is temporary. Without `PREVIEW_KEY` none of this is active.
