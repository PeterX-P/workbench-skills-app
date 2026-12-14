"use client";
import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "@/app/library/actions";
export default function CommentForm({ postId, parentId, compact }: { postId: string; parentId?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form action={action} ref={ref} style={{ marginTop: 8 }}>
      <input type="hidden" name="post_id" value={postId} />
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}
      <textarea name="body" required placeholder={parentId ? "Reply…" : "Add a comment: did you try it? What changed?"} style={{ minHeight: compact ? 60 : 90 }} />
      {state?.error && <div className="notice bad small">{state.error}</div>}
      <button className="btn btn-small" disabled={pending} style={{ marginTop: 6 }}>{parentId ? "Reply" : "Comment"}</button>
    </form>
  );
}
