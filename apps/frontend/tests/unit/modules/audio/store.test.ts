import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Playlist, Sound } from "@/modules/audio/api";
import type { EngineHooks } from "@/modules/audio/player/engine";
import { useAudioPlayer } from "@/modules/audio/player/store";

const engine = vi.hoisted(() => ({
  hooks: null as EngineHooks | null,
  playMusic: vi.fn(),
  pauseMusic: vi.fn(),
  resumeMusic: vi.fn(),
  stopMusic: vi.fn(),
  setMaster: vi.fn(),
  setMusicVolume: vi.fn(),
  seekMusic: vi.fn(),
  musicTime: vi.fn(() => ({ position: 0, duration: 0 })),
  startLayer: vi.fn(),
  stopLayer: vi.fn(),
  setLayerVolume: vi.fn(),
  playEffect: vi.fn(),
  stopAll: vi.fn(),
}));
const links = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock("@/modules/audio/player/engine", () => ({
  AudioEngine: class {
    constructor(hooks: EngineHooks) {
      engine.hooks = hooks;
      return engine;
    }
  },
}));
vi.mock("@/modules/media/linkLoader", () => ({ loadMediaLink: links.load }));

const CAMPAIGN = "c1";

const track = (n: number) => ({
  assignmentId: `a${n}`,
  version: 1,
  mediaId: `m${n}`,
  title: n === 2 ? null : `Titel ${n}`,
  artist: null,
  fileName: `datei-${n}.mp3`,
  mimeType: "audio/mpeg",
  durationSeconds: 60 * n,
  status: "READY",
  displayOrder: n,
  isPrimary: false,
});

const playlist = {
  id: "p1",
  assetId: "pa1",
  name: "Hafen",
  mood: "CALM",
  tracks: [track(1), track(2), track(3)],
  totalSeconds: 360,
} as unknown as Playlist;

const sound = (id: string, kind: "AMBIENCE" | "EFFECT", volume = 50) =>
  ({ id, assetId: `s-${id}`, name: id, kind, volume, loop: kind === "AMBIENCE", file: track(9) }) as unknown as Sound;

describe("audio player", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.clearAllMocks();
    links.load.mockImplementation((_campaign: string, mediaId: string) => Promise.resolve({ url: `https://files/${mediaId}`, expiresInSeconds: 600 }));
  });

  it("plays a playlist from a track with a fresh link, at the music volume, blending over the crossfade", async () => {
    const player = useAudioPlayer();
    await player.playPlaylist(CAMPAIGN, playlist, 1);

    expect(links.load).toHaveBeenCalledWith(CAMPAIGN, "m2");
    expect(engine.playMusic).toHaveBeenCalledWith({ url: "https://files/m2", format: "mp3" }, 0.7, 3000);
    expect(player.track).toMatchObject({ title: "datei-2.mp3" });
    expect(player.playing).toBe(true);
    expect(player.active).toBe(true);
  });

  it("goes on after the last track with the first, and restarts a track on previous after some seconds", async () => {
    const player = useAudioPlayer();
    await player.playPlaylist(CAMPAIGN, playlist, 2);
    engine.hooks?.onMusicEnd();
    await vi.waitFor(() => expect(engine.playMusic).toHaveBeenCalledTimes(2));
    expect(player.index).toBe(0);
    // A track ending by itself starts the next without fade.
    expect(engine.playMusic).toHaveBeenLastCalledWith(expect.anything(), 0.7, 0);

    player.seek(12);
    await player.previous();
    expect(engine.seekMusic).toHaveBeenLastCalledWith(0);
    expect(player.index).toBe(0);
    await player.previous();
    expect(player.index).toBe(2);
  });

  it("asks for a new link once when a track fails, then says so", async () => {
    const player = useAudioPlayer();
    await player.playPlaylist(CAMPAIGN, playlist);
    engine.hooks?.onMusicError();
    await vi.waitFor(() => expect(links.load).toHaveBeenCalledTimes(2));
    expect(player.error).toBeNull();

    engine.hooks?.onMusicError();
    await vi.waitFor(() => expect(player.error).toBe("audio.player.errors.track"));
    expect(player.playing).toBe(false);
  });

  it("never lets a slow link for an earlier click start over a later one", async () => {
    let release: (value: { url: string; expiresInSeconds: number }) => void = () => undefined;
    links.load.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const player = useAudioPlayer();
    const first = player.playPlaylist(CAMPAIGN, playlist, 0);
    await player.playPlaylist(CAMPAIGN, playlist, 2);
    release({ url: "https://files/late", expiresInSeconds: 600 });
    await first;

    expect(engine.playMusic).toHaveBeenCalledTimes(1);
    expect(player.index).toBe(2);
  });

  it("mixes ambience layers at their own volume and plays effects once", async () => {
    const player = useAudioPlayer();
    await player.toggleLayer(CAMPAIGN, sound("Regen", "AMBIENCE", 50));
    expect(engine.startLayer).toHaveBeenCalledWith("Regen", expect.anything(), 0.3, true, 3000);
    expect(player.layerActive("Regen")).toBe(true);

    player.setMixer("ambience", 100);
    expect(engine.setLayerVolume).toHaveBeenLastCalledWith("Regen", 0.5);
    expect(JSON.parse(localStorage.getItem("questaria.audio.mixer") ?? "{}")).toMatchObject({ ambience: 100 });

    await player.toggleLayer(CAMPAIGN, sound("Regen", "AMBIENCE"));
    expect(engine.stopLayer).toHaveBeenCalledWith("Regen", 3000);
    expect(player.active).toBe(false);

    await player.playEffect(CAMPAIGN, sound("Tür", "EFFECT", 100));
    expect(engine.playEffect).toHaveBeenCalledWith(expect.anything(), 0.8);
  });

  it("silences everything at once", async () => {
    const player = useAudioPlayer();
    await player.playPlaylist(CAMPAIGN, playlist);
    await player.toggleLayer(CAMPAIGN, sound("Regen", "AMBIENCE"));
    player.stopAll();

    expect(engine.stopAll).toHaveBeenCalled();
    expect(player.active).toBe(false);
    expect(player.campaignId).toBeNull();
  });

  it("keeps a pause made while the next track's link loads, and plays that track on play", async () => {
    let release: (value: { url: string; expiresInSeconds: number }) => void = () => undefined;
    const player = useAudioPlayer();
    await player.playPlaylist(CAMPAIGN, playlist, 0);
    links.load.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const going = player.next();
    player.pause();
    release({ url: "https://files/late", expiresInSeconds: 600 });
    await going;
    expect(engine.playMusic).toHaveBeenCalledTimes(1);
    expect(player.playing).toBe(false);

    await player.toggle();
    expect(engine.playMusic).toHaveBeenCalledTimes(2);
    expect(engine.resumeMusic).not.toHaveBeenCalled();
    expect(player.index).toBe(1);
  });

  it("starts a layer at the volume set while its link loaded", async () => {
    let release: (value: { url: string; expiresInSeconds: number }) => void = () => undefined;
    links.load.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const player = useAudioPlayer();
    const going = player.toggleLayer(CAMPAIGN, sound("Regen", "AMBIENCE", 50));
    player.setLayerVolume("Regen", 20);
    release({ url: "https://files/rain", expiresInSeconds: 600 });
    await going;
    expect(engine.startLayer).toHaveBeenCalledWith("Regen", expect.anything(), 0.12, true, 3000);
  });

  it("plays no effect whose link arrives after everything was silenced", async () => {
    let release: (value: { url: string; expiresInSeconds: number }) => void = () => undefined;
    links.load.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const player = useAudioPlayer();
    const going = player.playEffect(CAMPAIGN, sound("Tür", "EFFECT"));
    player.stopAll();
    release({ url: "https://files/door", expiresInSeconds: 600 });
    await going;
    expect(engine.playEffect).not.toHaveBeenCalled();
  });

  it("skips tracks and sounds whose file is still being scanned", async () => {
    const player = useAudioPlayer();
    const scanning = { ...track(2), status: "PENDING" };
    const mixed = { ...playlist, tracks: [track(1), scanning, track(3)] } as unknown as Playlist;

    await player.playPlaylist(CAMPAIGN, mixed, 1);
    expect(player.index).toBe(2);
    await player.previous();
    expect(player.index).toBe(0);
    await player.next();
    expect(player.index).toBe(2);
    expect(links.load).not.toHaveBeenCalledWith(CAMPAIGN, "m2");

    vi.mocked(engine.playMusic).mockClear();
    const waiting = { ...playlist, id: "p2", tracks: [scanning] } as unknown as Playlist;
    await player.playPlaylist(CAMPAIGN, waiting);
    expect(engine.playMusic).not.toHaveBeenCalled();
    expect(player.now?.playlistId).toBe("p1");

    const blocked = { ...sound("door", "EFFECT"), file: { ...track(9), status: "QUARANTINED" } } as unknown as Sound;
    await player.playEffect(CAMPAIGN, blocked);
    await player.toggleLayer(CAMPAIGN, { ...blocked, kind: "AMBIENCE" } as Sound);
    expect(engine.playEffect).not.toHaveBeenCalled();
    expect(player.layers).toEqual([]);
  });
});
