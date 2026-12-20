import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { actors, assetLinks, assetMedia, assets, assetTranslations, playlists, sounds, characters, characterStates, chronicleEntries, gameTableArrivals, gameTableRuns, gameTableVisits, campaignFlags, campaignMemberships, campaignSettings, campaigns, classes, features, feats, backgrounds, itemInstanceKnowledge, itemInstances, items, locationMarkers, locationPositions, locations, mediaFiles, notes, npcs, factions, monsters, quests, encounters, storylines, storylineSectionPositions, storylineSections, reputationAccounts, reputationEntries, rulesets, sessionReminders, sessionResponses, sessions, species, speciesVariants, spellLists, spells, subclasses, tags, users } from "#core/db/schema";

/**
 * A campaign with one row of every tracked kind (and a foreign campaign beside it): members of
 * every role, rule content of each module, a note, a place, a person, a faction with a reputation account, a quest that booked reputation, a playlist and a sound the place suggests, a session the player is invited to and answered, a monster with its stat block, an encounter with it that booked reputation, a storyline with two connected scenes (a route, a condition and an effect naming a story flag, a place on the board), file, tag and link. Used where a test must
 * cover every module at once (history rights, deleting a campaign for good).
 */
export const FULL_CAMPAIGN_IDS = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  otherRuleset: "10000000-0000-4000-8000-000000002014",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  outsider: "a0000000-0000-4000-8000-000000000003",
  admin: "a0000000-0000-4000-8000-000000000004",
  editor: "a0000000-0000-4000-8000-000000000005",
  former: "a0000000-0000-4000-8000-000000000006",
  foreignGm: "a0000000-0000-4000-8000-000000000007",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  foreignCampaign: "c0000000-0000-4000-8000-00000000000b",
  asset: "d0000000-0000-4000-8000-00000000000a",
  linkedAsset: "d0000000-0000-4000-8000-00000000000b",
  assetLink: "f0000000-0000-4000-8000-00000000000a",
  tag: "f0000000-0000-4000-8000-00000000000b",
  media: "f0000000-0000-4000-8000-00000000000c",
  assetMedia: "f0000000-0000-4000-8000-00000000000d",
  assetTranslation: "f0000000-0000-4000-8000-0000000000e1",
  playerMembership: "e0000000-0000-4000-8000-00000000000a",
  campaignSettings: "e0000000-0000-4000-8000-00000000000b",
  noteAsset: "d0000000-0000-4000-8000-00000000000c",
  note: "f0000000-0000-4000-8000-00000000000e",
  featureAsset: "d0000000-0000-4000-8000-00000000000d",
  feature: "f0000000-0000-4000-8000-00000000000f",
  classAsset: "d0000000-0000-4000-8000-00000000000e",
  class: "f0000000-0000-4000-8000-000000000010",
  speciesAsset: "d0000000-0000-4000-8000-00000000000f",
  species: "f0000000-0000-4000-8000-000000000011",
  variantAsset: "d0000000-0000-4000-8000-000000000010",
  variant: "f0000000-0000-4000-8000-000000000012",
  featAsset: "d0000000-0000-4000-8000-000000000011",
  feat: "f0000000-0000-4000-8000-000000000013",
  spellAsset: "d0000000-0000-4000-8000-000000000012",
  spell: "f0000000-0000-4000-8000-000000000014",
  spellListAsset: "d0000000-0000-4000-8000-000000000013",
  spellList: "f0000000-0000-4000-8000-000000000015",
  itemAsset: "d0000000-0000-4000-8000-000000000014",
  item: "f0000000-0000-4000-8000-000000000016",
  itemInstance: "f0000000-0000-4000-8000-000000000017",
  itemKnowledge: "f0000000-0000-4000-8000-000000000018",
  subclassAsset: "d0000000-0000-4000-8000-000000000015",
  subclass: "f0000000-0000-4000-8000-000000000019",
  backgroundAsset: "d0000000-0000-4000-8000-000000000016",
  background: "f0000000-0000-4000-8000-00000000001a",
  locationAsset: "d0000000-0000-4000-8000-000000000017",
  location: "f0000000-0000-4000-8000-00000000001b",
  locationPosition: "f0000000-0000-4000-8000-00000000001c",
  locationMarker: "f0000000-0000-4000-8000-00000000001d",
  npcAsset: "d0000000-0000-4000-8000-000000000018",
  npc: "f0000000-0000-4000-8000-00000000001e",
  factionAsset: "d0000000-0000-4000-8000-000000000019",
  faction: "f0000000-0000-4000-8000-00000000001f",
  monsterAsset: "d0000000-0000-4000-8000-00000000001a",
  monster: "f0000000-0000-4000-8000-000000000020",
  actor: "f0000000-0000-4000-8000-000000000021",
  npcActor: "f0000000-0000-4000-8000-000000000022",
  reputationAccount: "f0000000-0000-4000-8000-000000000023",
  reputationEntry: "f0000000-0000-4000-8000-000000000024",
  placeReputationAccount: "f0000000-0000-4000-8000-000000000025",
  reputationShare: "f0000000-0000-4000-8000-000000000026",
  reputationReversal: "f0000000-0000-4000-8000-000000000027",
  questAsset: "d0000000-0000-4000-8000-00000000001b",
  quest: "f0000000-0000-4000-8000-000000000028",
  questReputation: "f0000000-0000-4000-8000-000000000029",
  encounterAsset: "d0000000-0000-4000-8000-00000000001c",
  encounter: "f0000000-0000-4000-8000-00000000002a",
  encounterReputation: "f0000000-0000-4000-8000-00000000002b",
  storylineAsset: "d0000000-0000-4000-8000-00000000001d",
  storyline: "f0000000-0000-4000-8000-00000000002c",
  startSectionAsset: "d0000000-0000-4000-8000-00000000001e",
  startSection: "f0000000-0000-4000-8000-00000000002d",
  endSectionAsset: "d0000000-0000-4000-8000-00000000001f",
  endSection: "f0000000-0000-4000-8000-00000000002e",
  campaignFlag: "f0000000-0000-4000-8000-00000000002f",
  playlistAsset: "d0000000-0000-4000-8000-000000000020",
  playlist: "f0000000-0000-4000-8000-000000000030",
  soundAsset: "d0000000-0000-4000-8000-000000000021",
  sound: "f0000000-0000-4000-8000-000000000031",
  characterAsset: "d0000000-0000-4000-8000-000000000022",
  character: "f0000000-0000-4000-8000-000000000032",
  sessionAsset: "d0000000-0000-4000-8000-000000000023",
  session: "f0000000-0000-4000-8000-000000000033",
} as const;

export async function seedFullCampaign(db: AppDatabase): Promise<void> {
  const ID = FULL_CAMPAIGN_IDS;


  await db.insert(rulesets).values(
    [
      { id: ID.ruleset, code: "RIGHTS_MAIN" },
      { id: ID.otherRuleset, code: "RIGHTS_OTHER" },
    ].map((ruleset) => ({
      ...ruleset,
      name: "Ruleset",
      description: null,
      status: "ACTIVE" as const,
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
      attribution: null,
    })),
  );
  await db.insert(users).values(
    [ID.gm, ID.player, ID.outsider, ID.admin, ID.editor, ID.former, ID.foreignGm].map((id) => ({
      id,
      email: `${id}@example.test`,
      displayName: "User",
      systemRole: id === ID.admin ? ("ADMIN" as const) : ("USER" as const),
      status: "ACTIVE" as const,
      emailVerifiedAt: new Date(),
    })),
  );
  await db.insert(campaigns).values(
    [
      { id: ID.campaign, ownerUserId: ID.gm, slug: "own" },
      { id: ID.foreignCampaign, ownerUserId: ID.foreignGm, slug: "foreign" },
    ].map((campaign) => ({
      ...campaign,
      rulesetId: ID.ruleset,
      name: "Campaign",
      status: "ACTIVE" as const,
      createdBy: campaign.ownerUserId,
    })),
  );
  await db
    .insert(campaignSettings)
    .values({ id: ID.campaignSettings, campaignId: ID.campaign, reputation: { enabled: true }, createdBy: ID.gm });
  await db.insert(campaignMemberships).values([
    { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
    {
      id: ID.playerMembership,
      campaignId: ID.campaign,
      userId: ID.player,
      role: "PLAYER",
      createdBy: ID.gm,
    },
    { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
    {
      campaignId: ID.campaign,
      userId: ID.former,
      role: "EDITOR",
      status: "REVOKED",
      revokedAt: new Date(),
      revokedBy: ID.gm,
      createdBy: ID.gm,
    },
    {
      campaignId: ID.foreignCampaign,
      userId: ID.foreignGm,
      role: "EDITOR",
      createdBy: ID.foreignGm,
    },
  ]);
  await db.insert(assets).values(
    [
      { id: ID.asset, title: "Ember", slug: "ember" },
      { id: ID.linkedAsset, title: "Spark", slug: "spark" },
    ].map((asset) => ({
      ...asset,
      scope: "CAMPAIGN" as const,
      origin: "CUSTOM" as const,
      campaignId: ID.campaign,
      assetType: "SPELL" as const,
      status: "ACTIVE" as const,
    })),
  );
  await db.insert(assets).values({
    id: ID.noteAsset,
    title: "Letter",
    slug: "letter",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "NOTE",
    status: "ACTIVE",
  });
  await db.insert(notes).values({
    id: ID.note,
    campaignId: ID.campaign,
    assetId: ID.noteAsset,
    category: "LORE",
    content: "Start",
  });
  await db.insert(assets).values({
    id: ID.locationAsset,
    title: "Harbour",
    slug: "harbour",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "LOCATION",
    status: "ACTIVE",
  });
  await db.insert(locations).values({
    id: ID.location,
    campaignId: ID.campaign,
    assetId: ID.locationAsset,
    locationType: "CITY",
    description: "Start",
  });
  await db.insert(locationPositions).values({
    id: ID.locationPosition,
    campaignId: ID.campaign,
    locationId: ID.location,
    assetId: ID.locationAsset,
    view: "BOARD",
    x: 0.5,
    y: 0.5,
  });
  await db.insert(locationMarkers).values({
    id: ID.locationMarker,
    campaignId: ID.campaign,
    locationId: ID.location,
    assetId: ID.locationAsset,
    number: 1,
    label: "Start",
    x: 0.5,
    y: 0.5,
  });
  await db.insert(assets).values({
    id: ID.npcAsset,
    title: "Harbour master",
    slug: "harbour-master",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "NPC",
    status: "ACTIVE",
  });
  await db.insert(npcs).values({
    id: ID.npc,
    campaignId: ID.campaign,
    assetId: ID.npcAsset,
    locationAssetId: ID.locationAsset,
    description: "Start",
    level: 3,
  });
  // The person's stat block, so deleting the campaign takes the stat blocks of persons along too.
  await db.insert(actors).values({
    id: ID.npcActor,
    campaignId: ID.campaign,
    assetId: ID.npcAsset,
    abilities: Object.fromEntries(
      ["str", "dex", "con", "int", "wis", "cha"].map((ability) => [
        ability,
        { score: 10, savingThrowProficient: false, savingThrowOverride: null },
      ]),
    ),
    languages: { entries: [], telepathyFeet: null, note: null },
    combat: {
      armorClass: 11,
      armorClassNote: null,
      hitPointFormula: null,
      hitPointMaximum: 9,
      initiativeBonus: null,
      proficiencyBonus: null,
      legendaryActions: null,
    },
  });
  await db.insert(assets).values({
    id: ID.factionAsset,
    title: "Harbour guard",
    slug: "harbour-guard",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "FACTION",
    status: "ACTIVE",
  });
  await db.insert(factions).values({
    id: ID.faction,
    campaignId: ID.campaign,
    assetId: ID.factionAsset,
    type: "GUARD",
    seatLocationAssetId: ID.locationAsset,
    description: "Start",
  });
  await db.insert(reputationAccounts).values({
    id: ID.reputationAccount,
    campaignId: ID.campaign,
    subjectAssetId: ID.factionAsset,
    createdBy: ID.gm,
  });
  await db.insert(reputationEntries).values({
    id: ID.reputationEntry,
    campaignId: ID.campaign,
    accountId: ID.reputationAccount,
    subjectAssetId: ID.factionAsset,
    delta: 10,
    pointsAfter: 10,
    source: "MANUAL",
    note: "Helped the guard",
    createdBy: ID.gm,
  });
  // A share passed on to the faction's seat and a reversal: entries naming entries.
  await db.insert(reputationAccounts).values({
    id: ID.placeReputationAccount,
    campaignId: ID.campaign,
    subjectAssetId: ID.locationAsset,
    createdBy: ID.gm,
  });
  await db.insert(reputationEntries).values([
    {
      id: ID.reputationShare,
      campaignId: ID.campaign,
      accountId: ID.placeReputationAccount,
      subjectAssetId: ID.locationAsset,
      delta: 2,
      pointsAfter: 2,
      source: "SHARE",
      causedByEntryId: ID.reputationEntry,
      createdBy: ID.gm,
    },
    {
      id: ID.reputationReversal,
      campaignId: ID.campaign,
      accountId: ID.reputationAccount,
      subjectAssetId: ID.factionAsset,
      delta: -10,
      pointsAfter: 0,
      source: "MANUAL",
      reversesEntryId: ID.reputationEntry,
      createdBy: ID.gm,
    },
  ]);
  // A quest given by the faction, which booked reputation when it was completed.
  await db.insert(assets).values({
    id: ID.questAsset,
    title: "Missing patrol",
    slug: "missing-patrol",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "QUEST",
    status: "ACTIVE",
  });
  await db.insert(quests).values({
    id: ID.quest,
    campaignId: ID.campaign,
    assetId: ID.questAsset,
    type: "SIDE",
    state: "COMPLETED",
    giverAssetId: ID.factionAsset,
    locationAssetId: ID.locationAsset,
    description: "Start",
    goals: [{ key: "find", text: "Find the patrol", done: true, optional: false, hidden: false }],
    rewards: { experience: 600, coins: [], items: [], other: null, reputation: [{ subjectAssetId: ID.factionAsset, success: 5, failure: null }] },
  });
  await db.insert(reputationEntries).values({
    id: ID.questReputation,
    campaignId: ID.campaign,
    accountId: ID.reputationAccount,
    subjectAssetId: ID.factionAsset,
    delta: 5,
    pointsAfter: 5,
    source: "QUEST",
    sourceAssetId: ID.questAsset,
    sourceKey: "1:COMPLETED",
    createdBy: ID.gm,
  });
  await db.insert(assets).values({
    id: ID.monsterAsset,
    title: "Goblin",
    slug: "goblin",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "MONSTER",
    status: "ACTIVE",
  });
  await db.insert(actors).values({
    id: ID.actor,
    campaignId: ID.campaign,
    assetId: ID.monsterAsset,
    abilities: Object.fromEntries(
      ["str", "dex", "con", "int", "wis", "cha"].map((ability) => [
        ability,
        { score: 10, savingThrowProficient: false, savingThrowOverride: null },
      ]),
    ),
    languages: { entries: [], telepathyFeet: null, note: null },
    combat: {
      armorClass: 12,
      armorClassNote: null,
      hitPointFormula: null,
      hitPointMaximum: 7,
      initiativeBonus: null,
      proficiencyBonus: null,
      legendaryActions: null,
    },
  });
  await db.insert(monsters).values({
    id: ID.monster,
    campaignId: ID.campaign,
    assetId: ID.monsterAsset,
    actorId: ID.actor,
    challengeRating: "1/4",
    loot: { items: [{ itemAssetId: ID.itemAsset, quantity: "1", chance: 50 }], coins: [] },
    description: "Start",
  });
  // An encounter with the goblin at the place, won, which booked reputation with the faction.
  await db.insert(assets).values({
    id: ID.encounterAsset,
    title: "Ambush",
    slug: "ambush",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "ENCOUNTER",
    status: "ACTIVE",
  });
  await db.insert(encounters).values({
    id: ID.encounter,
    campaignId: ID.campaign,
    assetId: ID.encounterAsset,
    state: "COMPLETED",
    outcome: "VICTORY",
    locationAssetId: ID.locationAsset,
    description: "Start",
    monsters: [{ monsterAssetId: ID.monsterAsset, count: 3 }],
    npcs: [{ npcAssetId: ID.npcAsset, side: "ALLY" }],
    rewards: {
      experienceFromMonsters: true,
      experience: null,
      coins: [],
      items: [],
      other: null,
      reputation: [{ subjectAssetId: ID.factionAsset, victory: 3, defeat: null }],
    },
  });
  await db.insert(reputationEntries).values({
    id: ID.encounterReputation,
    campaignId: ID.campaign,
    accountId: ID.reputationAccount,
    subjectAssetId: ID.factionAsset,
    delta: 3,
    pointsAfter: 8,
    source: "ENCOUNTER",
    sourceAssetId: ID.encounterAsset,
    sourceKey: "VICTORY",
    createdBy: ID.gm,
  });
  // A story flag the storyline's connection waits for and its start sets.
  await db.insert(campaignFlags).values({ id: ID.campaignFlag, campaignId: ID.campaign, name: "Pact broken", createdBy: ID.gm });
  // A storyline whose start at the place leads to an end, with the encounter as a step.
  await db.insert(assets).values([
    { id: ID.storylineAsset, title: "Fog pact", slug: "fog-pact", scope: "CAMPAIGN", origin: "CUSTOM", campaignId: ID.campaign, assetType: "STORYLINE", status: "ACTIVE" },
    { id: ID.startSectionAsset, title: "Into the fog", slug: "into-the-fog", scope: "CAMPAIGN", origin: "CUSTOM", campaignId: ID.campaign, assetType: "STORYLINE_SECTION", status: "ACTIVE" },
    { id: ID.endSectionAsset, title: "Light again", slug: "light-again", scope: "CAMPAIGN", origin: "CUSTOM", campaignId: ID.campaign, assetType: "STORYLINE_SECTION", status: "ACTIVE" },
  ]);
  await db.insert(storylines).values({
    id: ID.storyline,
    campaignId: ID.campaign,
    assetId: ID.storylineAsset,
    description: "Start",
    acts: [{ key: "act-1", title: "Act I", summary: null }],
    routes: [{ key: "honest", name: "Honest way", color: "GREEN", description: null }],
    connections: [
      {
        key: "on",
        fromSectionId: ID.startSection,
        toSectionId: ID.endSection,
        outcomeKeys: ["go"],
        note: null,
        condition: { type: "FLAG", flagId: ID.campaignFlag },
        routeKey: "honest",
      },
    ],
  });
  await db.insert(storylineSections).values([
    {
      id: ID.startSection,
      campaignId: ID.campaign,
      assetId: ID.startSectionAsset,
      storylineId: ID.storyline,
      actKey: "act-1",
      kind: "START",
      locationAssetId: ID.locationAsset,
      description: "Start",
      outcomes: [{ key: "go", label: "Go on" }],
      steps: [
        { key: "fight", title: "Fight", type: "COMBAT", durationMinutes: 30, description: "", locationAssetId: null, npcAssetId: ID.npcAsset, encounterAssetId: ID.encounterAsset },
      ],
      effects: [{ key: "break", outcomeKey: "go", note: null, type: "FLAG", flagId: ID.campaignFlag, set: true }],
    },
    {
      id: ID.endSection,
      campaignId: ID.campaign,
      assetId: ID.endSectionAsset,
      storylineId: ID.storyline,
      actKey: "act-1",
      kind: "END",
      endKind: "GOOD",
      epilogue: "Dawn",
    },
  ]);
  await db.insert(storylineSectionPositions).values({ sectionId: ID.startSection, campaignId: ID.campaign, view: "BOARD", x: 120, y: -40 });
  await db.insert(assets).values({
    id: ID.featureAsset,
    title: "Rage",
    slug: "rage",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "FEATURE",
    status: "ACTIVE",
  });
  await db.insert(features).values({
    id: ID.feature,
    campaignId: ID.campaign,
    assetId: ID.featureAsset,
    code: "rage",
    featureType: "ACTIVE",
  });
  await db.insert(assets).values({
    id: ID.classAsset,
    title: "Barbarian",
    slug: "barbarian",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "CLASS",
    status: "ACTIVE",
  });
  await db.insert(classes).values({
    id: ID.class,
    campaignId: ID.campaign,
    assetId: ID.classAsset,
    code: "barbarian",
    hitDie: "D12",
    firstLevelHitPoints: 12,
    fixedHitPointsPerLevel: 7,
    subclassSelectionLevel: 3,
    primaryAbilities: { combinationMode: "ALL", abilities: ["str"] },
    levels: Array.from({ length: 20 }, (_, index) => ({ level: index + 1, featureGrants: [] })),
    choices: [
      {
        key: "subclass",
        level: 3,
        grantKey: null,
        choiceType: "SUBCLASS",
        minimumSelections: 1,
        maximumSelections: 1,
        replacementPolicy: "NONE",
        optionFilter: { assetTypes: ["SUBCLASS"] },
        displayOrder: 0,
        options: [],
      },
    ],
    multiclass: { combinationMode: "ALL", abilityRequirements: [] },
  });
  await db.insert(assets).values({
    id: ID.subclassAsset,
    title: "Berserker",
    slug: "berserker",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "SUBCLASS",
    status: "ACTIVE",
  });
  await db.insert(subclasses).values({
    id: ID.subclass,
    campaignId: ID.campaign,
    assetId: ID.subclassAsset,
    classId: ID.class,
    code: "berserker",
  });
  await db.insert(assets).values(
    [
      { id: ID.speciesAsset, title: "Elf", slug: "elf", assetType: "SPECIES" as const },
      { id: ID.variantAsset, title: "Drow", slug: "drow", assetType: "SPECIES_VARIANT" as const },
    ].map((asset) => ({
      ...asset,
      scope: "CAMPAIGN" as const,
      origin: "CUSTOM" as const,
      campaignId: ID.campaign,
      status: "ACTIVE" as const,
    })),
  );
  await db.insert(species).values({
    id: ID.species,
    campaignId: ID.campaign,
    assetId: ID.speciesAsset,
    code: "elf",
    creatureType: "HUMANOID",
    lifespanMode: "RULESET_DEFAULT",
    sizeOptions: [{ size: "MEDIUM", isDefault: true, displayOrder: 0 }],
    movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
    variantGroups: [
      {
        code: "lineage",
        name: "Lineage",
        minimumSelections: 1,
        maximumSelections: 1,
        required: true,
        displayOrder: 0,
      },
    ],
  });
  await db.insert(speciesVariants).values({
    id: ID.variant,
    campaignId: ID.campaign,
    assetId: ID.variantAsset,
    speciesId: ID.species,
    variantGroupCode: "lineage",
    code: "drow",
  });
  await db.insert(assets).values({
    id: ID.featAsset,
    title: "Alert",
    slug: "alert",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "FEAT",
    status: "ACTIVE",
  });
  await db.insert(feats).values({
    id: ID.feat,
    campaignId: ID.campaign,
    assetId: ID.featAsset,
    code: "alert",
    category: "GENERAL",
    repeatability: { mode: "ONCE", maximumOccurrences: null, repeatabilityChoiceKey: null },
  });
  await db.insert(assets).values({
    id: ID.backgroundAsset,
    title: "Acolyte",
    slug: "acolyte",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "BACKGROUND",
    status: "ACTIVE",
  });
  await db.insert(backgrounds).values({
    id: ID.background,
    campaignId: ID.campaign,
    assetId: ID.backgroundAsset,
    code: "acolyte",
    abilityRule: { mode: "CHOOSE_2024", allowedAbilities: ["int", "wis", "cha"], totalIncrease: 3, maximumPerAbility: 2 },
  });
  await db.insert(assets).values([
    {
      id: ID.spellAsset,
      title: "Light",
      slug: "light",
      scope: "CAMPAIGN",
      origin: "CUSTOM",
      campaignId: ID.campaign,
      assetType: "SPELL",
      status: "ACTIVE",
    },
    {
      id: ID.spellListAsset,
      title: "Wizard",
      slug: "wizard",
      scope: "CAMPAIGN",
      origin: "CUSTOM",
      campaignId: ID.campaign,
      assetType: "SPELL_LIST",
      status: "ACTIVE",
    },
  ]);
  await db.insert(spells).values({
    id: ID.spell,
    campaignId: ID.campaign,
    assetId: ID.spellAsset,
    code: "light",
    level: 0,
    school: "EVOCATION",
    description: "Bright",
    castingTimeType: "ACTION",
    rangeType: "TOUCH",
    durationType: "TIMED",
    durationAmount: 1,
    durationUnit: "HOUR",
  });
  await db.insert(spellLists).values({
    id: ID.spellList,
    campaignId: ID.campaign,
    assetId: ID.spellListAsset,
    code: "wizard",
  });
  await db.insert(assets).values({
    id: ID.itemAsset,
    title: "Rope",
    slug: "rope",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "ITEM",
    status: "ACTIVE",
  });
  await db.insert(items).values({
    id: ID.item,
    campaignId: ID.campaign,
    assetId: ID.itemAsset,
    code: "rope",
    category: "ADVENTURING_GEAR",
  });
  await db.insert(itemInstances).values({
    id: ID.itemInstance,
    campaignId: ID.campaign,
    itemAssetId: ID.itemAsset,
  });
  await db.insert(itemInstanceKnowledge).values({
    id: ID.itemKnowledge,
    campaignId: ID.campaign,
    instanceId: ID.itemInstance,
    knowledgeLevel: "SEEN",
  });
  await db.insert(mediaFiles).values({
    id: ID.media,
    campaignId: ID.campaign,
    scope: "CAMPAIGN",
    storageKey: `media/${ID.campaign}/${ID.media}.pdf`,
    originalName: "map.pdf",
    mimeType: "application/pdf",
    sizeBytes: 4,
    sha256: "a".repeat(64),
    status: "READY",
    uploadedBy: ID.gm,
  });
  await db.insert(assetMedia).values({
    id: ID.assetMedia,
    campaignId: ID.campaign,
    assetId: ID.asset,
    mediaId: ID.media,
    role: "DOCUMENT",
  });
  await db.update(assets).set({ language: "de" }).where(eq(assets.id, ID.asset));
  await db.insert(assetTranslations).values({ id: ID.assetTranslation, campaignId: ID.campaign, assetId: ID.asset, language: "en", title: "In English" });
  // Music: a playlist and an ambience sound the place suggests.
  await db.insert(assets).values([
    { id: ID.playlistAsset, title: "Tavern", slug: "tavern", assetType: "PLAYLIST" as const },
    { id: ID.soundAsset, title: "Rain", slug: "rain", assetType: "SOUND" as const },
  ].map((asset) => ({ ...asset, scope: "CAMPAIGN" as const, origin: "CUSTOM" as const, campaignId: ID.campaign, status: "ACTIVE" as const })));
  await db.insert(playlists).values({ id: ID.playlist, campaignId: ID.campaign, assetId: ID.playlistAsset, mood: "FESTIVE" });
  await db.insert(sounds).values({ id: ID.sound, campaignId: ID.campaign, assetId: ID.soundAsset, kind: "AMBIENCE", loop: true });
  await db.update(locations).set({ ambienceAssetIds: [ID.soundAsset] }).where(eq(locations.id, ID.location));
  // A session the player is invited to and answered.
  await db.insert(assets).values({
    id: ID.sessionAsset,
    title: "Game night",
    slug: "game-night",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "SESSION",
    status: "ACTIVE",
  });
  await db.insert(sessions).values({
    id: ID.session,
    campaignId: ID.campaign,
    assetId: ID.sessionAsset,
    number: 1,
    state: "INVITED",
    startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    participantIds: [ID.player],
    startSectionAssetId: ID.startSectionAsset,
    invitedAt: new Date(),
  });
  await db.insert(sessionResponses).values({
    sessionId: ID.session,
    campaignId: ID.campaign,
    userId: ID.player,
    response: "YES",
  });
  await db.insert(sessionReminders).values({
    sessionId: ID.session,
    campaignId: ID.campaign,
    kind: "ANSWER",
    dueFor: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
  });
  await db.insert(chronicleEntries).values({
    campaignId: ID.campaign,
    sessionId: ID.session,
    kind: "NOTE",
    occurredAt: new Date(),
    text: "The group reached the gate.",
    createdBy: ID.gm,
  });
  // The player's character.
  await db.insert(assets).values({
    id: ID.characterAsset,
    title: "Mira",
    slug: "mira",
    scope: "CAMPAIGN",
    origin: "CUSTOM",
    campaignId: ID.campaign,
    assetType: "PLAYER_CHARACTER",
    status: "ACTIVE",
    createdBy: ID.player,
  });
  await db.insert(characters).values({
    id: ID.character,
    campaignId: ID.campaign,
    assetId: ID.characterAsset,
    playerId: ID.player,
    abilities: { str: 10, dex: 12, con: 14, int: 8, wis: 13, cha: 15 },
    createdBy: ID.player,
  });
  await db.insert(gameTableRuns).values({ sessionId: ID.session, campaignId: ID.campaign, presentUserIds: [ID.player] });
  await db.insert(gameTableVisits).values({
    campaignId: ID.campaign,
    sessionId: ID.session,
    sectionId: ID.startSection,
    storylineId: ID.storyline,
    sectionAssetId: ID.startSectionAsset,
    enteredAt: new Date(),
  });
  await db.insert(gameTableArrivals).values({
    campaignId: ID.campaign,
    sessionId: ID.session,
    characterAssetId: ID.characterAsset,
    locationAssetId: ID.locationAsset,
    arrivedAt: new Date(),
  });
  await db.insert(characterStates).values({
    characterId: ID.character,
    campaignId: ID.campaign,
    state: {
      hitPointLoss: 3,
      tempHitPoints: 0,
      hitDiceSpent: {},
      deathSaves: { successes: 0, failures: 0, stable: false },
      conditions: ["PRONE"],
      exhaustion: 0,
      inspiration: false,
      resourcesSpent: {},
      slotsSpent: {},
      preparedSpells: {},
      concentration: null,
      coins: { GP: 12 },
    },
  });
  await db.insert(tags).values({
    id: ID.tag,
    campaignId: ID.campaign,
    name: "Start",
    normalizedName: "start",
  });
  await db.insert(assetLinks).values({
    id: ID.assetLink,
    campaignId: ID.campaign,
    sourceAssetId: ID.asset,
    targetAssetId: ID.linkedAsset,
    relationType: "RELATED_TO",
  });
}
