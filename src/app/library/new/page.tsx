import { requireUser } from "@/lib/auth";
import PostForm from "@/components/PostForm";
import { LIMITS, approvedPostCount } from "@/lib/library";

export const metadata = { title: "Share a use case" };

export default async function NewPost({ searchParams }: { searchParams: Promise<{ draft?: string; discipline?: string; area?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const held = approvedPostCount(u.id) < LIMITS.heldFirstPosts;
  return (
    <div className="container">
      <h1>Share a use case</h1>
      {held && <p className="small muted">Your first {LIMITS.heldFirstPosts} posts are reviewed by an admin before they appear. That usually takes a day.</p>}
      <PostForm defaultDiscipline={sp.discipline || u.discipline || "general"} defaultArea={sp.area} fromDraft={sp.draft === "1"} />
    </div>
  );
}
