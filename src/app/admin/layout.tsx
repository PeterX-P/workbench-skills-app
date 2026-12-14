import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="container wide">
      <nav className="tabs" style={{ marginTop: 16 }} aria-label="Admin">
        {[["/admin", "Overview"], ["/admin/questions", "Questions"], ["/admin/lessons", "Lessons"], ["/admin/import", "Import"], ["/admin/review", "Review queue"], ["/admin/releases", "Releases"], ["/admin/moderation", "Moderation"], ["/admin/metrics", "Metrics"], ["/admin/outbox", "Email outbox"]]
          .map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
      </nav>
      {children}
    </div>
  );
}
