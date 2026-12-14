import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { getPost, isOutdated, postComments, type CommentRow } from "@/lib/library";
import { areaName, disciplineName } from "@/lib/constants";
import { fmtDate } from "@/lib/time";
import { db } from "@/lib/db";
import Markdown from "@/components/Markdown";
import ReportButton from "@/components/ReportButton";
import CommentForm from "@/components/CommentForm";
import { markHelpful, react, deleteOwnPost } from "../actions";

const fmtMin = (m: number) => (m >= 120 ? `${+(m / 60).toFixed(1)} h` : `${+m.toFixed(1)} min`);

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string }> }) {
  const { id } = await params;
  const { posted } = await searchParams;
  const user = await currentUser();
  const p = getPost(id);
  if (!p || p.status === "removed") notFound();
  const isOwner = !!user && user.id === p.user_id;
  if (p.status !== "published" && !isOwner && !user?.is_admin) notFound();
  const comments = postComments(id);
  const mine = user ? (db.prepare("SELECT kind FROM reactions WHERE post_id = ? AND user_id = ?").get(id, user.id) as { kind: string } | undefined)?.kind : undefined;

  const renderThread = (parent: string | null, depth: number): React.ReactNode =>
    comments.filter((c) => c.parent_id === parent).map((c: CommentRow) => (
      <div key={c.id} id={`c-${c.id}`} className="comment" style={{ marginLeft: depth ? 4 : 0 }}>
        <div className="small muted"><Link href={`/u/${c.user_id}`}>{c.author_name || "Engineer"}</Link> · {fmtDate(c.created_at)} {c.helpful ? <span className="badge badge-current">Helpful</span> : null}</div>
        <div style={{ whiteSpace: "pre-wrap" }}>{c.body}</div>
        <div className="row small" style={{ marginTop: 4 }}>
          {isOwner && c.user_id !== user!.id && <form action={markHelpful.bind(null, c.id)}><button className="linkbtn small">{c.helpful ? "Unmark helpful" : "Mark helpful"}</button></form>}
          {user && <ReportButton type="comment" id={c.id} />}
        </div>
        {user && depth < 3 && <details className="small"><summary className="muted">Reply</summary><CommentForm postId={id} parentId={c.id} compact /></details>}
        {renderThread(c.id, depth + 1)}
      </div>
    ));

  return (
    <div className="container">
      {posted === "pending" && <div className="notice">Thanks. Your post is waiting for admin approval because it&apos;s one of your first two. You&apos;ll see it in the library once approved.</div>}
      {p.status === "pending" && posted !== "pending" && <div className="notice warn">Waiting for admin approval.</div>}
      <div className="row small muted" style={{ marginTop: 16 }}>
        {p.is_example ? <span className="badge badge-accent">Example</span> : null}
        {isOutdated(p) && <span className="badge badge-aging" title="Posted more than 6 months ago">May be outdated</span>}
        <span>{disciplineName(p.discipline)}</span><span>·</span><span>{fmtDate(p.created_at)}</span>
      </div>
      <h1 style={{ marginTop: 6 }}>{p.title}</h1>
      <p className="small muted">by {p.user_id ? <Link href={`/u/${p.user_id}`}>{p.author_name || "Engineer"}</Link> : "the team"} · {p.areas.map(areaName).join(", ")}</p>
      <div className="card"><div className="step-label">Task</div><p style={{ whiteSpace: "pre-wrap" }}>{p.task}</p>
        <div className="step-label">Tools and model or version</div><p>{p.tools}</p></div>
      <div className="card"><div className="step-label">Workflow or prompt</div><Markdown text={p.workflow} />{p.link && <p className="small">Link: <a href={p.link} rel="nofollow noopener ugc" target="_blank">{p.link}</a></p>}</div>
      <div className="card"><div className="step-label">Result</div><p style={{ whiteSpace: "pre-wrap" }}>{p.result}</p>
        {(p.time_before_min != null || p.time_after_min != null) && <p className="small"><strong>Time before:</strong> {p.time_before_min != null ? fmtMin(p.time_before_min) : "—"} · <strong>after:</strong> {p.time_after_min != null ? fmtMin(p.time_after_min) : "—"}</p>}
        <div className="step-label">What failed or what to watch out for</div><p style={{ whiteSpace: "pre-wrap" }}>{p.watch_out}</p></div>
      <div className="row">
        {user && p.status === "published" ? (
          <>
            <form action={react.bind(null, id, "worked")}><button className={`btn ${mine === "worked" ? "btn-primary" : ""}`}>Tried it — worked ({p.worked})</button></form>
            <form action={react.bind(null, id, "failed")}><button className={`btn ${mine === "failed" ? "btn-primary" : ""}`}>Tried it — didn&apos;t work ({p.failed})</button></form>
          </>
        ) : <span className="small muted">Tried it — worked: {p.worked} · didn&apos;t work: {p.failed} {!user && <>· <Link href={`/signin?next=/library/${id}`}>Sign in to react</Link></>}</span>}
        {user && <ReportButton type="post" id={id} />}
        {isOwner && <form action={deleteOwnPost.bind(null, id)}><button className="linkbtn small btn-danger">Delete my post</button></form>}
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Comments</h2>
        {comments.length ? renderThread(null, 0) : <p className="muted small">No comments yet. Tried it? Say what happened.</p>}
        {user && p.status === "published" ? <CommentForm postId={id} /> : !user ? <p className="small"><Link href={`/signin?next=/library/${id}`}>Sign in to comment</Link></p> : null}
      </div>
    </div>
  );
}
