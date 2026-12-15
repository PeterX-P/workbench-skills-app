"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Records a daily visit on client-side navigation (the root layout only runs on full page loads). */
export default function VisitPing() {
  const pathname = usePathname();
  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    try { if (sessionStorage.getItem("visit.day") === day) return; } catch {}
    fetch("/api/visit", { method: "POST" }).then(() => { try { sessionStorage.setItem("visit.day", day); } catch {} }).catch(() => {});
  }, [pathname]);
  return null;
}
