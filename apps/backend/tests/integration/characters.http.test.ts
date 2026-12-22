import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { eq } from "drizzle-orm";

import { campaignMemberships, campaigns, features, rulesetLevelProgressions, rulesets, rulesetSpellSlotProgressions, users } from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  otherPlayer: "a0000000-0000-4000-8000-000000000003",
  editor: "a0000000-0000-4000-8000-000000000004",
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);
const OTHER_PLAYER = actor(ID.otherPlayer);

const ABILITIES = { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 };

const FIGHTER = {
  name: "Fighter",
  hitDie: "D10",
  firstLevelHitPoints: 10,
  fixedHitPointsPerLevel: 6,
  subclassSelectionLevel: 3,
  primaryAbilities: { combinationMode: "ALL", abilities: ["str"] },
  choices: [
    {
      key: "subclass",
      level: 3,
      choiceType: "SUBCLASS",
      minimumSelections: 1,
      maximumSelections: 1,
      optionFilter: { assetTypes: ["SUBCLASS"] },
      displayOrder: 0,
    },
  ],
  proficiencies: [
    {
      key: "saves",
      acquisitionMode: "STARTING_CLASS",
      proficiencyType: "SAVING_THROW",
      selectionMode: "FIXED",
      displayOrder: 0,
      options: [{ code: "str" }, { code: "con" }],
    },
  ],
};

type SheetValue = { value: number; computed: number; overridden: boolean };

type Choice = {
  kind: string;
  path: (string | number)[];
  choiceType: string | null;
  minimum: number;
  maximum: number;
  options: { value: string; label: string | null }[];
  allocation: { total: number; maximumPerAbility: number } | null;
  selected: string[];
  open: boolean;
};

type CharacterBody = {
  view: "FULL" | "GROUP";
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  playerId: string | null;
  gmNotes?: string | null;
  named: { classes: { class: { name: string } | null; level: number }[]; level: number };
  classes?: { name: string } | unknown[];
  level?: number;
  computed?: {
    sheet: {
      level: number;
      proficiencyBonus: SheetValue;
      armorClass: SheetValue;
      hitPoints: { max: SheetValue; hitDice: { die: string; count: number }[] };
      savingThrows: (SheetValue & { ability: string; proficient: boolean })[];
    };
    issues: unknown[];
  };
  choices?: Choice[];
  merged?: string[];
};

describe("characters", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = `/api/v1/campaigns/${ID.campaign}/characters`;

  const create = (payload: Record<string, unknown>, as: TestActor = PLAYER) =>
    session.injectAs(as, { method: "POST", url, payload: { abilities: ABILITIES, ...payload } });

  const createOk = async (payload: Record<string, unknown>, as: TestActor = PLAYER) => {
    const response = await create(payload, as);

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({
      status: 201,
      body: null,
    });

    return response.json() as CharacterBody;
  };

  const get = async (id: string, as: TestActor) => {
    const response = await session.injectAs(as, { method: "GET", url: `${url}/${id}` });

    expect(response.statusCode).toBe(200);

    return response.json() as CharacterBody;
  };

  const update = (character: CharacterBody, payload: Record<string, unknown>, as: TestActor = PLAYER) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${url}/${character.id}`,
      payload: { expectedVersion: character.version, expectedAssetVersion: character.assetVersion, ...payload },
    });

  const createClass = async (released: boolean, name = "Fighter") => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/classes`,
      payload: { ...FIGHTER, name, releasedToPlayers: released },
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string; assetId: string; assetVersion: number };
  };

  const fighter = (classAssetId: string, level = 3) => ({ key: "main", classAssetId, level });

  const preview = (payload: Record<string, unknown>, as: TestActor = PLAYER) =>
    session.injectAs(as, { method: "POST", url: `${url}/preview`, payload: { abilities: ABILITIES, ...payload } });

  /** A 2024 background: +3 over int/wis/cha and two of four skills to choose. */
  const createBackground = async () => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/backgrounds`,
      payload: {
        name: "Sage",
        releasedToPlayers: true,
        abilityRule: { mode: "CHOOSE_2024", allowedAbilities: ["int", "wis", "cha"] },
        proficiencyGrants: [
          {
            key: "skills",
            type: "SKILL",
            selectionMode: "CHOOSE",
            choiceCount: 2,
            options: [{ code: "arcana" }, { code: "history" }, { code: "insight" }, { code: "religion" }],
          },
        ],
      },
    });

    expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });

    return response.json() as { id: string; assetId: string };
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "CHARACTERS_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(rulesetLevelProgressions).values(
      Array.from({ length: 20 }, (_, index) => ({
        rulesetId: ID.ruleset,
        characterLevel: index + 1,
        proficiencyBonus: Math.ceil((index + 1) / 4) + 1,
      })),
    );
    await db.insert(users).values(
      [ID.gm, ID.player, ID.otherPlayer, ID.editor].map((id) => ({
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
      { campaignId: ID.campaign, userId: ID.otherPlayer, role: "PLAYER", createdBy: ID.gm },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("computes the sheet of a player's character from its class", async () => {
    const klass = await createClass(true);
    const character = await createOk({ name: "Mira", classes: [fighter(klass.assetId)] });

    expect(character).toMatchObject({ view: "FULL", playerId: ID.player, named: { level: 3 } });
    const sheet = character.computed?.sheet;
    expect(sheet?.level).toBe(3);
    expect(sheet?.proficiencyBonus.value).toBe(2);
    // 10 + 1 (con 13) at level 1, then 6 + 1 twice.
    expect(sheet?.hitPoints.max.value).toBe(25);
    expect(sheet?.hitPoints.hitDice).toEqual([{ die: "D10", count: 3 }]);
    expect(sheet?.savingThrows.find((row) => row.ability === "str")).toMatchObject({ proficient: true, value: 4 });
    expect(sheet?.armorClass.value).toBe(12);
    // The subclass is due at level 3 and not chosen yet.
    expect(character.choices).toEqual([
      expect.objectContaining({ kind: "SUBCLASS", path: ["classes", 0, "subclassAssetId"], options: [], open: true }),
    ]);
  });

  it("lets an override win over the computed value", async () => {
    const character = await createOk({ name: "Mira", overrides: { armorClass: 17 } });

    expect(character.computed?.sheet.armorClass).toEqual({ value: 17, computed: 12, overridden: true });
  });

  it("shows other players only the group view, without values", async () => {
    const klass = await createClass(true);
    const character = await createOk({ name: "Mira", summary: "Kämpferin", classes: [fighter(klass.assetId)] });
    const seen = await get(character.id, OTHER_PLAYER);

    expect(seen.view).toBe("GROUP");
    expect(seen).not.toHaveProperty("computed");
    expect(seen).not.toHaveProperty("abilities");
    expect(seen).toMatchObject({ name: "Mira", playerId: ID.player, level: 3, classes: [{ class: { name: "Fighter" }, level: 3 }] });

    const response = await session.injectAs(OTHER_PLAYER, { method: "GET", url });
    expect((response.json() as { data: CharacterBody[] }).data.map((item) => item.view)).toEqual(["GROUP"]);
  });

  it("keeps GM notes for game master and editors", async () => {
    const character = await createOk({ name: "Rurik", playerId: ID.player, gmNotes: "Ist ein Spion." }, GM);

    expect((await get(character.id, EDITOR)).gmNotes).toBe("Ist ein Spion.");
    expect(await get(character.id, PLAYER)).toMatchObject({ view: "FULL", gmNotes: null });

    const refused = await update(await get(character.id, PLAYER), { gmNotes: "Nein" }, PLAYER);
    expect(refused.statusCode).toBe(403);
    expect(refused.json().error.details).toMatchObject({ reason: "gmNotes" });
  });

  it("lets only game master and editors assign a character to a player", async () => {
    const own = await create({ name: "Mira", playerId: ID.otherPlayer });
    expect(own.statusCode).toBe(403);
    expect(own.json().error.details).toMatchObject({ reason: "assignPlayer" });

    const notPlayer = await create({ name: "Mira", playerId: ID.editor }, GM);
    expect(notPlayer.statusCode).toBe(409);
    expect(notPlayer.json().error.details).toMatchObject({ reason: "notPlayer" });

    const unassigned = await createOk({ name: "Vorrat" }, GM);
    expect(unassigned.playerId).toBeNull();

    const assigned = await update(unassigned, { playerId: ID.otherPlayer }, GM);
    expect(assigned.statusCode).toBe(200);
    expect((assigned.json() as CharacterBody).playerId).toBe(ID.otherPlayer);

    // Now the other player's character: they change it, the first player doesn't.
    const theirs = await get(unassigned.id, OTHER_PLAYER);
    expect((await update(theirs, { personality: "Still" }, OTHER_PLAYER)).statusCode).toBe(200);
    expect((await update(await get(unassigned.id, GM), { personality: "Laut" }, PLAYER)).statusCode).toBe(403);
  });

  it("lets players choose only content released to them", async () => {
    const hidden = await createClass(false);

    expect((await create({ name: "Mira", classes: [fighter(hidden.assetId)] })).statusCode).toBe(404);
    await createOk({ name: "Mira", classes: [fighter(hidden.assetId)] }, GM);
  });

  it("refuses answers that don't fit what is chosen anew", async () => {
    const klass = await createClass(true);
    const response = await create({
      name: "Mira",
      classes: [{ ...fighter(klass.assetId), proficiencyChoices: { unknown: ["athletics"] } }],
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.details.issues).toEqual([
      expect.objectContaining({ path: ["classes", 0, "proficiencyChoices", "unknown"], code: "CHOICE_NOT_DUE" }),
    ]);
  });

  it("reads class rows stored before cantrips and spells were part of them", async () => {
    const klass = await createClass(true);
    const character = await createOk({ name: "Mira", classes: [fighter(klass.assetId, 1)] });
    await pool.query(
      `update characters set classes = (select jsonb_agg(row - 'cantrips' - 'spells') from jsonb_array_elements(classes) as row) where id = $1`,
      [character.id],
    );

    const response = await session.injectAs(PLAYER, { method: "GET", url: `${url}/${character.id}` });
    expect(response.statusCode).toBe(200);
    expect(response.json().classes[0]).toMatchObject({ cantrips: [], spells: [] });
  });

  it("keeps a class a character uses from being archived", async () => {
    const klass = await createClass(true);
    await createOk({ name: "Mira", classes: [fighter(klass.assetId, 1)] });

    const response = await session.injectAs(GM, {
      method: "DELETE",
      url: `/api/v1/campaigns/${ID.campaign}/classes/${klass.id}?expectedAssetVersion=${klass.assetVersion}`,
    });

    expect(response.statusCode).toBe(409);
  });

  it("archives and restores the player's own character", async () => {
    const character = await createOk({ name: "Mira" });
    const archived = await session.injectAs(PLAYER, {
      method: "DELETE",
      url: `${url}/${character.id}?expectedAssetVersion=${character.assetVersion}`,
    });

    expect(archived.statusCode).toBe(200);
    expect(
      (await session.injectAs(OTHER_PLAYER, { method: "DELETE", url: `${url}/${character.id}?expectedAssetVersion=1` })).statusCode,
    ).toBe(404);

    const restored = await session.injectAs(PLAYER, {
      method: "POST",
      url: `${url}/${character.id}/restore`,
      payload: { expectedAssetVersion: (archived.json() as CharacterBody).assetVersion },
    });

    expect(restored.statusCode).toBe(200);
  });

  it("treats the assigned player as author when reading, archiving and in the history", async () => {
    const character = await createOk({ name: "Vorrat", playerId: ID.player }, GM);
    const archived = await session.injectAs(PLAYER, {
      method: "DELETE",
      url: `${url}/${character.id}?expectedAssetVersion=${character.assetVersion}`,
    });
    expect(archived.statusCode).toBe(200);

    // The player still reads their archived character and finds it among the archived ones.
    expect((await session.injectAs(PLAYER, { method: "GET", url: `${url}/${character.id}` })).statusCode).toBe(200);
    const list = await session.injectAs(PLAYER, { method: "GET", url: `${url}?archived=true` });
    expect((list.json() as { data: { id: string }[] }).data.map((row) => row.id)).toContain(character.id);
    // … and reads the history of its asset, which another player doesn't.
    const history = (actor: typeof PLAYER) =>
      session.injectAs(actor, { method: "GET", url: `/api/v1/history/asset/${character.assetId}` });
    expect((await history(PLAYER)).statusCode).toBe(200);
    expect((await history(OTHER_PLAYER)).statusCode).toBe(404);

    const restored = await session.injectAs(PLAYER, {
      method: "POST",
      url: `${url}/${character.id}/restore`,
      payload: { expectedAssetVersion: (archived.json() as CharacterBody).assetVersion },
    });
    expect(restored.statusCode).toBe(200);

    // Handed on to another player, the first one no longer reads it as author.
    const current = await get(character.id, GM);
    expect((await update(current, { playerId: ID.otherPlayer }, GM)).statusCode).toBe(200);
    expect((await history(PLAYER)).statusCode).toBe(404);
    expect((await history(OTHER_PLAYER)).statusCode).toBe(200);
  });

  describe("preview and choices", () => {
    it("lists every choice of a build without storing it", async () => {
      const background = await createBackground();
      const response = await preview({ background: { backgroundAssetId: background.assetId } });

      expect(response.statusCode).toBe(200);
      const body = response.json() as { named: { background: { name: string } }; choices: Choice[] };
      expect(body.named.background.name).toBe("Sage");
      expect(body.choices).toEqual([
        expect.objectContaining({
          kind: "ABILITY_INCREASE",
          path: ["background", "abilityAllocations"],
          allocation: { total: 3, maximumPerAbility: 2 },
          options: [expect.objectContaining({ value: "int" }), expect.objectContaining({ value: "wis" }), expect.objectContaining({ value: "cha" })],
          open: true,
        }),
        expect.objectContaining({
          kind: "PROFICIENCY",
          path: ["background", "proficiencyChoices", "skills"],
          choiceType: "SKILL",
          minimum: 2,
          maximum: 2,
          selected: [],
          open: true,
        }),
      ]);
      expect((await session.injectAs(PLAYER, { method: "GET", url })).json().data).toEqual([]);
    });

    it("stores a character with choices still open and applies them once answered", async () => {
      const background = await createBackground();
      const character = await createOk({ name: "Mira", background: { backgroundAssetId: background.assetId } });

      expect(character.choices?.every((item) => item.open)).toBe(true);
      expect(character.computed?.sheet.proficiencyBonus).toBeDefined();

      const answered = await update(character, {
        background: {
          backgroundAssetId: background.assetId,
          abilityAllocations: { int: 2, wis: 1 },
          proficiencyChoices: { skills: ["arcana", "history"] },
        },
      });

      expect(answered.statusCode).toBe(200);
      const body = answered.json() as CharacterBody & {
        computed: { sheet: { skills: { skill: string; proficiency: string }[]; abilities: { ability: string; score: number }[] } };
      };
      expect(body.choices?.map((item) => item.open)).toEqual([false, false]);
      expect(body.computed.sheet.skills.find((row) => row.skill === "arcana")?.proficiency).toBe("PROFICIENT");
      expect(body.computed.sheet.abilities.find((row) => row.ability === "int")?.score).toBe(10);
    });

    it("lets a background replace a feature the class gives, and keeps it when the replacement can't apply", async () => {
      const feature = async (name: string, amount: number) => {
        const response = await session.injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/features`,
          payload: {
            name,
            featureType: "PASSIVE",
            effects: [{ key: "ac", displayOrder: 0, payload: { type: "MODIFIER", stat: "ac", amount: { type: "CONST", value: amount } } }],
          },
        });
        expect(response.statusCode).toBe(201);
        return (response.json() as { assetId: string }).assetId;
      };
      const guard = await feature("Test Guard", 1);
      const better = await feature("Test Better Guard", 3);
      const klass = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/classes`,
        payload: {
          ...FIGHTER,
          name: "Test Guardian",
          releasedToPlayers: true,
          levels: Array.from({ length: 20 }, (_, index) => ({
            level: index + 1,
            featureGrants: index === 0 ? [{ key: "guard", featureAssetId: guard, grantOperation: "GRANT", displayOrder: 0, bindings: [] }] : [],
          })),
        },
      });
      expect(klass.statusCode).toBe(201);
      const background = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/backgrounds`,
        payload: {
          name: "Test Veteran",
          releasedToPlayers: true,
          abilityRule: { mode: "CHOOSE_2024", allowedAbilities: ["int", "wis", "cha"] },
          featureGrants: [{ key: "better", featureAssetId: better, operation: "REPLACE", targetFeatureAssetId: guard }],
        },
      });
      expect({ status: background.statusCode, body: background.statusCode === 201 ? null : background.json() }).toEqual({ status: 201, body: null });

      const character = await createOk({
        name: "Mira",
        classes: [fighter((klass.json() as { assetId: string }).assetId, 1)],
        background: { backgroundAssetId: (background.json() as { assetId: string }).assetId },
      });
      const computed = (character as unknown as { computed: { sheet: { armorClass: SheetValue }; features: { featureAssetId: string; status: string }[] } })
        .computed;
      const statusOf = (assetId: string) => computed.features.find((row) => row.featureAssetId === assetId)?.status;

      // 10 + DEX (14: +2) + 3 from the replacement; the class's +1 no longer counts.
      expect(computed.sheet.armorClass.value).toBe(15);
      expect([statusOf(guard), statusOf(better)]).toEqual(["REPLACED", "APPLIED"]);

      // The replacement gone: the class's feature counts again.
      await db.update(features).set({ deletedAt: new Date() }).where(eq(features.assetId, better));
      const again = (await get(character.id, PLAYER)) as unknown as { computed: { sheet: { armorClass: SheetValue } } };
      expect(again.computed.sheet.armorClass.value).toBe(13);
    });

    it("counts what the character chose for a feat: raised abilities and skills", async () => {
      const klass = await createClass(true);
      const options = (codes: string[]) => codes.map((code) => ({ code, label: code }));
      const feat = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/feats`,
        payload: {
          name: "Test Training",
          category: "GENERAL",
          releasedToPlayers: true,
          choices: [
            {
              key: "ability",
              label: "Ability",
              choiceType: "ABILITY_SCORE",
              minimumSelections: 1,
              maximumSelections: 2,
              abilityIncrease: { total: 2, maximumScore: 20 },
              options: options(["dex", "con"]),
            },
            { key: "skill", label: "Skill", choiceType: "SKILL_PROFICIENCY", minimumSelections: 1, maximumSelections: 1, options: options(["animal_handling"]) },
          ],
        },
      });
      expect({ status: feat.statusCode, body: feat.statusCode === 201 ? null : feat.json() }).toEqual({ status: 201, body: null });

      const character = await createOk({
        name: "Mira",
        classes: [fighter(klass.assetId)],
        feats: [{ key: "training", featAssetId: (feat.json() as { assetId: string }).assetId, choices: { ability: ["dex"], skill: ["animal_handling"] } }],
      });
      const sheet = (
        character as unknown as { computed: { sheet: { abilities: { ability: string; score: number }[]; skills: { skill: string; proficiency: string }[] } } }
      ).computed.sheet;

      expect(sheet.abilities.find((row) => row.ability === "dex")?.score).toBe(16);
      expect(sheet.skills.find((row) => row.skill === "animal-handling")?.proficiency).toBe("PROFICIENT");
      expect(character.computed?.sheet.armorClass.value).toBe(13);
    });

    it("calculates features with the ability scores the build raises", async () => {
      const post = async (path: string, payload: Record<string, unknown>) => {
        const response = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/${path}`, payload });
        expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
        return response.json() as { assetId: string };
      };
      const raise = await post("features", {
        name: "Test hardiness",
        featureType: "PASSIVE",
        effects: [{ key: "con", payload: { type: "MODIFIER", stat: "ability.con", amount: { type: "CONST", value: 3 } }, displayOrder: 0 }],
      });
      const modifier = (ability: string) => ({ type: "VAR", key: `ability.${ability}.modifier` });
      const hide = await post("features", {
        name: "Test hide",
        featureType: "PASSIVE",
        resources: [{ key: "grit", name: "Grit", maximumExpression: modifier("con"), recovery: "LONG_REST" }],
        effects: [
          { key: "ac", payload: { type: "BASE_VALUE", stat: "ac.unarmored", value: { type: "ADD", args: [{ type: "CONST", value: 10 }, modifier("dex"), modifier("con")] } }, displayOrder: 0 },
        ],
      });
      const grant = (key: string, featureAssetId: string, displayOrder: number) => ({ key, featureAssetId, grantOperation: "GRANT", displayOrder });
      const klass = await post("classes", {
        ...FIGHTER,
        name: "Test hermit",
        levels: Array.from({ length: 20 }, (_, index) => ({
          level: index + 1,
          featureGrants: index === 0 ? [grant("hide", hide.assetId, 0), grant("hardiness", raise.assetId, 1)] : [],
        })),
      });
      const character = await createOk({ name: "Mira", classes: [fighter(klass.assetId, 1)] }, GM);

      expect(character.computed?.sheet.armorClass.value).toBe(15);
    });

    it("gives the spells, items, skills and languages of a species' features, readable for its player though unreleased", async () => {
      const post = async (path: string, payload: Record<string, unknown>) => {
        const response = await session.injectAs(GM, { method: "POST", url: `/api/v1/campaigns/${ID.campaign}/${path}`, payload });
        expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
        return response.json() as { id: string; assetId: string };
      };
      const spellOf = (name: string, level: number) =>
        post("spells", { name, level, school: "EVOCATION", castingTimeType: "ACTION", rangeType: "SELF", durationType: "INSTANTANEOUS", componentVerbal: true, description: "A test spell." });
      const granted = (key: string, grantType: string, value: string, displayOrder: number) => ({ key, payload: { type: "GRANT", grantType, value }, displayOrder });
      const choiceOf = (key: string, choiceType: string, codes: string[], displayOrder: number) => ({
        key,
        choiceType,
        minimumSelections: 1,
        maximumSelections: 1,
        displayOrder,
        options: codes.map((code) => ({ code, label: code })),
      });
      const spark = await spellOf("Test spark", 0);
      const ward = await spellOf("Test ward", 1);
      const axe = await post("items", { name: "Test axe", category: "WEAPON", weaponCategory: "MARTIAL", weaponCombatType: "MELEE", damageDiceCount: 1, damageDiceFaces: 8, damageType: "SLASHING" });
      const gifts = await post("features", {
        name: "Test gifts",
        featureType: "PASSIVE",
        choices: [choiceOf("skill", "PROFICIENCY", ["animal_handling", "survival"], 0), choiceOf("tongue", "LANGUAGE", ["elvish", "orc"], 1)],
        effects: [granted("spark", "SPELL", spark.assetId, 0), granted("axe", "ITEM_PROFICIENCY", axe.assetId, 1), granted("sight", "SENSE", "DARKVISION:60", 2)],
      });
      const later = await post("features", { name: "Test legacy", featureType: "PASSIVE", effects: [granted("ward", "SPELL", ward.assetId, 0), granted("sight", "SENSE", "DARKVISION:120", 1)] });
      const species = await post("species", {
        name: "Test folk",
        creatureType: "HUMANOID",
        lifespanMode: "RULESET_DEFAULT",
        sizeOptions: [{ size: "MEDIUM", isDefault: true }],
        movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
        featureGrants: [
          { key: "gifts", featureAssetId: gifts.assetId },
          { key: "legacy", featureAssetId: later.assetId, minimumCharacterLevel: 3 },
        ],
      });
      const klass = await createClass(true);
      const body = (level: number) => ({
        name: "Mira",
        playerId: ID.player,
        classes: [fighter(klass.assetId, level)],
        species: {
          speciesAssetId: species.assetId,
          variantAssetIds: [],
          choices: [
            { grantKey: "gifts", choiceKey: "skill", values: ["animal_handling"] },
            { grantKey: "gifts", choiceKey: "tongue", values: ["elvish"] },
          ],
        },
      });
      type Given = {
        computed: {
          spells: { spellAssetId: string; origin: string; source: string; sourceAssetId: string; classKey: string | null }[];
          sheet: {
            skills: { skill: string; proficiency: string }[];
            senses: { sense: string; range: number }[];
            proficiencies: { weapons: { assetId: string | null }[]; languages: string[] };
          };
        };
      };
      const low = (await createOk(body(1), GM)) as unknown as Given;
      const high = (await createOk(body(3), GM)) as unknown as Given;

      expect(low.computed.spells).toEqual([
        expect.objectContaining({ spellAssetId: spark.assetId, origin: "GRANTED", source: "SPECIES", sourceAssetId: species.assetId, classKey: null }),
      ]);
      expect(low.computed.sheet.senses).toEqual([{ sense: "DARKVISION", range: 60 }]);
      expect(high.computed.spells.map((spell) => spell.spellAssetId).sort()).toEqual([spark.assetId, ward.assetId].sort());
      expect(high.computed.sheet.senses).toEqual([{ sense: "DARKVISION", range: 120 }]);
      expect(high.computed.sheet.skills.find((row) => row.skill === "animal-handling")?.proficiency).toBe("PROFICIENT");
      expect(high.computed.sheet.proficiencies.weapons).toEqual([expect.objectContaining({ assetId: axe.assetId })]);
      expect(high.computed.sheet.proficiencies.languages).toEqual(["elvish"]);

      const read = (as: TestActor) => session.injectAs(as, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/spells/${ward.id}` });
      expect((await read(PLAYER)).statusCode).toBe(200);
      expect((await read(OTHER_PLAYER)).statusCode).toBe(404);

      const wrong = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/features`,
        payload: { name: "Test wrong", featureType: "PASSIVE", effects: [granted("spark", "SPELL", axe.assetId, 0)] },
      });
      expect(wrong.statusCode).toBe(409);
    });

    it("keeps a class's feature when the class's own replacement of it can't apply", async () => {
      const feature = async (name: string, amount: number) => {
        const response = await session.injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/features`,
          payload: {
            name,
            featureType: "PASSIVE",
            effects: [{ key: "ac", displayOrder: 0, payload: { type: "MODIFIER", stat: "ac", amount: { type: "CONST", value: amount } } }],
          },
        });
        expect(response.statusCode).toBe(201);
        return (response.json() as { assetId: string }).assetId;
      };
      const guard = await feature("Test Guard", 1);
      const better = await feature("Test Better Guard", 3);
      const grants: Record<number, unknown[]> = {
        1: [{ key: "guard", featureAssetId: guard, grantOperation: "GRANT", displayOrder: 0, bindings: [] }],
        2: [{ key: "better", featureAssetId: better, grantOperation: "REPLACE", targetFeatureAssetId: guard, displayOrder: 0, bindings: [] }],
      };
      const klass = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/classes`,
        payload: {
          ...FIGHTER,
          name: "Test Guardian",
          releasedToPlayers: true,
          levels: Array.from({ length: 20 }, (_, index) => ({ level: index + 1, featureGrants: grants[index + 1] ?? [] })),
        },
      });
      expect({ status: klass.statusCode, body: klass.statusCode === 201 ? null : klass.json() }).toEqual({ status: 201, body: null });
      const character = await createOk({ name: "Mira", classes: [fighter((klass.json() as { assetId: string }).assetId, 2)] });
      const armorClass = async () => ((await get(character.id, PLAYER)) as unknown as { computed: { sheet: { armorClass: SheetValue } } }).computed.sheet.armorClass.value;

      expect(await armorClass()).toBe(15);
      await db.update(features).set({ deletedAt: new Date() }).where(eq(features.assetId, better));
      expect(await armorClass()).toBe(13);
    });

    it("still refuses answers that aren't options", async () => {
      const background = await createBackground();
      const response = await create({
        name: "Mira",
        background: { backgroundAssetId: background.assetId, proficiencyChoices: { skills: ["stealth"] } },
      });

      expect(response.statusCode).toBe(409);
    });

    it("offers the class's subclasses and refuses content the player can't read", async () => {
      const klass = await createClass(true);
      const hidden = await createClass(false, "Hidden");

      expect((await preview({ classes: [fighter(hidden.assetId)] })).statusCode).toBe(404);

      const body = (await preview({ classes: [fighter(klass.assetId)] })).json() as { choices: Choice[] };
      expect(body.choices.map((item) => item.kind)).toEqual(["SUBCLASS"]);
    });

    it("previews another player's character only for those who see it whole", async () => {
      const character = await createOk({ name: "Mira" });

      expect((await preview({ characterId: character.id }, OTHER_PLAYER)).statusCode).toBe(404);
      expect((await preview({ characterId: character.id }, GM)).statusCode).toBe(200);
    });
  });

  describe("live state", () => {
    type State = {
      version: number;
      hitPoints: { current: number; max: number; temp: number };
      hitDice: { die: string; total: number; spent: number }[];
      deathSaves: { successes: number; failures: number; stable: boolean; dying: boolean; dead: boolean };
      conditions: string[];
      exhaustion: number;
      inspiration: boolean;
      spellSlots: { level: number; max: number; spent: number }[];
      pactSlots: unknown;
    };

    const change = (characterId: string, payload: Record<string, unknown>, as: TestActor = PLAYER) =>
      session.injectAs(as, { method: "POST", url: `${url}/${characterId}/state`, payload });

    const changeOk = async (characterId: string, payload: Record<string, unknown>, as: TestActor = PLAYER) => {
      const response = await change(characterId, payload, as);
      expect({ status: response.statusCode, body: response.statusCode === 200 ? null : response.json() }).toEqual({ status: 200, body: null });
      return response.json() as { characterId: string; state: State; result: { healed: number; rolls: { die: string; roll: number; total: number }[] } | null };
    };

    /** A level-3 fighter of the player: 25 hit points, three d10 hit dice, constitution +1. */
    const fighterOfPlayer = async () => {
      const klass = await createClass(true);
      return createOk({ name: "Mira", classes: [fighter(klass.assetId)] });
    };

    it("starts whole and takes damage through temporary hit points first", async () => {
      const character = await fighterOfPlayer();
      expect((character as unknown as { state: State }).state).toMatchObject({
        version: 0,
        hitPoints: { current: 25, max: 25, temp: 0 },
        hitDice: [{ die: "D10", total: 3, spent: 0 }],
      });

      await changeOk(character.id, { action: "SET_TEMP_HIT_POINTS", amount: 5 });
      const hit = await changeOk(character.id, { action: "DAMAGE", amount: 8 });
      expect(hit.state.hitPoints).toEqual({ current: 22, max: 25, temp: 0 });
      expect((hit as unknown as { hitPointChange: unknown }).hitPointChange).toEqual({ current: -3, temp: -5 });

      // Undone as amounts: what the hit did, on top of the state as it is now.
      await changeOk(character.id, { action: "DAMAGE", amount: 2 });
      const undone = await changeOk(character.id, { action: "ADJUST_HIT_POINTS", current: 3, temp: 5 });
      expect(undone.state.hitPoints).toEqual({ current: 23, max: 25, temp: 5 });
      await changeOk(character.id, { action: "SET_TEMP_HIT_POINTS", amount: 0 });

      const healed = await changeOk(character.id, { action: "HEAL", amount: 50 });
      expect(healed.state.hitPoints.current).toBe(25);
      expect(healed.state.version).toBe(6);

      // The sheet carries the state too.
      const read = (await get(character.id, PLAYER)) as unknown as { state: State };
      expect(read.state.version).toBe(6);
    });

    it("counts death saves at 0 and kills on massive damage", async () => {
      const character = await fighterOfPlayer();
      const down = await changeOk(character.id, { action: "DAMAGE", amount: 30 });
      expect(down.state.deathSaves).toMatchObject({ dying: true, failures: 0 });

      await changeOk(character.id, { action: "DEATH_SAVE", result: "SUCCESS" });
      const hit = await changeOk(character.id, { action: "DAMAGE", amount: 3 });
      expect(hit.state.deathSaves).toMatchObject({ successes: 1, failures: 1, dying: true });

      const back = await changeOk(character.id, { action: "DEATH_SAVE", result: "CRITICAL_SUCCESS" });
      expect(back.state.hitPoints.current).toBe(1);
      expect(back.state.deathSaves).toMatchObject({ successes: 0, failures: 0, dying: false });

      // 1 hit point left, 26 more is at least the maximum: dead at once.
      const dead = await changeOk(character.id, { action: "DAMAGE", amount: 27 });
      expect(dead.state.deathSaves.dead).toBe(true);
      expect((await change(character.id, { action: "HEAL", amount: 5 })).json().error.details).toMatchObject({ reason: "dead" });
      expect((await change(character.id, { action: "LONG_REST" })).statusCode).toBe(409);
    });

    it("spends hit dice on a short rest, rolled by the player or the server", async () => {
      const character = await fighterOfPlayer();
      await changeOk(character.id, { action: "DAMAGE", amount: 20 });

      const typed = await changeOk(character.id, { action: "SHORT_REST", hitDice: [{ die: "D10", count: 1, rolls: [7] }] });
      expect(typed.result).toEqual({ healed: 8, rolls: [{ die: "D10", roll: 7, total: 8 }] });
      expect(typed.state.hitPoints.current).toBe(13);

      const rolled = await changeOk(character.id, { action: "SHORT_REST", hitDice: [{ die: "D10", count: 2 }] });
      expect(rolled.result?.rolls).toHaveLength(2);
      expect(rolled.state.hitDice).toEqual([{ die: "D10", total: 3, spent: 3 }]);

      const none = await change(character.id, { action: "SHORT_REST", hitDice: [{ die: "D10", count: 1 }] });
      expect(none.json().error.details).toMatchObject({ reason: "noHitDice" });
      expect((await change(character.id, { action: "SHORT_REST", hitDice: [{ die: "D10", count: 1, rolls: [11] }] })).statusCode).toBe(409);

      // From 2024 a long rest gives every hit die back and ends one level of exhaustion.
      await changeOk(character.id, { action: "EXHAUSTION", level: 2 });
      const rested = await changeOk(character.id, { action: "LONG_REST" });
      expect(rested.state).toMatchObject({ hitPoints: { current: 25 }, hitDice: [{ spent: 0 }], exhaustion: 1 });
    });

    it("lets the player change their own state only while the campaign allows it", async () => {
      const character = await fighterOfPlayer();

      expect((await change(character.id, { action: "DAMAGE", amount: 1 }, OTHER_PLAYER)).json().error.details).toMatchObject({ reason: "notOwner" });
      expect((await change(character.id, { action: "INSPIRATION", active: true })).json().error.details).toMatchObject({ reason: "inspirationGrant" });
      await changeOk(character.id, { action: "INSPIRATION", active: true }, GM);
      expect((await changeOk(character.id, { action: "INSPIRATION", active: false })).state.inspiration).toBe(false);

      const rights = await session.injectAs(GM, {
        method: "PATCH",
        url: `/api/v1/campaigns/${ID.campaign}/settings/player-rights`,
        payload: { expectedVersion: 0, changeHitPoints: false, manageInventory: true },
      });
      expect(rights.statusCode).toBe(200);
      expect((await change(character.id, { action: "DAMAGE", amount: 1 })).json().error.details).toMatchObject({ reason: "changeHitPoints" });
      await changeOk(character.id, { action: "CONDITION", condition: "PRONE", active: true }, EDITOR);
      expect((await get(character.id, PLAYER)) as unknown as { state: State }).toMatchObject({ state: { conditions: ["PRONE"] } });
    });

    it("counts spell slots from the class table and gives them back on a long rest", async () => {
      await db.insert(rulesetSpellSlotProgressions).values([{ rulesetId: ID.ruleset, casterLevel: 3, slotLevel: 1, slotCount: 4 }]);
      const response = await session.injectAs(GM, {
        method: "POST",
        url: `/api/v1/campaigns/${ID.campaign}/classes`,
        payload: {
          ...FIGHTER,
          name: "Wizard",
          releasedToPlayers: true,
          spellcasting: {
            castingType: "FULL",
            spellcastingAbility: "int",
            unlockLevel: 1,
            preparationMode: "PREPARED",
            multiclassNumerator: 1,
            multiclassDenominator: 1,
            multiclassRounding: "DOWN",
            levels: [
              { level: 1, spellSlots: [2] },
              { level: 3, spellSlots: [4, 2] },
            ],
          },
        },
      });
      expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
      const character = await createOk({ name: "Mira", classes: [fighter((response.json() as { assetId: string }).assetId)] });
      const state = (character as unknown as { state: State }).state;
      expect(state.spellSlots).toEqual([
        { level: 1, max: 4, spent: 0 },
        { level: 2, max: 2, spent: 0 },
      ]);
      expect(state.pactSlots).toBeNull();

      await changeOk(character.id, { action: "USE_SPELL_SLOT", slot: "2", amount: 5 });
      const used = await changeOk(character.id, { action: "USE_SPELL_SLOT", slot: "1", amount: 1 });
      expect(used.state.spellSlots.map((slot) => slot.spent)).toEqual([1, 2]);
      expect((await change(character.id, { action: "USE_SPELL_SLOT", slot: "3", amount: 1 })).json().error.details).toMatchObject({ reason: "unknownSlot" });

      const rested = await changeOk(character.id, { action: "LONG_REST" });
      expect(rested.state.spellSlots.map((slot) => slot.spent)).toEqual([0, 0]);
    });

    describe("spells", () => {
      const SPELL = {
        school: "EVOCATION",
        castingTimeType: "ACTION",
        rangeType: "SELF",
        durationType: "INSTANTANEOUS",
        componentVerbal: true,
        description: "A test spell.",
        status: "ACTIVE",
        releasedToPlayers: true,
      };
      const createSpell = async (name: string, level: number, extra: Record<string, unknown> = {}) => {
        const response = await session.injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/spells`,
          payload: { ...SPELL, name, level, ...extra },
        });
        expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
        return (response.json() as { assetId: string }).assetId;
      };

      /** A wizard class with a spellbook: 2 cantrips, 2 prepared spells and two 1st-level slots at level 1. */
      const wizardWith = async (spellIds: string[], preparationMode = "SPELLBOOK", listReleased = true) => {
        const list = await session.injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/spell-lists`,
          payload: { name: "Wizard list", status: "ACTIVE", releasedToPlayers: listReleased, spellIds },
        });
        expect(list.statusCode).toBe(201);
        const response = await session.injectAs(GM, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/classes`,
          payload: {
            ...FIGHTER,
            name: "Wizard",
            releasedToPlayers: true,
            spellcasting: {
              castingType: "FULL",
              spellcastingAbility: "int",
              unlockLevel: 1,
              preparationMode,
              spellListAssetId: (list.json() as { assetId: string }).assetId,
              multiclassNumerator: 1,
              multiclassDenominator: 1,
              multiclassRounding: "DOWN",
              levels: [{ level: 1, cantripsKnown: 1, preparedSpells: 2, spellSlots: [2] }],
            },
          },
        });
        expect({ status: response.statusCode, body: response.statusCode === 201 ? null : response.json() }).toEqual({ status: 201, body: null });
        return (response.json() as { assetId: string }).assetId;
      };

      it("keeps cantrips and the spellbook in the build, prepares from the book and casts with slots", async () => {
        const light = await createSpell("Light", 0);
        const shield = await createSpell("Shield", 1);
        const bless = await createSpell("Bless", 1, { durationType: "TIMED", durationAmount: 1, durationUnit: "MINUTE", requiresConcentration: true });
        const alarm = await createSpell("Alarm", 1, { isRitual: true });
        const fireball = await createSpell("Fireball", 3);
        const offList = await createSpell("Off list", 1);
        const wizard = await wizardWith([light, shield, bless, alarm, fireball]);
        const mage = (extra: Record<string, unknown>) => ({ key: "main", classAssetId: wizard, level: 1, ...extra });

        const tooMany = await create({ name: "Mira", classes: [mage({ cantrips: [light, shield] })] });
        expect(tooMany.statusCode).toBe(409);
        expect((await create({ name: "Mira", classes: [mage({ spells: [fireball] })] })).json().error.details.issues[0]).toMatchObject({
          code: "SPELL_LEVEL",
          path: ["classes", 0, "spells", 0],
        });
        expect((await create({ name: "Mira", classes: [mage({ spells: [offList] })] })).json().error.details.issues[0]).toMatchObject({
          code: "SPELL_NOT_ON_LIST",
        });

        const character = await createOk({ name: "Mira", classes: [mage({ cantrips: [light], spells: [shield, bless, alarm] })] });
        const computed = (character as unknown as { computed: { spellcasting: { saveDc: number; attackBonus: number; maxSpellLevel: number }[]; spells: { name: string; origin: string }[] } }).computed;
        expect(computed.spellcasting[0]).toMatchObject({ maxSpellLevel: 1, saveDc: 8 + 2 - 1, attackBonus: 2 - 1 });
        expect(computed.spells.map((spell) => [spell.name, spell.origin])).toEqual([
          ["Light", "CANTRIP"],
          ["Shield", "SPELLBOOK"],
          ["Bless", "SPELLBOOK"],
          ["Alarm", "SPELLBOOK"],
        ]);

        // Not prepared yet: only cantrips and rituals from the book.
        expect((await change(character.id, { action: "CAST_SPELL", spellAssetId: bless, slot: "1" })).json().error.details).toMatchObject({ reason: "notCastable" });
        await changeOk(character.id, { action: "CAST_SPELL", spellAssetId: light, slot: null });
        await changeOk(character.id, { action: "CAST_SPELL", spellAssetId: alarm, slot: null });

        await changeOk(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: bless, prepared: true });
        await changeOk(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: shield, prepared: true });
        expect(
          (await change(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: alarm, prepared: true })).json().error.details,
        ).toMatchObject({ reason: "preparedLimit" });

        const cast = await changeOk(character.id, { action: "CAST_SPELL", spellAssetId: bless, slot: "1" });
        expect(cast.state).toMatchObject({
          spellSlots: [{ level: 1, max: 2, spent: 1 }],
          concentration: { spellAssetId: bless, level: 1 },
          preparedSpells: [
            { classKey: "main", spellAssetId: bless },
            { classKey: "main", spellAssetId: shield },
          ],
        });
        const rested = await changeOk(character.id, { action: "LONG_REST" });
        expect(rested.state).toMatchObject({ concentration: null, spellSlots: [{ level: 1, max: 2, spent: 0 }] });

        // Taking a spell out of the book drops its preparation from the view.
        const stored = await get(character.id, PLAYER);
        const changed = await update(stored, { classes: [mage({ cantrips: [light], spells: [shield, alarm] })] });
        expect(changed.statusCode).toBe(200);
        expect(((await get(character.id, PLAYER)) as unknown as { state: { preparedSpells: unknown[] } }).state.preparedSpells).toEqual([
          { classKey: "main", spellAssetId: shield },
        ]);
      });

      it("prepares from the whole list only what is on it and keeps no spells in the build", async () => {
        const bless = await createSpell("Bless", 1);
        const offList = await createSpell("Off list", 1);
        const cleric = await wizardWith([bless], "PREPARED");
        const priest = (extra: Record<string, unknown>) => ({ key: "main", classAssetId: cleric, level: 1, ...extra });

        expect((await create({ name: "Kael", classes: [priest({ spells: [bless] })] })).json().error.details.issues[0]).toMatchObject({
          code: "SPELLS_NOT_KEPT",
        });
        const carried = (spellAssetId: string) => ({ name: "Kael", classes: [priest({})], carriedOver: { preparedSpells: [{ classKey: "main", spellAssetId }] } });
        expect((await create(carried(offList))).json().error.details).toMatchObject({ reason: "notOnList" });
        expect(((await createOk(carried(bless))) as unknown as { state: { preparedSpells: unknown[] } }).state.preparedSpells).toEqual([
          { classKey: "main", spellAssetId: bless },
        ]);
        const character = await createOk({ name: "Kael", classes: [priest({})] });
        await changeOk(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: bless, prepared: true });
        expect(
          (await change(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: offList, prepared: true })).json().error.details,
        ).toMatchObject({ reason: "notOnList" });
        expect((await changeOk(character.id, { action: "CAST_SPELL", spellAssetId: bless, slot: "1" })).state.spellSlots[0]?.spent).toBe(1);
      });

      it("lets a released class bring its unreleased spell list and the list's spells to the players", async () => {
        const bless = await createSpell("Test Hidden Bless", 1, { releasedToPlayers: false });
        const cleric = await wizardWith([bless], "PREPARED", false);
        const character = await createOk({ name: "Kael", classes: [{ key: "main", classAssetId: cleric, level: 1 }] });

        await changeOk(character.id, { action: "PREPARE_SPELL", classKey: "main", spellAssetId: bless, prepared: true });

        const lookup = await session.injectAs(PLAYER, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/assets/lookup`,
          payload: { ids: [bless] },
        });
        expect((lookup.json() as { items: { id: string }[] }).items.map((row) => row.id)).toEqual([bless]);
      });
    });

    it("lets the game master rest the whole group, leaving the dead out", async () => {
      const first = await fighterOfPlayer();
      const second = await createOk({ name: "Kael", classes: [fighter((await createClass(true, "Ranger")).assetId)] }, OTHER_PLAYER);
      await changeOk(first.id, { action: "DAMAGE", amount: 10 });
      await changeOk(second.id, { action: "DAMAGE", amount: 60 }, OTHER_PLAYER);

      const rest = (as: TestActor) => session.injectAs(as, { method: "POST", url: `${url}/rest`, payload: { kind: "LONG" } });
      expect((await rest(PLAYER)).statusCode).toBe(403);

      const response = await rest(GM);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ characterIds: [first.id], skippedIds: [second.id] });
      expect(((await get(first.id, PLAYER)) as unknown as { state: State }).state.hitPoints.current).toBe(25);
    });

    it("refuses changes of archived characters", async () => {
      const character = await fighterOfPlayer();
      expect((await session.injectAs(PLAYER, { method: "DELETE", url: `${url}/${character.id}?expectedAssetVersion=${character.assetVersion}` })).statusCode).toBe(200);
      expect((await change(character.id, { action: "DAMAGE", amount: 1 })).json().error.details).toMatchObject({ reason: "characterArchived" });
    });
  });
});
