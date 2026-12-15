import { describe, it, expect, afterEach } from "vitest";
import { devLoginLinksEnabled, appUrlIsLocal } from "@/lib/auth";

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });
const env = (v: Record<string, string | undefined>) => { for (const [k, x] of Object.entries(v)) { if (x === undefined) delete process.env[k]; else process.env[k] = x; } };

describe("dev sign-in links", () => {
  it("are off unless explicitly enabled", () => {
    env({ SMTP_URL: undefined, SHOW_DEV_LOGIN_LINK: undefined, APP_URL: "http://localhost:3000" });
    expect(devLoginLinksEnabled()).toBe(false);
  });
  it("are on for local testing with the flag", () => {
    env({ SMTP_URL: undefined, SHOW_DEV_LOGIN_LINK: "1", APP_URL: "http://localhost:3000" });
    expect(devLoginLinksEnabled()).toBe(true);
  });
  it("are off on a public URL even with the flag", () => {
    env({ SMTP_URL: undefined, SHOW_DEV_LOGIN_LINK: "1", APP_URL: "https://staging.example.com" });
    expect(appUrlIsLocal()).toBe(false);
    expect(devLoginLinksEnabled()).toBe(false);
  });
  it("are off when SMTP is configured", () => {
    env({ SMTP_URL: "smtp://x", SHOW_DEV_LOGIN_LINK: "1", APP_URL: "http://localhost:3000" });
    expect(devLoginLinksEnabled()).toBe(false);
  });
});

describe("safeNext", async () => {
  const { safeNext } = await import("@/lib/auth");
  it("keeps same-site paths", () => {
    expect(safeNext("/plan")).toBe("/plan");
    expect(safeNext("/library/p_1?posted=1#c-2")).toBe("/library/p_1?posted=1#c-2");
  });
  it("rejects anything that could leave the site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "evil.com", "/\tevil", "", null]) expect(safeNext(bad as string)).toBe("/");
  });
});
