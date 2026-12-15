import { requireAdmin } from "@/lib/auth";
import { listReleases } from "@/lib/releases";
import { importJson } from "../actions";
import AdminForm from "@/components/AdminForm";

export const metadata = { title: "Admin · Import" };

const EXAMPLE = `{
  "lessons": [{ "id": "verify-units-1", "area": "verifying", "level": "foundation", "title": "…", "concept": "…",
    "examples": { "general": "…", "mechanical": "…" }, "try_it": "…", "pitfalls": ["…"], "prerequisites": [],
    "needs_review": false, "quiz": [{ "text": "…", "options": ["…","…","…","…"], "correct": 0, "explanation": "…" }] }],
  "questions": [{ "id": "q-verify-01", "area": "verifying", "difficulty": -0.5, "disciplines": ["mechanical"], "topic": "…",
    "text": "…", "options": ["…","…","…","…"], "correct": 2, "explanation": "…", "linked_lesson_id": "verify-units-1", "needs_review": false }]
}`;

export default async function ImportPage() {
  await requireAdmin(); // checked here as well as in the layout, which Next.js may not re-run on navigation
  const drafts = listReleases().filter((r) => r.status === "draft");
  return (
    <div>
      <h1>Bulk import</h1>
      <p className="small muted">Imports questions and lessons (with quizzes) from JSON. Existing ids are updated and their version goes up. New items join the chosen draft release and go live when it is published. Import is all-or-nothing: any validation error stops it. Anything mentioning a real code or standard is flagged needs_review automatically.</p>
      <AdminForm action={importJson} submitLabel="Import">
        <label>Target release</label>
        <select name="release_id">{drafts.map((r) => <option key={r.id} value={r.id}>{r.title} (draft)</option>)}{!drafts.length && <option value="">New draft for this month</option>}</select>
        <label>JSON file</label><input type="file" name="file" accept="application/json,.json" />
        <label>…or paste JSON</label><textarea name="json" style={{ minHeight: 220, fontFamily: "var(--mono)" }} placeholder={EXAMPLE} />
      </AdminForm>
    </div>
  );
}
