import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { campaignInvitations, rulesets, subscriptions, users } from "#core/db/schema";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import type { Plan } from "#core/entitlements/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { InvalidateMessage } from "#core/realtime/messages";
import { appContainerOf } from "#src/app";
import {
  SUBSCRIPTIONS_MODULE_DEPENDENCIES,
  type SubscriptionsModuleDependencies,
} from "#src/modules/subscriptions/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000005101",
  gm: "a0000000-0000-4000-8000-000000005101",
  other: "a0000000-0000-4000-8000-000000005102",
} as const;

const GM: TestActor = { actorId: ID.gm, systemRole: "USER" };
const OTHER: TestActor = { actorId: ID.other, systemRole: "USER" };

type CampaignBody = { id: string; version: number; readOnly: string | null };
type Writable = { limit: number; campaigns: Array<{ campaignId: string; kept: boolean; readOnly: boolean }> };

describe("campaign limits of the plan over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const sent: Array<{ audience: unknown; message: InvalidateMessage }> = [];
  const { app, injectAs } = buildTestApp({
    publicPorts: {
      realtime: {
        invalidate: (audience, message) => {
          sent.push({ audience, message });
        },
        disconnectUser: () => undefined,
        leaveCampaign: () => undefined,
        close: async () => undefined,
      } as RealtimeBroker,
    },
  });

  const setPlan = (userId: string, plan: Plan) =>
    appContainerOf(app)
      .dependencies.require<SubscriptionsModuleDependencies>(SUBSCRIPTIONS_MODULE_DEPENDENCIES)
      .service.setPlan({ userId, plan, expiresAt: null });
  const create = (name: string, actor = GM) =>
    injectAs(actor, { method: "POST", url: "/api/v1/campaigns", payload: { name, rulesetId: ID.ruleset } });
  const createOk = async (name: string, actor = GM) => {
    const response = await create(name, actor);

    expect(response.statusCode).toBe(201);

    return response.json() as CampaignBody;
  };
  const get = async (campaignId: string) =>
    (await injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${campaignId}` })).json() as CampaignBody;
  const rename = async (campaignId: string, name: string) =>
    injectAs(GM, {
      method: "PATCH",
      url: `/api/v1/campaigns/${campaignId}`,
      payload: { expectedVersion: (await get(campaignId)).version, name },
    });
  const archive = (campaignId: string) => injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${campaignId}` });
  const restore = (campaignId: string) =>
    injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${campaignId}/restore` });
  const writeNote = (campaignId: string) =>
    injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${campaignId}/notes`,
      payload: { name: "Test note", category: "NOTE", content: "Text" },
    });
  const writable = async () => {
    const response = await injectAs(GM, { method: "GET", url: "/api/v1/me/writable-campaigns" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");

    return response.json() as Writable;
  };
  const choose = (campaignIds: string[], actor = GM) =>
    injectAs(actor, { method: "PUT", url: "/api/v1/me/writable-campaigns", payload: { campaignIds } });
  const readOnlyAnswer = (readOnly: string) => ({
    error: { code: "CONFLICT", details: { reason: "campaignReadOnly", readOnly } },
  });

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "DND_5E_IT_PLAN_LIMITS",
      name: "Ruleset",
      description: null,
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    });
    await db.insert(users).values([
      { id: ID.gm, email: "gm@example.test", displayName: "Mira", userTag: "mira#000101", status: "ACTIVE" },
      { id: ID.other, email: "other@example.test", displayName: "Tom", userTag: "tom#000102", status: "ACTIVE" },
    ]);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("allows one active campaign on Free, counts archived ones out and needs a place to restore one", async () => {
    const first = await createOk("First");
    const refused = await create("Second");

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { details: { reason: "campaignLimit", limit: 1 } } });

    expect((await archive(first.id)).statusCode).toBe(204);
    await createOk("Second");

    const restoring = await restore(first.id);

    expect(restoring.statusCode).toBe(409);
    expect(restoring.json()).toMatchObject({ error: { details: { reason: "campaignLimit", limit: 1 } } });

    const usage = (await injectAs(GM, { method: "GET", url: "/api/v1/me/subscription" })).json() as {
      entitlements: Array<{ key: string; value: number; used: number | null }>;
    };

    expect(usage.entitlements.find((entry) => entry.key === "campaigns.active")).toMatchObject({ value: 1, used: 1 });
  });

  it("makes campaigns beyond a smaller plan read-only, the oldest staying writable until the owner chooses", async () => {
    await setPlan(ID.gm, "PRO");
    const a = await createOk("Alpha");
    const b = await createOk("Beta");
    const c = await createOk("Gamma");

    await setPlan(ID.gm, "FREE");

    expect((await get(a.id)).readOnly).toBeNull();
    expect((await get(b.id)).readOnly).toBe("PLAN_LIMIT");
    const listed = (await injectAs(GM, { method: "GET", url: "/api/v1/campaigns" })).json().data as CampaignBody[];
    expect(Object.fromEntries(listed.map((campaign) => [campaign.id, campaign.readOnly]))).toEqual({
      [a.id]: null,
      [b.id]: "PLAN_LIMIT",
      [c.id]: "PLAN_LIMIT",
    });

    // Every module's writes are refused centrally; reading and checking still work.
    const renamed = await rename(b.id, "Beta II");
    expect(renamed.statusCode).toBe(409);
    expect(renamed.json()).toMatchObject(readOnlyAnswer("PLAN_LIMIT"));
    expect((await writeNote(b.id)).json()).toMatchObject(readOnlyAnswer("PLAN_LIMIT"));
    expect(
      (
        await injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${b.id}/assets/lookup`,
          payload: { ids: [randomUUID()] },
        })
      ).statusCode,
    ).toBe(200);
    expect((await writeNote(a.id)).statusCode).toBe(201);

    expect(await writable()).toEqual({
      limit: 1,
      campaigns: [
        { campaignId: a.id, name: "Alpha", kept: false, readOnly: false },
        { campaignId: b.id, name: "Beta", kept: false, readOnly: true },
        { campaignId: c.id, name: "Gamma", kept: false, readOnly: true },
      ],
    });

    // The owner keeps the newest one instead.
    const chosen = await choose([c.id]);
    expect(chosen.statusCode).toBe(200);
    expect((chosen.json() as Writable).campaigns[0]).toMatchObject({ campaignId: c.id, kept: true, readOnly: false });
    expect((await get(a.id)).readOnly).toBe("PLAN_LIMIT");
    expect((await rename(c.id, "Gamma II")).statusCode).toBe(200);
    expect((await rename(a.id, "Alpha II")).statusCode).toBe(409);

    expect((await choose([a.id, b.id])).json()).toMatchObject({ error: { details: { reason: "tooMany", limit: 1 } } });
    const foreign = await createOk("Not mine", OTHER);
    expect((await choose([foreign.id])).statusCode).toBe(404);

    // Archiving frees nothing here (the kept one stays), but it is allowed while read-only.
    expect((await archive(b.id)).statusCode).toBe(204);
    expect((await get(b.id)).readOnly).toBe("ARCHIVED");

    // A larger plan makes all of them writable again; nothing was lost.
    await setPlan(ID.gm, "PLUS");
    expect((await get(a.id)).readOnly).toBeNull();
    expect((await rename(a.id, "Alpha II")).statusCode).toBe(200);
  });

  it("tells the members of a campaign that became writable because another one was archived", async () => {
    await setPlan(ID.gm, "PRO");
    const a = await createOk("Alpha");
    const b = await createOk("Beta");

    await setPlan(ID.gm, "FREE");
    expect((await get(b.id)).readOnly).toBe("PLAN_LIMIT");

    sent.length = 0;
    expect((await archive(a.id)).statusCode).toBe(204);
    expect((await get(b.id)).readOnly).toBeNull();
    expect(sent).toContainEqual({
      audience: { kind: "campaignMembers", campaignId: b.id },
      message: { resource: "campaign", campaignId: b.id, ids: [b.id] },
    });
  });

  it("treats a plan that ran out by its date like a downgrade once the worker notices it", async () => {
    await appContainerOf(app)
      .dependencies.require<SubscriptionsModuleDependencies>(SUBSCRIPTIONS_MODULE_DEPENDENCIES)
      .service.setPlan({ userId: ID.gm, plan: "PRO", expiresAt: new Date(Date.now() + 60_000) });
    await createOk("Alpha");
    const b = await createOk("Beta");
    const invited = await injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${b.id}/invitations`,
      payload: { userTag: "tom#000102", role: "PLAYER" },
    });

    expect(invited.statusCode).toBe(201);

    await db.update(subscriptions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(subscriptions.userId, ID.gm));

    const expiry = appContainerOf(app).schedules.list().find((task) => task.name === "subscriptions.expiry");

    await expiry?.run(new Date());
    expect((await get(b.id)).readOnly).toBe("PLAN_LIMIT");
    expect((await db.select().from(campaignInvitations).where(eq(campaignInvitations.campaignId, b.id)))[0]?.status).toBe(
      "REVOKED",
    );

    // Announced once: a second run finds nothing to do.
    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, ID.gm));
    await expiry?.run(new Date());
    expect((await db.select().from(subscriptions).where(eq(subscriptions.userId, ID.gm)))[0]?.expiryAnnouncedAt).toEqual(
      row?.expiryAnnouncedAt,
    );
  });

  it("keeps archived campaigns read-only for every module and refuses undoing changes in them", async () => {
    const campaign = await createOk("Archive Me");

    expect((await rename(campaign.id, "Renamed")).statusCode).toBe(200);
    const note = await writeNote(campaign.id);
    expect(note.statusCode).toBe(201);
    const noteEvent = (
      await injectAs(GM, { method: "GET", url: `/api/v1/history/note/${(note.json() as { id: string }).id}` })
    ).json().data[0] as { eventId: string };

    expect((await archive(campaign.id)).statusCode).toBe(204);

    expect((await writeNote(campaign.id)).json()).toMatchObject(readOnlyAnswer("ARCHIVED"));
    // The generic asset routes carry no campaign in the path and check it themselves.
    const { assetId, assetVersion } = note.json() as { assetId: string; assetVersion: number };
    const archiveAsset = await injectAs(GM, { method: "DELETE", url: `/api/v1/assets/${assetId}?expectedVersion=${assetVersion}` });
    expect(archiveAsset.json()).toMatchObject(readOnlyAnswer("ARCHIVED"));
    const restoreAsset = await injectAs(GM, { method: "POST", url: `/api/v1/assets/${assetId}/restore`, payload: { expectedVersion: assetVersion } });
    expect(restoreAsset.json()).toMatchObject(readOnlyAnswer("ARCHIVED"));
    // Others learn nothing about the campaign.
    expect((await injectAs(OTHER, { method: "DELETE", url: `/api/v1/assets/${assetId}?expectedVersion=${assetVersion}` })).statusCode).toBe(404);
    const undone = await injectAs(GM, {
      method: "POST",
      url: `/api/v1/history/events/${noteEvent.eventId}/revert`,
      payload: {},
    });
    expect(undone.statusCode).toBe(409);
    expect(undone.json()).toMatchObject(readOnlyAnswer("ARCHIVED"));

    // Undoing the archiving brings the campaign back, but only into a free place.
    await createOk("Taking the place");
    const archiving = (
      await injectAs(GM, { method: "GET", url: `/api/v1/history/campaign/${campaign.id}` })
    ).json().data[0] as { eventId: string };
    const comeBack = await injectAs(GM, {
      method: "POST",
      url: `/api/v1/history/events/${archiving.eventId}/revert`,
      payload: {},
    });

    expect(comeBack.statusCode).toBe(409);
    expect(comeBack.json()).toMatchObject({ error: { details: { reason: "campaignLimit" } } });
  });
});
