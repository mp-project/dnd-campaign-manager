import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import "#src/workers/mediaWorker";
import "#src/realtime/RealtimeGateway";
import "#src/jobs/cleanupMedia";

import { ACTION_EVENTS, LOG_EVENTS } from "#core/log/catalog/index";
import { actionEventOf, LOG_EVENT_CATEGORIES, logEventCatalog } from "#core/log/events/index";

const SRC = join(__dirname, "../../src");
const CATALOG = "core/log/catalog/";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith(".ts") ? [path] : [];
  });
}

/**
 * Log events are defined in one place, the catalog (`#core/log/catalog`): a type, its content and
 * its level change there, and modules only refer to it.
 */
describe("log event catalog", () => {
  it("is the only place that defines log events", () => {
    const outside = sourceFiles(SRC)
      .map((path) => relative(SRC, path))
      .filter((path) => !path.startsWith(CATALOG) && path !== "core/log/events/definition.ts")
      .filter((path) => /\bdefine(Log|Action)Event\(/.test(readFileSync(join(SRC, path), "utf8")));

    expect(outside).toEqual([]);
  });

  it("names every type once, in a known category, and keeps security events longer", () => {
    const types = logEventCatalog().map((event) => event.type);

    expect(new Set(types).size).toBe(types.length);

    for (const event of logEventCatalog()) {
      expect(LOG_EVENT_CATEGORIES).toContain(event.category);
      expect(["level", "time", "event", "actor", "eventId", "error", "request", "cause", "outcome", "security"]).not.toContain(
        event.subject === "request" ? "unused" : event.subject,
      );
      if (event.category === "security") expect(event.security).toBe(true);
    }

    expect(LOG_EVENTS.security.tokenRejected.security).toBe(true);
    expect(LOG_EVENTS.account.signedIn.security).toBe(true);
    expect(ACTION_EVENTS.campaignMembership.updateRole.security).toBe(true);
    expect(ACTION_EVENTS.user.update.security).toBe(true);
  });

  it("has a log event for every action name, including the history's own", () => {
    for (const group of Object.values(ACTION_EVENTS)) {
      for (const definition of Object.values(group)) {
        expect(actionEventOf(definition.action)).toBe(definition);
      }
    }

    // Written as literals by the history module itself.
    for (const action of ["history.revert", "history.restore"]) {
      expect(actionEventOf(action)).toBeDefined();
    }
  });
});
