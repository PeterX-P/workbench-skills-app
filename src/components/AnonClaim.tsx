"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loadTest, clearTest } from "@/lib/anon-store";

/** After sign-in: attach a finished anonymous test to the account, and send new users to onboarding. */
export default function AnonClaim({ signedIn, needsOnboarding }: { signedIn: boolean; needsOnboarding: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const inFlight = useRef(false);
  useEffect(() => {
    if (!signedIn) return;
    if (needsOnboarding && !path.startsWith("/onboarding")) { router.replace(`/onboarding?next=${encodeURIComponent(path)}`); return; }
    const t = loadTest();
    if (!t || !t.finishedAt || t.kind !== "full" || t.owner !== "anon" || !t.token) return;
    // One claim at a time; the server also returns the same attempt if the same test is claimed twice.
    if (inFlight.current) return;
    inFlight.current = true;
    fetch("/api/test/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "full", answers: t.answers, token: t.token }) })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        // Keep the local copy unless the claim succeeded or can never succeed (expired or invalid).
        if (r.ok || r.status === 409 || r.status === 410) clearTest();
        if (r.ok && d.attemptId && (path === "/results" || path === "/plan" || path === "/")) router.replace(path === "/plan" ? "/plan" : `/results/${d.attemptId}`);
        router.refresh();
      })
      .catch(() => {})
      .finally(() => { inFlight.current = false; });
  }, [signedIn, needsOnboarding, path, router]);
  return null;
}
