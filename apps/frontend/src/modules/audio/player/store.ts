/**
 * The player of the game master's device: the playlist that plays, the ambience layers that run,
 * effects fired once, and the mixer of this browser. It keeps playing across pages (Pinia, one per
 * tab) and stops when the campaign changes or the signed-in shell goes away (`AudioSessionGuard`).
 * Links to the files are asked for right before a file starts (they expire), and once more when
 * a file fails to load, since an expired link is the usual cause.
 */
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";

import type { MessageKey } from "@/core/i18n/keys";
import { loadMediaLink } from "@/modules/media/linkLoader";

import type { Playlist, PlaylistMood, Sound } from "../api";
import { isPlayable, soundPlayable } from "../model";
import type { AudioEngine, EngineSource } from "./engine";
import { formatOf, type Mixer, type MixerChannel, readMixer, writeMixer } from "./mixer";

type QueueTrack = {
  mediaId: string;
  title: string;
  artist: string | null;
  mimeType: string;
  durationSeconds: number | null;
  playable: boolean;
};

export type NowPlaying = {
  campaignId: string;
  playlistId: string;
  assetId: string;
  name: string;
  mood: PlaylistMood;
  tracks: QueueTrack[];
};

export type ActiveLayer = {
  campaignId: string;
  soundId: string;
  assetId: string;
  name: string;
  /** The layer's own volume 0..100 (starts at the sound's). */
  volume: number;
  loop: boolean;
};

/** How often the shown position follows the track while it plays (Howler sends no time events). */
const TICK_MS = 500;
/** "Previous" within the first seconds goes to the track before, later it starts the track again. */
const RESTART_AFTER_SECONDS = 3;

const trackOf = (track: Playlist["tracks"][number]): QueueTrack => ({
  mediaId: track.mediaId,
  title: track.title ?? track.fileName,
  artist: track.artist,
  mimeType: track.mimeType,
  durationSeconds: track.durationSeconds,
  playable: isPlayable(track),
});

/** The first playable track from `at` on in the direction `step` (wrapping around), else -1. */
function playableFrom(tracks: readonly QueueTrack[], at: number, step: 1 | -1): number {
  for (let offset = 0; offset < tracks.length; offset++) {
    const candidate = (((at + offset * step) % tracks.length) + tracks.length) % tracks.length;
    if (tracks[candidate]?.playable) return candidate;
  }
  return -1;
}

export const useAudioPlayer = defineStore("audioPlayer", () => {
  const mixer = ref<Mixer>(readMixer());
  const now = ref<NowPlaying | null>(null);
  const index = ref(0);
  const playing = ref(false);
  const loading = ref(false);
  const position = ref(0);
  const duration = ref(0);
  const layers = ref<ActiveLayer[]>([]);
  /** What went wrong last (a message key), cleared by the next start. */
  const error = ref<MessageKey | null>(null);

  const engine = shallowRef<AudioEngine | null>(null);
  let starting: Promise<AudioEngine> | null = null;
  /** Counts starts of music, so a slow link for an earlier click never starts over a later one. */
  let musicStart = 0;
  let retried = false;
  // A track's start called off by a pause while its link loaded: playing again starts it anew.
  let startCancelled = false;
  // Counts `stopAll`: an effect whose link arrives after one doesn't play.
  let silenced = 0;
  let ticker: ReturnType<typeof setInterval> | null = null;

  const track = computed(() => now.value?.tracks[index.value] ?? null);
  const active = computed(() => now.value !== null || layers.value.length > 0);

  const level = (channel: Exclude<MixerChannel, "master">, own = 100) => (mixer.value[channel] / 100) * (own / 100);
  const fadeMs = () => mixer.value.crossfadeSeconds * 1000;

  async function ensureEngine(): Promise<AudioEngine> {
    if (engine.value) return engine.value;
    starting ??= import("./engine").then(({ AudioEngine }) => {
      const created = new AudioEngine({
        onMusicEnd: () => void next(true),
        onMusicError: () => void musicFailed(),
        onLayerEnd: (key, failed) => {
          layers.value = layers.value.filter((layer) => layer.soundId !== key);
          if (failed) error.value = "audio.player.errors.sound";
        },
      });
      created.setMaster(mixer.value.master / 100);
      engine.value = created;
      return created;
    });
    return starting;
  }

  async function sourceOf(campaignId: string, mediaId: string, mimeType: string): Promise<EngineSource> {
    const link = await loadMediaLink(campaignId, mediaId);
    return { url: link.url, format: formatOf(mimeType) };
  }

  function tick(): void {
    const time = engine.value?.musicTime();
    if (!time) return;
    position.value = time.position;
    if (time.duration > 0) duration.value = time.duration;
  }

  function follow(on: boolean): void {
    if (ticker) clearInterval(ticker);
    ticker = on ? setInterval(tick, TICK_MS) : null;
  }

  async function startTrack(at: number, fade: number): Promise<void> {
    const queue = now.value;
    const upcoming = queue?.tracks[at];
    if (!queue || !upcoming?.playable) return;
    const start = ++musicStart;
    startCancelled = false;
    index.value = at;
    position.value = 0;
    duration.value = upcoming.durationSeconds ?? 0;
    loading.value = true;
    error.value = null;
    try {
      const [player, source] = await Promise.all([ensureEngine(), sourceOf(queue.campaignId, upcoming.mediaId, upcoming.mimeType)]);
      if (start !== musicStart) return;
      player.playMusic(source, level("music"), fade);
      playing.value = true;
      follow(true);
    } catch {
      // The link could not be had (file deleted meanwhile, no connection): say so, stay paused.
      if (start !== musicStart) return;
      playing.value = false;
      follow(false);
      error.value = "audio.player.errors.track";
    } finally {
      if (start === musicStart) loading.value = false;
    }
  }

  async function musicFailed(): Promise<void> {
    if (!retried) {
      retried = true;
      await startTrack(index.value, 0);
      return;
    }
    playing.value = false;
    follow(false);
    error.value = "audio.player.errors.track";
  }

  /**
   * Plays a playlist from one of its tracks (the first by default); tracks that can't play yet
   * (being scanned) are skipped, and nothing starts while none can.
   */
  async function playPlaylist(campaignId: string, playlist: Playlist, from = 0): Promise<void> {
    const tracks = playlist.tracks.map(trackOf);
    const first = playableFrom(tracks, Math.min(Math.max(0, from), tracks.length - 1), 1);
    if (first < 0) return;
    now.value = { campaignId, playlistId: playlist.id, assetId: playlist.assetId, name: playlist.name, mood: playlist.mood, tracks };
    retried = false;
    await startTrack(first, fadeMs());
  }

  /** The next track; after the last the playlist starts again. `ended`: the track ran out by itself. */
  async function next(ended = false): Promise<void> {
    const queue = now.value;
    if (!queue) return;
    retried = false;
    const upcoming = playableFrom(queue.tracks, index.value + 1, 1);
    if (upcoming >= 0) await startTrack(upcoming, ended ? 0 : fadeMs());
  }

  async function previous(): Promise<void> {
    const queue = now.value;
    if (!queue) return;
    if (position.value > RESTART_AFTER_SECONDS) {
      seek(0);
      return;
    }
    retried = false;
    const before = playableFrom(queue.tracks, index.value - 1, -1);
    if (before >= 0) await startTrack(before, fadeMs());
  }

  function pause(): void {
    // A track still waiting for its link doesn't start after the pause; playing again starts it.
    if (loading.value) {
      musicStart++;
      loading.value = false;
      startCancelled = true;
    }
    engine.value?.pauseMusic();
    playing.value = false;
    follow(false);
  }

  async function resume(): Promise<void> {
    if (!now.value) return;
    if (!engine.value || error.value || startCancelled) {
      retried = false;
      await startTrack(index.value, 0);
      return;
    }
    engine.value.resumeMusic();
    playing.value = true;
    follow(true);
  }

  async function toggle(): Promise<void> {
    if (playing.value) pause();
    else await resume();
  }

  function seek(seconds: number): void {
    engine.value?.seekMusic(seconds);
    position.value = seconds;
  }

  /** Ends the music (fading out); the ambience goes on. */
  function stopMusic(): void {
    musicStart++;
    engine.value?.stopMusic(fadeMs());
    now.value = null;
    playing.value = false;
    loading.value = false;
    position.value = 0;
    duration.value = 0;
    follow(false);
  }

  const layerActive = (soundId: string) => layers.value.some((layer) => layer.soundId === soundId);

  /** Ends a running ambience layer, fading it out. */
  function stopLayer(soundId: string): void {
    engine.value?.stopLayer(soundId, fadeMs());
    layers.value = layers.value.filter((layer) => layer.soundId !== soundId);
  }

  /** Starts an ambience layer (or a sound as such) or ends it when it runs. */
  async function toggleLayer(campaignId: string, sound: Sound): Promise<void> {
    if (layerActive(sound.id)) {
      stopLayer(sound.id);
      return;
    }
    if (!sound.file || !soundPlayable(sound)) return;
    const layer: ActiveLayer = { campaignId, soundId: sound.id, assetId: sound.assetId, name: sound.name, volume: sound.volume, loop: sound.loop };
    layers.value = [...layers.value, layer];
    error.value = null;
    try {
      const [player, source] = await Promise.all([ensureEngine(), sourceOf(campaignId, sound.file.mediaId, sound.file.mimeType)]);
      // Switched off again while the link loaded.
      if (!layerActive(sound.id)) return;
      // The volume as it is now: the slider may have moved while the link loaded.
      const volume = layers.value.find((entry) => entry.soundId === sound.id)?.volume ?? layer.volume;
      player.startLayer(sound.id, source, level("ambience", volume), sound.loop, fadeMs());
    } catch {
      // No link for the file: the layer goes again and the player says why.
      layers.value = layers.value.filter((entry) => entry.soundId !== sound.id);
      error.value = "audio.player.errors.sound";
    }
  }

  function setLayerVolume(soundId: string, volume: number): void {
    layers.value = layers.value.map((layer) => (layer.soundId === soundId ? { ...layer, volume } : layer));
    engine.value?.setLayerVolume(soundId, level("ambience", volume));
  }

  /** Plays an effect once at its own volume. */
  async function playEffect(campaignId: string, sound: Sound): Promise<void> {
    if (!sound.file || !soundPlayable(sound)) return;
    error.value = null;
    const session = silenced;
    try {
      const [player, source] = await Promise.all([ensureEngine(), sourceOf(campaignId, sound.file.mediaId, sound.file.mimeType)]);
      // Everything was silenced while the link loaded (another campaign, signed out).
      if (session !== silenced) return;
      player.playEffect(source, level("effects", sound.volume));
    } catch {
      // No link for the file: nothing plays, the player says why.
      error.value = "audio.player.errors.sound";
    }
  }

  function setMixer(channel: MixerChannel, value: number): void {
    mixer.value = { ...mixer.value, [channel]: value };
    writeMixer(mixer.value);
    const player = engine.value;
    if (!player) return;
    if (channel === "master") player.setMaster(value / 100);
    else if (channel === "music") player.setMusicVolume(level("music"));
    else if (channel === "ambience") for (const layer of layers.value) player.setLayerVolume(layer.soundId, level("ambience", layer.volume));
  }

  function setCrossfade(seconds: number): void {
    mixer.value = { ...mixer.value, crossfadeSeconds: seconds };
    writeMixer(mixer.value);
  }

  /** Silences everything at once (another campaign, signed out). */
  function stopAll(): void {
    musicStart++;
    silenced++;
    engine.value?.stopAll();
    now.value = null;
    layers.value = [];
    playing.value = false;
    loading.value = false;
    position.value = 0;
    duration.value = 0;
    error.value = null;
    follow(false);
  }

  /** The campaign the player plays for, if any. */
  const campaignId = computed(() => now.value?.campaignId ?? layers.value[0]?.campaignId ?? null);

  return {
    mixer,
    now,
    index,
    track,
    playing,
    loading,
    position,
    duration,
    layers,
    error,
    active,
    campaignId,
    playPlaylist,
    playTrack: (at: number) => {
      retried = false;
      return startTrack(at, fadeMs());
    },
    next: () => next(false),
    previous,
    toggle,
    pause,
    seek,
    stopMusic,
    layerActive,
    stopLayer,
    toggleLayer,
    setLayerVolume,
    playEffect,
    setMixer,
    setCrossfade,
    stopAll,
  };
});
