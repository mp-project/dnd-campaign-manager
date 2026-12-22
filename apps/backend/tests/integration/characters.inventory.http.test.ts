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
  campaign: "c0000000-0000-4000-8000-00000000000a",
} as const;

const actor = (actorId: string): TestActor => ({ actorId, systemRole: "USER" });

const GM = actor(ID.gm);
const PLAYER = actor(ID.player);
const OTHER_PLAYER = actor(ID.otherPlayer);

/** Strength 16 (+3), Dexterity 14 (+2). */
const ABILITIES = { str: 16, dex: 14, con: 13, int: 8, wis: 12, cha: 10 };

const LONGSWORD = {
  name: "Longsword",
  category: "WEAPON",
  weaponCategory: "MARTIAL",
  weaponCombatType: "MELEE",
  damageDiceCount: 1,
  damageDiceFaces: 8,
  damageType: "SLASHING",
  weight: 3,
};

const CHAIN_MAIL = { name: "Chain Mail", category: "ARMOR", armorCategory: "HEAVY", baseArmorClass: 16, dexterityMode: "NONE", weight: 55 };
const SHIELD = { name: "Shield", category: "SHIELD", baseArmorClass: 2, weight: 6 };
const ARROWS = { name: "Arrows", category: "ADVENTURING_GEAR", isStackable: true, weight: 0.05 };
const LUTE = { name: "Lute", category: "TOOL", toolCategory: "MUSICAL_INSTRUMENT", weight: 2 };
const DICE = { name: "Dice Set", category: "TOOL", toolCategory: "GAMING_SET" };

/** While worn, +1 armor class. */
const CLOAK = {
  name: "Cloak of Protection",
  category: "MAGIC_ITEM",
  magicItemType: "WONDROUS_ITEM",
  rarity: "UNCOMMON",
  attunementMode: "NONE",
  effects: [{ key: "guard", activation: "EQUIPPED", payload: { type: "MODIFIER", stat: "ac", amount: { type: "CONST", value: 1 } } }],
};

type Entry = { choosesBase: boolean; baseItem: { name: string } | null; category: string; id: string; version: number; identified: boolean; itemAssetId: string | null; name: string | null; quantity: number; equipped: boolean; attuned: boolean; quickAccess: string | null };

type Character = {
  id: string;
  assetId: string;
  version: number;
  inventory: Entry[];
  computed: {
    sheet: { armorClass: { value: number } };
    attacks: { name: string | null; attackBonus: number | null; damage: { bonus: number | null } }[];
    carrying: { weight: number; capacity: number };
  };
  state: { coins: Record<string, number> };
};

describe("characters: inventory", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const url = `/api/v1/campaigns/${ID.campaign}/characters`;

  const status = (response: { statusCode: number; json: () => unknown }, expected: number) => {
    expect({ status: response.statusCode, body: response.statusCode === expected ? null : response.json() }).toEqual({ status: expected, body: null });
  };

  const createItem = async (payload: Record<string, unknown>, released = true) => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/items`,
      payload: { ...payload, releasedToPlayers: released },
    });
    status(response, 201);
    return response.json() as { id: string; assetId: string; code: string };
  };

  const createCharacter = async (payload: Record<string, unknown> = {}, as: TestActor = PLAYER) => {
    const response = await session.injectAs(as, { method: "POST", url, payload: { name: "Test Hero", abilities: ABILITIES, ...payload } });
    status(response, 201);
    return response.json() as Character;
  };

  const add = (character: { id: string }, itemAssetId: string, as: TestActor = PLAYER, extra: Record<string, unknown> = {}) =>
    session.injectAs(as, { method: "POST", url: `${url}/${character.id}/inventory`, payload: { itemAssetId, ...extra } });

  const addOk = async (character: { id: string }, itemAssetId: string, as: TestActor = PLAYER, extra: Record<string, unknown> = {}) => {
    const response = await add(character, itemAssetId, as, extra);
    status(response, 201);
    return response.json() as Character;
  };

  const change = (character: { id: string }, entry: { id: string }, payload: Record<string, unknown>, as: TestActor = PLAYER) =>
    session.injectAs(as, { method: "POST", url: `${url}/${character.id}/inventory/${entry.id}`, payload });

  const changeOk = async (character: { id: string }, entry: { id: string }, payload: Record<string, unknown>, as: TestActor = PLAYER) => {
    const response = await change(character, entry, payload, as);
    status(response, 200);
    return response.json() as Character;
  };

  const read = async (character: { id: string }, as: TestActor = PLAYER) => {
    const response = await session.injectAs(as, { method: "GET", url: `${url}/${character.id}` });
    status(response, 200);
    return response.json() as Character;
  };

  const entryOf = (character: Character, name: string) => character.inventory.find((entry) => entry.name === name) as Entry;

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "CHARACTERS_INVENTORY",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(rulesetLevelProgressions).values(
      Array.from({ length: 20 }, (_, index) => ({ rulesetId: ID.ruleset, characterLevel: index + 1, proficiencyBonus: Math.ceil((index + 1) / 4) + 1 })),
    );
    await db.insert(users).values(
      [ID.gm, ID.player, ID.otherPlayer].map((id) => ({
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

  it("computes armor class, attacks and carried weight from what the character holds", async () => {
    const [sword, mail, shield] = [await createItem(LONGSWORD), await createItem(CHAIN_MAIL), await createItem(SHIELD)];
    let hero = await createCharacter();

    expect(hero.inventory).toEqual([]);
    expect(hero.computed.sheet.armorClass.value).toBe(12);

    await addOk(hero, sword.assetId);
    await addOk(hero, mail.assetId);
    hero = await addOk(hero, shield.assetId);

    // Held but not equipped: nothing changes but the weight.
    expect(hero.computed.sheet.armorClass.value).toBe(12);
    expect(hero.computed.attacks).toEqual([]);
    expect(hero.computed.carrying).toEqual({ weight: 64, capacity: 240 });

    for (const name of ["Longsword", "Chain Mail", "Shield"]) {
      const entry = entryOf(hero, name);
      hero = await changeOk(hero, entry, { action: "EQUIP", equipped: true, expectedVersion: entry.version });
    }

    // Chain mail 16 (no Dexterity) + shield 2.
    expect(hero.computed.sheet.armorClass.value).toBe(18);
    expect(hero.computed.attacks).toEqual([
      expect.objectContaining({ name: "Longsword", attackBonus: 3, damage: expect.objectContaining({ bonus: 3 }) }),
    ]);
  });

  it("counts an equipped item's effects and keeps magic items unnamed until the player knows them", async () => {
    const cloak = await createItem(CLOAK, false);
    const hero = await createCharacter();

    // Players add only what is released to them; the game master hands out anything.
    status(await add(hero, cloak.assetId), 404);
    const given = await addOk(hero, cloak.assetId, GM);
    const entry = entryOf(given, "Cloak of Protection");
    await changeOk(hero, entry, { action: "EQUIP", equipped: true, expectedVersion: entry.version });

    const seen = await read(hero);
    expect(seen.computed.sheet.armorClass.value).toBe(13);
    expect(seen.inventory).toEqual([expect.objectContaining({ identified: false, itemAssetId: null, name: null })]);

    // The unidentified item stays unknown in the compendium too.
    const itemUrl = `/api/v1/campaigns/${ID.campaign}/catalog/items/${cloak.id}`;
    status(await session.injectAs(PLAYER, { method: "GET", url: itemUrl }), 404);

    await changeOk(hero, entry, { action: "IDENTIFY" }, GM);
    status(await change(hero, entry, { action: "IDENTIFY" }), 403);

    // Identified, the player reads the item they hold; other players don't.
    status(await session.injectAs(PLAYER, { method: "GET", url: itemUrl }), 200);
    status(await session.injectAs(OTHER_PLAYER, { method: "GET", url: itemUrl }), 404);

    expect((await read(hero)).inventory).toEqual([
      expect.objectContaining({ identified: true, itemAssetId: cloak.assetId, name: "Cloak of Protection" }),
    ]);
  });

  it("names no resource of a feature an unidentified item grants, and refuses a die without faces", async () => {
    const feature = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/features`,
      payload: {
        name: "Test Hidden Charges",
        featureType: "RESOURCE",
        resources: [{ key: "charge", name: "Hidden Charge", maximumExpression: { type: "CONST", value: 3 }, recovery: "LONG_REST" }],
      },
    });
    status(feature, 201);
    const amulet = await createItem(
      {
        name: "Test Amulet",
        category: "MAGIC_ITEM",
        magicItemType: "WONDROUS_ITEM",
        rarity: "RARE",
        attunementMode: "NONE",
        featureGrants: [{ key: "charges", featureAssetId: (feature.json() as { assetId: string }).assetId, activation: "CARRIED" }],
      },
      false,
    );
    const hero = await createCharacter();
    const given = await addOk(hero, amulet.assetId, GM);
    const entry = given.inventory[0] as Entry;
    const resources = (character: unknown) => (character as { state: { resources: { name: string }[] } }).state.resources.map((row) => row.name);

    expect(resources(await read(hero, GM))).toEqual(["Hidden Charge"]);
    expect(resources(await read(hero))).toEqual([]);

    const rested = await session.injectAs(PLAYER, { method: "POST", url: `${url}/${hero.id}/state`, payload: { action: "LONG_REST" } });
    status(rested, 200);
    expect((rested.json() as { state: { resources: unknown[] } }).state.resources).toEqual([]);

    const shortRest = { action: "SHORT_REST", hitDice: [{ die: "d0", count: 1 }] };
    status(await session.injectAs(PLAYER, { method: "POST", url: `${url}/${hero.id}/state`, payload: shortRest }), 400);

    await changeOk(hero, entry, { action: "IDENTIFY" }, GM);
    expect(resources(await read(hero))).toEqual(["Hidden Charge"]);
  });

  it("computes a magic weapon from the base chosen for it, now or later", async () => {
    const sword = await createItem(LONGSWORD);
    const mail = await createItem(CHAIN_MAIL);
    const blade = await createItem({
      name: "Weapon +1",
      category: "MAGIC_ITEM",
      magicItemType: "WEAPON",
      rarity: "UNCOMMON",
      attunementMode: "NONE",
      magicBonus: 1,
      baseItem: { category: "WEAPON", itemAssetIds: [sword.assetId] },
    });
    let hero = await createCharacter();

    const options = await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/catalog/items?baseFor=${blade.assetId}` });
    status(options, 200);
    expect((options.json() as { data: { name: string }[] }).data.map((row) => row.name)).toEqual(["Longsword"]);

    status(await add(hero, blade.assetId, PLAYER, { baseItemAssetId: mail.assetId }), 409);
    status(await add(hero, sword.assetId, PLAYER, { baseItemAssetId: sword.assetId }), 409);

    hero = await addOk(hero, blade.assetId);
    expect(entryOf(hero, "Weapon +1")).toMatchObject({ choosesBase: true, baseItem: null, category: "MAGIC_ITEM" });
    hero = await changeOk(hero, entryOf(hero, "Weapon +1"), { action: "EQUIP", equipped: true, expectedVersion: 1 });
    expect(hero.computed.attacks).toEqual([]);

    const open = entryOf(hero, "Weapon +1");
    hero = await changeOk(hero, open, { action: "BASE", baseItemAssetId: sword.assetId, expectedVersion: open.version });
    expect(entryOf(hero, "Weapon +1")).toMatchObject({ baseItem: { name: "Longsword" }, category: "WEAPON" });
    expect(hero.computed.carrying.weight).toBe(3);
    expect(hero.computed.attacks).toEqual([
      expect.objectContaining({ name: "Weapon +1", attackBonus: 4, damage: expect.objectContaining({ dice: { count: 1, faces: 8 }, bonus: 4 }) }),
    ]);

    const archived = await session.injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}/items/${sword.id}?expectedAssetVersion=1` });
    status(archived, 409);
  });

  it("lets the player run only their own character's inventory, while the campaign allows it", async () => {
    const arrows = await createItem(ARROWS);
    const hero = await createCharacter();
    const stack = entryOf(await addOk(hero, arrows.assetId, PLAYER, { quantity: 20 }), "Arrows");

    status(await add(hero, arrows.assetId, OTHER_PLAYER), 403);
    status(await change(hero, stack, { action: "QUANTITY", delta: -1, expectedVersion: stack.version }, OTHER_PLAYER), 403);

    const settings = await session.injectAs(GM, {
      method: "PATCH",
      url: `/api/v1/campaigns/${ID.campaign}/settings/player-rights`,
      payload: { manageInventory: false, expectedVersion: 0 },
    });
    status(settings, 200);

    const refused = await change(hero, stack, { action: "QUANTITY", delta: -1, expectedVersion: stack.version });
    expect([refused.statusCode, (refused.json() as { error: { details: { reason: string } } }).error.details.reason]).toEqual([403, "manageInventory"]);

    const changed = await changeOk(hero, stack, { action: "QUANTITY", delta: -5, expectedVersion: stack.version }, GM);
    expect(entryOf(changed, "Arrows").quantity).toBe(15);
  });

  it("gives items to another character, removes them and refuses stale versions", async () => {
    const arrows = await createItem(ARROWS);
    const hero = await createCharacter();
    const friend = await createCharacter({ name: "Test Friend" }, OTHER_PLAYER);
    const stack = entryOf(await addOk(hero, arrows.assetId, PLAYER, { quantity: 20 }), "Arrows");

    const after = await changeOk(hero, stack, { action: "GIVE", characterId: friend.id, quantity: 5, expectedVersion: stack.version });
    expect(entryOf(after, "Arrows").quantity).toBe(15);
    expect(entryOf(await read(friend, OTHER_PLAYER), "Arrows").quantity).toBe(5);

    // The old version no longer counts.
    status(await change(hero, stack, { action: "REMOVE", expectedVersion: stack.version }), 412);

    // Another character's item isn't this character's.
    const theirs = entryOf(await read(friend, OTHER_PLAYER), "Arrows");
    status(await change(hero, theirs, { action: "REMOVE", expectedVersion: theirs.version }), 404);

    const current = entryOf(after, "Arrows");
    const removed = await changeOk(hero, current, { action: "REMOVE", expectedVersion: current.version });
    expect(removed.inventory).toEqual([]);
  });

  it("keeps an item at hand at a named place until it is put away or given on", async () => {
    const arrows = await createItem(ARROWS);
    let hero = await addOk(await createCharacter(), arrows.assetId, PLAYER, { quantity: 20 });
    const friend = await createCharacter({ name: "Friend" }, OTHER_PLAYER);
    const place = async (value: string | null) => {
      const entry = entryOf(hero, "Arrows");
      hero = await changeOk(hero, entry, { action: "QUICK_ACCESS", place: value, expectedVersion: entry.version });
      return entryOf(hero, "Arrows").quickAccess;
    };

    expect(entryOf(hero, "Arrows").quickAccess).toBeNull();
    expect(await place(" Belt ")).toBe("Belt");
    expect(await place(null)).toBeNull();
    expect(await place("Quiver")).toBe("Quiver");
    status(await change(hero, entryOf(hero, "Arrows"), { action: "QUICK_ACCESS", place: "", expectedVersion: entryOf(hero, "Arrows").version }), 400);

    const entry = entryOf(hero, "Arrows");
    hero = await changeOk(hero, entry, { action: "GIVE", characterId: friend.id, quantity: 5, expectedVersion: entry.version });
    expect(entryOf(hero, "Arrows").quickAccess).toBe("Quiver");
    expect(entryOf(await read(friend, OTHER_PLAYER), "Arrows").quickAccess).toBeNull();
  });

  it("keeps coins in the purse, never below zero", async () => {
    const hero = await createCharacter();
    const coins = (changes: Record<string, number>) =>
      session.injectAs(PLAYER, { method: "POST", url: `${url}/${hero.id}/state`, payload: { action: "COINS", changes } });

    status(await coins({ GP: 15, SP: 3 }), 200);
    status(await coins({ GP: -5 }), 200);
    const refused = await coins({ SP: -4 });
    expect([refused.statusCode, (refused.json() as { error: { details: { reason: string } } }).error.details.reason]).toEqual([409, "notEnoughCoins"]);

    expect((await read(hero)).state.coins).toEqual({ CP: 0, SP: 3, EP: 0, GP: 10, PP: 0 });
  });

  it("gives a new character the starting equipment of its class", async () => {
    const [sword, mail, lute] = [await createItem(LONGSWORD), await createItem(CHAIN_MAIL), await createItem(LUTE)];
    const dice = await createItem(DICE);
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `/api/v1/campaigns/${ID.campaign}/classes`,
      payload: {
        name: "Fighter",
        releasedToPlayers: true,
        hitDie: "D10",
        firstLevelHitPoints: 10,
        fixedHitPointsPerLevel: 6,
        subclassSelectionLevel: 3,
        primaryAbilities: { combinationMode: "ALL", abilities: ["str"] },
        choices: [
          { key: "subclass", level: 3, choiceType: "SUBCLASS", minimumSelections: 1, maximumSelections: 1, optionFilter: { assetTypes: ["SUBCLASS"] }, displayOrder: 0 },
        ],
        startingEquipment: [
          {
            code: "kit",
            name: "Kit",
            optionType: "MIXED",
            currencyAmount: 4,
            currencyCode: "GP",
            displayOrder: 0,
            entries: [
              { entryType: "FIXED_ITEM", itemAssetId: sword.assetId, quantity: 2, choiceGroup: "weapon" },
              { entryType: "FIXED_ITEM", itemAssetId: mail.assetId, choiceGroup: "weapon" },
              { entryType: "TOOL_CHOICE", choiceCount: 1, typedFilter: { categories: ["MUSICAL_INSTRUMENT"] } },
            ],
          },
        ],
      },
    });
    status(response, 201);
    const fighter = response.json() as { assetId: string };
    const classes = [{ key: "main", classAssetId: fighter.assetId, level: 1 }];

    const wrongPick = await session.injectAs(PLAYER, {
      method: "POST",
      url,
      payload: {
        name: "Test Hero",
        abilities: ABILITIES,
        classes,
        startingEquipment: { class: { optionCode: "kit", alternatives: { weapon: 0 }, picks: { 2: [dice.assetId] } } },
      },
    });
    expect([wrongPick.statusCode, (wrongPick.json() as { error: { details: { issues: { path: unknown[]; code: string }[] } } }).error.details.issues]).toEqual([
      409,
      [expect.objectContaining({ path: ["startingEquipment", "class", "picks", "2"], code: "EQUIPMENT_FILTER" })],
    ]);

    const noAlternative = await session.injectAs(PLAYER, {
      method: "POST",
      url,
      payload: { name: "Test Hero", abilities: ABILITIES, classes, startingEquipment: { class: { optionCode: "kit", picks: { 2: [lute.assetId] } } } },
    });
    status(noAlternative, 409);

    const hero = await createCharacter({
      classes,
      startingEquipment: { class: { optionCode: "kit", alternatives: { weapon: 0 }, picks: { 2: [lute.assetId] } } },
    });

    // Two longswords don't stack: two pieces of their own.
    expect(hero.inventory.map((entry) => [entry.name, entry.quantity]).sort()).toEqual([
      ["Longsword", 1],
      ["Longsword", 1],
      ["Lute", 1],
    ]);
    expect(hero.state.coins.GP).toBe(4);
  });

  it("takes over what a character had before, with the rights its player has", async () => {
    const [mail, arrows, lute] = await Promise.all([createItem(CHAIN_MAIL), createItem(ARROWS), createItem(LUTE)]);
    const cloak = await createItem({ ...CLOAK, attunementMode: "REQUIRED" });
    const secret = await createItem({ ...LONGSWORD, name: "Hidden Blade" }, false);
    const carriedOver = {
      items: [
        { itemAssetId: mail.assetId, equipped: true, attuned: true },
        { itemAssetId: arrows.assetId, quantity: 20, quickAccess: "Quiver" },
        { itemAssetId: lute.assetId, quantity: 2 },
        { itemAssetId: cloak.assetId, equipped: true, attuned: true },
      ],
      coins: { GP: 15, SP: 0 },
      experience: 900,
      hitPoints: 7,
      temporaryHitPoints: 3,
    };
    const overrides = { maxHitPoints: 12 };
    const hero = (await createCharacter({ carriedOver, overrides })) as Character & {
      experience: number;
      state: { hitPoints: { current: number; max: number; temp: number } };
    };

    expect(hero.inventory.map((entry) => [entry.name, entry.quantity, entry.equipped, entry.attuned, entry.quickAccess]).sort()).toEqual([
      ["Arrows", 20, false, false, "Quiver"],
      ["Chain Mail", 1, true, false, null],
      ["Cloak of Protection", 1, true, true, null],
      ["Lute", 1, false, false, null],
      ["Lute", 1, false, false, null],
    ]);
    expect(hero.computed.sheet.armorClass.value).toBe(17);
    expect(hero.state).toMatchObject({ coins: { GP: 15 }, hitPoints: { current: 7, max: 12, temp: 3 } });
    expect(hero.experience).toBe(900);

    const post = (items: unknown[]) =>
      session.injectAs(PLAYER, { method: "POST", url, payload: { name: "Test Hero", abilities: ABILITIES, carriedOver: { items } } });
    status(await post([{ itemAssetId: secret.assetId }]), 404);
    status(await post([{ itemAssetId: lute.assetId, quantity: 5000 }]), 409);

    const rights = await session.injectAs(GM, {
      method: "PATCH",
      url: `/api/v1/campaigns/${ID.campaign}/settings/player-rights`,
      payload: { manageInventory: false, expectedVersion: 0 },
    });
    status(rights, 200);
    status(await post([{ itemAssetId: lute.assetId }]), 403);
  });
});
