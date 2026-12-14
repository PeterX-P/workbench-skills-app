"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loadTest, clearTest } from "@/lib/anon-store";

/** After sign-in: attach a finished anonymous test to the account, and send new users to onboarding. */
export default function AnonClaim({ signedIn, needsOnboarding }: { signedIn: boolean; needsOnboarding: boolean }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!signedIn) return;
    if (needsOnboarding && !path.startsWith("/onboarding")) { router.replace(`/onboarding?next=${encodeURIComponent(path)}`); return; }
    const t = loadTest();
    if (!t || !t.finishedAt || t.kind !== "full" || t.owner !== "anon") return;
    fetch("/api/test/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "full", seed: t.id, answers: t.answers, startedAt: t.startedAt, finishedAt: t.finishedAt }) })
      .then((r) => r.json())
      .then((d) => { clearTest(); if (d.attemptId && (path === "/results" || path === "/plan" || path === "/")) router.replace(path === "/plan" ? "/plan" : `/results/${d.attemptId}`); router.refresh(); })
      .catch(() => {});
  }, [signedIn, needsOnboarding, path, router]);
  return null;
}
