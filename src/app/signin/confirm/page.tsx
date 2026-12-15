import { APP_NAME } from "@/lib/constants";

export const metadata = { title: "Confirm sign-in", robots: { index: false } };

/**
 * Sign-in links land here. Email security scanners open links automatically, so the link itself
 * changes nothing; the person signs in by pressing the button, which POSTs the token.
 */
export default async function ConfirmSignIn({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="container" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1>Sign in to {APP_NAME}</h1>
        {token ? (
          <form action="/api/auth/verify" method="post">
            <input type="hidden" name="token" value={token} />
            <button className="btn btn-primary btn-big" style={{ width: "100%" }}>Sign in</button>
            <p className="small muted" style={{ marginTop: 12 }}>This link works once and expires 30 minutes after it was sent.</p>
          </form>
        ) : (
          <div className="notice bad">This sign-in link is incomplete. Request a new one from the <a href="/signin">sign-in page</a>.</div>
        )}
      </div>
    </div>
  );
}
