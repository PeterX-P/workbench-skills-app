import TestRunner from "@/components/TestRunner";
import { currentUser } from "@/lib/auth";
import { AREA_IDS, FULL_TEST_LENGTH, RETAKE_LENGTH, areaName } from "@/lib/constants";
import { liveQuestions } from "@/lib/content";
import Link from "next/link";

export const metadata = { title: "AIQ test" };

export default async function TestPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area } = await searchParams;
  const user = await currentUser();
  const isRetake = !!area && AREA_IDS.includes(area as never);
  if (isRetake && !user) {
    return <div className="container"><div className="card empty"><h1>Sign in for area retakes</h1><p>Retakes update your saved score and learning plan.</p><Link className="btn btn-primary" href={`/signin?next=/test?area=${area}`}>Sign in</Link></div></div>;
  }
  if (!liveQuestions().length) {
    return <div className="container"><div className="card empty"><h1>The test isn&apos;t ready yet</h1><p>Questions are still being reviewed. Check back after the first monthly release.</p><Link className="btn" href="/whats-new">See what&apos;s coming</Link></div></div>;
  }
  return (
    <div className="container">
      <TestRunner kind={isRetake ? "retake" : "full"} area={isRetake ? area! : null} areaName={isRetake ? areaName(area!) : undefined} signedIn={!!user} total={isRetake ? RETAKE_LENGTH : FULL_TEST_LENGTH} />
    </div>
  );
}
