import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { rulesets, users } from "#core/db/schema";
import { accountChanges } from "#test/helpers/accountChanges";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { captureLogs } from "#test/helpers/logCapture";
import { fillCampaignsButOne } from "#test/helpers/plans";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const OWNER = { actorId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", systemRole: "USER" as const };
const RULESET_ID = "11111111-1111-4111-8111-111111111111";

describe("log lines of committed actions", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let logs: ReturnType<typeof captureLogs>;
  let session: ReturnType<typeof buildTestApp>;

  beforeAll(async () => {
    logs = captureLogs();
    session = buildTestApp({ logger: logs.logger });
    await session.app.ready();
  });

  beforeEach(async () => {
    logs.clear();

    await db.insert(rulesets).values({
      id: RULESET_ID,
      code: "DND_5E_IT_AUDIT",
      name: "D&D 5E IT",
      description: null,
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    });
    await db.insert(users).values({
      id: OWNER.actorId,
      email: "owner@example.test",
      displayName: "Owner",
      systemRole: "USER",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    });
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  const createCampaign = (slug: string) =>
    session.injectAs(OWNER, {
      method: "POST",
      url: "/api/v1/campaigns",
      payload: {
        name: "Die Schatten von Elaria",
        slug,
        description: "Geheime Notiz",
        rulesetId: RULESET_ID,
      },
    });

  type ActionLine = Record<string, unknown> & {
    event: string;
    actor: { id?: string; role?: string } | string;
    eventId: string;
    request?: string;
    security?: boolean;
  };
  // Start-up lines (`system.*`) and each session's first request, its sign-in, are covered
  // elsewhere.
  const events = () =>
    logs
      .lines()
      .filter(
        (line) => typeof line.event === "string" && !line.event.startsWith("system.") && line.event !== "account.signedIn",
      ) as unknown as ActionLine[];
  const line = (type: string) => events().find((entry) => entry.event === type);

  it("writes one line per action, with the main row and no values", async () => {
    const response = await createCampaign("schatten-von-elaria");

    expect(response.statusCode).toBe(201);

    const campaign = (response.json() as { id: string }).id;

    // Creating the campaign also writes the game master's membership: still one line.
    expect(events().map((entry) => entry.event)).toEqual(["campaign.created"]);
    expect(line("campaign.created")).toEqual({
      level: 30,
      time: expect.any(String),
      event: "campaign.created",
      actor: { id: OWNER.actorId, role: "USER" },
      eventId: expect.any(String),
      campaign: { id: campaign, version: 1 },
      request: expect.any(String),
    });
    expect(JSON.stringify(logs.lines())).not.toContain("Die Schatten von Elaria");
    expect(JSON.stringify(logs.lines())).not.toContain("Geheime Notiz");
  });

  it("names the changed fields, and undoing as history.reverted of the row", async () => {
    const created = (await createCampaign("schatten-undo")).json() as { id: string; version: number };
    const renamed = await session.injectAs(OWNER, {
      method: "PATCH",
      url: `/api/v1/campaigns/${created.id}`,
      payload: { expectedVersion: created.version, name: "Neuer Name" },
    });

    expect(renamed.statusCode).toBe(200);
    expect(line("campaign.updated")).toMatchObject({ campaign: { id: created.id, version: 2, fields: ["name", "slug"] } });

    const history = await session.injectAs(OWNER, {
      method: "GET",
      url: `/api/v1/history/campaign/${created.id}?field=name`,
    });
    const [latest] = history.json().data as { eventId: string; actionId: string; value: unknown }[];

    // The line's event id is the action's id in the history.
    expect(latest?.actionId).toBe(line("campaign.updated")?.eventId);

    const undone = await session.injectAs(OWNER, {
      method: "POST",
      url: `/api/v1/history/events/${latest?.eventId}/revert`,
      payload: {},
    });

    expect(undone.statusCode).toBeLessThan(300);
    expect(line("history.reverted")).toMatchObject({ campaign: { id: created.id, fields: ["name", "slug"] } });
    expect(JSON.stringify(line("history.reverted"))).not.toContain("Elaria");
  });

  it("keeps account changes by an administrator as security events, without values", async () => {
    const admin = { actorId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", systemRole: "ADMIN" as const };

    await db.insert(users).values({
      id: admin.actorId,
      email: "admin@example.test",
      displayName: "Admin",
      systemRole: "ADMIN",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    });

    await accountChanges(session.app).change(
      admin,
      OWNER.actorId,
      { displayName: "Geheimer Name", status: "DISABLED" },
      "user.update",
    );

    const user = line("user.updated");

    expect(user).toMatchObject({ actor: { id: admin.actorId, role: "ADMIN" }, security: true });
    expect((user?.user as { fields: string[] }).fields).toEqual(expect.arrayContaining(["displayName", "status"]));
    expect(JSON.stringify(user)).not.toContain("Geheimer Name");
  });

  it("writes no line for a rejected request", async () => {
    await fillCampaignsButOne(db, OWNER.actorId, RULESET_ID);
    expect((await createCampaign("doppelt")).statusCode).toBe(201);
    const before = events().length;

    const response = await createCampaign("doppelt");

    expect(response.statusCode).toBe(409);
    expect(events()).toHaveLength(before);
  });

  it("logs a campaign hidden from a non-member as a refused access, answering 404", async () => {
    const created = (await createCampaign("verborgen")).json() as { id: string };
    const stranger = { actorId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", systemRole: "USER" as const };

    await db.insert(users).values({
      id: stranger.actorId,
      email: "stranger@example.test",
      displayName: "Stranger",
      systemRole: "USER",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    });

    const response = await session.injectAs(stranger, { method: "GET", url: `/api/v1/campaigns/${created.id}/notes` });

    expect(response.statusCode).toBe(404);
    expect(line("security.accessDenied")).toMatchObject({
      actor: { id: stranger.actorId },
      access: { status: 404, hidden: true, permission: "notes.read" },
      outcome: "denied",
      security: true,
    });
  });
});
