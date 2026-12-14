import { requireUser } from "@/lib/auth";
import { DISCIPLINES } from "@/lib/constants";
import { saveOnboarding } from "@/app/actions";
import TimezoneField from "@/components/TimezoneField";

export const metadata = { title: "Welcome" };

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await requireUser();
  const { next } = await searchParams;
  return (
    <div className="container" style={{ maxWidth: 560 }}>
      <div className="card">
        <h1>Welcome</h1>
        <p className="muted">Two quick questions so examples match your work.</p>
        <form action={saveOnboarding}>
          <input type="hidden" name="next" value={next && next.startsWith("/") ? next : "/plan"} />
          <TimezoneField />
          <label htmlFor="name">Display name <span className="hint">(shown on your posts and profile)</span></label>
          <input id="name" name="name" type="text" defaultValue={user.name ?? ""} maxLength={80} />
          <label htmlFor="discipline">Your discipline</label>
          <select id="discipline" name="discipline" required defaultValue={user.discipline ?? ""}>
            <option value="" disabled>Choose one</option>
            {DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <fieldset style={{ border: "none", padding: 0, margin: "16px 0 0" }}>
            <legend style={{ fontWeight: 600 }}>Email reminders <span className="hint">(change any time on your profile)</span></legend>
            <label className="check"><input type="checkbox" name="email_monthly" defaultChecked /> <span><strong>Monthly refresh</strong><br /><span className="hint">When new topics land and your score starts aging.</span></span></label>
            <label className="check"><input type="checkbox" name="email_weekly" /> <span><strong>Weekly digest</strong><br /><span className="hint">Top use cases in your discipline and your plan progress.</span></span></label>
            <label className="check"><input type="checkbox" name="email_review" /> <span><strong>Review reminder</strong><br /><span className="hint">Only on days you have reviews due and haven&apos;t visited yet.</span></span></label>
          </fieldset>
          <button className="btn btn-primary btn-big" style={{ marginTop: 16 }}>Continue</button>
        </form>
      </div>
    </div>
  );
}
