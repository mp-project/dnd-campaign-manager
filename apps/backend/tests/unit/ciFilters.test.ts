import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../../../..");

/** The path patterns of one filter of the `changes` job (`<name>:` and its `- pattern` lines). */
function filterPatterns(name: string): string[] {
  const workflow = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${name}:`);
  const indent = lines[start]!.search(/\S/);
  const patterns: string[] = [];

  for (const line of lines.slice(start + 1)) {
    const own = line.search(/\S/);
    if (own < 0 || line.trim().startsWith("#")) continue;
    if (own <= indent) break;
    const pattern = /^\s*-\s+(\S+)/.exec(line)?.[1];
    if (pattern) patterns.push(pattern);
  }

  return patterns;
}

const covers = (pattern: string, path: string) =>
  pattern.endsWith("/**") ? path.startsWith(pattern.slice(0, -2)) : pattern === path;

/**
 * Pull requests run only the side they touch, so a file a side's checks read outside its own
 * workspace must start that side when it changes, or a change there merges unchecked.
 */
const READ_ACROSS: Record<string, readonly string[]> = {
  backend: [
    // realtime.contracts.test.ts, shortId.test.ts: the backend's copies match the package.
    "packages/contracts/src/realtime.ts",
    "packages/contracts/src/shortId.ts",
    // entitlements.test.ts: media limits within the scanner's stream limit.
    "deploy/files/clamav/clamd.conf",
  ],
  frontend: [
    // tests/unit/core/api/errors.test.ts: a text for every code the backend sends.
    "apps/backend/src/core/error/http/codes.ts",
    "apps/backend/src/core/storage/errors.ts",
    // tests/unit/modules/guides/rules.test.ts: the public tools' copy of the rules.
    "apps/backend/src/core/rules/encounterDifficulty.ts",
    "apps/backend/src/core/rules/vocabulary.ts",
    "apps/backend/src/modules/ruleset/defaults/DefaultRulesetData.ts",
    // Linted and checked by knip in the frontend-static job.
    "infra/cloudflare/posthog-relay/worker.js",
  ],
};

describe("CI path filters", () => {
  it.each(Object.entries(READ_ACROSS))("start the %s side for every file its checks read elsewhere", (side, paths) => {
    const patterns = filterPatterns(side);

    expect(patterns.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !patterns.some((pattern) => covers(pattern, path)))).toEqual([]);
  });
});
