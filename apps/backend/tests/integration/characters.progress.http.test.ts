import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesetLevelProgressions, rulesets, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  otherPlayer: "a0000000-0000-4000-8000-000000000003",
  newcomer: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const PLAYER = actor(ID.player);
const OTHER_PLAYER = actor(ID.otherPlayer);

const ABILITIES = { str: 15, dex: 14, con: 14, int: 8, wis: 12, cha: 10 };
/** Experience each level needs (levels 1–5 named, the rest unreachable by experience here). */
const XP = [0, 300, 900, 2700, 6500];

const FIGHTER = {
  name: "Fighter",
  hitDie: "D10",
  firstLevelHitPoints: 10,
  fixedHitPointsPerLevel: 6,
  subclassSelectionLevel: 3,
  primaryAbilities: { combinationMode: "ALL", abilities: ["str"] },
  choices: [
    { key: "subclass", level: 3, choiceType: "SUBCLASS", minimumSelections: 1, maximumSelections: 1, optionFilter: { assetTypes: ["SUBCLASS"] }, displayOrder: 0 },
  ],
};

type ClassRow = { key: string; classAssetId: string; level: number; hitPointRolls: number[] };

type Character = {
  id: string;
  version: number;
  assetVersion: number;
  experience: number;
  milestoneLevel: number | null;
  classes: ClassRow[];
  computed: { sheet: { level: number; hitPoints: { max: { value: number } } } };
  progress: { mode: string; experience: number; level: number; availableLevel: number; nextLevelAt: number | null; canLevelUp: boolean; rollHitPoints: boolean; classes: { key: string; code: string; hitDie: string; fixedHitPoints: number }[] };
};

describe("characters: experience, milestones and level-up", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = `/api/v1/campaigns/${ID.campaign}/characters`;

  const status = (response: { statusCode: number; json: () => unknown }, expected: number) => {
    expect({ status: response.statusCode, body: response.statusCode === expected ? null : response.json() }).toEqual({ status: expected, body: null });
  };

  const createHero = async () => {
    const klass = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/classes`,
      payload: { ...FIGHTER, releasedToPlayers: true },
    });
    status(klass, 201);
    const classAssetId = (klass.json() as { assetId: string }).assetId;
    const response = await session.injectAs(PLAYER, {
      method: "POST",
      url,
      payload: { name: "Test Hero", abilities: ABILITIES, classes: [{ key: "fighter", classAssetId, level: 1 }] },
    });
    status(response, 201);
    return response.json() as Character;
  };

  const read = async (character: { id: string }, as: TestActor = PLAYER) => {
    const response = await session.injectAs(as, { method: "GET", url: `${url}/${character.id}` });
    status(response, 200);
    return response.json() as Character;
  };

  const levelUp = (character: Character, hitPoints: Record<string, unknown>, as: TestActor = PLAYER, classes?: ClassRow[]) =>
    session.injectAs(as, {
      method: "POST",
      url: `${url}/${character.id}/level-up`,
      payload: {
        classes: classes ?? character.classes.map((row, index) => (index === 0 ? { ...row, level: row.level + 1 } : row)),
        hitPoints,
        expectedVersion: character.version,
        expectedAssetVersion: character.assetVersion,
      },
    });

  const award = (awards: { characterId: string; amount: number }[], as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url: `${url}/experience`, payload: { awards } });

  const setProgression = (payload: Record<string, unknown>) =>
    session.injectAs(GM, { method: "PATCH", url: `/api/v1/campaigns/${ID.campaign}/settings/progression`, payload: { ...payload, expectedVersion: 0 } });

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { emailPort: { async send() {} } } });
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "CHARACTERS_PROGRESS",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(rulesetLevelProgressions).values(
      Array.from({ length: 20 }, (_, index) => ({ rulesetId: ID.ruleset, characterLevel: index + 1, proficiencyBonus: Math.ceil((index + 1) / 4) + 1, experienceThreshold: XP[index] ?? null })),
    );
    await db.insert(users).values(
      [ID.gm, ID.player, ID.otherPlayer, ID.newcomer].map((id) => ({
        id,
        email: `${id}@example.test`,
        displayName: "User",
        systemRole: "USER" as const,
        status: "ACTIVE" as const,
        emailVerifiedAt: new Date(),
      })),
    );
    await db.insert(campaigns).values({ id: ID.campaign, ownerUserId: ID.gm, slug: "own", rulesetId: ID.ruleset, name: "Campaign", status: "ACTIVE", createdBy: ID.gm });
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.otherPlayer, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("lets a player read what their own character is built of, released or not", async () => {
    const feature = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/features`,
      payload: { name: "Test Rage", featureType: "RESOURCE", parameters: [] },
    });
    status(feature, 201);
    const featureIds = feature.json() as { id: string; assetId: string };
    const klass = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/classes`,
      payload: {
        ...FIGHTER,
        releasedToPlayers: false,
        levels: Array.from({ length: 20 }, (_, index) => ({
          level: index + 1,
          featureGrants: index === 0 ? [{ key: "rage", featureAssetId: featureIds.assetId, grantOperation: "GRANT", displayOrder: 0, bindings: [] }] : [],
        })),
      },
    });
    status(klass, 201);
    const classIds = klass.json() as { id: string; assetId: string };
    const classUrl = `/api/v1/campaigns/${ID.campaign}/catalog/classes/${classIds.id}`;
    const featureUrl = `/api/v1/campaigns/${ID.campaign}/catalog/features/${featureIds.id}`;
    const get = (path: string, as: TestActor) => session.injectAs(as, { method: "GET", url: path });

    // Not released: no player reads it yet.
    status(await get(classUrl, PLAYER), 404);

    const created = await session.injectAs(GM, {
      method: "POST",
      url,
      payload: { name: "Test Assigned", playerId: ID.player, abilities: ABILITIES, classes: [{ key: "fighter", classAssetId: classIds.assetId, level: 1 }] },
    });
    status(created, 201);

    // The character's player reads its class and the features the class grants; other players don't.
    status(await get(classUrl, PLAYER), 200);
    status(await get(featureUrl, PLAYER), 200);
    status(await get(classUrl, OTHER_PLAYER), 404);
    status(await get(featureUrl, OTHER_PLAYER), 404);
    const named = (await read(created.json() as Character)) as unknown as { named: { classes: { class: { name: string } | null }[] } };
    expect(named.named.classes[0]?.class?.name).toBe("Fighter");
  });

  it("hands a prepared character to the player who accepts its invitation", async () => {
    const klass = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/classes`, payload: { ...FIGHTER, releasedToPlayers: true } });
    status(klass, 201);
    const classAssetId = (klass.json() as { assetId: string }).assetId;
    const prepared = await session.injectAs(GM, {
      method: "POST",
      url,
      payload: { name: "Test Prepared", abilities: ABILITIES, classes: [{ key: "fighter", classAssetId, level: 1 }] },
    });
    status(prepared, 201);
    const character = prepared.json() as Character & { playerId: string | null };
    const invitationsUrl = `/api/v1/campaigns/${ID.campaign}/invitations`;
    const invite = (payload: Record<string, unknown>) => session.injectAs(GM, { method: "POST", url: invitationsUrl, payload: { role: "PLAYER", ...payload } });

    // A character with a player, or one another open invitation offers, can't be offered.
    const taken = await session.injectAs(GM, { method: "POST", url, payload: { name: "Test Taken", playerId: ID.player, abilities: ABILITIES } });
    status(taken, 201);
    const refusedTaken = await invite({ email: `${ID.newcomer}@example.test`, characterId: (taken.json() as Character).id });
    status(refusedTaken, 409);
    expect(refusedTaken.json()).toEqual({ error: expect.objectContaining({ details: expect.objectContaining({ reason: "characterTaken" }) }) });

    const created = await invite({ email: `${ID.newcomer}@example.test`, characterId: character.id });
    status(created, 201);
    expect(created.json()).toEqual(expect.objectContaining({ characterId: character.id, characterName: "Test Prepared" }));
    const twice = await invite({ email: `${ID.otherPlayer}@example.test`, characterId: character.id });
    status(twice, 409);

    const mine = await session.injectAs(actor(ID.newcomer), { method: "GET", url: "/api/v1/me/invitations" });
    status(mine, 200);
    const [invitation] = (mine.json() as { data: { invitationId: string }[] }).data;
    const accepted = await session.injectAs(actor(ID.newcomer), { method: "POST", url: `/api/v1/me/invitations/${invitation?.invitationId}/accept` });
    status(accepted, 200);
    expect(accepted.json()).toEqual(expect.objectContaining({ characterId: character.id, alreadyMember: false }));

    const now = (await read(character, GM)) as unknown as { playerId: string | null };
    expect(now.playerId).toBe(ID.newcomer);
  });

  it("lets a player give their own character a portrait, and only that", async () => {
    const own = await session.injectAs(GM, { method: "POST", url, payload: { name: "Test Portrait", playerId: ID.player, abilities: ABILITIES } });
    status(own, 201);
    const other = await session.injectAs(GM, { method: "POST", url, payload: { name: "Test Foreign", playerId: ID.otherPlayer, abilities: ABILITIES } });
    status(other, 201);
    const ownAsset = (own.json() as { assetId: string }).assetId;
    const otherAsset = (other.json() as { assetId: string }).assetId;
    const media = `/api/v1/campaigns/${ID.campaign}/media`;
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const announce = (as: TestActor, assetId?: string) =>
      session.injectAs(as, {
        method: "POST",
        url: `${media}/uploads`,
        payload: { originalName: "portrait.png", mimeType: "image/png", sizeBytes: PNG.length, ...(assetId ? { assetId } : {}) },
      });
    const uploaded = async (as: TestActor, assetId: string) => {
      const started = await announce(as, assetId);
      status(started, 201);
      const uploadId = (started.json() as { id: string }).id;
      status(
        await session.injectAs(as, {
          method: "PUT",
          url: `${media}/uploads/${uploadId}/parts/1`,
          payload: PNG,
          headers: { "content-type": "application/octet-stream" },
        }),
        200,
      );
      const done = await session.injectAs(as, { method: "POST", url: `${media}/uploads/${uploadId}/complete` });
      status(done, 201);
      return (done.json() as { id: string }).id;
    };
    const attachCover = (as: TestActor, assetId: string, mediaId: string) =>
      session.injectAs(as, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/assets/${assetId}/media`,
        payload: { mediaId, role: "COVER", isPrimary: true, altText: "Portrait", visibility: "WITH_ASSET" },
      });

    // Without content, or for someone else's character, a player uploads nothing.
    status(await announce(PLAYER), 403);
    status(await announce(PLAYER, otherAsset), 403);

    const mine = await uploaded(PLAYER, ownAsset);
    status(await attachCover(PLAYER, ownAsset, mine), 201);
    status(await attachCover(PLAYER, otherAsset, mine), 403);

    // A file of the game master can't be hung onto the player's character by the player.
    const gmFile = await uploaded(GM, ownAsset);
    status(await attachCover(PLAYER, ownAsset, gmFile), 404);
    // A picture the game master hung there (for the game master only) the author sees, as the
    // character's media list shows it; changing it stays with the game master, taking it off not.
    const byGm = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/assets/${ownAsset}/media`,
      payload: { mediaId: gmFile, role: "COVER", isPrimary: true, altText: "By the GM", visibility: "GM_ONLY" },
    });
    status(byGm, 201);
    const covers = await session.injectAs(PLAYER, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/assets/covers`,
      payload: { assetIds: [ownAsset] },
    });
    status(covers, 200);
    expect(covers.json()).toEqual({ data: [{ assetId: ownAsset, mediaId: gmFile, crop: null, altText: "By the GM", links: [] }] });
    const gmAssignment = byGm.json() as { id: string; version: number };
    status(
      await session.injectAs(PLAYER, {
        method: "PATCH",
        url: `/api/v1/campaigns/${ID.campaign}/assets/${ownAsset}/media/${gmAssignment.id}`,
        payload: { visibility: "WITH_ASSET", altText: "Seen", expectedVersion: gmAssignment.version },
      }),
      403,
    );
    status(await session.injectAs(PLAYER, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}/assets/${ownAsset}/media/${gmAssignment.id}` }), 204);
  });

  it("levels up by experience the game master awards", async () => {
    let hero = await createHero();
    expect(hero.progress).toEqual({
      mode: "XP",
      experience: 0,
      level: 1,
      availableLevel: 1,
      nextLevelAt: 300,
      canLevelUp: false,
      rollHitPoints: false,
      // Hit die and fixed value per class row, so the level-up needs no catalog read (players may not read an unreleased class).
      classes: [{ key: expect.any(String), code: expect.any(String), hitDie: "D10", fixedHitPoints: 6 }],
    });

    // Not yet: no experience.
    let response = await levelUp(hero, { mode: "FIXED" });
    status(response, 403);
    expect(response.json()).toMatchObject({ error: { details: { reason: "levelNotAvailable", availableLevel: 1 } } });

    // Players award nothing.
    status(await award([{ characterId: hero.id, amount: 300 }], PLAYER), 403);
    response = await award([{ characterId: hero.id, amount: 950 }]);
    status(response, 200);
    expect(response.json()).toEqual({ characters: [{ characterId: hero.id, experience: 950, milestoneLevel: null }] });

    hero = await read(hero);
    expect(hero.progress).toMatchObject({ experience: 950, availableLevel: 3, nextLevelAt: 300, canLevelUp: true });

    // 10 + 2 at level 1, the fixed 6 + 2 at level 2.
    response = await levelUp(hero, { mode: "FIXED" });
    status(response, 200);
    hero = response.json() as Character;
    expect(hero.computed.sheet.level).toBe(2);
    expect(hero.computed.sheet.hitPoints.max.value).toBe(20);
    expect(hero.classes[0]?.hitPointRolls).toEqual([6]);

    // Rolling isn't allowed unless the campaign says so.
    response = await levelUp(hero, { mode: "TYPED", value: 9 });
    status(response, 409);
    expect(response.json()).toMatchObject({ error: { details: { reason: "rollingDisabled" } } });

    status(await setProgression({ rollHitPoints: true }), 200);
    status(await levelUp(hero, { mode: "TYPED", value: 11 }), 409);
    response = await levelUp(hero, { mode: "TYPED", value: 9 });
    status(response, 200);
    hero = response.json() as Character;
    expect(hero.classes[0]?.hitPointRolls).toEqual([6, 9]);
    expect(hero.computed.sheet.hitPoints.max.value).toBe(31);
    expect(hero.progress).toMatchObject({ level: 3, availableLevel: 3, canLevelUp: false, nextLevelAt: 2700 });

    // Taking experience back never goes below 0; the level stays.
    response = await award([{ characterId: hero.id, amount: -5000 }]);
    expect(response.json()).toEqual({ characters: [{ characterId: hero.id, experience: 0, milestoneLevel: null }] });
    expect((await read(hero)).progress).toMatchObject({ level: 3, availableLevel: 3, canLevelUp: false });
  });

  it("keeps a player's build from raising levels or rolls on its own, but not the game master's", async () => {
    let hero = await createHero();
    const raised = hero.classes.map((row) => ({ ...row, level: 2 }));
    const patch = (payload: Record<string, unknown>, as: TestActor = PLAYER) =>
      session.injectAs(as, {
        method: "PATCH",
        url: `${url}/${hero.id}`,
        payload: { ...payload, expectedVersion: hero.version, expectedAssetVersion: hero.assetVersion },
      });

    const refused = await patch({ classes: raised });
    status(refused, 403);
    expect(refused.json()).toMatchObject({ error: { details: { reason: "levelNotAvailable" } } });

    const rolled = await patch({ classes: hero.classes.map((row) => ({ ...row, hitPointRolls: [10] })) });
    status(rolled, 403);
    expect(rolled.json()).toMatchObject({ error: { details: { reason: "hitPointRolls" } } });

    // The game master levels up any character, without experience.
    const response = await levelUp(hero, { mode: "FIXED" }, GM);
    status(response, 200);
    hero = response.json() as Character;
    expect(hero.progress).toMatchObject({ level: 2, availableLevel: 2 });
    // Lowering stays open to the player.
    status(await patch({ classes: hero.classes.map((row) => ({ ...row, level: 1 })) }), 200);
  });

  it("keeps the stored hit points of earlier levels through a level-up and a player's build", async () => {
    let hero = await createHero();
    status(await award([{ characterId: hero.id, amount: 6500 }]), 200);
    hero = (await levelUp(await read(hero), { mode: "FIXED" })).json() as Character;
    expect(hero.classes[0]?.hitPointRolls).toEqual([6]);

    // Rolls sent along with a level-up are ignored: the earlier level keeps its fixed 6.
    const forged = hero.classes.map((row) => ({ ...row, level: row.level + 1, hitPointRolls: [10, 10] }));
    const response = await levelUp(hero, { mode: "FIXED" }, PLAYER, forged);
    status(response, 200);
    hero = response.json() as Character;
    expect(hero.classes[0]?.hitPointRolls).toEqual([6, 6]);

    // Dropping stored rolls without lowering the level is refused; lowering cuts them back.
    const patch = (classes: ClassRow[]) =>
      session.injectAs(PLAYER, {
        method: "PATCH",
        url: `${url}/${hero.id}`,
        payload: { classes, expectedVersion: hero.version, expectedAssetVersion: hero.assetVersion },
      });
    const dropped = await patch(hero.classes.map((row) => ({ ...row, hitPointRolls: [] })));
    status(dropped, 403);
    expect(dropped.json()).toMatchObject({ error: { details: { reason: "hitPointRolls" } } });
    status(await patch(hero.classes.map((row) => ({ ...row, level: 2, hitPointRolls: [6] }))), 200);
  });

  it("refuses a level-up that isn't one level of one class", async () => {
    const hero = await createHero();
    status(await award([{ characterId: hero.id, amount: 6500 }]), 200);
    const fresh = await read(hero);

    const twice = await levelUp(fresh, { mode: "FIXED" }, PLAYER, fresh.classes.map((row) => ({ ...row, level: 3 })));
    status(twice, 409);
    expect(twice.json()).toMatchObject({ error: { details: { reason: "notOneLevel" } } });
    // Another player sees the character in the group view, so changing it is refused.
    status(await levelUp(fresh, { mode: "FIXED" }, OTHER_PLAYER), 403);
  });

  it("releases levels by milestone while the campaign advances that way", async () => {
    let hero = await createHero();
    status(await setProgression({ mode: "MILESTONE" }), 200);
    hero = await read(hero);
    expect(hero.progress).toMatchObject({ mode: "MILESTONE", availableLevel: 1, nextLevelAt: null, canLevelUp: false });

    status(await session.injectAs(PLAYER, { method: "POST", url: `${url}/milestone`, payload: { level: 2 } }), 403);
    const response = await session.injectAs(GM, { method: "POST", url: `${url}/milestone`, payload: { level: 2 } });
    status(response, 200);
    expect(response.json()).toEqual({ characters: [{ characterId: hero.id, experience: 0, milestoneLevel: 2 }] });

    hero = await read(hero);
    expect(hero.progress).toMatchObject({ availableLevel: 2, canLevelUp: true });
    status(await levelUp(hero, { mode: "FIXED" }), 200);
  });

  it("takes an award back when its action is undone", async () => {
    const hero = await createHero();
    status(await award([{ characterId: hero.id, amount: 100 }]), 200);
    status(await award([{ characterId: hero.id, amount: 50 }]), 200);

    const history = await session.injectAs(GM, { method: "GET", url: `/api/v1/history/character/${hero.id}` });
    status(history, 200);
    const events = (history.json() as { data: { id: string; actionId: string; action: string }[] }).data;
    const first = events.filter((event) => event.action === "character.awardExperience").at(-1);
    expect(first).toBeDefined();

    status(await session.injectAs(GM, { method: "POST", url: `/api/v1/history/actions/${first?.actionId}/revert`, payload: {} }), 200);
    expect((await read(hero)).experience).toBe(50);
  });
});
