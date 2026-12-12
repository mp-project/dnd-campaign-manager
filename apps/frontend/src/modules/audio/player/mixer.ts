/**
 * The mixer of this browser: overall volume, the volume of each channel and how long tracks blend
 * into each other. Kept per browser (`localStorage`), since it depends on the speakers at the table,
 * not on the campaign.
 */
export type Mixer = {
  /** 0..100 each. */
  master: number;
  music: number;
  ambience: number;
  effects: number;
  /** Seconds a track fades out while the next fades in; 0 = cut. */
  crossfadeSeconds: number;
};

export type MixerChannel = "master" | "music" | "ambience" | "effects";

export const CROSSFADE_MAX_SECONDS = 10;

export const DEFAULT_MIXER: Mixer = { master: 80, music: 70, ambience: 60, effects: 80, crossfadeSeconds: 3 };

const STORAGE_KEY = "questaria.audio.mixer";

const percent = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : fallback;

/** The stored mixer; values missing or out of range fall back to the defaults. */
export function readMixer(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): Mixer {
  let stored: Partial<Record<keyof Mixer, unknown>> = {};
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") stored = parsed as typeof stored;
  } catch {
    // A damaged entry (edited by hand, another version) is no reason to lose the player: defaults.
    stored = {};
  }
  const fade = stored.crossfadeSeconds;
  return {
    master: percent(stored.master, DEFAULT_MIXER.master),
    music: percent(stored.music, DEFAULT_MIXER.music),
    ambience: percent(stored.ambience, DEFAULT_MIXER.ambience),
    effects: percent(stored.effects, DEFAULT_MIXER.effects),
    crossfadeSeconds:
      typeof fade === "number" && Number.isFinite(fade)
        ? Math.min(CROSSFADE_MAX_SECONDS, Math.max(0, Math.round(fade)))
        : DEFAULT_MIXER.crossfadeSeconds,
  };
}

export function writeMixer(mixer: Mixer, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(mixer));
  } catch {
    // Storage full or blocked (private mode): the mixer still works for this visit.
    return;
  }
}

/** The file format Howler needs for a signed link without extension. */
export function formatOf(mimeType: string): string | undefined {
  switch (mimeType) {
    case "audio/mpeg":
      return "mp3";
    case "audio/wav":
    case "audio/x-wav":
      return "wav";
    case "audio/ogg":
      return "ogg";
    case "audio/webm":
      return "webm";
    case "audio/mp4":
    case "audio/aac":
      return "m4a";
    default:
      return undefined;
  }
}

/** "3:05", "1:02:09": a playing time in seconds as the player shows it. */
export function clockOf(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
