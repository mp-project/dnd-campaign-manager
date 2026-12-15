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
  routes: { key: string; name: string; color: string; description: string | null }[];
  connections: {
    key: string;
    fromSectionId: string;
    toSectionId: string;
    outcomeKeys: string[];
    condition: Record<string, unknown> | null;
    routeKey: string | null;
  }[];
  sections: Summary[];
  references: { assetId: string; name: string }[];
  positions: Record<"BOARD" | "FOCUS", { sectionId: string; x: number; y: number }[]>;
};

type Link = { key: string; sectionId: string; name: string; outcomeKeys: string[]; condition: unknown; routeKey: string | null };

type SectionBody = {
  id: string;
  actKey: string | null;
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
  effects: { key: string; outcomeKey: string | null; type: string }[];
  connections: { outgoing: Link[]; incoming: Link[] };
  references: { assetId: string; name: string }[];
};

type Issue = { code: string; path?: (string | number)[]; sectionId?: string; outcomeKey?: string };

describe("storylines", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;
  const url = `${base}/storylines`;

  const request = (as: TestActor, method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, payload?: Record<string, unknown>) =>
    session.injectAs(as, { method, url: path, ...(payload ? { payload } : {}) });

  const expectStatus = (response: { statusCode: number; json: () => unknown }, status: number) =>
    expect({ status: response.statusCode, body: response.statusCode === status ? null : response.json() }).toEqual({ status, body: null });

  const detailsIssues = (response: { json: () => unknown }) =>
    (response.json() as { error: { details: { issues: Issue[] } } }).error.details.issues ?? [];

  const issuesOf = (response: { json: () => unknown }) => detailsIssues(response).map((issue) => issue.code);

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

    // A person archived since stays named when another step changes; naming it anew is refused.
    expectStatus(await request(GM, "DELETE", `${base}/npcs/${rovan.id}?expectedAssetVersion=${rovan.assetVersion}`), 200);
    const steps = (await getSection(storyline.id, scene.id)) as unknown as { steps: Record<string, unknown>[] };
    expectStatus(await patchSection(storyline.id, scene.id, { steps: steps.steps.map((step) => ({ ...step, description: "SG 15" })) }), 200);
    const anew = await request(GM, "POST", `${url}/${storyline.id}/sections`, { name: "Test Wieder", steps: [steps.steps[0]] });
    expectStatus(anew, 409);
    expect(issuesOf(anew)).toEqual(["REFERENCE_ARCHIVED"]);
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
      sectionIds: [],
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

  it("lets only one of two starts created at the same time in", async () => {
    const storyline = await createStoryline();
    const answers = await Promise.all(
      ["Test Anfang A", "Test Anfang B"].map((name) => request(GM, "POST", `${url}/${storyline.id}/sections`, { name, kind: "START" })),
    );

    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([201, 409]);
  });

  it("keeps archived scenes restorable: a removed act lets them go, a scene their condition names stays", async () => {
    const storyline = await createStoryline();
    const target = await createSection(storyline.id, { name: "Test Ziel", actKey: "act-1" });
    const naming = await createSection(storyline.id, {
      name: "Test Nebenschauplatz",
      kind: "SIDE",
      actKey: "act-2",
      entryCondition: { type: "SECTION_PLAYED", sectionId: target.id },
    });
    const archive = async (section: SectionBody) =>
      request(GM, "DELETE", `${url}/${storyline.id}/sections/${section.id}?expectedAssetVersion=${(await getSection(storyline.id, section.id)).assetVersion}`);
    const restore = async (section: SectionBody) =>
      request(GM, "POST", `${url}/${storyline.id}/sections/${section.id}/restore`, {
        expectedAssetVersion: (await getSection(storyline.id, section.id)).assetVersion,
      });

    expectStatus(await archive(naming), 200);

    // The act of the archived scene goes; the scene leaves it.
    expectStatus(await patchStoryline(storyline.id, { acts: [{ key: "act-1", title: "Akt I", summary: null }] }), 200);
    expect((await getSection(storyline.id, naming.id)).actKey).toBeNull();

    // The scene its condition names can't be deleted while it could come back.
    const purge = await request(GM, "POST", `${url}/${storyline.id}/sections/${target.id}/purge`, {
      expectedAssetVersion: (await getSection(storyline.id, target.id)).assetVersion,
    });
    expectStatus(purge, 409);
    expect((purge.json() as { error: { details: { reason: string; sectionIds: string[] } } }).error.details).toMatchObject({
      reason: "sectionConnected",
      sectionIds: [naming.id],
    });

    expectStatus(await restore(naming), 200);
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

  it("marks connections with the storyline's routes", async () => {
    const { storyline, start, gate, end } = await buildStory();
    const routes = [
      { key: "honest", name: "Der ehrliche Weg", color: "GREEN", description: null },
      { key: "betrayal", name: "Verrat", color: "BURGUNDY", description: "Wenn die Gruppe Rovan verrät." },
    ];

    expectStatus(await patchStoryline(storyline.id, { routes }), 200);

    const marked = await patchStoryline(storyline.id, {
      connections: [
        { ...connect(start, gate, ["gate"], "to-gate"), routeKey: "honest" },
        { ...connect(gate, end, [], "to-end"), routeKey: "betrayal" },
      ],
    });
    expectStatus(marked, 200);
    expect((marked.json() as StorylineBody).routes.map((route) => route.key)).toEqual(["honest", "betrayal"]);
    expect((marked.json() as StorylineBody).connections.map((item) => [item.key, item.routeKey, item.condition])).toEqual([
      ["to-gate", "honest", null],
      ["to-end", "betrayal", null],
    ]);
    expect((await getSection(storyline.id, start.id)).connections.outgoing).toEqual([
      expect.objectContaining({ key: "to-gate", routeKey: "honest", condition: null }),
    ]);

    const unknown = await patchStoryline(storyline.id, {
      connections: [{ ...connect(start, gate, ["gate"], "to-gate"), routeKey: "shortcut" }],
    });
    expectStatus(unknown, 409);
    expect(issuesOf(unknown)).toEqual(["ROUTE_MISSING"]);

    // A route a connection is marked with stays.
    const dropUsed = await patchStoryline(storyline.id, { routes: [routes[0]] });
    expectStatus(dropUsed, 409);
    expect(detailsIssues(dropUsed)).toEqual([
      expect.objectContaining({ code: "ROUTE_MISSING", path: ["connections", 1, "routeKey"] }),
    ]);

    expectStatus(await patchStoryline(storyline.id, { routes: [{ ...routes[0], color: "PINK" }] }), 400);
    expectStatus(await patchStoryline(storyline.id, { routes: [routes[0], routes[0]] }), 400);
    expectStatus(
      await patchStoryline(storyline.id, {
        routes: Array.from({ length: 13 }, (_, index) => ({ key: `r${index}`, name: `Weg ${index}`, color: "BLUE", description: null })),
      }),
      400,
    );
  });

  it("checks the conditions of connections against scenes, flags and content", async () => {
    const { storyline, start, gate, end } = await buildStory();
    const other = await createStoryline({ name: "Erben des Nordens", acts: [] });
    const elsewhere = await createSection(other.id, { name: "Feuer über Morgenhain" });
    const loose = await createSection(storyline.id, { name: "Markttag", actKey: "act-1" });
    const flagResponse = await request(GM, "POST", `${base}/flags`, { name: "Pakt gebrochen" });
    expectStatus(flagResponse, 201);
    const flag = flagResponse.json() as { id: string };
    const quest = await createIn("quests", { name: "Das verlorene Siegel" });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const rovan = await createIn("npcs", { name: "Rovan" });

    const withCondition = (condition: unknown) =>
      patchStoryline(storyline.id, {
        connections: [connect(start, gate, ["gate"], "to-gate"), { ...connect(gate, end, [], "to-end"), condition }],
      });
    const nest = (depth: number): Record<string, unknown> =>
      depth === 1 ? { type: "FLAG", flagId: flag.id } : { type: "NOT", condition: nest(depth - 1) };

    const full = {
      type: "ALL",
      conditions: [
        { type: "OUTCOME", sectionId: start.id, outcomeKeys: ["gate", "canal"] },
        {
          type: "ANY",
          conditions: [
            { type: "SECTION_PLAYED", sectionId: gate.id },
            { type: "NOT", condition: { type: "FLAG", flagId: flag.id } },
          ],
        },
        { type: "QUEST_STATE", questAssetId: quest.assetId, states: ["ACCEPTED", "COMPLETED"] },
        { type: "REPUTATION_TIER", subjectAssetId: watch.assetId, minTier: "RESPECTED" },
      ],
    };
    const saved = await withCondition(full);
    expectStatus(saved, 200);
    expect((saved.json() as StorylineBody).connections[1]!.condition).toEqual(full);
    expect((saved.json() as StorylineBody).references.map((reference) => reference.name).sort()).toEqual([
      "Das verlorene Siegel",
      "Nordtorwache",
    ]);

    // At most four deep; groups, outcomes and states as the schema says.
    expectStatus(await withCondition(nest(4)), 200);
    expectStatus(await withCondition(nest(5)), 400);
    expectStatus(await withCondition({ type: "ALL", conditions: [] }), 400);
    expectStatus(await withCondition({ type: "OUTCOME", sectionId: start.id, outcomeKeys: ["gate", "gate"] }), 400);
    expectStatus(await withCondition({ type: "QUEST_STATE", questAssetId: quest.assetId, states: ["DONE"] }), 400);
    expectStatus(await withCondition({ type: "REPUTATION_TIER", subjectAssetId: watch.assetId, minTier: "ADORED" }), 400);

    // Scenes of this storyline, with the outcomes they have.
    const foreignScene = await withCondition({ type: "SECTION_PLAYED", sectionId: elsewhere.id });
    expectStatus(foreignScene, 409);
    expect(issuesOf(foreignScene)).toEqual(["CONDITION_SECTION_MISSING"]);
    const noOutcome = await withCondition({ type: "ANY", conditions: [{ type: "OUTCOME", sectionId: start.id, outcomeKeys: ["fly"] }] });
    expectStatus(noOutcome, 409);
    expect(detailsIssues(noOutcome)).toEqual([
      expect.objectContaining({
        code: "OUTCOME_MISSING",
        path: ["connections", 1, "condition", "conditions", 0, "outcomeKeys"],
        sectionId: start.id,
        outcomeKey: "fly",
      }),
    ]);

    // Flags of the campaign, quests and the group's counterparts that aren't archived.
    const noFlag = await withCondition({ type: "FLAG", flagId: "f0000000-0000-4000-8000-0000000000ff" });
    expectStatus(noFlag, 409);
    expect(issuesOf(noFlag)).toEqual(["FLAG_MISSING"]);
    const wrongKind = await withCondition({ type: "QUEST_STATE", questAssetId: rovan.assetId, states: ["OFFERED"] });
    expectStatus(wrongKind, 409);
    expect(issuesOf(wrongKind)).toEqual(["REFERENCE_MISSING"]);
    expectStatus(await request(GM, "DELETE", `${base}/npcs/${rovan.id}?expectedAssetVersion=${rovan.assetVersion}`), 200);
    const archivedSubject = await withCondition({ type: "REPUTATION_TIER", subjectAssetId: rovan.assetId, minTier: "NEUTRAL" });
    expectStatus(archivedSubject, 409);
    expect(issuesOf(archivedSubject)).toEqual(["REFERENCE_ARCHIVED"]);

    // Content named before stays named once archived (no references: it stays archivable).
    expectStatus(await withCondition(full), 200);
    expectStatus(await request(GM, "DELETE", `${base}/quests/${quest.id}?expectedAssetVersion=${quest.assetVersion}`), 200);
    expectStatus(await withCondition(full), 200);

    // An outcome a condition names can't go.
    const dropOutcome = await patchSection(storyline.id, start.id, { outcomes: [{ key: "gate", label: "Zum Tor" }] });
    expectStatus(dropOutcome, 409);
    expect(detailsIssues(dropOutcome)).toEqual([
      expect.objectContaining({ code: "OUTCOME_MISSING", sectionId: start.id, outcomeKey: "canal" }),
    ]);

    // A scene a condition names stays as long as it does.
    expectStatus(await withCondition({ type: "SECTION_PLAYED", sectionId: loose.id }), 200);
    const named = await request(GM, "DELETE", `${url}/${storyline.id}/sections/${loose.id}?expectedAssetVersion=${loose.assetVersion}`);
    expectStatus(named, 409);
    expect((named.json() as { error: { details: { reason: string; connectionKeys: string[] } } }).error.details).toEqual({
      reason: "sectionConnected",
      connectionKeys: ["to-end"],
      sectionIds: [],
    });
  });

  it("suggests effects at a scene's outcomes and keeps suggested items in use", async () => {
    const { storyline, gate, end } = await buildStory();
    const flagResponse = await request(GM, "POST", `${base}/flags`, { name: "Wächter bestochen" });
    expectStatus(flagResponse, 201);
    const flag = flagResponse.json() as { id: string };
    const quest = await createIn("quests", { name: "Das verlorene Siegel" });
    const watch = await createIn("factions", { name: "Nordtorwache", type: "GUARD" });
    const seal = await createIn("items", { name: "Siegel", category: "ADVENTURING_GEAR" });

    const effects = [
      { key: "bribed", outcomeKey: "bribe", note: "Der Wächter redet.", type: "FLAG", flagId: flag.id, set: true },
      { key: "offer", outcomeKey: null, note: null, type: "QUEST_STATE", questAssetId: quest.assetId, state: "OFFERED" },
      { key: "respect", outcomeKey: "bribe", note: null, type: "REPUTATION", subjectAssetId: watch.assetId, delta: -5 },
      { key: "seal", outcomeKey: null, note: null, type: "ITEM", itemAssetId: seal.assetId, quantity: 1 },
    ];
    const saved = await patchSection(storyline.id, gate.id, { effects });
    expectStatus(saved, 200);
    expect((saved.json() as SectionBody).effects).toEqual(effects);
    expect((saved.json() as SectionBody).references.map((reference) => reference.name).sort()).toEqual([
      "Das verlorene Siegel",
      "Nordtorwache",
      "Siegel",
    ]);

    // The suggested item is in use; quest and faction stay archivable and named.
    expectStatus(await request(GM, "DELETE", `${base}/items/${seal.id}?expectedAssetVersion=${seal.assetVersion}`), 409);
    expectStatus(await request(GM, "DELETE", `${base}/quests/${quest.id}?expectedAssetVersion=${quest.assetVersion}`), 200);
    expectStatus(await patchSection(storyline.id, gate.id, { effects: [...effects].reverse() }), 200);

    // Effects name the scene's own outcomes; an outcome an effect names stays.
    const unknownOutcome = await patchSection(storyline.id, gate.id, { effects: [{ ...effects[0], outcomeKey: "fight" }] });
    expectStatus(unknownOutcome, 409);
    expect(detailsIssues(unknownOutcome)).toEqual([
      expect.objectContaining({ code: "EFFECT_OUTCOME_MISSING", path: ["effects", 0, "outcomeKey"], sectionId: gate.id, outcomeKey: "fight" }),
    ]);
    const dropOutcome = await patchSection(storyline.id, gate.id, { outcomes: [{ key: "sneak", label: "Schleichen" }] });
    expectStatus(dropOutcome, 409);
    expect(issuesOf(dropOutcome)).toEqual(["EFFECT_OUTCOME_MISSING", "EFFECT_OUTCOME_MISSING"]);

    // An end has no outcomes: its effects follow it as a whole.
    expectStatus(await patchSection(storyline.id, end.id, { effects: [{ ...effects[0], outcomeKey: null }] }), 200);
    expectStatus(await patchSection(storyline.id, end.id, { effects: [{ ...effects[0], outcomeKey: "bribe" }] }), 409);

    // New scenes: outcomes checked by the schema, named content at the end.
    const create = (effect: Record<string, unknown>) =>
      request(GM, "POST", `${url}/${storyline.id}/sections`, {
        name: "Am Hafen",
        outcomes: [{ key: "done", label: "Erledigt" }],
        effects: [effect],
      });
    expectStatus(await create({ ...effects[0], outcomeKey: "nope" }), 400);
    expectStatus(await create({ ...effects[2], outcomeKey: "done", delta: 0 }), 400);
    expectStatus(await create({ ...effects[3], quantity: 0 }), 400);

    const noFlag = await create({ ...effects[0], outcomeKey: "done", flagId: "f0000000-0000-4000-8000-0000000000ff" });
    expectStatus(noFlag, 409);
    expect(issuesOf(noFlag)).toEqual(["FLAG_MISSING"]);
    const wrongKind = await create({ ...effects[1], questAssetId: watch.assetId });
    expectStatus(wrongKind, 409);
    expect(issuesOf(wrongKind)).toEqual(["REFERENCE_MISSING"]);
    const noItem = await create({ ...effects[3], itemAssetId: "f0000000-0000-4000-8000-0000000000ee" });
    expectStatus(noItem, 409);
    expect(issuesOf(noItem)).toEqual(["REFERENCE_MISSING"]);
    expectStatus(await create({ ...effects[2], outcomeKey: "done" }), 201);
  });

  it("tells a scene's variants by condition and checks what they name", async () => {
    const { storyline, gate, end } = await buildStory();
    const flagResponse = await request(GM, "POST", `${base}/flags`, { name: "Wächter bestochen" });
    expectStatus(flagResponse, 201);
    const flag = flagResponse.json() as { id: string };
    const rovan = await createIn("npcs", { name: "Rovan" });
    const variants = [
      {
        key: "bribed",
        label: "Nach der Bestechung",
        condition: { type: "OUTCOME", sectionId: gate.id, outcomeKeys: ["bribe"] },
        readAloud: "Der Händler packt **eilig** zusammen.",
        description: null,
        gmNotes: "Rovan ist misstrauisch.",
        steps: [
          {
            key: "talk",
            title: "Rovan stellt Fragen",
            type: "CONVERSATION",
            durationMinutes: 10,
            description: "",
            locationAssetId: null,
            npcAssetId: rovan.assetId,
            encounterAssetId: null,
          },
        ],
      },
      { key: "flag", label: "Mit Merker", condition: { type: "FLAG", flagId: flag.id }, readAloud: null, description: null, gmNotes: null, steps: null },
      { key: "open", label: "Noch ohne Bedingung", condition: null, readAloud: null, description: null, gmNotes: null, steps: null },
    ];

    const saved = await patchSection(storyline.id, end.id, { variants });
    expectStatus(saved, 200);
    const body = saved.json() as SectionBody & { variants: { key: string; readAloudHtml: string | null; descriptionHtml: string | null }[] };
    expect(body.variants.map((variant) => variant.key)).toEqual(["bribed", "flag", "open"]);
    expect(body.variants[0]!.readAloudHtml).toContain("<strong>eilig</strong>");
    expect(body.variants[1]!.readAloudHtml).toBeNull();
    expect(body.references.map((reference) => reference.name)).toContain("Rovan");
    expect((await getStoryline(storyline.id)).sections.find((section) => section.id === end.id)).toMatchObject({ variantCount: 3 });

    // The person of a variant's step finds the scene.
    const involved = await request(GM, "GET", `${url}/sections?involvedAssetId=${rovan.assetId}`);
    expect((involved.json() as { data: { id: string }[] }).data.map((row) => row.id)).toEqual([end.id]);

    // At most ten, each key once; scenes, outcomes and flags must exist.
    expectStatus(await patchSection(storyline.id, end.id, { variants: [variants[2], variants[2]] }), 400);
    const missingOutcome = await patchSection(storyline.id, end.id, {
      variants: [{ ...variants[0], condition: { type: "OUTCOME", sectionId: gate.id, outcomeKeys: ["fight"] } }],
    });
    expectStatus(missingOutcome, 409);
    expect(detailsIssues(missingOutcome)).toEqual([
      expect.objectContaining({ code: "OUTCOME_MISSING", path: ["variants", 0, "condition", "outcomeKeys"], outcomeKey: "fight" }),
    ]);
    const noFlag = await patchSection(storyline.id, end.id, {
      variants: [{ ...variants[1], condition: { type: "FLAG", flagId: "f0000000-0000-4000-8000-0000000000ff" } }],
    });
    expectStatus(noFlag, 409);
    expect(issuesOf(noFlag)).toEqual(["FLAG_MISSING"]);

    // What a variant names keeps flags and scenes: neither the flag nor the gate can go.
    const flagInUse = await request(GM, "DELETE", `${base}/flags/${flag.id}?expectedVersion=1`);
    expectStatus(flagInUse, 409);
    expectStatus(await patchStoryline(storyline.id, { connections: [] }), 200);
    const named = await request(GM, "DELETE", `${url}/${storyline.id}/sections/${gate.id}?expectedAssetVersion=${(await getSection(storyline.id, gate.id)).assetVersion}`);
    expectStatus(named, 409);
    expect((named.json() as { error: { details: unknown } }).error.details).toEqual({
      reason: "sectionConnected",
      connectionKeys: [],
      sectionIds: [end.id],
    });
  });

  it("keeps side scenes off the ways and lets them wait for their entry condition", async () => {
    const { storyline, start, gate } = await buildStory();
    const market = await createSection(storyline.id, {
      name: "Markttag",
      kind: "SIDE",
      actKey: "act-1",
      repeatable: true,
      entryCondition: { type: "SECTION_PLAYED", sectionId: start.id },
      outcomes: [
        { key: "traded", label: "Gehandelt" },
        { key: "rumour", label: "Gerücht gehört" },
      ],
    }) as SectionBody & { repeatable: boolean; entryCondition: unknown };
    expect(market).toMatchObject({ kind: "SIDE", repeatable: true, entryCondition: { type: "SECTION_PLAYED", sectionId: start.id } });
    expect((await getStoryline(storyline.id)).sections.find((section) => section.id === market.id)).toMatchObject({
      hasEntryCondition: true,
      repeatable: true,
    });

    // Only side scenes wait or repeat.
    expectStatus(await request(GM, "POST", `${url}/${storyline.id}/sections`, { name: "Falsch", repeatable: true }), 400);
    expectStatus(await patchSection(storyline.id, gate.id, { entryCondition: { type: "SECTION_PLAYED", sectionId: start.id } }), 400);
    expectStatus(await patchSection(storyline.id, market.id, { kind: "SCENE" }), 400);
    expectStatus(await patchSection(storyline.id, market.id, { kind: "SCENE", repeatable: false, entryCondition: null }), 200);
    expectStatus(await patchSection(storyline.id, market.id, { kind: "SIDE" }), 200);

    // No way leads in or out.
    const way = await patchStoryline(storyline.id, {
      connections: [connect(start, gate, ["gate"], "to-gate"), connect(start, market, ["canal"], "to-market")],
    });
    expectStatus(way, 409);
    expect(detailsIssues(way)).toEqual([
      expect.objectContaining({ code: "CONNECTION_SIDE", path: ["connections", 1, "toSectionId"], sectionId: market.id }),
    ]);

    // In a linear storyline side scenes may still have several outcomes.
    expectStatus(await patchSection(storyline.id, start.id, { outcomes: [{ key: "gate", label: "Zum Nordtor" }] }), 200);
    expectStatus(await patchStoryline(storyline.id, { structure: "LINEAR" }), 200);
  });

  it("leads an end into a follow-up storyline", async () => {
    const { storyline, end } = await buildStory();
    const next = await createStoryline({ name: "Erben des Nordens", acts: [] });

    const saved = await patchSection(storyline.id, end.id, { nextStorylineAssetId: next.assetId });
    expectStatus(saved, 200);
    expect(saved.json()).toMatchObject({ nextStorylineAssetId: next.assetId });
    expect((saved.json() as SectionBody).references.map((reference) => reference.name)).toContain("Erben des Nordens");

    const own = await getStoryline(storyline.id);
    expect(own.sections.find((section) => section.id === end.id)).toMatchObject({ nextStorylineAssetId: next.assetId });
    expect(own.references.map((reference) => reference.name)).toContain("Erben des Nordens");
    expect((await getStoryline(next.id)) as unknown).toMatchObject({
      followsFrom: [
        {
          storylineId: storyline.id,
          storylineName: "Der Nebelpakt",
          sectionId: end.id,
          sectionName: "Licht über Grauhafen",
          endKind: "GOOD",
        },
      ],
    });

    // Only ends, never into its own storyline, only storylines of the campaign that aren't archived.
    const gate = own.sections.find((section) => section.kind === "SCENE")!;
    expectStatus(await patchSection(storyline.id, gate.id, { nextStorylineAssetId: next.assetId }), 400);
    const self = await patchSection(storyline.id, end.id, { nextStorylineAssetId: storyline.assetId });
    expectStatus(self, 409);
    expect(issuesOf(self)).toEqual(["NEXT_STORYLINE_SELF"]);
    const notStoryline = await patchSection(storyline.id, end.id, { nextStorylineAssetId: gate.assetId });
    expectStatus(notStoryline, 409);
    expect(issuesOf(notStoryline)).toEqual(["REFERENCE_MISSING"]);

    // Archiving the follow-up is fine; it stays named, and its predecessors are hidden while the own storyline is archived.
    const third = await createStoryline({ name: "Asche", acts: [] });
    expectStatus(await request(GM, "DELETE", `${url}/${third.id}?expectedAssetVersion=${third.assetVersion}`), 200);
    const archived = await patchSection(storyline.id, end.id, { nextStorylineAssetId: third.assetId });
    expectStatus(archived, 409);
    expect(issuesOf(archived)).toEqual(["REFERENCE_ARCHIVED"]);
    const nextNow = await getStoryline(next.id);
    expectStatus(await request(GM, "DELETE", `${url}/${next.id}?expectedAssetVersion=${nextNow.assetVersion}`), 200);
    expectStatus(await patchSection(storyline.id, end.id, { summary: "Geht weiter" }), 200);
    const ownNow = await getStoryline(storyline.id);
    expectStatus(await request(GM, "DELETE", `${url}/${storyline.id}?expectedAssetVersion=${ownNow.assetVersion}`), 200);
    expect(((await getStoryline(next.id)) as unknown as { followsFrom: unknown[] }).followsFrom).toEqual([]);
  });

  it("stores where scenes lie on the canvases", async () => {
    const { storyline, start, gate, end } = await buildStory();
    const positionsUrl = `${url}/${storyline.id}/positions`;
    type Place = { sectionId: string; x: number; y: number };
    const byScene = (items: Place[]) => [...items].sort((a, b) => a.sectionId.localeCompare(b.sectionId));

    const saved = await request(GM, "PUT", positionsUrl, {
      view: "BOARD",
      positions: [
        { sectionId: start.id, x: 0, y: 0 },
        { sectionId: gate.id, x: 240.5, y: -80 },
      ],
    });
    expectStatus(saved, 200);
    expect(byScene((saved.json() as StorylineBody["positions"]).BOARD)).toEqual(
      byScene([
        { sectionId: start.id, x: 0, y: 0 },
        { sectionId: gate.id, x: 240.5, y: -80 },
      ]),
    );

    // Moved again by an editor; scenes left out keep their place; the focus view is its own.
    expectStatus(await request(EDITOR, "PUT", positionsUrl, { view: "BOARD", positions: [{ sectionId: gate.id, x: 300, y: 10 }] }), 200);
    expectStatus(await request(EDITOR, "PUT", positionsUrl, { view: "FOCUS", positions: [{ sectionId: end.id, x: 1, y: 2 }] }), 200);
    const shown = await getStoryline(storyline.id);
    expect(byScene(shown.positions.BOARD)).toEqual(
      byScene([
        { sectionId: start.id, x: 0, y: 0 },
        { sectionId: gate.id, x: 300, y: 10 },
      ]),
    );
    expect(shown.positions.FOCUS).toEqual([{ sectionId: end.id, x: 1, y: 2 }]);

    // Only scenes of this storyline, only game masters and editors, only valid layouts.
    const other = await createStoryline({ name: "Erben des Nordens", acts: [] });
    const elsewhere = await createSection(other.id, { name: "Feuer über Morgenhain" });
    const place = (sectionId: string) => ({ view: "BOARD", positions: [{ sectionId, x: 5, y: 5 }] });
    expectStatus(await request(GM, "PUT", positionsUrl, place(elsewhere.id)), 404);
    expectStatus(await request(PLAYER, "PUT", positionsUrl, place(start.id)), 404);
    expectStatus(await request(GM, "PUT", positionsUrl, { ...place(start.id), view: "SIDE" }), 400);
    expectStatus(await request(GM, "PUT", positionsUrl, { view: "BOARD", positions: [] }), 400);
    expectStatus(
      await request(GM, "PUT", positionsUrl, {
        view: "BOARD",
        positions: [
          { sectionId: start.id, x: 1, y: 1 },
          { sectionId: start.id, x: 2, y: 2 },
        ],
      }),
      400,
    );

    // A scene deleted for good leaves no place behind.
    const loose = await createSection(storyline.id, { name: "Rast an der Brücke" });
    expectStatus(await request(GM, "PUT", positionsUrl, place(loose.id)), 200);
    expectStatus(
      await request(GM, "POST", `${url}/${storyline.id}/sections/${loose.id}/purge`, { expectedAssetVersion: loose.assetVersion }),
      204,
    );
    expect((await getStoryline(storyline.id)).positions.BOARD.map((item) => item.sectionId)).not.toContain(loose.id);

    // An archived storyline keeps its layout.
    const current = await getStoryline(storyline.id);
    expectStatus(await request(GM, "DELETE", `${url}/${storyline.id}?expectedAssetVersion=${current.assetVersion}`), 200);
    expectStatus(await request(GM, "PUT", positionsUrl, place(start.id)), 409);
  });
});
