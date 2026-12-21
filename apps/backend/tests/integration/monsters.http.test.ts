import { eq } from "drizzle-orm";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { assets, campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  editor: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);

type MonsterBody = {
  view: "FULL" | "PLAYER";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  challengeRating: string | null;
  experience?: number;
  knowledge: string;
  habitats: string[] | null;
  loot?: { items: { itemAssetId: string; name: string | null; chance: number; quantity: string }[]; coins: unknown[] };
  statBlock: {
    version: number;
    abilities: Record<string, { score: number }>;
    traits: { key: string; name: string; descriptionHtml: string }[];
    derived: { armorClass: number; hitPoints: number | null; proficiencyBonus: number; passivePerception: number };
  } & Record<string, unknown>;
  armorClass?: number;
  hitPoints?: number | null;
} & Record<string, unknown>;

const GOBLIN = {
  name: "Goblin",
  challengeRating: "1/4",
  habitats: ["FOREST", "UNDERDARK"],
  description: "Klein und **gemein**.",
  gmNotes: "Flieht bei Feuer.",
  statBlock: {
    size: "SMALL",
    creatureType: "HUMANOID",
    creatureSubtype: "goblinoid",
    alignment: "NEUTRAL_EVIL",
    abilities: {
      str: { score: 8 },
      dex: { score: 14 },
      con: { score: 10 },
      int: { score: 10 },
      wis: { score: 8 },
      cha: { score: 8 },
    },
    skills: [{ skill: "stealth", proficiency: "EXPERTISE" }],
    senses: [{ type: "DARKVISION", feet: 60 }],
    languages: { entries: [{ code: "common" }, { code: "goblin" }] },
    defenses: [{ type: "RESISTANCE", target: "POISON" }],
    combat: { armorClass: 15, armorClassNote: "Lederrüstung, Schild", hitPointFormula: "2d6" },
    traits: [
      { key: "nimble-escape", kind: "TRAIT", name: "Flinke Flucht", description: "Rückzug als **Bonusaktion**." },
      {
        key: "scimitar",
        kind: "ACTION",
        name: "Krummsäbel",
        attack: { type: "MELEE_WEAPON", toHit: 4, reachFeet: 5, damage: [{ dice: 1, faces: 6, bonus: 2, damageType: "SLASHING" }] },
      },
    ],
  },
};

describe("monsters", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = `/api/v1/campaigns/${ID.campaign}/monsters`;

  const create = (payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url, payload });

  const createOk = async (payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await create(payload, as);

    expect(response.statusCode).toBe(201);

    return response.json() as MonsterBody;
  };

  const get = (id: string, as: TestActor = GM) => session.injectAs(as, { method: "GET", url: `${url}/${id}` });

  const getOk = async (id: string, as: TestActor = GM) => {
    const response = await get(id, as);

    expect(response.statusCode).toBe(200);

    return response.json() as MonsterBody;
  };

  const list = async (as: TestActor, query = "") => {
    const response = await session.injectAs(as, { method: "GET", url: `${url}${query}` });

    expect(response.statusCode).toBe(200);

    return (response.json() as { data: MonsterBody[] }).data;
  };

  const update = (monster: MonsterBody, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${url}/${monster.id}`,
      payload: { expectedVersion: monster.version, expectedAssetVersion: monster.assetVersion, ...payload },
    });

  const item = async (name: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/items`,
      payload: { name, category: "ADVENTURING_GEAR" },
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string; assetId: string; assetVersion: number };
  };

  const share = async (assetId: string) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/shares`,
      payload: { assetId, audience: "ALL_PLAYERS" },
    });

    expect(response.statusCode).toBe(201);
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "MONSTERS_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.editor].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values({
      id: ID.campaign,
      ownerUserId: ID.gm,
      slug: "own",
      rulesetId: ID.ruleset,
      name: "Campaign",
      status: "ACTIVE",
      createdBy: ID.gm,
    });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  describe("writing", () => {
    it("creates a monster with its stat block and answers the computed values", async () => {
      const goblin = await createOk(GOBLIN);

      expect(goblin).toMatchObject({
        view: "FULL",
        name: "Goblin",
        challengeRating: "1/4",
        experience: 50,
        knowledge: "APPEARANCE",
        habitats: ["FOREST", "UNDERDARK"],
      });
      expect(goblin.statBlock).toMatchObject({
        size: "SMALL",
        creatureSubtype: "goblinoid",
        derived: { armorClass: 15, hitPoints: 7, proficiencyBonus: 2, passivePerception: 9 },
      });
      expect(goblin.statBlock.traits[0]?.descriptionHtml).toContain("<strong>Bonusaktion</strong>");
      expect((await list(GM)).map((entry) => [entry.name, entry.armorClass, entry.hitPoints, entry.experience])).toEqual([
        ["Goblin", 15, 7, 50],
      ]);
    });

    it("changes stat block parts with its own version and keeps the others", async () => {
      const goblin = await createOk(GOBLIN);
      const changed = await update(goblin, {
        challengeRating: "1",
        experiencePoints: 75,
        statBlock: { expectedVersion: goblin.statBlock.version, combat: { armorClass: 13 } },
      });

      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({
        experience: 75,
        statBlock: { size: "SMALL", derived: { armorClass: 13, hitPoints: null } },
      });

      // Somebody else changed the stat block meanwhile: the old version is a conflict.
      const stale = await update(changed.json() as MonsterBody, {
        statBlock: { expectedVersion: goblin.statBlock.version, combat: { armorClass: 12 } },
      });

      expect(stale.statusCode).toBe(412);
      expect((await update(goblin, { statBlock: { expectedVersion: 1, speeds: [{ mode: "WALK", feet: 30, hover: true }] } })).statusCode).toBe(400);
    });

    it("keeps loot items in use and names them", async () => {
      const rope = await item("Seil");
      const goblin = await createOk({
        ...GOBLIN,
        loot: { items: [{ itemAssetId: rope.assetId, chance: 50, quantity: "1d4" }], coins: [{ currency: "SP", amount: "2d6" }] },
      });

      expect(goblin.loot?.items).toEqual([{ itemAssetId: rope.assetId, name: "Seil", chance: 50, quantity: "1d4" }]);

      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `/api/v1/campaigns/${ID.campaign}/items/${rope.id}?expectedAssetVersion=${rope.assetVersion}`,
      });

      expect(archived.statusCode).toBe(409);

      const wrong = await create({ name: "Ork", loot: { items: [{ itemAssetId: goblin.assetId }] } });

      expect(wrong.statusCode).toBe(409);
      expect((await create({ name: "Ork", loot: { coins: [{ currency: "GP", amount: "viele" }] } })).statusCode).toBe(400);
    });

    it("duplicates a monster with its stat block", async () => {
      const goblin = await createOk(GOBLIN);
      const response = await session.injectAs(GM, {
        method: "POST",
        url: `${url}/${goblin.id}/duplicate`,
        payload: { name: "Goblin-Boss" },
      });

      expect(response.statusCode).toBe(201);

      const copy = response.json() as MonsterBody;

      expect(copy.id).not.toBe(goblin.id);
      expect(copy).toMatchObject({ name: "Goblin-Boss", challengeRating: "1/4", gmNotes: "Flieht bei Feuer." });
      expect(copy.statBlock.derived).toEqual(goblin.statBlock.derived);
      expect((await list(GM)).map((entry) => entry.name)).toEqual(["Goblin", "Goblin-Boss"]);
      expect(
        (await session.injectAs(PLAYER, { method: "POST", url: `${url}/${goblin.id}/duplicate`, payload: {} })).statusCode,
      ).toBe(403);
    });

    it("shows its stat block in another language, values and traits the same", async () => {
      const goblin = await createOk(GOBLIN);
      const [trait] = goblin.statBlock.traits;
      const translations = `/api/v1/campaigns/${ID.campaign}/assets/${goblin.assetId}/translations/en`;

      await db.update(assets).set({ language: "de" }).where(eq(assets.id, goblin.assetId));
      const stored = await session.injectAs(GM, {
        method: "PUT",
        url: translations,
        payload: { expectedVersion: null, texts: { title: "Goblin Scout", [`statBlock/traits/key:${trait?.key}/name`]: "Nimble" } },
      });

      expect(stored.statusCode).toBe(200);
      const shown = (await session.injectAs(GM, { method: "GET", url: `${url}/${goblin.id}`, headers: { "x-content-language": "en" } })).json() as MonsterBody;

      expect(shown.name).toBe("Goblin Scout");
      expect(shown.statBlock.derived).toEqual(goblin.statBlock.derived);
      expect(shown.statBlock.traits[0]?.name).toBe("Nimble");
      const original = await session.injectAs(GM, { method: "GET", url: `${url}/${goblin.id}` });
      expect((original.json() as MonsterBody).statBlock).toEqual(goblin.statBlock);
    });

    it("archives and restores a monster and refuses stat block changes while archived", async () => {
      const goblin = await createOk(GOBLIN);
      const archived = await session.injectAs(GM, {
        method: "DELETE",
        url: `${url}/${goblin.id}?expectedAssetVersion=${goblin.assetVersion}`,
      });

      expect(archived.json()).toMatchObject({ status: "ARCHIVED" });
      expect(await list(GM)).toEqual([]);
      expect(
        (
          await update(archived.json() as MonsterBody, {
            statBlock: { expectedVersion: goblin.statBlock.version, size: "LARGE" },
          })
        ).statusCode,
      ).toBe(409);

      const restored = await session.injectAs(GM, {
        method: "POST",
        url: `${url}/${goblin.id}/restore`,
        payload: { expectedAssetVersion: (archived.json() as MonsterBody).assetVersion },
      });

      expect(restored.json()).toMatchObject({ status: "ACTIVE" });
      expect((await create({ name: "Spieler-Monster" }, PLAYER)).statusCode).toBe(403);
      expect((await create({ name: "Editor-Monster" }, EDITOR)).statusCode).toBe(201);
    });
  });

  describe("players", () => {
    it("see as much as the knowledge level and the revealed areas allow, never hit points", async () => {
      const goblin = await createOk(GOBLIN);

      expect((await get(goblin.id, PLAYER)).statusCode).toBe(404);

      await share(goblin.assetId);

      const seen = await getOk(goblin.id, PLAYER);

      expect(seen).toMatchObject({
        view: "PLAYER",
        size: "SMALL",
        creatureType: "HUMANOID",
        challengeRating: null,
        alignment: null,
        habitats: null,
        languages: null,
        statBlock: null,
      });
      expect(JSON.stringify(seen)).not.toContain("Flieht");

      const known = await update(goblin, { knowledge: "KNOWN" });

      expect(await getOk(goblin.id, PLAYER)).toMatchObject({
        challengeRating: "1/4",
        alignment: "NEUTRAL_EVIL",
        habitats: ["FOREST", "UNDERDARK"],
        statBlock: null,
      });

      await update(known.json() as MonsterBody, { knowledge: "FULL", revealedSections: ["ARMOR_CLASS", "ACTIONS"] });

      const full = await getOk(goblin.id, PLAYER);

      expect(full.statBlock).toMatchObject({
        armorClass: { value: 15, note: "Lederrüstung, Schild" },
        defenses: null,
        senses: null,
        traits: null,
        actions: [expect.objectContaining({ key: "scimitar" })],
      });
      expect(JSON.stringify(full)).not.toMatch(/hitPoint|abilities|"score"/);
      expect((await list(PLAYER)).map((entry) => [entry.name, entry.challengeRating])).toEqual([["Goblin", "1/4"]]);
    });

    it("get the same view as the content of a share", async () => {
      const goblin = await createOk(GOBLIN);

      await share(goblin.assetId);

      const shares = await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/shares` });
      const shareId = (shares.json() as { data: { id: string }[] }).data[0]?.id;
      const content = await session.injectAs(PLAYER, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/shares/${shareId}/content`,
      });

      expect(content.statusCode).toBe(200);
      expect(JSON.stringify(content.json())).not.toContain("Flieht");
    });
  });
});
