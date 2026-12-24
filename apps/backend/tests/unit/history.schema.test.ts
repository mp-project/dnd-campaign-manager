import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

import * as schema from "#core/db/schema";
import type { TrackedEntity } from "#core/history/types";
import { loadRegisteredEntities } from "#test/helpers/registeredEntities";

/** Tables that are not tracked, each with the reason. A new table must be added here or tracked. */
const UNTRACKED_TABLES: Record<string, string> = {
  // The history itself.
  entity_change_events: "Stores the history",
  entity_change_fields: "Stores the history",
  entity_history_horizons: "Stores the history",
  history_idempotency_keys: "Technical state of the history",
  character_states: "Live state at the table (hit points, conditions, resources), changed by delta commands many times a session; logs character.stateChanged",
  // Technical state without content.
  campaign_runtime_state: "Technical runtime state, unused so far",
  system_runtime_state: "Technical runtime state",
  event_outbox: "Events waiting for their durable handlers; deleted once relayed",
  notifications: "Letters belong to their recipient, who reads, files and deletes them",
  kept_campaigns: "An owner's choice which campaigns stay writable over the plan limit; a ranking, not campaign content",
  campaign_support_accesses: "A record of administrators opening campaigns for support; written once, never changed",
  account_sign_ins: "A record of sessions for the admin website's account activity; written once per session, never changed",
  subscriptions: "Set only by the operators' script (later payment webhooks), never through routes; every change is logged as subscription.changed",
  seasonal_theme_settings: "Set only by the admin website through the kernel, never through routes; every change is logged as seasonalTheme.changed",
  // Decided against: nothing worth restoring, and the row records its own course.
  media_files: "Nobody can edit a file; the status only records the course of the upload",
  media_uploads: "A running upload; nothing to restore",
  campaign_pictures: "Points at one of the campaign's files, like the files themselves; choosing again is the way back",
  media_variants: "Generated from the file and can be generated again",
  asset_references: "Derived from the stored content and rebuilt from it",
  campaign_invitations: "Nothing to restore; an expired invitation is sent again",
  content_shares: "A reveal, no content; an ended share is deleted",
  content_share_recipients: "Part of a share; deleted with it",
  storyline_section_positions: "Canvas layout only, last write wins",
  chronicle_entries: "The chronicle is itself the record of what happened; its sources keep their history, written entries carry a version",
  game_table_runs: "Live state of a running session: who is there, its pauses",
  game_table_visits: "The playthrough is itself the record of which scenes were played; corrected at the table, logs gameTable.changed",
  game_table_arrivals: "Where the characters went, one row per arrival; itself the record",
  session_reminders: "Which automatic reminders went out, a mark for the worker; no content",
  campaign_exports: "Export jobs and where their file lies; job state, no content",
  campaign_imports: "Import jobs, their file, preview and result; job state, no content",
  campaign_import_journal: "What an import wrote so far, so a run after a crash goes on; job state, gone with the import",
  asset_origins: "Where imported content came from first and which package's copy it is; bookkeeping of imports and updates",
  official_releases: "Frozen versions of a ruleset's official package, released by maintainers",
  content_installs: "Which packages a campaign took over and in which version; bookkeeping of imports and updates",
  marketplace_packages: "Marketplace listings; the versions are the record, decisions are logged",
  marketplace_package_versions: "Frozen package versions and their reviews; logged, never undone",
  feedback_reports: "Reports to the team; written once, then worked on only in the admin website",
  marketplace_reports: "Reports for the reviewers; written once, then marked as looked at",
  marketplace_adoptions: "Who adopted a package, for its counter; written once",
  session_responses: "Each participant's own answer, no content; a reset or leaving the session deletes it",
  // Part of another entity or fixed after creation.
  asset_rulesets: "Tracked as the list field `rulesetIds` of an asset",
  asset_tags: "Tracked as the list field `tagIds` of an asset",
  asset_families: "Read-only reference data",
  ruleset_level_progressions: "Only written together with a new ruleset, never changed",
  ruleset_spell_slot_progressions: "Only written together with a new ruleset, never changed",
  // Personal preferences; nobody else changes them.
  user_settings: "Personal preferences of the own account",
};

const allTables = Object.entries(schema).flatMap(([exportName, value]) =>
  is(value, PgTable) ? [{ exportName, tableName: getTableName(value) }] : [],
);

describe("history coverage", () => {
  let entities: readonly TrackedEntity[];
  let trackedTableNames: string[];

  beforeAll(async () => {
    entities = await loadRegisteredEntities();
    trackedTableNames = entities.map((entity) => getTableName(entity.table));
  });

  it("knows every table as tracked or as an exception with a reason", () => {
    const unknown = allTables
      .map((table) => table.tableName)
      .filter((name) => !trackedTableNames.includes(name) && !UNTRACKED_TABLES[name]);

    expect(unknown).toEqual([]);
  });

  it("has no exception for a tracked or removed table", () => {
    const tableNames: string[] = allTables.map((table) => table.tableName);
    const stale = Object.keys(UNTRACKED_TABLES).filter(
      (name) => trackedTableNames.includes(name) || !tableNames.includes(name),
    );

    expect(stale).toEqual([]);
  });

  it("forbids direct writes to every tracked table in the ESLint rule", () => {
    const config = readFileSync(resolve(process.cwd(), "../../eslint.config.js"), "utf8");
    const listed = config.match(/const TRACKED_TABLES = \[([^\]]*)\]/)?.[1] ?? "";
    const expected = allTables
      .filter((table) => trackedTableNames.includes(table.tableName))
      .map((table) => table.exportName)
      .sort();

    expect([...listed.matchAll(/"(\w+)"/g)].map((match) => match[1]).sort()).toEqual(expected);
  });

  it("never allows undoing fields that grant rights", () => {
    const rightsFields = { user: ["systemRole", "status"], campaignMembership: ["role", "status"] };

    for (const [type, fields] of Object.entries(rightsFields)) {
      const entity = entities.find((item) => item.type === type) as TrackedEntity;

      for (const field of fields) {
        expect(entity.fields[field as keyof typeof entity.fields]).toMatchObject({
          kind: "value",
          revertible: false,
        });
      }
    }
  });

  it("never stores a value of secrets and account data", () => {
    const user = entities.find((item) => item.type === "user") as TrackedEntity;
    const kindOf = (field: string) =>
      (user.fields as Record<string, { kind: string }>)[field]?.kind;

    expect(kindOf("clerkUserId")).toBe("ignore");
    expect(kindOf("email")).toBe("account");
    expect(kindOf("displayName")).toBe("account");
    expect(kindOf("username")).toBe("account");
  });

  it("denies everyone by default: every entity defines who may read", () => {
    for (const entity of entities) {
      expect(typeof entity.access.read).toBe("function");
    }
  });
});
