import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import AnonResults from "@/components/AnonResults";
import Link from "next/link";

export const metadata = { title: "Results" };

export default async function ResultsIndex() {
  const user = await currentUser();
  if (user) {
    const a = db.prepare("SELECT id FROM attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 1").get(user.id) as { id: string } | undefined;
    if (a) redirect(`/results/${a.id}`);
    return <div className="container"><AnonResults /></div>;
  }
  return <div className="container"><AnonResults /><p className="small muted">Already have an account? <Link href="/signin?next=/results">Sign in</Link> and your results will be attached to it.</p></div>;
}
