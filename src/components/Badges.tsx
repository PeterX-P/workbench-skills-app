import type { Freshness } from "@/lib/scores";
const LABEL: Record<Freshness, string> = { current: "Current", aging: "Aging", stale: "Stale" };
const ICON: Record<Freshness, string> = { current: "●", aging: "◐", stale: "○" };
const TIP: Record<Freshness, string> = {
  current: "Taken after the latest monthly refresh",
  aging: "1–2 monthly refreshes old",
  stale: "3 or more monthly refreshes old",
};
export function FreshnessBadge({ f }: { f: Freshness | null }) {
  if (!f) return null;
  return <span className={`badge badge-${f}`} title={TIP[f]}><span aria-hidden>{ICON[f]}</span>{LABEL[f]}</span>;
}
export function LevelBadge({ level }: { level: string }) {
  return <span className="badge badge-neutral">{level.charAt(0).toUpperCase() + level.slice(1)}</span>;
}
export function NewBadge() { return <span className="badge badge-accent">New this month</span>; }
