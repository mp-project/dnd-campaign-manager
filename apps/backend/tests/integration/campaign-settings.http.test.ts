import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { eq } from "drizzle-orm";

import { campaignMemberships, campaignSettings, campaigns, rulesets, userSettings, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { givePlan } from "#test/helpers/plans";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000005001",
  gm: "a0000000-0000-4000-8000-000000005001",
  editor: "a0000000-0000-4000-8000-000000005002",
  player: "a0000000-0000-4000-8000-000000005003",
  outsider: "a0000000-0000-4000-8000-000000005004",
  campaign: "c0000000-0000-4000-8000-000000005001",
} as const;

const as = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });
const GM = as(ID.gm);
const EDITOR = as(ID.editor);
const PLAYER = as(ID.player);
const OUTSIDER = as(ID.outsider);

describe("campaign settings and archive over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const { app, injectAs } = buildTestApp();

  const settingsUrl = `/api/v1/campaigns/${ID.campaign}/settings`;
  const read = (actor: TestActor) => injectAs(actor, { method: "GET", url: settingsUrl });
  const writeRules = (actor: TestActor, payload: object) =>
    injectAs(actor, { method: "PATCH", url: `${settingsUrl}/table-rules`, payload });

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DND_5E_IT_SETTINGS",
      name: "Ruleset",
      description: null,
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    });
    await db.insert(users).values(
      [ID.gm, ID.editor, ID.player, ID.outsider].map((id, index) => ({
        id,
        email: `${id}@example.test`,
        displayName: `User ${index}`,
        userTag: `user${index}#00500${index}`,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    // Owns more than one active campaign.
    await givePlan(db, ID.gm, "PRO");
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      rulesetId: ID.ruleset,
      name: "North Reach",
      slug: "north-reach",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  const settingsId = async () =>
    (await db.select({ id: campaignSettings.id }).from(campaignSettings).where(eq(campaignSettings.campaignId, ID.campaign)))[0]!.id;

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("gives every member the defaults until something is stored, and nobody else anything", async () => {
    for (const actor of [GM, EDITOR, PLAYER]) {
      const response = await read(actor);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        campaignId: ID.campaign,
        version: 0,
        tableRules: { houseRules: "", houseRulesHtml: "", lines: [], veils: [], safetyTools: [], notes: "" },
        playerRights: { shareNotes: true, changeHitPoints: true, manageInventory: true },
        units: { distance: "FEET", weight: "POUNDS" },
        contentFilter: { language: "de" },
        reputation: { enabled: false, sharePercent: 25 },
        party: { size: 4, level: 1 },
        progression: { mode: "XP", rollHitPoints: false },
        gameTable: { view: "BOOK" },
      });
    }
    expect((await read(OUTSIDER)).statusCode).toBe(404);
  });

  it("lets only the game master write the table rules, part by part, with the version", async () => {
    const first = await writeRules(GM, {
      houseRules: "**Critical hits** double the dice.\n\n<script>alert(1)</script>",
      safetyTools: ["X_CARD", "OPEN_DOOR"],
      lines: ["Harm to children"],
      expectedVersion: 0,
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().version).toBe(1);
    expect(first.json().tableRules.houseRulesHtml).toContain("<strong>Critical hits</strong>");
    expect(first.json().tableRules.houseRulesHtml).not.toContain("<script>");

    // A second first write (version 0) comes too late.
    expect((await writeRules(GM, { notes: "late", expectedVersion: 0 })).statusCode).toBe(412);

    const second = await writeRules(GM, { veils: ["Torture"], expectedVersion: 1 });
    expect(second.json().tableRules).toMatchObject({
      lines: ["Harm to children"],
      veils: ["Torture"],
      safetyTools: ["X_CARD", "OPEN_DOOR"],
    });

    // Every member reads them, players included.
    expect((await read(PLAYER)).json().tableRules.veils).toEqual(["Torture"]);

    for (const actor of [EDITOR, PLAYER]) {
      expect((await writeRules(actor, { notes: "mine", expectedVersion: 2 })).statusCode).toBe(403);
    }
    expect((await writeRules(OUTSIDER, { notes: "mine", expectedVersion: 2 })).statusCode).toBe(404);
  });

  it("lets only the game master change the player rights, apart from the table rules", async () => {
    const writeRights = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/player-rights`, payload });

    const first = await writeRights(GM, { shareNotes: false, expectedVersion: 0 });
    expect(first.statusCode).toBe(200);
    expect(first.json().playerRights).toEqual({ shareNotes: false, changeHitPoints: true, manageInventory: true });

    const rules = await writeRules(GM, { notes: "Be kind", expectedVersion: 1 });
    expect(rules.json().playerRights).toEqual({ shareNotes: false, changeHitPoints: true, manageInventory: true });
    // Players know their rights.
    expect((await read(PLAYER)).json().playerRights).toEqual({ shareNotes: false, changeHitPoints: true, manageInventory: true });

    for (const actor of [EDITOR, PLAYER]) {
      expect((await writeRights(actor, { shareNotes: true, expectedVersion: 2 })).statusCode).toBe(403);
    }
    expect((await writeRights(GM, { expectedVersion: 2 })).statusCode).toBe(400);
    expect((await writeRights(GM, { shareNotes: "yes", expectedVersion: 2 })).statusCode).toBe(400);
  });

  it("lets only the game master choose the units, which every member reads", async () => {
    const writeUnits = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/units`, payload });

    expect((await read(PLAYER)).json().units).toEqual({ distance: "FEET", weight: "POUNDS" });
    const first = await writeUnits(GM, { distance: "METRES", expectedVersion: 0 });
    expect(first.statusCode).toBe(200);
    expect(first.json().units).toEqual({ distance: "METRES", weight: "POUNDS" });
    expect((await read(PLAYER)).json().units).toEqual({ distance: "METRES", weight: "POUNDS" });

    for (const actor of [EDITOR, PLAYER]) {
      expect((await writeUnits(actor, { distance: "FEET", expectedVersion: 1 })).statusCode).toBe(403);
    }
    expect((await writeUnits(GM, { distance: "MILES", expectedVersion: 1 })).statusCode).toBe(400);
    expect((await writeUnits(GM, { expectedVersion: 1 })).statusCode).toBe(400);
    expect((await writeUnits(GM, { weight: "STONES", expectedVersion: 1 })).statusCode).toBe(400);
    // Another section keeps them.
    expect((await writeRules(GM, { notes: "Be kind", expectedVersion: 1 })).json().units).toEqual({ distance: "METRES", weight: "POUNDS" });
    // Each unit is chosen by itself.
    expect((await writeUnits(GM, { weight: "KILOGRAMS", expectedVersion: 2 })).json().units).toEqual({ distance: "METRES", weight: "KILOGRAMS" });
  });

  it("lets only the game master choose how the game table looks, a book until then", async () => {
    const write = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/game-table`, payload });

    expect((await read(EDITOR)).json().gameTable).toEqual({ view: "BOOK" });
    expect((await write(GM, { view: "SCROLL", expectedVersion: 0 })).json().gameTable).toEqual({ view: "SCROLL" });
    expect((await read(EDITOR)).json().gameTable).toEqual({ view: "SCROLL" });
    expect((await write(EDITOR, { view: "BOOK", expectedVersion: 1 })).statusCode).toBe(403);
    expect((await write(GM, { view: "SCROLLS", expectedVersion: 1 })).statusCode).toBe(400);
  });

  it("lets only the game master choose the language content lists start with, the owner's until then", async () => {
    const write = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/content-filter`, payload });

    expect((await read(PLAYER)).json().contentFilter).toEqual({ language: "de" });
    await db.insert(userSettings).values({ userId: ID.gm, locale: "en-GB", createdBy: ID.gm });
    expect((await read(PLAYER)).json().contentFilter).toEqual({ language: "en" });
    expect((await write(GM, { language: "de", expectedVersion: 0 })).json().contentFilter).toEqual({ language: "de" });
    expect((await read(PLAYER)).json().contentFilter).toEqual({ language: "de" });
    expect((await write(EDITOR, { language: "en", expectedVersion: 1 })).statusCode).toBe(403);
    expect((await write(GM, { language: "fr", expectedVersion: 1 })).statusCode).toBe(400);
    expect((await write(GM, { language: null, expectedVersion: 1 })).json().contentFilter).toEqual({ language: null });
  });

  it("lets only the game master name the group encounters are planned for, part by part", async () => {
    const writeParty = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/party`, payload });

    const first = await writeParty(GM, { level: 5, expectedVersion: 0 });
    expect(first.statusCode).toBe(200);
    expect(first.json().party).toEqual({ size: 4, level: 5 });
    expect((await writeParty(GM, { size: 3, expectedVersion: 1 })).json().party).toEqual({ size: 3, level: 5 });

    for (const actor of [EDITOR, PLAYER]) {
      expect((await writeParty(actor, { size: 5, expectedVersion: 2 })).statusCode).toBe(403);
    }
    for (const payload of [{ size: 0 }, { size: 11 }, { level: 21 }, { level: 2.5 }, {}]) {
      expect((await writeParty(GM, { ...payload, expectedVersion: 2 })).statusCode).toBe(400);
    }
  });

  it("lets only the game master decide how characters advance", async () => {
    const writeProgression = (actor: TestActor, payload: object) =>
      injectAs(actor, { method: "PATCH", url: `${settingsUrl}/progression`, payload });

    const first = await writeProgression(GM, { mode: "MILESTONE", expectedVersion: 0 });
    expect(first.statusCode).toBe(200);
    expect(first.json().progression).toEqual({ mode: "MILESTONE", rollHitPoints: false });

    for (const actor of [EDITOR, PLAYER]) {
      expect((await writeProgression(actor, { rollHitPoints: true, expectedVersion: 1 })).statusCode).toBe(403);
    }
    for (const payload of [{ mode: "LEVEL" }, { rollHitPoints: "yes" }, {}]) {
      expect((await writeProgression(GM, { ...payload, expectedVersion: 1 })).statusCode).toBe(400);
    }
  });

  it("refuses unknown or repeated safety tools and empty changes", async () => {
    for (const payload of [
      { safetyTools: ["VIBES"], expectedVersion: 0 },
      { safetyTools: ["X_CARD", "X_CARD"], expectedVersion: 0 },
      { expectedVersion: 0 },
    ]) {
      expect((await writeRules(GM, payload)).statusCode).toBe(400);
    }
  });

  it("archives a campaign apart from its status: out of the lists, read-only, restorable", async () => {
    const campaignUrl = `/api/v1/campaigns/${ID.campaign}`;
    const list = async (query = "") =>
      (await injectAs(GM, { method: "GET", url: `/api/v1/campaigns${query}` })).json().data.map((c: { id: string }) => c.id);

    // Only the game master archives; for everybody else the campaign is not theirs to manage.
    expect((await injectAs(PLAYER, { method: "DELETE", url: campaignUrl })).statusCode).toBe(404);
    expect((await injectAs(GM, { method: "POST", url: `${campaignUrl}/restore` })).statusCode).toBe(409);
    expect((await injectAs(GM, { method: "DELETE", url: campaignUrl })).statusCode).toBe(204);

    const archived = (await injectAs(GM, { method: "GET", url: campaignUrl })).json();
    expect(archived).toMatchObject({ status: "ACTIVE", archivedAt: expect.any(String) });
    expect(await list()).toEqual([]);
    expect(await list("?archived=true")).toEqual([ID.campaign]);
    expect((await writeRules(GM, { notes: "while archived", expectedVersion: 0 })).statusCode).toBe(409);

    expect((await injectAs(GM, { method: "POST", url: `${campaignUrl}/restore` })).statusCode).toBe(204);
    expect(await list()).toEqual([ID.campaign]);
    expect((await writeRules(GM, { notes: "back again", expectedVersion: 0 })).statusCode).toBe(200);
  });

  it("keeps the table rules of an archived campaign as they are, also through the history", async () => {
    await writeRules(GM, { notes: "first", expectedVersion: 0 });
    await writeRules(GM, { notes: "second", expectedVersion: 1 });
    const settingsRow = (await read(GM)).json();
    const history = await injectAs(GM, { method: "GET", url: `/api/v1/history/campaignSettings/${await settingsId()}` });
    const lastEvent = history.json().data[0].eventId as string;

    expect((await injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}` })).statusCode).toBe(204);
    expect((await injectAs(GM, { method: "POST", url: `/api/v1/history/events/${lastEvent}/revert`, payload: {} })).statusCode).toBe(409);
    expect(
      (await injectAs(GM, { method: "POST", url: `/api/v1/history/campaignSettings/${await settingsId()}/versions/1/restore`, payload: {} })).statusCode,
    ).toBe(409);
    expect((await read(GM)).json()).toEqual(settingsRow);
  });

  it("restores an archived campaign although another one took its slug: addresses count only the id", async () => {
    expect((await injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}` })).statusCode).toBe(204);
    const again = await injectAs(GM, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: { name: "North Reach", slug: "north-reach", rulesetId: ID.ruleset },
    });
    expect(again.statusCode).toBe(201);

    const restored = await injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/restore` });
    expect(restored.statusCode).toBe(204);
  });

  it("changes the game state with the status values", async () => {
    const current = (await injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}` })).json();
    const paused = await injectAs(GM, {
      method: "PATCH",
      url: `/api/v1/campaigns/${ID.campaign}`,
      payload: { status: "PAUSED", expectedVersion: current.version },
    });
    expect(paused.statusCode).toBe(200);
    expect((await injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}` })).json().status).toBe("PAUSED");
    expect(
      (
        await injectAs(GM, {
          method: "PATCH",
          url: `/api/v1/campaigns/${ID.campaign}`,
          payload: { status: "ARCHIVED", expectedVersion: current.version + 1 },
        })
      ).statusCode,
    ).toBe(400);
  });
});
