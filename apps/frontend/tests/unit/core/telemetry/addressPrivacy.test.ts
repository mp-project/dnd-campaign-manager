import { describe, expect, it } from "vitest";

import { scrubDeep } from "@/core/telemetry/addressPrivacy";

describe("scrubDeep", () => {
  it("scrubs addresses at any depth of a replay recording and leaves the original alone", () => {
    let node: Record<string, unknown> = { attributes: { href: "/k/2FpyDRzgdfhdJBMSuezPgH-elaria/welt?tab=1#x" } };
    const recording = { type: 4, data: { href: "https://app.example/k/2FpyDRzgdfhdJBMSuezPgH-elaria?token=abc" }, node };
    for (let depth = 0; depth < 40; depth += 1) node = { childNodes: [node] };
    const deep = { type: 2, data: { node } };

    expect(scrubDeep(recording).data.href).toBe("https://app.example/k/2FpyDRzgdfhdJBMSuezPgH");
    expect(JSON.stringify(scrubDeep(deep))).toContain('"href":"/k/2FpyDRzgdfhdJBMSuezPgH/welt"');
    expect(recording.data.href).toContain("token=abc");
    expect(scrubDeep(3)).toBe(3);
  });
});
