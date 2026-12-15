import { describe, expect, it } from "vitest";
import { likeEscape } from "@/lib/library";

describe("likeEscape", () => {
  it("escapes LIKE wildcards and the escape character", () => {
    expect(likeEscape("50%")).toBe("50\\%");
    expect(likeEscape("a_b")).toBe("a\\_b");
    expect(likeEscape("c:\\x")).toBe("c:\\\\x");
    expect(likeEscape("plain")).toBe("plain");
  });
});
