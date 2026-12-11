import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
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

type Summary = { id: string; assetId: string; version: number; assetVersion: number; name: string; status: string; kind: string; actKey: string | null };

type StorylineBody = {
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  structure: string;
  acts: { key: string; title: string }[];
  connections: { key: string; fromSectionId: string; toSectionId: string; outcomeKeys: string[] }[];
  sections: Summary[];
  references: { assetId: string; name: string }[];
};

type Link = { key: string; sectionId: string; name: string; outcomeKeys: string[] };

type SectionBody = {
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  kind: string;
  endKind: string | null;
  storyline: { id: string; name: string };
  readAloudHtml: string;
  epilogueHtml: string | null;
  outcomes: { key: string; label: string }[];
  connections: { outgoing: Link[]; incoming: Link[] };
  references: { assetId: string; name: string }[];
};

type Issue = { code: string; sectionId?: string; outcomeKey?: string };

describe("storylines", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = `${base}/storylines`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url: path, ...(payload ? { payload } : {}) });

  const expectStatus = (response: { statusCode: number; json: () => unknown }, status: number) =>
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });

  const issuesOf = (response: { json: () => unknown }) =>
    ((response.json() as { error: { details: { issues: Issue[] } } }).error.details.issues ?? []).map((issue) => issue.code);

  const createIn = async (path: string, payload: Record<string, unknown>) => {
    const response = await request(GM, "POST", `${base}/${path}`, payload);

    expectStatus(response, 201);

    return response.json() as { id: string; assetId: string; assetVersion: number; version: number };
  };

  const createStoryline = async (payload: Record<string, unknown> = {}) => {
    const response = await request(GM, "POST", url, {
      name: "Der Nebelpakt",
      acts: [
        { key: "act-1", title: "Akt I · Spuren", summary: null },
        { key: "act-2", title: "Akt II · Festung", summary: null },
      ],
      ...payload,
    });

    expectStatus(response, 201);

    return response.json() as StorylineBody;
  };

  const getStoryline = async (id: string, as: TestActor = GM) => {
    const response = await request(as, "GET", `${url}/${id}`);

    expectStatus(response, 200);

    return response.json() as StorylineBody;
  };

  const createSection = async (storylineId: string, payload: Record<string, unknown>) => {
    const response = await request(GM, "POST", `${url}/${storylineId}/sections`, payload);

    expectStatus(response, 201);

    return response.json() as SectionBody;
  };

  const getSection = async (storylineId: string, id: string) => {
    const response = await request(GM, "GET", `${url}/${storylineId}/sections/${id}`);

    expectStatus(response, 200);

    return response.json() as SectionBody;
  };

  const patchStoryline = async (storylineId: string, payload: Record<string, unknown>) => {
    const current = await getStoryline(storylineId);

    return request(GM, "PATCH", `${url}/${storylineId}`, {
      ...payload,
      expectedVersion: current.version,
      expectedAssetVersion: current.assetVersion,
    });
  };

  const patchSection = async (storylineId: string, id: string, payload: Record<string, unknown>) => {
    const current = await getSection(storylineId, id);

    return request(GM, "PATCH", `${url}/${storylineId}/sections/${id}`, {
      ...payload,
      expectedVersion: current.version,
      expectedAssetVersion: current.assetVersion,
    });
  };

  const connect = (from: SectionBody, to: SectionBody, outcomeKeys: string[], key = `${from.name}-${to.name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")) => ({
    key,
    fromSectionId: from.id,
    toSectionId: to.id,
    outcomeKeys,
    note: null,
  });

  /** A storyline with a start offering two ways, a gate and an end. */
  const buildStory = async () => {
    const storyline = await createStoryline();
    const start = await createSection(storyline.id, {
      name: "Spuren im Nebel",
      kind: "START",
      actKey: "act-1",
      outcomes: [
        { key: "gate", label: "Zum Nordtor" },
        { key: "canal", label: "In den Kanal" },
      ],
      readAloud: "Der Nebel kriecht vom **Wasser** herauf.",
    });
    const gate = await createSection(storyline.id, {
      name: "Der Wächter am Nordtor",
      actKey: "act-1",
      outcomes: [{ key: "bribe", label: "Bestechen" }],
    });
    const end = await createSection(storyline.id, {
      name: "Licht über Grauhafen",
      kind: "END",
      endKind: "GOOD",
      actKey: "act-2",
      epilogue: "Der Pakt ist gebrochen.",
    });

    expectStatus(
      await patchStoryline(storyline.id, {
        connections: [connect(start, gate, ["gate"], "to-gate"), connect(gate, end, [], "to-end")],
      }),
      200,
    );

    return { storyline, start, gate, end };
  };

  beforeAll(async () => {
    session = buildTestApp();
    await session.app.ready();
  });

  beforeEach(async () => {
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "STORYLINES_MAIN",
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

  it("builds a storyline of scenes and connections and shows each scene's ways", async () => {
    const { storyline, start, gate, end } = await buildStory();

    const full = await getStoryline(storyline.id);
    expect(full.sections.map((section) => [section.name, section.kind, section.actKey])).toEqual([
      ["Der Wächter am Nordtor", "SCENE", "act-1"],
      ["Licht über Grauhafen", "END", "act-2"],
      ["Spuren im Nebel", "START", "act-1"],
    ]);
    expect(full.connections.map((connection) => connection.key)).toEqual(["to-gate", "to-end"]);

    const shownStart = await getSection(storyline.id, start.id);
    expect(shownStart.readAloudHtml).toContain("<strong>Wasser</strong>");
    expect(shownStart.storyline.name).toBe("Der Nebelpakt");
    expect(shownStart.connections.outgoing).toEqual([
      expect.objectContaining({ key: "to-gate", sectionId: gate.id, name: "Der Wächter am Nordtor", outcomeKeys: ["gate"] }),
    ]);
    expect(shownStart.connections.incoming).toEqual([]);

    const shownEnd = await getSection(storyline.id, end.id);
    expect(shownEnd.endKind).toBe("GOOD");
    expect(shownEnd.epilogueHtml).toContain("Der Pakt ist gebrochen.");
    expect(shownEnd.connections.incoming.map((link) => link.sectionId)).toEqual([gate.id]);

    const list = (await request(EDITOR, "GET", url)).json() as { data: StorylineBody[] };
    expect(list.data.map((item) => [item.name, item.sections.length, item.connections.length])).toEqual([["Der Nebelpakt", 3, 2]]);
  });

  it("is only for game masters and editors", async () => {
    const { storyline, start } = await buildStory();

    expectStatus(await request(EDITOR, "GET", `${url}/${storyline.id}`), 200);
    expectStatus(await request(PLAYER, "GET", url), 404);
    expectStatus(await request(PLAYER, "GET", `${url}/${storyline.id}`), 404);
    expectStatus(await request(PLAYER, "GET", `${url}/${storyline.id}/sections/${start.id}`), 404);
    expectStatus(await request(PLAYER, "GET", `${url}/sections`), 404);
    expectStatus(await request(PLAYER, "POST", url, { name: "Eigene" }), 404);

    // Nothing of a storyline is shared.
    const refused = await request(GM, "POST", `${base}/shares`, { assetId: start.assetId, audience: "ALL_PLAYERS" });
    expect(refused.statusCode).toBe(409);
  });

  it("refuses connections and scenes that don't fit together", async () => {
    const { storyline, start, gate, end } = await buildStory();
    const current = await getStoryline(storyline.id);

    // A connection to a scene of nobody, from an end, at an outcome the scene doesn't have.
    const unknown = await patchStoryline(storyline.id, {
      connections: [...current.connections, { key: "nowhere", fromSectionId: gate.id, toSectionId: "f0000000-0000-4000-8000-0000000000ff", outcomeKeys: [], note: null }],
    });
    expectStatus(unknown, 409);
    expect(issuesOf(unknown)).toEqual(["CONNECTION_SECTION_MISSING"]);

    const fromEnd = await patchStoryline(storyline.id, { connections: [...current.connections, connect(end, start, [], "back")] });
    expectStatus(fromEnd, 409);
    expect(issuesOf(fromEnd)).toEqual(["CONNECTION_FROM_END"]);

    const noOutcome = await patchStoryline(storyline.id, { connections: [connect(start, gate, ["fly"], "to-gate")] });
    expectStatus(noOutcome, 409);
    expect(issuesOf(noOutcome)).toEqual(["OUTCOME_MISSING"]);

    // An outcome a connection starts from can't go; another can.
    const removeUsed = await patchSection(storyline.id, start.id, { outcomes: [{ key: "canal", label: "In den Kanal" }] });
    expectStatus(removeUsed, 409);
    expect((removeUsed.json() as { error: { details: { issues: Issue[] } } }).error.details.issues).toEqual([
      expect.objectContaining({ code: "OUTCOME_MISSING", sectionId: start.id, outcomeKey: "gate" }),
    ]);
    expectStatus(await patchSection(storyline.id, start.id, { outcomes: [{ key: "gate", label: "Zum Tor" }] }), 200);

    // One start; acts in use stay; an end has how it turns out.
    const secondStart = await request(GM, "POST", `${url}/${storyline.id}/sections`, { name: "Noch ein Anfang", kind: "START" });
    expectStatus(secondStart, 409);
    expect(issuesOf(secondStart)).toEqual(["START_TWICE"]);

    const dropAct = await patchStoryline(storyline.id, { acts: [{ key: "act-1", title: "Akt I", summary: null }] });
    expectStatus(dropAct, 409);
    expect(issuesOf(dropAct)).toEqual(["ACT_MISSING"]);

    expectStatus(await request(GM, "POST", `${url}/${storyline.id}/sections`, { name: "Ohne Ausgang", kind: "END" }), 400);
    expectStatus(await patchSection(storyline.id, end.id, { outcomes: [{ key: "again", label: "Nochmal" }] }), 400);

    // Linear: one outcome and one way on per scene; cycles are fine in either.
    expectStatus(await patchStoryline(storyline.id, { structure: "LINEAR" }), 200);
    const twoOutcomes = await patchSection(storyline.id, start.id, {
      outcomes: [
        { key: "gate", label: "Zum Tor" },
        { key: "canal", label: "In den Kanal" },
      ],
    });
    expectStatus(twoOutcomes, 409);
    expect(issuesOf(twoOutcomes)).toEqual(["LINEAR_OUTCOMES"]);
    const twoWays = await patchStoryline(storyline.id, {
      connections: [...(await getStoryline(storyline.id)).connections, connect(start, end, [], "shortcut")],
    });
    expectStatus(twoWays, 409);
    expect(issuesOf(twoWays)).toEqual(["LINEAR_CONNECTIONS"]);
    expectStatus(
      await patchStoryline(storyline.id, { connections: [connect(start, gate, ["gate"], "to-gate"), connect(gate, start, [], "loop")] }),
      200,
    );
  });

  it("names the places, persons and encounters of a scene and finds the scenes they appear in", async () => {
    const gateway = await createIn("locations", { name: "Nordtor", type: "SITE" });
    const rovan = await createIn("npcs", { name: "Rovan" });
    const ambush = await createIn("encounters", { name: "Überfall" });
    const storyline = await createStoryline();
    const scene = await createSection(storyline.id, {
      name: "Am Tor",
      locationAssetId: gateway.assetId,
      steps: [
        {
          key: "talk",
          title: "Verhandlung",
          type: "CONVERSATION",
          durationMinutes: 15,
          description: "SG 13",
          locationAssetId: null,
          npcAssetId: rovan.assetId,
          encounterAssetId: null,
        },
        {
          key: "fight",
          title: "Kampf",
          type: "COMBAT",
          durationMinutes: null,
          description: "",
          locationAssetId: null,
          npcAssetId: null,
          encounterAssetId: ambush.assetId,
        },
      ],
    });

    expect(scene.references.map((reference) => reference.name).sort()).toEqual(["Nordtor", "Rovan", "Überfall"]);
    expect((await getStoryline(storyline.id)).references.map((reference) => reference.name)).toEqual(["Nordtor"]);

    for (const involved of [gateway, rovan, ambush]) {
      const found = (await request(GM, "GET", `${url}/sections?involvedAssetId=${involved.assetId}`)).json() as {
        data: { name: string; storylineName: string }[];
      };
      expect(found.data.map((item) => [item.name, item.storylineName])).toEqual([["Am Tor", "Der Nebelpakt"]]);
    }

    const byAsset = (await request(GM, "GET", `${url}/sections?assetId=${scene.assetId}`)).json() as { data: { id: string }[] };
    expect(byAsset.data.map((item) => item.id)).toEqual([scene.id]);

    const missing = await request(GM, "POST", `${url}/${storyline.id}/sections`, {
      name: "Irgendwo",
      locationAssetId: rovan.assetId,
    });
    expectStatus(missing, 409);
    expect(issuesOf(missing)).toEqual(["REFERENCE_MISSING"]);
  });

  it("archives a scene only without connections, and a storyline with its scenes", async () => {
    const { storyline, start, gate, end } = await buildStory();
    const loose = await createSection(storyline.id, { name: "Markttag", actKey: "act-1" });

    // Connected scenes stay.
    const connected = await request(GM, "DELETE", `${url}/${storyline.id}/sections/${gate.id}?expectedAssetVersion=${gate.assetVersion}`);
    expectStatus(connected, 409);
    expect((connected.json() as { error: { details: { reason: string; connectionKeys: string[] } } }).error.details).toEqual({
      reason: "sectionConnected",
      connectionKeys: ["to-gate", "to-end"],
    });

    // A loose scene archives on its own and stays archived when the storyline comes back.
    expectStatus(await request(GM, "DELETE", `${url}/${storyline.id}/sections/${loose.id}?expectedAssetVersion=${loose.assetVersion}`), 200);

    const before = await getStoryline(storyline.id);
    const archived = await request(GM, "DELETE", `${url}/${storyline.id}?expectedAssetVersion=${before.assetVersion}`);
    expectStatus(archived, 200);
    expect((archived.json() as StorylineBody).sections.map((section) => section.status)).toEqual(["ARCHIVED", "ARCHIVED", "ARCHIVED", "ARCHIVED"]);

    // Nothing of an archived storyline changes.
    expectStatus(await patchSection(storyline.id, start.id, { readAloud: "Neu" }), 409);

    const listed = (await request(GM, "GET", `${url}?archived=true`)).json() as { data: StorylineBody[] };
    expect(listed.data.map((item) => item.name)).toEqual(["Der Nebelpakt"]);

    const restored = await request(GM, "POST", `${url}/${storyline.id}/restore`, {
      expectedAssetVersion: (archived.json() as StorylineBody).assetVersion,
    });
    expectStatus(restored, 200);
    expect(
      (restored.json() as StorylineBody).sections.map((section) => [section.name, section.status]),
    ).toEqual([
      ["Der Wächter am Nordtor", "ACTIVE"],
      ["Licht über Grauhafen", "ACTIVE"],
      ["Markttag", "ARCHIVED"],
      ["Spuren im Nebel", "ACTIVE"],
    ]);
    expect((await getSection(storyline.id, end.id)).status).toBe("ACTIVE");

    // The loose scene comes back on its own; a connection to an archived scene is refused.
    const archivedLoose = await getSection(storyline.id, loose.id);
    const toArchived = await patchStoryline(storyline.id, {
      connections: [...(await getStoryline(storyline.id)).connections, connect(start, archivedLoose, ["canal"], "to-market")],
    });
    expectStatus(toArchived, 409);
    expect(issuesOf(toArchived)).toEqual(["CONNECTION_SECTION_ARCHIVED"]);
    expectStatus(
      await request(GM, "POST", `${url}/${storyline.id}/sections/${loose.id}/restore`, { expectedAssetVersion: archivedLoose.assetVersion }),
      200,
    );
  });

  it("deletes a scene for good only while nothing connects it", async () => {
    const { storyline, gate } = await buildStory();
    const loose = await createSection(storyline.id, { name: "Rast an der Brücke" });

    expectStatus(
      await request(GM, "POST", `${url}/${storyline.id}/sections/${gate.id}/purge`, { expectedAssetVersion: gate.assetVersion }),
      409,
    );
    expectStatus(
      await request(GM, "POST", `${url}/${storyline.id}/sections/${loose.id}/purge`, { expectedAssetVersion: loose.assetVersion }),
      204,
    );
    expectStatus(await request(GM, "GET", `${url}/${storyline.id}/sections/${loose.id}`), 404);
    expect((await getStoryline(storyline.id)).sections.map((section) => section.name)).not.toContain("Rast an der Brücke");
  });

  it("keeps scenes to their storyline", async () => {
    const { storyline, start } = await buildStory();
    const other = await createStoryline({ name: "Erben des Nordens", acts: [] });
    const elsewhere = await createSection(other.id, { name: "Feuer über Morgenhain" });

    expectStatus(await request(GM, "GET", `${url}/${other.id}/sections/${start.id}`), 404);

    const across = await patchStoryline(storyline.id, {
      connections: [...(await getStoryline(storyline.id)).connections, connect(start, elsewhere, ["canal"], "across")],
    });
    expectStatus(across, 409);
    expect(issuesOf(across)).toEqual(["CONNECTION_SECTION_MISSING"]);
  });
});
