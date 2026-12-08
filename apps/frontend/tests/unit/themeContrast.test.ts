import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Contrast of the theme tokens (WCAG 2.2): text at least 4.5:1, field borders at least 3:1, each
 * against every parchment tone a field or text can sit on.
 */
const theme = readFileSync(join(import.meta.dirname, "../../src/styles/main.css"), "utf8");

function token(name: string): string {
  const match = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(theme);
  if (!match) throw new Error(`token --color-${name} missing`);
  return match[1]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const PARCHMENTS = ["parchment", "parchment-card", "parchment-sunk", "backdrop"];

describe("theme contrast", () => {
  it.each(["ink", "ink-2", "ink-3", "heading"])("text %s reaches 4.5:1 on every parchment", (text) => {
    for (const surface of PARCHMENTS) {
      expect(contrast(token(text), token(surface)), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("field borders reach 3:1 on every parchment", () => {
    for (const surface of PARCHMENTS) {
      expect(contrast(token("line-strong"), token(surface)), `line-strong on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the primary button's gold edge visible on navy (3:1)", () => {
    for (const surface of ["navy-950", "navy-900"]) {
      expect(contrast(token("gold"), token(surface)), `gold on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });
});
