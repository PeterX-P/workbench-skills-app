"use client";
// Anonymous (and in-progress) test state lives in local storage so nothing is lost if the user signs in mid-test.
export type StoredAnswer = { qid: string; choice: number; ms: number; at: string };
// token: the server-signed list of issued questions; the server only accepts answers that match it.
export type StoredTest = { id: string; kind: "full" | "retake"; area: string | null; startedAt: string; answers: StoredAnswer[]; finishedAt?: string; owner: "anon" | "user"; token?: string };
const KEY = "aiq.test.v2"; // v1 tests had no server token and can't be finished
const TTL = 7 * 86400000;

export function loadTest(): StoredTest | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as StoredTest;
    if (Date.now() - new Date(t.startedAt).getTime() > TTL) { localStorage.removeItem(KEY); return null; }
    return t;
  } catch { return null; }
}
export function saveTest(t: StoredTest) { localStorage.setItem(KEY, JSON.stringify(t)); }
export function clearTest() { localStorage.removeItem(KEY); localStorage.removeItem("aiq.test.v1"); }
export function newTest(kind: "full" | "retake", area: string | null, owner: "anon" | "user"): StoredTest {
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return { id, kind, area, startedAt: new Date().toISOString(), answers: [], owner };
}
