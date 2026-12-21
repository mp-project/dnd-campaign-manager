import { and, desc, eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { actors, assetLinks, assetMedia, assets, assetTranslations, playlists, sounds, characters, backgrounds, campaignFlags, campaignMemberships, campaignSettings, campaigns, classes, features, feats, itemInstanceKnowledge, itemInstances, items, locationMarkers, locationPositions, locations, notes, npcs, factions, monsters, quests, encounters, storylines, storylineSections, rulesets, sessions, species, speciesVariants, spellLists, spells, subclasses, tags, users, entityChangeEvents } from "#core/db/schema";
import { accountChanges } from "#test/helpers/accountChanges";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { FULL_CAMPAIGN_IDS, seedFullCampaign } from "#test/helpers/fullCampaign";
import { loadRegisteredEntities } from "#test/helpers/registeredEntities";
import { rulesetWrites } from "#test/helpers/rulesetWrites";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = FULL_CAMPAIGN_IDS;

type Role = "outsider" | "former" | "foreignGm" | "player" | "editor" | "gm" | "admin";

const ROLES: readonly Role[] = ["outsider", "former", "foreignGm", "player", "editor", "gm", "admin"];

const ACTORS: Record<Role, TestActor> = {
  outsider: { actorId: ID.outsider, systemRole: "USER" },
  former: { actorId: ID.former, systemRole: "USER" },
  foreignGm: { actorId: ID.foreignGm, systemRole: "USER" },
  player: { actorId: ID.player, systemRole: "USER" },
  editor: { actorId: ID.editor, systemRole: "USER" },
  gm: { actorId: ID.gm, systemRole: "USER" },
  admin: { actorId: ID.admin, systemRole: "ADMIN" },
};

/** The foreign GM claims the own campaign in the header while the path points elsewhere. */
const HEADERS: Partial<Record<Role, Record<string, string>>> = {
  foreignGm: { "x-campaign-id": ID.foreignCampaign },
};

const assetMediaUrl = `/api/v1/campaigns/${ID.campaign}/assets/${ID.asset}/media/${ID.assetMedia}`;
const assetTranslationUrl = `/api/v1/campaigns/${ID.campaign}/assets/${ID.asset}/translations/en`;
const tagUrl = `/api/v1/campaigns/${ID.campaign}/tags/${ID.tag}`;
const assetLinkUrl = `/api/v1/campaigns/${ID.campaign}/assets/${ID.asset}/links/${ID.assetLink}`;
const noteUrl = `/api/v1/campaigns/${ID.campaign}/notes/${ID.note}`;
const locationUrl = `/api/v1/campaigns/${ID.campaign}/locations/${ID.location}`;
const npcUrl = `/api/v1/campaigns/${ID.campaign}/npcs/${ID.npc}`;
const characterUrl = `/api/v1/campaigns/${ID.campaign}/characters/${ID.character}`;
const factionUrl = `/api/v1/campaigns/${ID.campaign}/factions/${ID.faction}`;
const playlistUrl = `/api/v1/campaigns/${ID.campaign}/playlists/${ID.playlist}`;
const soundUrl = `/api/v1/campaigns/${ID.campaign}/sounds/${ID.sound}`;
const questUrl = `/api/v1/campaigns/${ID.campaign}/quests/${ID.quest}`;
const sessionUrl = `/api/v1/campaigns/${ID.campaign}/sessions/${ID.session}`;
const encounterUrl = `/api/v1/campaigns/${ID.campaign}/encounters/${ID.encounter}`;
const storylineUrl = `/api/v1/campaigns/${ID.campaign}/storylines/${ID.storyline}`;
const sectionUrl = `${storylineUrl}/sections/${ID.startSection}`;
const monsterUrl = `/api/v1/campaigns/${ID.campaign}/monsters/${ID.monster}`;
const reputationAccountsUrl = `/api/v1/campaigns/${ID.campaign}/reputation/accounts`;
const flagUrl = `/api/v1/campaigns/${ID.campaign}/flags/${ID.campaignFlag}`;
const positionsUrl = `/api/v1/campaigns/${ID.campaign}/locations/positions`;
const markerUrl = `${locationUrl}/markers/${ID.locationMarker}`;
const featureUrl = `/api/v1/campaigns/${ID.campaign}/features/${ID.feature}`;
const classUrl = `/api/v1/campaigns/${ID.campaign}/classes/${ID.class}`;
const subclassUrl = `/api/v1/campaigns/${ID.campaign}/subclasses/${ID.subclass}`;
const speciesUrl = `/api/v1/campaigns/${ID.campaign}/species/${ID.species}`;
const variantUrl = `${speciesUrl}/variants/${ID.variant}`;
const featUrl = `/api/v1/campaigns/${ID.campaign}/feats/${ID.feat}`;
const backgroundUrl = `/api/v1/campaigns/${ID.campaign}/backgrounds/${ID.background}`;
const spellUrl = `/api/v1/campaigns/${ID.campaign}/spells/${ID.spell}`;
const spellListUrl = `/api/v1/campaigns/${ID.campaign}/spell-lists/${ID.spellList}`;
const itemUrl = `/api/v1/campaigns/${ID.campaign}/items/${ID.item}`;
const itemInstanceUrl = `/api/v1/campaigns/${ID.campaign}/item-instances/${ID.itemInstance}`;

type Inject = ReturnType<typeof buildTestApp>["injectAs"];
type Response = Awaited<ReturnType<Inject>>;

type Fixture = {
  id: string;
  /** Roles that may read the history. Everyone else gets 404 for everything. */
  readers: readonly Role[];
  /** Answer to undoing a change, for those who may read. */
  revert: Partial<Record<Role, number>>;
  /** Answer to restoring a version, for those who may read. */
  restore: Partial<Record<Role, number>>;
  /** Roles that may change the row directly. */
  changers: readonly Role[];
  /** Writes one more change as somebody allowed to, so there is an entry to undo. */
  change(): Promise<void>;
  /** The direct change that everybody else must be refused. */
  attempt(role: Role): Promise<Response>;
};

describe("history rights of every tracked entity", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  // A new app per test, because one test sends more requests than one route allows in its window.
  let session: ReturnType<typeof buildTestApp>;

  const as = (role: Role, request: Parameters<Inject>[1]) =>
    session.injectAs(ACTORS[role], {
      ...request,
      headers: { ...request.headers, ...HEADERS[role] },
    });

  const rowVersion = async (table: typeof assetLinks | typeof assetMedia | typeof assetTranslations | typeof assets | typeof playlists | typeof sounds | typeof backgrounds | typeof classes | typeof features | typeof feats | typeof spells | typeof spellLists | typeof items | typeof itemInstances | typeof itemInstanceKnowledge | typeof species | typeof speciesVariants | typeof subclasses | typeof notes | typeof locations | typeof locationPositions | typeof locationMarkers | typeof npcs | typeof characters | typeof factions | typeof quests | typeof encounters | typeof storylines | typeof storylineSections | typeof monsters | typeof sessions | typeof actors | typeof tags | typeof campaigns | typeof campaignMemberships | typeof campaignSettings | typeof campaignFlags | typeof rulesets | typeof users, id: string) => {
    const [row] = await db
      .select({ version: table.version })
      .from(table as typeof campaigns)
      .where(eq(table.id, id));

    return row!.version;
  };

  let counter = 0;
  const unique = () => {
    counter += 1;

    return `Name ${counter}`;
  };

  const patchAs = (role: Role, url: string, payload: Record<string, unknown>) =>
    as(role, { method: "PATCH", url, payload });

  const putAs = (role: Role, url: string, payload: Record<string, unknown>) =>
    as(role, { method: "PUT", url, payload });

  const postAs = (role: Role, url: string, payload: Record<string, unknown>) =>
    as(role, { method: "POST", url, payload });

  const expectOk = (response: Response) => {
    expect(response.statusCode).toBeLessThan(300);
  };

  let reputationEntryAccount: string = ID.reputationAccount;

  /** A new person with a reputation account that starts at 5, opened by the game master. */
  const openReputationAccount = async () => {
    const person = await postAs("gm", `/api/v1/campaigns/${ID.campaign}/npcs`, { name: unique() });
    expectOk(person);
    const account = await postAs("gm", reputationAccountsUrl, {
      subjectAssetId: (person.json() as { assetId: string }).assetId,
      points: 5,
    });
    expectOk(account);

    return account.json() as { id: string; lastEntry: { id: string } };
  };

  const FIXTURES: Record<string, Fixture> = {
    campaign: {
      id: ID.campaign,
      readers: ["gm", "admin"],
      revert: { gm: 200, admin: 200 },
      restore: { gm: 200, admin: 200 },
      changers: ["gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", `/api/v1/campaigns/${ID.campaign}`, {
            name: unique(),
            expectedVersion: await rowVersion(campaigns, ID.campaign),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, `/api/v1/campaigns/${ID.campaign}`, {
          name: "Taken over",
          expectedVersion: await rowVersion(campaigns, ID.campaign),
        }),
    },
    campaignSettings: {
      id: ID.campaignSettings,
      // Only the game master changes the settings; members read them, but not their history.
      readers: ["gm", "admin"],
      revert: { gm: 200, admin: 200 },
      restore: { gm: 200, admin: 200 },
      changers: ["gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", `/api/v1/campaigns/${ID.campaign}/settings/table-rules`, {
            notes: unique(),
            expectedVersion: await rowVersion(campaignSettings, ID.campaignSettings),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, `/api/v1/campaigns/${ID.campaign}/settings/table-rules`, {
          notes: "Taken over",
          expectedVersion: await rowVersion(campaignSettings, ID.campaignSettings),
        }),
    },
    campaignFlag: {
      id: ID.campaignFlag,
      // Story flags are the game master's and the editors'; players don't learn of them.
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", flagUrl, {
            name: unique(),
            expectedVersion: await rowVersion(campaignFlags, ID.campaignFlag),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, flagUrl, {
          name: "Taken over",
          expectedVersion: await rowVersion(campaignFlags, ID.campaignFlag),
        }),
    },
    campaignMembership: {
      id: ID.playerMembership,
      // The player's own row: seeing it is not enough, players may not change it.
      readers: ["editor", "gm", "admin"],
      revert: { editor: 409, gm: 409, admin: 409 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        const url = `/api/v1/campaigns/${ID.campaign}/members/${ID.playerMembership}`;

        // There and back, so the player stays a player for the next checks.
        for (const role of ["EDITOR", "PLAYER"]) {
          expectOk(
            await patchAs("gm", url, {
              role,
              expectedVersion: await rowVersion(campaignMemberships, ID.playerMembership),
            }),
          );
        }
      },
      attempt: async (role) =>
        patchAs(role, `/api/v1/campaigns/${ID.campaign}/members/${ID.playerMembership}`, {
          role: "EDITOR",
          expectedVersion: await rowVersion(campaignMemberships, ID.playerMembership),
        }),
    },
    asset: {
      // The asset row of a spell, archived and restored through the spell's routes.
      id: ID.spellAsset,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 403, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        const [row] = await db.select().from(assets).where(eq(assets.id, ID.spellAsset));

        const expectedAssetVersion = row!.version;

        expectOk(
          row!.status === "ARCHIVED"
            ? await as("gm", {
                method: "POST",
                url: `${spellUrl}/restore`,
                payload: { expectedAssetVersion },
              })
            : await as("gm", {
                method: "DELETE",
                url: `${spellUrl}?expectedAssetVersion=${expectedAssetVersion}`,
              }),
        );
      },
      attempt: async (role) => {
        const [row] = await db.select().from(assets).where(eq(assets.id, ID.spellAsset));

        return as(role, {
          method: "DELETE",
          url: `${spellUrl}?expectedAssetVersion=${row!.version}`,
        });
      },
    },
    assetLink: {
      id: ID.assetLink,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", assetLinkUrl, {
            label: unique(),
            expectedVersion: await rowVersion(assetLinks, ID.assetLink),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, assetLinkUrl, {
          label: "Taken over",
          expectedVersion: await rowVersion(assetLinks, ID.assetLink),
        }),
    },
    assetMedia: {
      id: ID.assetMedia,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", assetMediaUrl, {
            title: unique(),
            expectedVersion: await rowVersion(assetMedia, ID.assetMedia),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, assetMediaUrl, {
          title: "Taken over",
          expectedVersion: await rowVersion(assetMedia, ID.assetMedia),
        }),
    },
    assetTranslation: {
      id: ID.assetTranslation,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await putAs("gm", assetTranslationUrl, {
            texts: { title: unique() },
            expectedVersion: await rowVersion(assetTranslations, ID.assetTranslation),
          }),
        );
      },
      attempt: async (role) =>
        putAs(role, assetTranslationUrl, {
          texts: { title: "Taken over" },
          expectedVersion: await rowVersion(assetTranslations, ID.assetTranslation),
        }),
    },
    note: {
      id: ID.note,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", noteUrl, {
            content: unique(),
            expectedVersion: await rowVersion(notes, ID.note),
            expectedAssetVersion: await rowVersion(assets, ID.noteAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, noteUrl, {
          content: "Taken over",
          expectedVersion: await rowVersion(notes, ID.note),
          expectedAssetVersion: await rowVersion(assets, ID.noteAsset),
        }),
    },
    location: {
      id: ID.location,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", locationUrl, {
            description: unique(),
            expectedVersion: await rowVersion(locations, ID.location),
            expectedAssetVersion: await rowVersion(assets, ID.locationAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, locationUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(locations, ID.location),
          expectedAssetVersion: await rowVersion(assets, ID.locationAsset),
        }),
    },
    npc: {
      id: ID.npc,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", npcUrl, {
            description: unique(),
            expectedVersion: await rowVersion(npcs, ID.npc),
            expectedAssetVersion: await rowVersion(assets, ID.npcAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, npcUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(npcs, ID.npc),
          expectedAssetVersion: await rowVersion(assets, ID.npcAsset),
        }),
    },
    character: {
      id: ID.character,
      // The player whose character it is reads its history; undoing is left to them for their own
      // changes only, so the game master's change here is refused.
      readers: ["player", "editor", "gm", "admin"],
      revert: { player: 403, editor: 200, gm: 200, admin: 200 },
      restore: { player: 403, editor: 403, gm: 200, admin: 200 },
      changers: ["player", "editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", characterUrl, {
            personality: unique(),
            expectedVersion: await rowVersion(characters, ID.character),
            expectedAssetVersion: await rowVersion(assets, ID.characterAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, characterUrl, {
          personality: "Taken over",
          expectedVersion: await rowVersion(characters, ID.character),
          expectedAssetVersion: await rowVersion(assets, ID.characterAsset),
        }),
    },
    playlist: {
      id: ID.playlist,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        const [row] = await db.select().from(playlists).where(eq(playlists.id, ID.playlist));
        expectOk(
          await patchAs("gm", playlistUrl, {
            mood: row?.mood === "CALM" ? "TENSION" : "CALM",
            expectedVersion: await rowVersion(playlists, ID.playlist),
            expectedAssetVersion: await rowVersion(assets, ID.playlistAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, playlistUrl, {
          mood: "SAD",
          expectedVersion: await rowVersion(playlists, ID.playlist),
          expectedAssetVersion: await rowVersion(assets, ID.playlistAsset),
        }),
    },
    sound: {
      id: ID.sound,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        const [row] = await db.select().from(sounds).where(eq(sounds.id, ID.sound));
        expectOk(
          await patchAs("gm", soundUrl, {
            volume: ((row?.volume ?? 0) + 7) % 100,
            expectedVersion: await rowVersion(sounds, ID.sound),
            expectedAssetVersion: await rowVersion(assets, ID.soundAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, soundUrl, {
          volume: 1,
          expectedVersion: await rowVersion(sounds, ID.sound),
          expectedAssetVersion: await rowVersion(assets, ID.soundAsset),
        }),
    },
    faction: {
      id: ID.faction,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", factionUrl, {
            description: unique(),
            expectedVersion: await rowVersion(factions, ID.faction),
            expectedAssetVersion: await rowVersion(assets, ID.factionAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, factionUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(factions, ID.faction),
          expectedAssetVersion: await rowVersion(assets, ID.factionAsset),
        }),
    },
    encounter: {
      id: ID.encounter,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", encounterUrl, {
            description: unique(),
            expectedVersion: await rowVersion(encounters, ID.encounter),
            expectedAssetVersion: await rowVersion(assets, ID.encounterAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, encounterUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(encounters, ID.encounter),
          expectedAssetVersion: await rowVersion(assets, ID.encounterAsset),
        }),
    },
    storyline: {
      id: ID.storyline,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", storylineUrl, {
            description: unique(),
            expectedVersion: await rowVersion(storylines, ID.storyline),
            expectedAssetVersion: await rowVersion(assets, ID.storylineAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, storylineUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(storylines, ID.storyline),
          expectedAssetVersion: await rowVersion(assets, ID.storylineAsset),
        }),
    },
    storylineSection: {
      id: ID.startSection,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", sectionUrl, {
            readAloud: unique(),
            expectedVersion: await rowVersion(storylineSections, ID.startSection),
            expectedAssetVersion: await rowVersion(assets, ID.startSectionAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, sectionUrl, {
          readAloud: "Taken over",
          expectedVersion: await rowVersion(storylineSections, ID.startSection),
          expectedAssetVersion: await rowVersion(assets, ID.startSectionAsset),
        }),
    },
    quest: {
      id: ID.quest,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", questUrl, {
            description: unique(),
            expectedVersion: await rowVersion(quests, ID.quest),
            expectedAssetVersion: await rowVersion(assets, ID.questAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, questUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(quests, ID.quest),
          expectedAssetVersion: await rowVersion(assets, ID.questAsset),
        }),
    },
    session: {
      id: ID.session,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", sessionUrl, {
            agenda: unique(),
            expectedVersion: await rowVersion(sessions, ID.session),
            expectedAssetVersion: await rowVersion(assets, ID.sessionAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, sessionUrl, {
          agenda: "Taken over",
          expectedVersion: await rowVersion(sessions, ID.session),
          expectedAssetVersion: await rowVersion(assets, ID.sessionAsset),
        }),
    },
    monster: {
      id: ID.monster,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", monsterUrl, {
            description: unique(),
            expectedVersion: await rowVersion(monsters, ID.monster),
            expectedAssetVersion: await rowVersion(assets, ID.monsterAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, monsterUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(monsters, ID.monster),
          expectedAssetVersion: await rowVersion(assets, ID.monsterAsset),
        }),
    },
    // Opened once and never changed: a change is another entry, so nothing of the row is undone.
    // Each round opens a new account through the API, so there is a history to read.
    reputationAccount: {
      id: ID.reputationAccount,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 409, gm: 409, admin: 409 },
      // Nothing of it can be restored, so restoring changes nothing.
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        FIXTURES.reputationAccount!.id = (await openReputationAccount()).id;
      },
      attempt: async (role) =>
        postAs(role, `${reputationAccountsUrl}/${FIXTURES.reputationAccount!.id}/adjust`, { delta: 5, note: "Taken over" }),
    },
    // Written once; taking it back is a new entry.
    reputationEntry: {
      id: ID.reputationEntry,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 409, gm: 409, admin: 409 },
      // Nothing of it can be restored, so restoring changes nothing.
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        const account = await openReputationAccount();
        FIXTURES.reputationEntry!.id = account.lastEntry.id;
        reputationEntryAccount = account.id;
      },
      attempt: async (role) =>
        postAs(role, `${reputationAccountsUrl}/${reputationEntryAccount}/entries/${FIXTURES.reputationEntry!.id}/reverse`, {}),
    },
    actor: {
      id: ID.actor,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", monsterUrl, {
            statBlock: { expectedVersion: await rowVersion(actors, ID.actor), creatureSubtype: unique() },
            expectedVersion: await rowVersion(monsters, ID.monster),
            expectedAssetVersion: await rowVersion(assets, ID.monsterAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, monsterUrl, {
          statBlock: { expectedVersion: await rowVersion(actors, ID.actor), creatureSubtype: "taken-over" },
          expectedVersion: await rowVersion(monsters, ID.monster),
          expectedAssetVersion: await rowVersion(assets, ID.monsterAsset),
        }),
    },
    locationPosition: {
      id: ID.locationPosition,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await putAs("gm", positionsUrl, {
            view: "BOARD",
            positions: [
              { locationId: ID.location, position: { x: Math.random(), y: 0.25 }, expectedVersion: await rowVersion(locationPositions, ID.locationPosition) },
            ],
          }),
        );
      },
      attempt: async (role) =>
        putAs(role, positionsUrl, {
          view: "BOARD",
          positions: [
            { locationId: ID.location, position: { x: 0.1, y: 0.1 }, expectedVersion: await rowVersion(locationPositions, ID.locationPosition) },
          ],
        }),
    },
    locationMarker: {
      id: ID.locationMarker,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", markerUrl, { label: unique(), expectedVersion: await rowVersion(locationMarkers, ID.locationMarker) }),
        );
      },
      attempt: async (role) =>
        patchAs(role, markerUrl, { label: "Taken over", expectedVersion: await rowVersion(locationMarkers, ID.locationMarker) }),
    },
    class: {
      id: ID.class,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", classUrl, {
            description: unique(),
            expectedVersion: await rowVersion(classes, ID.class),
            expectedAssetVersion: await rowVersion(assets, ID.classAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, classUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(classes, ID.class),
          expectedAssetVersion: await rowVersion(assets, ID.classAsset),
        }),
    },
    subclass: {
      id: ID.subclass,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", subclassUrl, {
            description: unique(),
            expectedVersion: await rowVersion(subclasses, ID.subclass),
            expectedAssetVersion: await rowVersion(assets, ID.subclassAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, subclassUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(subclasses, ID.subclass),
          expectedAssetVersion: await rowVersion(assets, ID.subclassAsset),
        }),
    },
    species: {
      id: ID.species,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", speciesUrl, {
            description: unique(),
            expectedVersion: await rowVersion(species, ID.species),
            expectedAssetVersion: await rowVersion(assets, ID.speciesAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, speciesUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(species, ID.species),
          expectedAssetVersion: await rowVersion(assets, ID.speciesAsset),
        }),
    },
    feat: {
      id: ID.feat,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", featUrl, {
            description: unique(),
            expectedVersion: await rowVersion(feats, ID.feat),
            expectedAssetVersion: await rowVersion(assets, ID.featAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, featUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(feats, ID.feat),
          expectedAssetVersion: await rowVersion(assets, ID.featAsset),
        }),
    },
    background: {
      id: ID.background,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", backgroundUrl, {
            description: unique(),
            expectedVersion: await rowVersion(backgrounds, ID.background),
            expectedAssetVersion: await rowVersion(assets, ID.backgroundAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, backgroundUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(backgrounds, ID.background),
          expectedAssetVersion: await rowVersion(assets, ID.backgroundAsset),
        }),
    },
    spell: {
      id: ID.spell,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", spellUrl, {
            description: unique(),
            expectedVersion: await rowVersion(spells, ID.spell),
            expectedAssetVersion: await rowVersion(assets, ID.spellAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, spellUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(spells, ID.spell),
          expectedAssetVersion: await rowVersion(assets, ID.spellAsset),
        }),
    },
    spellList: {
      id: ID.spellList,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", spellListUrl, {
            description: unique(),
            expectedVersion: await rowVersion(spellLists, ID.spellList),
            expectedAssetVersion: await rowVersion(assets, ID.spellListAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, spellListUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(spellLists, ID.spellList),
          expectedAssetVersion: await rowVersion(assets, ID.spellListAsset),
        }),
    },
    item: {
      id: ID.item,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", itemUrl, {
            description: unique(),
            expectedVersion: await rowVersion(items, ID.item),
            expectedAssetVersion: await rowVersion(assets, ID.itemAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, itemUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(items, ID.item),
          expectedAssetVersion: await rowVersion(assets, ID.itemAsset),
        }),
    },
    itemInstance: {
      id: ID.itemInstance,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", itemInstanceUrl, {
            customName: unique(),
            expectedVersion: await rowVersion(itemInstances, ID.itemInstance),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, itemInstanceUrl, {
          customName: "Taken over",
          expectedVersion: await rowVersion(itemInstances, ID.itemInstance),
        }),
    },
    itemInstanceKnowledge: {
      id: ID.itemKnowledge,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await as("gm", {
            method: "POST",
            url: `${itemInstanceUrl}/identify`,
            payload: {
              userId: null,
              knowledgeLevel: "SEEN",
              knownName: unique(),
              expectedVersion: await rowVersion(itemInstanceKnowledge, ID.itemKnowledge),
            },
          }),
        );
      },
      attempt: async (role) =>
        as(role, {
          method: "POST",
          url: `${itemInstanceUrl}/identify`,
          payload: {
            userId: null,
            knowledgeLevel: "IDENTIFIED",
            knownName: "Taken over",
            expectedVersion: await rowVersion(itemInstanceKnowledge, ID.itemKnowledge),
          },
        }),
    },
    speciesVariant: {
      id: ID.variant,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", variantUrl, {
            description: unique(),
            expectedVersion: await rowVersion(speciesVariants, ID.variant),
            expectedAssetVersion: await rowVersion(assets, ID.variantAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, variantUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(speciesVariants, ID.variant),
          expectedAssetVersion: await rowVersion(assets, ID.variantAsset),
        }),
    },
    feature: {
      id: ID.feature,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", featureUrl, {
            description: unique(),
            expectedVersion: await rowVersion(features, ID.feature),
            expectedAssetVersion: await rowVersion(assets, ID.featureAsset),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, featureUrl, {
          description: "Taken over",
          expectedVersion: await rowVersion(features, ID.feature),
          expectedAssetVersion: await rowVersion(assets, ID.featureAsset),
        }),
    },
    tag: {
      id: ID.tag,
      readers: ["editor", "gm", "admin"],
      revert: { editor: 200, gm: 200, admin: 200 },
      restore: { editor: 403, gm: 200, admin: 200 },
      changers: ["editor", "gm", "admin"],
      change: async () => {
        expectOk(
          await patchAs("gm", tagUrl, {
            name: unique(),
            expectedVersion: await rowVersion(tags, ID.tag),
          }),
        );
      },
      attempt: async (role) =>
        patchAs(role, tagUrl, {
          name: "Taken over",
          expectedVersion: await rowVersion(tags, ID.tag),
        }),
    },
    ruleset: {
      id: ID.otherRuleset,
      readers: ["admin"],
      revert: { admin: 200 },
      restore: { admin: 200 },
      changers: ["admin"],
      change: async () => {
        expect(
          (await rulesetWrites(session.app).update(ACTORS.admin, ID.otherRuleset, {
            name: unique(),
            expectedVersion: await rowVersion(rulesets, ID.otherRuleset),
          })).statusCode,
        ).toBe(200);
      },
      // Only the status is read, the one part of an answer the kernel's writes share with a route's.
      attempt: async (role) =>
        (await rulesetWrites(session.app).update(ACTORS[role], ID.otherRuleset, {
          name: "Taken over",
          expectedVersion: await rowVersion(rulesets, ID.otherRuleset),
        })) as unknown as Response,
    },
    user: {
      id: ID.player,
      // Accounts are changed and their history shown only in the admin website.
      readers: [],
      revert: {},
      restore: {},
      changers: [],
      change: async () => {
        for (const status of ["LOCKED", "ACTIVE"] as const) {
          await accountChanges(session.app).change(ACTORS.admin, ID.player, { status });
        }
      },
      attempt: async (role) =>
        patchAs(role, `/api/v1/users/${ID.player}`, {
          status: "LOCKED",
          expectedVersion: await rowVersion(users, ID.player),
        }),
    },
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await seedFullCampaign(db);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("has a fixture for every registered entity", async () => {
    const registered = (await loadRegisteredEntities()).map((entity) => entity.type).sort();

    expect(Object.keys(FIXTURES).sort()).toEqual(registered);
  });

  describe.each(Object.entries(FIXTURES))("%s", (type, fixture) => {
    // Read when used: a fixture may point at a row its change just created.
    const historyUrl = () => `/api/v1/history/${type}/${fixture.id}`;

    // From the table, so a history nobody may read still has entries to try.
    const adminEntries = () =>
      db
        .select({ eventId: entityChangeEvents.id })
        .from(entityChangeEvents)
        .where(and(eq(entityChangeEvents.entityType, type), eq(entityChangeEvents.entityId, fixture.id)))
        .orderBy(desc(entityChangeEvents.seq));

    it("answers read, version, undo and restore per role", async () => {
      for (const role of ROLES) {
        await fixture.change();

        const reader = fixture.readers.includes(role);
        const list = await as(role, { method: "GET", url: historyUrl() });
        const version = await as(role, { method: "GET", url: `${historyUrl()}/versions/1` });
        const [latest] = await adminEntries();
        const undo = await as(role, {
          method: "POST",
          url: `/api/v1/history/events/${latest!.eventId}/revert`,
          payload: {},
        });
        const restore = await as(role, {
          method: "POST",
          url: `${historyUrl()}/versions/1/restore`,
          payload: {},
        });

        expect({
          role,
          list: list.statusCode,
          version: version.statusCode,
          undo: undo.statusCode,
          restore: restore.statusCode,
        }).toEqual({
          role,
          list: reader ? 200 : 404,
          version: reader ? 200 : 404,
          undo: reader ? fixture.revert[role] : 404,
          restore: reader ? fixture.restore[role] : 404,
        });
      }
    }, 30_000);

    it("refuses a direct change without a new entry for everyone else", async () => {
      await fixture.change();

      for (const role of ROLES.filter((item) => !fixture.changers.includes(item))) {
        const before = await adminEntries();
        const response = await fixture.attempt(role);

        expect({ role, refused: [403, 404].includes(response.statusCode) }).toEqual({
          role,
          refused: true,
        });
        expect(await adminEntries()).toEqual(before);
      }
    }, 30_000);
  });
});
