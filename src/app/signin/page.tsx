import { APP_NAME } from "@/lib/constants";
import { appUrl, devLoginLinksEnabled, safeNext } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; sent?: string; error?: string; dev?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const devLink = devLoginLinksEnabled() && sp.dev?.startsWith(`${appUrl()}/signin/confirm?token=`) ? sp.dev : null;
  return (
    <div className="container" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1>Sign in to {APP_NAME}</h1>
        <p className="muted">Save your AIQ score, get your learning plan and share use cases. New here? Signing in creates your account.</p>
        {sp.sent ? (
          <div className="notice good">Check your email for a sign-in link. It expires in 30 minutes.
            {devLink && <div className="small" style={{ marginTop: 8 }}>Local testing (SHOW_DEV_LOGIN_LINK=1): <a href={devLink}>open sign-in link</a></div>}
          </div>
        ) : null}
        {sp.error === "expired" && <div className="notice bad">That link has expired or was already used. Request a new one.</div>}
        {sp.error === "rate" && <div className="notice bad">Too many sign-in links requested. Please wait an hour, or use the most recent link we sent.</div>}
        {sp.error === "email" && <div className="notice bad">Enter a valid email address.</div>}
        {sp.error === "google" && <div className="notice bad">Google sign-in isn&apos;t available right now. Use an email link instead.</div>}
        <form action="/api/auth/email" method="post">
          <input type="hidden" name="next" value={next} />
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" />
          <button className="btn btn-primary btn-big" style={{ marginTop: 12, width: "100%" }}>Email me a sign-in link</button>
        </form>
        <div style={{ textAlign: "center", margin: "12px 0" }} className="muted small">or</div>
        <a className="btn" style={{ width: "100%" }} href={`/api/auth/google?next=${encodeURIComponent(next)}`}>Continue with Google</a>
        <p className="small muted" style={{ marginTop: 16 }}>Took the test already? Your answers in this browser will be attached to your account.</p>
      </div>
    </div>
  );
}
