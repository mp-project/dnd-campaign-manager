import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import type { ResponseContentAppearancesDto } from "#src/modules/content-frame/domain/dto/ResponseContentAppearancesDto";
import type { ResponseContentFrameDto } from "#src/modules/content-frame/domain/dto/ResponseContentFrameDto";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  stranger: "a0000000-0000-4000-8000-000000000003",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  otherCampaign: "c0000000-0000-4000-8000-00000000000b",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });
const GM = actor(ID.gm);
const PLAYER = actor(ID.player);
const STRANGER = actor(ID.stranger);

type Created = { id: string; assetId: string; version: number; assetVersion: number };

describe("content frame", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url, ...(payload ? { payload } : {}) });

  async function ok<T>(response: { statusCode: number; json: () => unknown }, status = 200): Promise<T> {
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });
    return response.json() as T;
  }

  const create = async (path: string, payload: Record<string, unknown>) => ok<Created>(await request(GM, "POST", `${base}/${path}`, payload), 201);
  const share = async (assetId: string) => ok(await request(GM, "POST", `${base}/shares`, { assetId, audience: "ALL_PLAYERS" }), 201);
  const frame = (as: TestActor, assetId: string, campaign: string = base) => request(as, "GET", `${campaign}/assets/${assetId}/frame`);
  const appearances = (as: TestActor, assetId: string) => request(as, "GET", `${base}/assets/${assetId}/appearances`);

  beforeAll(() => {
    session = buildTestApp();
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  beforeEach(async () => {
    await db.insert(users).values(
      [ID.gm, ID.player, ID.stranger].map((id, index) => ({
        id,
        email: `frame-${index}@example.com`,
        displayName: `Frame ${index}`,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(rulesets).values({ id: ID.ruleset, code: "DND_5E_2024", name: "D&D 2024", editionYear: 2024, licenseCode: "CC_BY_4_0", createdBy: ID.gm });
    await db.insert(campaigns).values([
      { id: ID.campaign, name: "Elaria", slug: "elaria", ownerUserId: ID.gm, rulesetId: ID.ruleset, createdBy: ID.gm },
      { id: ID.otherCampaign, name: "Anderswo", slug: "anderswo", ownerUserId: ID.stranger, rulesetId: ID.ruleset, createdBy: ID.stranger },
    ]);
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.otherCampaign, userId: ID.stranger, role: "EDITOR", createdBy: ID.stranger },
    ]);
  });

  it("answers name, own id, licence, origin and cover of content in one go", async () => {
    const npc = await create("npcs", { name: "Rovan" });

    expect(await ok(await frame(GM, npc.assetId))).toMatchObject({
      assetId: npc.assetId,
      assetType: "NPC",
      contentId: npc.id,
      name: "Rovan",
      origin: null,
      cover: null,
      license: await ok(await request(GM, "GET", `${base}/assets/${npc.assetId}/license`)),
    });
  });

  it("is 404 for content the viewer doesn't read, and no different once it is shared", async () => {
    const npc = await create("npcs", { name: "Rovan", status: "ACTIVE" });

    for (const route of [frame, appearances]) {
      expect((await route(PLAYER, npc.assetId)).statusCode).toBe(404);
      expect((await route(STRANGER, npc.assetId)).statusCode).toBe(404);
    }
    expect((await frame(STRANGER, npc.assetId, `/api/v1/campaigns/${ID.otherCampaign}`)).statusCode).toBe(404);

    await share(npc.assetId);
    const forPlayer = await ok<ResponseContentFrameDto>(await frame(PLAYER, npc.assetId));
    expect(forPlayer).toMatchObject({ name: "Rovan", contentId: npc.id });
    expect(forPlayer.license).toEqual(await ok(await request(PLAYER, "GET", `${base}/assets/${npc.assetId}/license`)));
  });

  it("lists where content appears as the modules do, and tells players nothing they don't read", async () => {
    const npc = await create("npcs", { name: "Rovan", status: "ACTIVE" });
    const open = await create("quests", { name: "Der Ring", status: "ACTIVE", giverAssetId: npc.assetId });
    const secret = await create("quests", { name: "Der Verrat", status: "ACTIVE", giverAssetId: npc.assetId });
    const storyline = await create("storylines", { name: "Schatten" });
    const scene = await create(`storylines/${storyline.id}/sections`, {
      name: "Nordtor",
      kind: "START",
      steps: [{ key: "talk", title: "Gespräch", type: "CONVERSATION", durationMinutes: null, description: "", locationAssetId: null, npcAssetId: npc.assetId, encounterAssetId: null }],
    });
    const list = async (path: string) => (await ok<{ data: unknown[] }>(await request(GM, "GET", `${base}/${path}`))).data;

    const forGm = await ok<ResponseContentAppearancesDto>(await appearances(GM, npc.assetId));
    expect(forGm.quests.map((quest) => quest.id).sort()).toEqual([open.id, secret.id].sort());
    expect(forGm.scenes.map((entry) => entry.id)).toEqual([scene.id]);
    expect(forGm).toEqual({
      factions: await list(`factions?memberAssetId=${npc.assetId}`),
      quests: await list(`quests?involvedAssetId=${npc.assetId}`),
      encounters: await list(`encounters?involvedAssetId=${npc.assetId}`),
      scenes: await list(`storylines/sections?involvedAssetId=${npc.assetId}`),
    });

    await share(npc.assetId);
    await share(open.assetId);
    const forPlayer = await ok<ResponseContentAppearancesDto>(await appearances(PLAYER, npc.assetId));
    expect(forPlayer.quests.map((quest) => quest.id)).toEqual([open.id]);
    expect(forPlayer).toMatchObject({ factions: [], encounters: [], scenes: [] });
  });
});
