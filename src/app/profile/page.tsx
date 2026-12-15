import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { DISCIPLINES } from "@/lib/constants";
import { deleteAccount, saveProfile, signOut } from "@/app/actions";
import TimezoneField from "@/components/TimezoneField";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const u = await requireUser();
  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <div className="spread"><h1>Your profile</h1><Link href={`/u/${u.id}`} className="small">View public profile →</Link></div>
      <form action={saveProfile} className="card">
        <TimezoneField defaultValue={u.timezone} />
        <label htmlFor="name">Name</label>
        <input id="name" name="name" type="text" defaultValue={u.name ?? ""} maxLength={80} />
        <label htmlFor="discipline">Discipline <span className="hint">(personalizes lesson examples)</span></label>
        <select id="discipline" name="discipline" defaultValue={u.discipline ?? "general"}>{DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <label htmlFor="bio">Short bio <span className="hint">(optional, 280 characters)</span></label>
        <textarea id="bio" name="bio" maxLength={280} defaultValue={u.bio ?? ""} />
        <p className="small muted">Time zone: {u.timezone} (used for streaks and review due dates).</p>
        <h3>Email</h3>
        <label className="check"><input type="checkbox" name="email_monthly" defaultChecked={!!u.email_monthly} /> Monthly refresh</label>
        <label className="check"><input type="checkbox" name="email_weekly" defaultChecked={!!u.email_weekly} /> Weekly digest</label>
        <label className="check"><input type="checkbox" name="email_review" defaultChecked={!!u.email_review} /> Review reminder</label>
        <h3>Privacy</h3>
        <label className="check"><input type="checkbox" name="share_scores" defaultChecked={!!u.share_scores} /> Share my score card with anyone who has the link</label>
        <p className="small muted">Your scores are private by default. Your public profile shows contributions, lessons mastered, streak and score improvement, never your actual scores.</p>
        <button className="btn btn-primary" style={{ marginTop: 12 }}>Save</button>
      </form>
      <form action={signOut}><button className="btn">Sign out</button></form>
      <form action={deleteAccount} className="card" style={{ marginTop: 24 }}>
        <h3>Delete account</h3>
        <p className="small muted">Permanently deletes your account, scores, test history, plan, posts, comments, reactions and our record of emails sent to you. This can&apos;t be undone.</p>
        <label htmlFor="confirm">Type DELETE to confirm</label>
        <input id="confirm" name="confirm" type="text" autoComplete="off" />
        <button className="btn btn-danger" style={{ marginTop: 8 }}>Delete my account and data</button>
      </form>
    </div>
  );
}
