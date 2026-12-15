import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import {
  assetLinks,
  assets,
  assetTags,
  campaignMemberships,
  campaigns,
  notes,
  rulesets,
  tags,
  users,
} from "#core/db/schema";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ID = {
  ruleset: "10000000-0000-4000-8000-000000002024",
  gm: "a0000000-0000-4000-8000-000000000001",
  player: "a0000000-0000-4000-8000-000000000002",
  otherPlayer: "a0000000-0000-4000-8000-000000000003",
  editor: "a0000000-0000-4000-8000-000000000004",
  outsider: "a0000000-0000-4000-8000-000000000005",
  foreignGm: "a0000000-0000-4000-8000-000000000006",
  admin: "a0000000-0000-4000-8000-000000000007",
  campaign: "c0000000-0000-4000-8000-00000000000a",
  foreignCampaign: "c0000000-0000-4000-8000-00000000000b",
  playerMember: "b0000000-0000-4000-8000-000000000002",
  otherPlayerMember: "b0000000-0000-4000-8000-000000000003",
  location: "e0000000-0000-4000-8000-000000000001",
  archivedLocation: "e0000000-0000-4000-8000-000000000002",
  foreignLocation: "e0000000-0000-4000-8000-000000000003",
  tag: "f0000000-0000-4000-8000-000000000001",
  foreignTag: "f0000000-0000-4000-8000-000000000002",
  unknown: "f0000000-0000-4000-8000-00000000000f",
} as const;

const actor = (actorId: string, systemRole: TestActor["systemRole"] = "USER"): TestActor => ({
  actorId,
  systemRole,
});

const GM = actor(ID.gm);
const EDITOR = actor(ID.editor);
const PLAYER = actor(ID.player);
const OTHER_PLAYER = actor(ID.otherPlayer);
const OUTSIDER = actor(ID.outsider);
const FOREIGN_GM = actor(ID.foreignGm);
const ADMIN = actor(ID.admin, "ADMIN");

type NoteBody = {
  view: string;
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  content: string;
  contentHtml: string;
  gmNotes: string | null;
  tagIds: string[];
  merged?: string[];
};

describe("notes", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  // A new app per test, because one test can send more requests than one route allows in its window.
  let session: ReturnType<typeof buildTestApp>;

  const notesUrl = (campaignId: string = ID.campaign) => `/api/v1/campaigns/${campaignId}/notes`;

  const create = (payload: Record<string, unknown>, as: TestActor = GM, campaignId?: string) =>
    session.injectAs(as, { method: "POST", url: notesUrl(campaignId), payload });

  const createOk = async (payload: Record<string, unknown> = {}) => {
    const response = await create({
      name: "The Baron's Letter",
      category: "HANDOUT",
      content: "Meet me at **midnight**.",
      gmNotes: "The baron lies.",
      ...payload,
    });

    expect(response.statusCode).toBe(201);

    return response.json() as NoteBody;
  };

  const get = (noteId: string, as: TestActor = GM) =>
    session.injectAs(as, { method: "GET", url: `${notesUrl()}/${noteId}` });

  const list = async (as: TestActor, query = "") => {
    const response = await session.injectAs(as, { method: "GET", url: `${notesUrl()}${query}` });

    expect(response.statusCode).toBe(200);

    return response.json() as { data: NoteBody[]; pageInfo: { nextCursor: string | null } };
  };

  const update = (note: NoteBody, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "PATCH",
      url: `${notesUrl()}/${note.id}`,
      payload: { expectedVersion: note.version, expectedAssetVersion: note.assetVersion, ...payload },
    });

  const remove = (note: NoteBody, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "DELETE",
      url: `${notesUrl()}/${note.id}?expectedAssetVersion=${note.assetVersion}`,
    });

  const restore = (note: NoteBody, as: TestActor = GM) =>
    session.injectAs(as, {
      method: "POST",
      url: `${notesUrl()}/${note.id}/restore`,
      payload: { expectedAssetVersion: note.assetVersion },
    });

  const countRows = async () => ({
    assets: (await db.select().from(assets).where(eq(assets.assetType, "NOTE"))).length,
    notes: (await db.select().from(notes)).length,
    tags: (await db.select().from(assetTags)).length,
    links: (await db.select().from(assetLinks)).length,
  });

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "NOTES_MAIN",
      name: "Ruleset",
      status: "ACTIVE",
      editionYear: 2024,
      sourceReference: {},
      licenseCode: "TEST",
    });
    await db.insert(users).values(
      [ID.gm, ID.player, ID.otherPlayer, ID.editor, ID.outsider, ID.foreignGm, ID.admin].map(
        (id) => ({
          id,
          email: `${id}@example.test`,
          displayName: "User",
          systemRole: id === ID.admin ? ("ADMIN" as const) : ("USER" as const),
          status: "ACTIVE" as const,
          emailVerifiedAt: new Date(),
        }),
      ),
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
    await db.insert(campaignMemberships).values([
      { campaignId: ID.campaign, userId: ID.gm, role: "EDITOR", createdBy: ID.gm },
      { campaignId: ID.campaign, userId: ID.editor, role: "EDITOR", createdBy: ID.gm },
      { id: ID.playerMember, campaignId: ID.campaign, userId: ID.player, role: "PLAYER", createdBy: ID.gm },
      {
        id: ID.otherPlayerMember,
        campaignId: ID.campaign,
        userId: ID.otherPlayer,
        role: "PLAYER",
        createdBy: ID.gm,
      },
      { campaignId: ID.foreignCampaign, userId: ID.foreignGm, role: "EDITOR", createdBy: ID.foreignGm },
    ]);

    const own = { scope: "CAMPAIGN", origin: "CUSTOM", campaignId: ID.campaign, status: "ACTIVE" } as const;

    await db.insert(assets).values([
      { ...own, id: ID.location, assetType: "LOCATION", title: "Inn", slug: "inn" },
      {
        ...own,
        id: ID.archivedLocation,
        assetType: "LOCATION",
        title: "Ruin",
        slug: "ruin",
        status: "ARCHIVED",
      },
      {
        ...own,
        campaignId: ID.foreignCampaign,
        id: ID.foreignLocation,
        assetType: "LOCATION",
        title: "Foreign",
        slug: "foreign",
      },
    ]);
    await db.insert(tags).values([
      { id: ID.tag, campaignId: ID.campaign, name: "Clue", normalizedName: "clue" },
      { id: ID.foreignTag, campaignId: ID.foreignCampaign, name: "Clue", normalizedName: "clue" },
    ]);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  describe("creating", () => {
    it("creates asset, note, tags and links in one go", async () => {
      const note = await createOk({
        summary: "A letter",
        tagIds: [ID.tag],
        relatedLinks: [{ targetAssetId: ID.location, relationType: "RELATED_TO", label: "Where" }],
      });

      expect(note).toMatchObject({
        view: "FULL",
        name: "The Baron's Letter",
        summary: "A letter",
        status: "ACTIVE",
        category: "HANDOUT",
        contentFormat: "MARKDOWN",
        content: "Meet me at **midnight**.",
        contentHtml: "<p>Meet me at <strong>midnight</strong>.</p>\n",
        gmNotes: "The baron lies.",
        sortOrder: 0,
        tagIds: [ID.tag],
        campaignId: ID.campaign,
      });
      expect(note.id).not.toBe(note.assetId);

      const [asset] = await db.select().from(assets).where(eq(assets.id, note.assetId));

      expect(asset).toMatchObject({
        assetType: "NOTE",
        scope: "CAMPAIGN",
        origin: "CUSTOM",
        rulesetPolicy: "NEUTRAL",
        campaignId: ID.campaign,
      });
      expect(await countRows()).toEqual({ assets: 1, notes: 1, tags: 1, links: 1 });
    });

    it("allows the same name twice", async () => {
      await createOk();
      await createOk();

      expect((await list(GM)).data).toHaveLength(2);
    });

    it("rolls everything back when a tag or link fails", async () => {
      const base = { name: "Letter", category: "LORE", content: "Text" };

      expect((await create({ ...base, tagIds: [ID.foreignTag] })).statusCode).toBe(404);
      expect(
        (
          await create({
            ...base,
            tagIds: [ID.tag],
            relatedLinks: [{ targetAssetId: ID.archivedLocation, relationType: "RELATED_TO" }],
          })
        ).statusCode,
      ).toBe(409);
      expect(
        (
          await create({
            ...base,
            relatedLinks: [{ targetAssetId: ID.foreignLocation, relationType: "RELATED_TO" }],
          })
        ).statusCode,
      ).toBe(404);
      expect(await countRows()).toEqual({ assets: 0, notes: 0, tags: 0, links: 0 });
    });

    it("refuses invalid input and oversized content", async () => {
      const base = { name: "Letter", category: "LORE", content: "Text" };

      for (const payload of [
        { ...base, category: "SECRET" },
        { ...base, name: "" },
        { ...base, content: "a".repeat(100_001) },
        { ...base, campaignId: ID.foreignCampaign },
        { ...base, status: "ARCHIVED" },
      ]) {
        expect({ payload: Object.keys(payload), status: (await create(payload)).statusCode }).toEqual({
          payload: Object.keys(payload),
          status: 400,
        });
      }

      expect(await countRows()).toEqual({ assets: 0, notes: 0, tags: 0, links: 0 });
    });

    it("stores markup as typed and renders it harmless", async () => {
      const content = '<script>alert(1)</script> <img src=x onerror="alert(1)"> [x](javascript:alert(1))';
      const note = await createOk({ content, gmNotes: "Use the javascript: console" });

      expect(note.content).toBe(content);
      expect(note.gmNotes).toBe("Use the javascript: console");
      expect(note.contentHtml).not.toMatch(/<(script|img|a)\b/);
      expect(note.contentHtml).toContain("&lt;script&gt;");

      const [row] = await db.select().from(notes).where(eq(notes.id, note.id));

      expect(row!.content).toBe(content);
    });

    it("keeps SQL in the text as text", async () => {
      const content = "'; DROP TABLE notes; --";
      const note = await createOk({ name: "Robert'); DROP TABLE assets;--", content });

      expect((await get(note.id)).json()).toMatchObject({ content });
      expect(await countRows()).toMatchObject({ assets: 1, notes: 1 });
    });

    it("lets every member write notes, nobody else, and players no GM notes", async () => {
      const payload = { name: "Letter", category: "LORE", content: "Text" };

      const own = await create(payload, PLAYER);

      expect(own.statusCode).toBe(201);
      expect(own.json()).toMatchObject({ view: "FULL", visibility: "PRIVATE", authorId: ID.player, gmNotes: null });
      expect((await create(payload, EDITOR)).json()).toMatchObject({ visibility: "GM_ONLY", authorId: ID.editor });
      expect((await create({ ...payload, gmNotes: "Secret" }, PLAYER)).json()).toMatchObject({
        error: { details: { reason: "gmNotes" } },
      });
      expect(
        (await create({ ...payload, relatedLinks: [{ targetAssetId: ID.location, relationType: "RELATED_TO" }] }, PLAYER))
          .json(),
      ).toMatchObject({ error: { details: { reason: "links" } } });
      expect((await create(payload, OUTSIDER)).statusCode).toBe(404);
      expect((await create(payload, FOREIGN_GM)).statusCode).toBe(404);
      expect((await create(payload, ADMIN)).statusCode).toBe(201);
      expect(
        (await session.app.inject({ method: "POST", url: notesUrl(), payload })).statusCode,
      ).toBe(401);
    });
  });

  describe("reading", () => {
    it("shows players nothing of the game master's notes", async () => {
      const note = await createOk();

      expect(note).toMatchObject({ visibility: "GM_ONLY", visibleTo: [], pinned: false, authorId: ID.gm });
      expect((await list(PLAYER)).data).toEqual([]);
      expect((await get(note.id, PLAYER)).statusCode).toBe(404);
      expect(
        (await session.injectAs(PLAYER, { method: "GET", url: `${notesUrl()}/${note.id}/usages` }))
          .statusCode,
      ).toBe(404);
    });

    it("shows a note for everybody in the player view without GM notes, tags or audit data", async () => {
      const note = await createOk({ tagIds: [ID.tag], visibility: "ALL" });

      const response = await get(note.id, PLAYER);

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        view: "PLAYER",
        id: note.id,
        assetId: note.assetId,
        name: "The Baron's Letter",
        summary: null,
        category: "HANDOUT",
        pinned: false,
        authorId: ID.gm,
        updatedAt: expect.any(String),
        contentFormat: "MARKDOWN",
        content: "Meet me at **midnight**.",
        contentHtml: "<p>Meet me at <strong>midnight</strong>.</p>\n",
      });
      expect(JSON.stringify(response.json())).not.toContain("baron lies");
      expect((await list(PLAYER)).data.map((item) => item.id)).toEqual([note.id]);
    });

    it("shows a note for selected players to them only", async () => {
      const note = await createOk({ category: "CLUE", visibility: "SELECTED", visibleTo: [ID.player] });

      expect((await get(note.id, PLAYER)).statusCode).toBe(200);
      expect((await get(note.id, OTHER_PLAYER)).statusCode).toBe(404);
      expect((await list(OTHER_PLAYER)).data).toEqual([]);
    });

    it("keeps a private note from everybody but its author, the game master included", async () => {
      const own = (await create({ name: "Secret plans", content: "Steal the crown" }, PLAYER)).json() as NoteBody;
      const gmPrivate = await createOk({ name: "Secret twist", visibility: "PRIVATE" });

      for (const who of [GM, EDITOR, ADMIN, OTHER_PLAYER]) {
        expect((await get(own.id, who)).statusCode).toBe(404);
        expect((await list(who)).data.map((item) => item.id)).not.toContain(own.id);
      }

      expect((await get(own.id, PLAYER)).json()).toMatchObject({ view: "FULL", gmNotes: null });
      expect((await get(gmPrivate.id, EDITOR)).statusCode).toBe(404);
      expect((await get(gmPrivate.id, GM)).statusCode).toBe(200);
      expect((await update(own, { content: "x" }, GM)).statusCode).toBe(404);

      for (const url of [`/api/v1/history/note/${own.id}`, `/api/v1/history/asset/${own.assetId}`]) {
        expect((await session.injectAs(GM, { method: "GET", url })).statusCode).toBe(404);
        expect((await session.injectAs(PLAYER, { method: "GET", url })).statusCode).toBe(200);
      }

      const search = await session.injectAs(GM, {
        method: "GET",
        url: `/api/v1/campaigns/${ID.campaign}/search?q=secret`,
      });

      expect(search.statusCode).toBe(200);
      expect(JSON.stringify(search.json())).not.toContain(own.assetId);
      expect(JSON.stringify(search.json())).toContain(gmPrivate.assetId);
    });

    it("keeps a private note out of the generic asset routes and tag counts, administrators included", async () => {
      const own = (await create({ name: "Secret", content: "x", tagIds: [ID.tag] }, PLAYER)).json() as NoteBody;
      const assetUrl = `/api/v1/campaigns/${ID.campaign}/assets/${own.assetId}`;

      for (const who of [GM, ADMIN]) {
        expect(
          (await session.injectAs(who, { method: "DELETE", url: `/api/v1/assets/${own.assetId}?expectedVersion=${own.assetVersion}` }))
            .statusCode,
        ).toBe(404);
        expect(
          (await session.injectAs(who, { method: "PUT", url: `${assetUrl}/tags`, payload: { tagIds: [], expectedVersion: own.assetVersion } }))
            .statusCode,
        ).toBe(404);
        expect(
          (await session.injectAs(who, { method: "POST", url: `${assetUrl}/links`, payload: { targetAssetId: ID.location, relationType: "RELATED_TO" } }))
            .statusCode,
        ).toBe(404);
      }

      // Nor is it a link target, and it isn't counted for the tag.
      expect(
        (
          await session.injectAs(GM, {
            method: "POST",
            url: `/api/v1/campaigns/${ID.campaign}/assets/${ID.location}/links`,
            payload: { targetAssetId: own.assetId, relationType: "RELATED_TO" },
          })
        ).statusCode,
      ).toBe(404);

      const tagList = await session.injectAs(GM, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/tags` });

      expect(tagList.json().data).toEqual([expect.objectContaining({ id: ID.tag, usageCount: 0 })]);
      expect((await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/history/note/${own.id}` })).statusCode).toBe(404);
      expect((await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/history/asset/${own.assetId}` })).statusCode).toBe(404);
      expect((await session.injectAs(ADMIN, { method: "GET", url: `/api/v1/assets/${own.assetId}` })).statusCode).toBe(404);

      // Deleting the tag needs no detaching for the game master and tells nothing about the note; the note loses the tag.
      expect(
        (await session.injectAs(GM, { method: "DELETE", url: `/api/v1/campaigns/${ID.campaign}/tags/${ID.tag}` })).statusCode,
      ).toBe(204);
      expect((await get(own.id, PLAYER)).json()).toMatchObject({ tagIds: [] });
    });

    it("lets the search list notes by category, also before anything is typed", async () => {
      const lore = await createOk({ name: "Die Götter", category: "LORE" });

      await createOk({ name: "Die Gilde", category: "NOTE" });

      const search = (query: string, as: TestActor = GM) =>
        session.injectAs(as, { method: "GET", url: `/api/v1/campaigns/${ID.campaign}/search?${query}` });
      const listed = await search("types=NOTE&facet=LORE");

      expect(listed.statusCode).toBe(200);
      expect(listed.json().items).toEqual([
        expect.objectContaining({ id: lore.assetId, facet: "LORE", matched: "none" }),
      ]);
      expect((await search("q=die&types=NOTE")).json().items.map((hit: { facet: string }) => hit.facet).sort()).toEqual([
        "LORE",
        "NOTE",
      ]);
      // Without types a term is needed, and a group narrows exactly one type.
      expect((await search("q=")).statusCode).toBe(400);
      expect((await search("types=NOTE,SPELL&facet=LORE")).statusCode).toBe(400);
      expect((await search("types=NOTE&facet=UNKNOWN")).json().items).toEqual([]);
      // Players list only what they read.
      expect((await search("types=NOTE", PLAYER)).json().items).toEqual([]);
    });

    it("answers players on the generic asset routes as the note routes do", async () => {
      const gmOnly = await createOk();
      const forAll = await createOk({ name: "For all", visibility: "ALL" });
      const archive = (note: NoteBody) =>
        session.injectAs(PLAYER, { method: "DELETE", url: `/api/v1/assets/${note.assetId}?expectedVersion=${note.assetVersion}` });

      expect((await archive(gmOnly)).statusCode).toBe(404);
      expect((await archive(forAll)).statusCode).toBe(403);
    });

    it("shows players a note for everybody only while it is active", async () => {
      const note = await createOk({ visibility: "ALL", status: "DRAFT" });

      expect((await get(note.id, PLAYER)).statusCode).toBe(404);
      expect((await update(note, { status: "ACTIVE" })).statusCode).toBe(200);
      expect((await get(note.id, PLAYER)).statusCode).toBe(200);
    });

    it("shows players their own drafts and archived notes like the game master's", async () => {
      const draft = (await create({ name: "Draft", content: "x", status: "DRAFT" }, PLAYER)).json() as NoteBody;

      expect((await get(draft.id, PLAYER)).statusCode).toBe(200);
      expect((await list(PLAYER)).data.map((item) => item.id)).toEqual([draft.id]);

      const archived = (await remove(draft, PLAYER)).json() as NoteBody;

      expect(archived).toMatchObject({ status: "ARCHIVED" });
      expect((await list(PLAYER)).data).toEqual([]);
      expect((await list(PLAYER, "?status=ARCHIVED")).data.map((item) => item.id)).toEqual([draft.id]);
      expect((await restore(archived, PLAYER)).statusCode).toBe(200);
    });

    it("lists notes without their text, pinned ones first", async () => {
      const note = await createOk({ tagIds: [ID.tag], visibility: "ALL", sortOrder: 1 });
      const pinned = await createOk({ name: "Pinned", visibility: "ALL", sortOrder: 5, pinned: true });

      const gmItems = (await list(GM)).data;
      const playerItems = (await list(PLAYER)).data;

      expect(gmItems.map((item) => item.id)).toEqual([pinned.id, note.id]);
      expect(gmItems[1]).toMatchObject({ view: "FULL", id: note.id, name: note.name, tagIds: [ID.tag] });
      expect(playerItems.map((item) => item.id)).toEqual([pinned.id, note.id]);
      expect(playerItems[1]).toEqual({
        view: "PLAYER",
        id: note.id,
        assetId: note.assetId,
        name: note.name,
        summary: null,
        category: "HANDOUT",
        pinned: false,
        authorId: ID.gm,
        updatedAt: expect.any(String),
        contentFormat: "MARKDOWN",
      });
      expect((await list(GM, "?pinned=true")).data.map((item) => item.id)).toEqual([pinned.id]);
      expect((await list(GM, "?limit=1")).pageInfo.nextCursor).not.toBeNull();

      const firstPage = await list(GM, "?limit=1");
      const secondPage = await list(GM, `?limit=1&cursor=${firstPage.pageInfo.nextCursor}`);

      expect(secondPage.data.map((item) => item.id)).toEqual([note.id]);

      for (const item of [...gmItems, ...playerItems]) {
        expect(item).not.toHaveProperty("content");
        expect(item).not.toHaveProperty("contentHtml");
        expect(item).not.toHaveProperty("gmNotes");
      }
    });

    it("filters players' lists only within what they read, and by their own notes", async () => {
      const tagged = await createOk({ name: "Tagged", tagIds: [ID.tag], visibility: "ALL" });

      await createOk({ name: "Untagged", visibility: "ALL" });
      await createOk({ name: "Hidden", tagIds: [ID.tag] });

      const own = (await create({ name: "Mine", content: "x" }, PLAYER)).json() as NoteBody;

      expect((await list(PLAYER, `?tagId=${ID.tag}`)).data.map((item) => item.id)).toEqual([tagged.id]);
      expect((await list(PLAYER, "?mine=true")).data.map((item) => item.id)).toEqual([own.id]);
      // A search hit names the asset; the list finds its note, still only among what the viewer reads.
      expect((await list(PLAYER, `?assetId=${tagged.assetId}`)).data.map((item) => item.id)).toEqual([tagged.id]);
      expect((await list(OTHER_PLAYER, `?assetId=${own.assetId}`)).data).toEqual([]);
    });

    it("reports notes of other campaigns as missing", async () => {
      const note = await createOk();

      expect((await get(note.id, FOREIGN_GM)).statusCode).toBe(404);
      expect(
        (
          await session.injectAs(GM, {
            method: "GET",
            url: `${notesUrl(ID.foreignCampaign)}/${note.id}`,
          })
        ).statusCode,
      ).toBe(404);
      expect((await get(ID.unknown)).statusCode).toBe(404);
    });

    it("filters and pages the list", async () => {
      const first = await createOk({ name: "Alpha", category: "LORE", sortOrder: 1, tagIds: [ID.tag] });
      const second = await createOk({ name: "Beta", category: "HANDOUT", sortOrder: 2 });
      const third = await createOk({ name: "Gamma", category: "LORE", sortOrder: 3, status: "DRAFT" });

      expect((await list(GM, "?category=LORE")).data.map((item) => item.id)).toEqual([
        first.id,
        third.id,
      ]);
      expect((await list(GM, `?tagId=${ID.tag}`)).data.map((item) => item.id)).toEqual([first.id]);
      expect((await list(GM, "?search=bet")).data.map((item) => item.id)).toEqual([second.id]);
      expect((await list(GM, "?status=DRAFT")).data.map((item) => item.id)).toEqual([third.id]);

      const page = await list(GM, "?limit=2");

      expect(page.data.map((item) => item.id)).toEqual([first.id, second.id]);
      expect(
        (await list(GM, `?limit=2&cursor=${page.pageInfo.nextCursor}`)).data.map((item) => item.id),
      ).toEqual([third.id]);
    });
  });

  describe("changing", () => {
    it("changes asset fields, text and tags together", async () => {
      const note = await createOk();
      const response = await update(note, {
        name: "New name",
        content: "Plain < text",
        contentFormat: "PLAIN_TEXT",
        tagIds: [ID.tag],
        gmNotes: null,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        name: "New name",
        content: "Plain < text",
        contentHtml: "<p>Plain &lt; text</p>\n",
        tagIds: [ID.tag],
        gmNotes: null,
        version: note.version + 1,
        merged: [],
      });
      expect(response.json().assetVersion).toBeGreaterThan(note.assetVersion);
    });

    it("merges different fields and refuses the same field changed by somebody else", async () => {
      const note = await createOk();

      expect((await update(note, { content: "First" }, EDITOR)).statusCode).toBe(200);

      const merged = await update(note, { sortOrder: 5 });

      expect(merged.statusCode).toBe(200);
      expect(merged.json()).toMatchObject({ content: "First", sortOrder: 5 });
      expect((await update(note, { content: "Second" })).statusCode).toBe(412);
      expect((await update(note, { name: "Renamed" })).statusCode).toBe(200);
      expect((await update(note, { name: "Again" })).statusCode).toBe(412);
    });

    it("refuses players, strangers, empty changes and other campaigns", async () => {
      const note = await createOk();
      const forAll = await createOk({ name: "For all", visibility: "ALL" });

      // A note the player can't read is unknown to them; one they read they still can't change.
      expect((await update(note, { content: "x" }, PLAYER)).statusCode).toBe(404);
      expect((await update(forAll, { content: "x" }, PLAYER)).statusCode).toBe(403);
      expect((await update(note, { content: "x" }, OUTSIDER)).statusCode).toBe(404);
      expect((await update(note, { content: "x" }, FOREIGN_GM)).statusCode).toBe(404);
      expect((await update(note, {})).statusCode).toBe(400);
      expect(
        (
          await session.injectAs(FOREIGN_GM, {
            method: "PATCH",
            url: `${notesUrl(ID.foreignCampaign)}/${note.id}`,
            payload: { expectedVersion: 1, expectedAssetVersion: 1, content: "x" },
          })
        ).statusCode,
      ).toBe(404);
    });

    it("lets the author decide who reads a note, the game master change its text", async () => {
      const own = (await create({ name: "Journal", category: "JOURNAL", content: "Day one" }, PLAYER)).json() as NoteBody;

      const opened = await update(own, { visibility: "ALL" }, PLAYER);

      expect(opened.statusCode).toBe(200);
      expect((await get(own.id, OTHER_PLAYER)).statusCode).toBe(200);

      const edited = await update(opened.json(), { content: "Day one, revised" }, GM);

      expect(edited.statusCode).toBe(200);
      expect((await update(edited.json(), { visibility: "GM_ONLY" }, GM)).json()).toMatchObject({
        error: { details: { reason: "notAuthor" } },
      });
      expect((await update(edited.json(), { gmNotes: "x" }, PLAYER)).statusCode).toBe(403);
      expect((await update(edited.json(), { visibility: "SELECTED", visibleTo: [ID.outsider] }, PLAYER)).statusCode).toBe(400);
      expect((await update(edited.json(), { visibility: "SELECTED" }, PLAYER)).statusCode).toBe(400);
      expect((await update(edited.json(), { visibleTo: [ID.otherPlayer] }, PLAYER)).statusCode).toBe(400);

      const selected = await update(
        edited.json(),
        { visibility: "SELECTED", visibleTo: [ID.otherPlayer] },
        PLAYER,
      );

      expect(selected.statusCode).toBe(200);
      expect(selected.json()).toMatchObject({ visibility: "SELECTED", visibleTo: [ID.otherPlayer] });
      expect((await update(selected.json(), { visibility: "GM_ONLY" }, PLAYER)).json()).toMatchObject({
        visibility: "GM_ONLY",
        visibleTo: [],
      });
      expect((await get(own.id, OTHER_PLAYER)).statusCode).toBe(404);
    });

    it("gives the author their note back without the game master's GM notes after every write", async () => {
      const own = (await create({ name: "Journal", content: "x", visibility: "ALL" }, PLAYER)).json() as NoteBody;
      const withGmNotes = await update(own, { gmNotes: "They are being watched" }, GM);

      expect(withGmNotes.json()).toMatchObject({ gmNotes: "They are being watched" });

      const changed = await update(withGmNotes.json(), { content: "y" }, PLAYER);

      expect(changed.statusCode).toBe(200);
      expect(changed.json().gmNotes).toBeNull();

      const archived = await remove(changed.json(), PLAYER);

      expect(archived.json().gmNotes).toBeNull();
      expect((await restore(archived.json(), PLAYER)).json().gmNotes).toBeNull();
      expect(JSON.stringify((await list(PLAYER)).data)).not.toContain("watched");
    });

    it("accepts an unchanged audience from game master and editors, as a whole form sends it", async () => {
      const own = (await create({ name: "Journal", content: "x", visibility: "SELECTED", visibleTo: [ID.otherPlayer] }, PLAYER)).json() as NoteBody;

      const response = await update(own, { content: "y", visibility: "SELECTED", visibleTo: [ID.otherPlayer] }, EDITOR);

      expect(response.statusCode).toBe(200);
      // Players filter by who reads a note only among their own notes.
      expect((await list(OTHER_PLAYER, "?visibility=SELECTED")).data).toEqual([]);
      expect((await list(PLAYER, "?visibility=SELECTED")).data.map((item) => item.id)).toEqual([own.id]);
    });

    it("lets players share notes only while the game master allows it", async () => {
      const shared = (await create({ name: "Shared", content: "x", visibility: "ALL" }, PLAYER)).json() as NoteBody;

      const rights = await session.injectAs(GM, {
        method: "PATCH",
        url: `/api/v1/campaigns/${ID.campaign}/settings/player-rights`,
        payload: { expectedVersion: 0, shareNotes: false },
      });

      expect(rights.statusCode).toBe(200);
      expect(rights.json().playerRights).toEqual({ shareNotes: false, changeHitPoints: true, manageInventory: true });

      const refused = await create({ name: "New", content: "x", visibility: "ALL" }, PLAYER);

      expect(refused.statusCode).toBe(403);
      expect(refused.json().error.details).toEqual({ reason: "shareNotesDisabled" });
      expect(
        (await create({ name: "New", content: "x", visibility: "SELECTED", visibleTo: [ID.otherPlayer] }, PLAYER))
          .statusCode,
      ).toBe(403);
      expect((await create({ name: "New", content: "x", visibility: "GM_ONLY" }, PLAYER)).statusCode).toBe(201);

      // What was shared stays; narrowing it is allowed, widening it again is not.
      const narrowed = await update(shared, { visibility: "SELECTED", visibleTo: [ID.otherPlayer] }, PLAYER);

      expect(narrowed.statusCode).toBe(200);
      expect((await update(narrowed.json(), { visibility: "ALL" }, PLAYER)).statusCode).toBe(403);
      // Game master and editors are no players: the right doesn't limit them.
      expect((await create({ name: "GM", content: "x", visibility: "ALL" }, EDITOR)).statusCode).toBe(201);
    });
  });

  describe("deleting", () => {
    it("archives the note and restores it", async () => {
      const note = await createOk({ visibility: "ALL" });

      const deleted = await remove(note, EDITOR);

      expect(deleted.statusCode).toBe(200);
      expect(deleted.json()).toMatchObject({ status: "ARCHIVED" });
      expect((await get(note.id, PLAYER)).statusCode).toBe(404);
      expect((await list(GM)).data).toEqual([]);
      expect((await list(GM, "?status=ARCHIVED")).data.map((item) => item.id)).toEqual([note.id]);
      expect((await update(deleted.json(), { content: "x" })).statusCode).toBe(409);

      const restored = await restore(deleted.json(), EDITOR);

      expect(restored.statusCode).toBe(200);
      expect(restored.json()).toMatchObject({ status: "ACTIVE" });
      expect((await get(note.id, PLAYER)).statusCode).toBe(200);
    });

    it("refuses players, stale versions and a second deletion", async () => {
      const note = await createOk();

      expect((await remove(note, PLAYER)).statusCode).toBe(404);
      expect((await remove({ ...note, assetVersion: note.assetVersion + 5 })).statusCode).toBe(412);

      const deleted = (await remove(note)).json() as NoteBody;

      expect((await remove(deleted)).statusCode).toBe(409);
      expect((await restore(note)).statusCode).toBe(412);
    });
  });

  describe("usages and history", () => {
    it("lists incoming links with the edit route of the note", async () => {
      const note = await createOk();
      const other = await createOk({ name: "Other" });

      expect(
        (
          await session.injectAs(GM, {
            method: "POST",
            url: `/api/v1/campaigns/${ID.campaign}/assets/${other.assetId}/links`,
            payload: { targetAssetId: note.assetId, relationType: "RELATED_TO" },
          })
        ).statusCode,
      ).toBe(201);

      const response = await session.injectAs(GM, {
        method: "GET",
        url: `${notesUrl()}/${note.id}/usages`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().incoming).toEqual([
        expect.objectContaining({
          assetId: other.assetId,
          assetType: "NOTE",
          editRoute: `/campaigns/${ID.campaign}/notes/${other.id}`,
        }),
      ]);
    });

    it("lets players link their own notes to what they read, nothing else", async () => {
      const link = (from: NoteBody, targetAssetId: string, as: TestActor) =>
        session.injectAs(as, {
          method: "POST",
          url: `/api/v1/campaigns/${ID.campaign}/assets/${from.assetId}/links`,
          payload: { targetAssetId, relationType: "RELATED_TO" },
        });
      const own = (await create({ name: "Mine", content: "x" }, PLAYER)).json() as NoteBody;
      const forAll = await createOk({ name: "For all", visibility: "ALL" });
      const gmOnly = await createOk({ name: "Secret" });

      expect((await link(own, forAll.assetId, PLAYER)).statusCode).toBe(201);
      // A hidden target is refused like a missing one, so the link reveals nothing.
      expect((await link(own, gmOnly.assetId, PLAYER)).statusCode).toBe(404);
      expect((await link(forAll, own.assetId, PLAYER)).statusCode).toBe(403);
      expect((await link(gmOnly, own.assetId, PLAYER)).statusCode).toBe(404);
      expect((await link(gmOnly, forAll.assetId, OTHER_PLAYER)).statusCode).toBe(404);

      const usages = await session.injectAs(PLAYER, { method: "GET", url: `${notesUrl()}/${own.id}/usages` });

      expect(usages.json().outgoing).toEqual([expect.objectContaining({ assetId: forAll.assetId })]);
    });

    it("records the text for editors and authors and keeps it from other players", async () => {
      const note = await createOk({ visibility: "ALL" });

      await update(note, { content: "Changed" }, EDITOR);

      const editorView = await session.injectAs(EDITOR, {
        method: "GET",
        url: `/api/v1/history/note/${note.id}`,
      });

      expect(editorView.statusCode).toBe(200);
      expect(editorView.json().data).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: "content", value: "Changed" })]),
      );
      expect(
        (await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/history/note/${note.id}` }))
          .statusCode,
      ).toBe(404);

      const own = (await create({ name: "Mine", content: "First" }, PLAYER)).json() as NoteBody;

      await update(own, { content: "Second" }, PLAYER);

      const authorView = await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/history/note/${own.id}` });

      expect(authorView.statusCode).toBe(200);
      expect(authorView.json().data).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: "content", value: "Second" })]),
      );

      // Shared or not, the history of a player's note stays the author's alone.
      const shared = await update((await get(own.id, PLAYER)).json(), { visibility: "ALL" }, PLAYER);

      expect(shared.statusCode).toBe(200);

      for (const who of [GM, EDITOR, ADMIN]) {
        for (const url of [`/api/v1/history/note/${own.id}`, `/api/v1/history/asset/${own.assetId}`]) {
          expect((await session.injectAs(who, { method: "GET", url })).statusCode).toBe(404);
        }
      }

      expect((await session.injectAs(PLAYER, { method: "GET", url: `/api/v1/history/asset/${own.assetId}` })).statusCode).toBe(200);

      // It stays so once the author is no player any more (promoted here; removing them is the same).
      await db.update(campaignMemberships).set({ role: "EDITOR" }).where(eq(campaignMemberships.id, ID.playerMember));
      expect((await session.injectAs(GM, { method: "GET", url: `/api/v1/history/note/${own.id}` })).statusCode).toBe(404);
      await db.update(campaignMemberships).set({ status: "REVOKED", revokedAt: new Date(), revokedBy: ID.gm }).where(eq(campaignMemberships.id, ID.playerMember));
      expect((await session.injectAs(GM, { method: "GET", url: `/api/v1/history/asset/${own.assetId}` })).statusCode).toBe(404);
    });

    it("keeps the history of a note made private with its author, also after the note is opened again", async () => {
      const note = await createOk({ name: "Plans", content: "Draft" });

      await update(note, { visibility: "PRIVATE", content: "Secret draft" });
      await update((await get(note.id, GM)).json(), { visibility: "GM_ONLY", content: "Shared" });

      for (const url of [`/api/v1/history/note/${note.id}`, `/api/v1/history/asset/${note.assetId}`]) {
        expect((await session.injectAs(EDITOR, { method: "GET", url })).statusCode).toBe(404);
        expect((await session.injectAs(GM, { method: "GET", url })).statusCode).toBe(200);
      }
    });
  });

  describe("database", () => {
    it("allows one active note per asset and only valid values", async () => {
      const note = await createOk();
      const [row] = await db.select().from(notes).where(eq(notes.id, note.id));
      const copy = { ...row!, id: undefined, version: 1 };

      await expect(db.insert(notes).values(copy)).rejects.toMatchObject({
        cause: expect.objectContaining({ code: "23505" }),
      });
      await expect(
        db.insert(notes).values({ ...copy, deletedAt: null, sortOrder: -1, assetId: ID.location }),
      ).rejects.toMatchObject({ cause: expect.objectContaining({ code: "23514" }) });
      await expect(
        db.insert(notes).values({ ...copy, assetId: ID.foreignLocation }),
      ).rejects.toMatchObject({ cause: expect.objectContaining({ code: "23503" }) });
    });
  });
});
