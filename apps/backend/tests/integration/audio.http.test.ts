import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { campaignMemberships, campaigns, rulesets, users } from "#core/db/schema";
import { InMemoryStorage } from "#core/storage/index";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { sendMediaUpload } from "#test/helpers/mediaUpload";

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

const MP3 = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 1, 2, 3, 4]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

type Track = { assignmentId: string; mediaId: string; title: string | null; durationSeconds: number | null };

type PlaylistBody = {
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  name: string;
  status: string;
  mood: string;
  tracks: Track[];
  totalSeconds: number;
};

type SoundBody = {
  id: string;
  assetId: string;
  version: number;
  assetVersion: number;
  kind: string;
  volume: number;
  loop: boolean;
  file: Track | null;
};

type Created = { id: string; assetId: string; version: number; assetVersion: number };

describe("audio", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  let session: ReturnType<typeof buildTestApp>;

  const base = `/api/v1/campaigns/${ID.campaign}`;

  const post = (path: string, payload: Record<string, unknown>, as: TestActor = GM) =>
    session.injectAs(as, { method: "POST", url: `${base}/${path}`, payload });

  const createOk = async <T>(path: string, payload: Record<string, unknown>, as: TestActor = GM) => {
    const response = await post(path, payload, as);

    expect(response.statusCode).toBe(201);

    return response.json() as T;
  };

  const getOk = async <T>(path: string, as: TestActor = GM) => {
    const response = await session.injectAs(as, { method: "GET", url: `${base}/${path}` });

    expect(response.statusCode).toBe(200);

    return response.json() as T;
  };

  const patch = (path: string, record: Created | PlaylistBody | SoundBody, payload: Record<string, unknown>) =>
    session.injectAs(GM, {
      method: "PATCH",
      url: `${base}/${path}`,
      payload: { expectedVersion: record.version, expectedAssetVersion: record.assetVersion, ...payload },
    });

  const upload = async (content: Buffer, mimeType: string, durationSeconds?: number) => {
    const response = await sendMediaUpload((request) => session.injectAs(GM, request), `${base}/media`, {
      originalName: mimeType === "audio/mpeg" ? "Taverne.mp3" : "bild.png",
      mimeType,
      content,
      ...(durationSeconds === undefined ? {} : { durationSeconds }),
    });

    expect(response.statusCode).toBe(201);

    return response.json() as { id: string; durationSeconds: number | null };
  };

  const attach = (assetId: string, mediaId: string, extra: Record<string, unknown> = {}) =>
    post(`assets/${assetId}/media`, { mediaId, role: "TRACK", ...extra });

  beforeAll(async () => {
    session = buildTestApp({ publicPorts: { storagePort: storage } });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    await db.insert(rulesets).values({
      id: ID.ruleset,
      code: "AUDIO_MAIN",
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

  it("creates a playlist, attaches audio tracks with their playing time and refuses pictures as tracks", async () => {
    const playlist = await createOk<PlaylistBody>("playlists", { name: "Taverne", mood: "FESTIVE" });

    expect(playlist).toMatchObject({ name: "Taverne", mood: "FESTIVE", status: "ACTIVE", tracks: [], totalSeconds: 0 });

    const song = await upload(MP3, "audio/mpeg", 185);

    expect(song.durationSeconds).toBe(185);
    expect((await attach(playlist.assetId, song.id, { title: "Lied" })).statusCode).toBe(201);

    const picture = await upload(PNG, "image/png");
    const refused = await attach(playlist.assetId, picture.id);

    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.details).toMatchObject({ reason: "notAudio" });

    const loaded = await getOk<PlaylistBody>(`playlists/${playlist.id}`);

    expect(loaded.tracks).toEqual([expect.objectContaining({ mediaId: song.id, title: "Lied", durationSeconds: 185, status: "READY" })]);
    expect(loaded.totalSeconds).toBe(185);

    const library = await getOk<{ data: { id: string }[] }>("media?kind=audio");

    expect(library.data.map((file) => file.id)).toEqual([song.id]);
  });

  it("refuses a playing time for other files", async () => {
    const response = await session.injectAs(GM, {
      method: "POST",
      url: `${base}/media/uploads`,
      payload: { originalName: "bild.png", mimeType: "image/png", sizeBytes: PNG.length, durationSeconds: 3 },
    });

    expect(response.statusCode).toBe(400);
  });

  it("creates sounds with their file, lists them by kind and updates them", async () => {
    const rain = await createOk<SoundBody>("sounds", { name: "Regen", kind: "AMBIENCE", loop: true });
    await createOk<SoundBody>("sounds", { name: "Tür", kind: "EFFECT" }, EDITOR);
    const file = await upload(MP3, "audio/mpeg", 60);

    expect((await attach(rain.assetId, file.id, { isPrimary: true })).statusCode).toBe(201);
    expect((await getOk<SoundBody>(`sounds/${rain.id}`)).file).toMatchObject({ mediaId: file.id, durationSeconds: 60 });

    const ambience = await getOk<{ data: { name: string }[] }>("sounds?kind=AMBIENCE");

    expect(ambience.data.map((sound) => sound.name)).toEqual(["Regen"]);

    const current = await getOk<SoundBody>(`sounds/${rain.id}`);
    const updated = await patch(`sounds/${rain.id}`, current, { volume: 40 });

    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ volume: 40, loop: true });
    expect((await patch(`sounds/${rain.id}`, current, { volume: 120 })).statusCode).toBe(400);
  });

  it("is only for game masters and editors", async () => {
    const playlist = await createOk<PlaylistBody>("playlists", { name: "Kampf", mood: "COMBAT" });

    for (const path of ["playlists", `playlists/${playlist.id}`, "sounds"]) {
      const response = await session.injectAs(PLAYER, { method: "GET", url: `${base}/${path}` });

      expect(response.statusCode).toBe(404);
    }
    expect((await post("playlists", { name: "X" }, PLAYER)).statusCode).toBe(404);

    const shared = await post("shares", { assetId: playlist.assetId, audience: "ALL_PLAYERS" });

    expect(shared.statusCode).toBe(409);
  });

  it("checks music named by scenes, places and encounters and shows where it is used", async () => {
    const playlist = await createOk<PlaylistBody>("playlists", { name: "Spannung", mood: "TENSION" });
    const rain = await createOk<SoundBody>("sounds", { name: "Regen", kind: "AMBIENCE" });
    const door = await createOk<SoundBody>("sounds", { name: "Tür", kind: "EFFECT" });

    const wrongKind = await post("locations", { name: "Hafen", type: "CITY", ambienceAssetIds: [door.assetId] });

    expect(wrongKind.statusCode).toBe(409);
    expect(wrongKind.json().error.details.issues[0]).toMatchObject({ code: "SOUND_KIND", path: ["ambienceAssetIds", 0] });

    const notAPlaylist = await post("encounters", { name: "Hinterhalt", playlistAssetId: rain.assetId });

    expect(notAPlaylist.json().error.details.issues[0]).toMatchObject({ code: "REFERENCE_MISSING", path: ["playlistAssetId"] });

    const harbour = await createOk<Created>("locations", { name: "Hafen", type: "CITY", ambienceAssetIds: [rain.assetId] });
    const ambush = await createOk<Created>("encounters", {
      name: "Hinterhalt",
      playlistAssetId: playlist.assetId,
      soundAssetIds: [door.assetId, rain.assetId],
    });
    const storyline = await createOk<Created>("storylines", { name: "Nebel", playlistAssetId: playlist.assetId });
    const scene = await createOk<Created>(`storylines/${storyline.id}/sections`, {
      name: "Ankunft",
      kind: "START",
      ambienceAssetIds: [rain.assetId],
    });

    const playlistUsages = await getOk<{ typedUsages: { type: string; assetId: string; editRoute: string | null }[] }>(
      `playlists/${playlist.id}/usages`,
    );

    expect(playlistUsages.typedUsages.map((usage) => [usage.type, usage.assetId]).sort()).toEqual(
      [
        ["ENCOUNTER_PLAYLIST", ambush.assetId],
        ["STORYLINE_PLAYLIST", storyline.assetId],
      ].sort(),
    );
    expect(playlistUsages.typedUsages.every((usage) => usage.editRoute !== null)).toBe(true);

    const rainUsages = await getOk<{ typedUsages: { type: string; assetId: string }[] }>(`sounds/${rain.id}/usages`);

    expect(rainUsages.typedUsages.map((usage) => [usage.type, usage.assetId]).sort()).toEqual(
      [
        ["ENCOUNTER_SOUND", ambush.assetId],
        ["LOCATION_AMBIENCE", harbour.assetId],
        ["STORYLINE_SECTION_AMBIENCE", scene.assetId],
      ].sort(),
    );

    // Ambience named by a place and a scene stays ambience; an effect may become ambience.
    const toEffect = await patch(`sounds/${rain.id}`, rain, { kind: "EFFECT" });

    expect(toEffect.statusCode).toBe(409);
    expect(toEffect.json().error.details).toMatchObject({ reason: "soundInUse", hiddenUsages: 0 });
    expect((toEffect.json().error.details.blockingUsages as { type: string }[]).map((usage) => usage.type).sort()).toEqual([
      "LOCATION_AMBIENCE",
      "STORYLINE_SECTION_AMBIENCE",
    ]);
    expect((await patch(`sounds/${door.id}`, door, { kind: "AMBIENCE" })).statusCode).toBe(200);

    // Music stays archivable while named; what is stored keeps naming it, a new mention is refused.
    const archived = await session.injectAs(GM, {
      method: "DELETE",
      url: `${base}/sounds/${rain.id}?expectedAssetVersion=${rain.assetVersion}`,
    });

    expect(archived.statusCode).toBe(200);

    const place = await getOk<{ version: number; assetVersion: number; ambienceAssetIds: string[] } & Created>(
      `locations/${harbour.id}`,
    );

    expect(place.ambienceAssetIds).toEqual([rain.assetId]);
    expect((await patch(`locations/${harbour.id}`, place, { summary: "Laut" })).statusCode).toBe(200);

    const other = await createOk<Created>("locations", { name: "Mühle", type: "VILLAGE" });
    const named = await patch(`locations/${other.id}`, other, { ambienceAssetIds: [rain.assetId] });

    expect(named.statusCode).toBe(409);
    expect(named.json().error.details.issues[0]).toMatchObject({ code: "REFERENCE_ARCHIVED" });
  });
});
