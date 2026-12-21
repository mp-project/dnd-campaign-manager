import { beforeEach, describe, expect, it, vi } from "vitest";

import { forgetRecentLog, installRecentLog, noteRecent, recentLog } from "@/core/log/recentLog";

const messages = () => recentLog().map((entry) => entry.message);

beforeEach(forgetRecentLog);

describe("recent log", () => {
  it("removes tokens and mail addresses", () => {
    noteRecent("warn", "Bearer abc.def", "eyJhbGciOi.eyJzdWIi.c2ln", "lea@example.com");
    expect(messages()[0]).not.toMatch(/abc\.def|eyJ|lea@/);
  });

  it("keeps only the latest lines, each cut", () => {
    for (let index = 0; index < 250; index++) noteRecent("info", `line ${index}`);
    noteRecent("info", "x".repeat(5000));
    expect(recentLog()).toHaveLength(200);
    expect(messages()[0]).toBe("line 51");
    expect(messages().at(-1)).toHaveLength(1000);
  });

  it("notes objects by their first level only", () => {
    const loop: Record<string, unknown> = { name: "Ort", list: [1, 2] };
    loop.self = loop;
    noteRecent("info", loop);
    expect(messages()[0]).toBe("{ name: Ort, list: [2], self: {Object} }");
  });

  it("passes console lines on and survives values that throw", () => {
    const write = vi.fn();
    const target = { debug: write, log: write, info: write, warn: write, error: write } as unknown as Console;
    installRecentLog(target);
    target.error("kaputt", new Error("Fehler"));
    target.warn({
      get broken() {
        throw new Error("no");
      },
    });
    target.error("Faro\n", "retries exhausted");
    expect(write).toHaveBeenCalledTimes(3);
    expect(recentLog().map((entry) => entry.level)).toEqual(["error", "warn"]);
    expect(messages()[0]).toContain("kaputt Error: Fehler");
    expect(messages()[1]).toBe("[unreadable]");
  });
});
