export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Workbench";
export const SCORE_NAME = "AIQ";

export const AREAS = [
  { id: "tools", name: "Choosing tools and models", short: "Tools & models" },
  { id: "prompting", name: "Prompting and context", short: "Prompting" },
  { id: "agents", name: "Agents and automation", short: "Agents" },
  { id: "verifying", name: "Verifying output", short: "Verifying output" },
  { id: "data", name: "Data, security and IP", short: "Data & IP" },
  { id: "workflow", name: "Workflow fit and payoff", short: "Workflow fit" },
] as const;
export type AreaId = (typeof AREAS)[number]["id"];
export const AREA_IDS = AREAS.map((a) => a.id) as AreaId[];
export const areaName = (id: string) => AREAS.find((a) => a.id === id)?.name ?? id;
export const areaShort = (id: string) => AREAS.find((a) => a.id === id)?.short ?? id;

export const DISCIPLINES = [
  { id: "mechanical", name: "Mechanical" },
  { id: "electrical", name: "Electrical" },
  { id: "civil", name: "Civil / structural" },
  { id: "chemical", name: "Chemical / process" },
  { id: "industrial", name: "Industrial / manufacturing" },
  { id: "aerospace", name: "Aerospace" },
  { id: "software", name: "Software" },
  { id: "general", name: "Other / general" },
] as const;
export type DisciplineId = (typeof DISCIPLINES)[number]["id"];
export const DISCIPLINE_IDS = DISCIPLINES.map((d) => d.id) as DisciplineId[];
export const disciplineName = (id: string) => DISCIPLINES.find((d) => d.id === id)?.name ?? id;

export const LEVELS = ["foundation", "practitioner", "advanced"] as const;
export type Level = (typeof LEVELS)[number];
export const levelName = (l: string) => l.charAt(0).toUpperCase() + l.slice(1);
export function levelForScore(score: number): Level {
  if (score <= 40) return "foundation";
  if (score <= 70) return "practitioner";
  return "advanced";
}

export const FULL_TEST_LENGTH = 20;
export const RETAKE_LENGTH = 5;
export const PLAN_SIZE = 10;
export const ANON_TTL_DAYS = 7;
export const OUTDATED_MONTHS = 6;
