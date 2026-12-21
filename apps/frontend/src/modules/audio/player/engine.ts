/**
 * What sounds in this browser, on top of Howler: one music track at a time (the next blends in
 * while the old fades out), any number of looping ambience layers by key, and effects played once.
 * Files stream through `<audio>` (`html5`), so a long track starts before it is loaded and costs
 * no memory for decoding. Volumes are 0..1 and already include the mixer's channel.
 *
 * Loaded only when something is played for the first time (the store imports it dynamically), so
 * Howler never reaches pages that play nothing.
 */
import { Howl, Howler } from "howler";

/** A file to play: its (signed) link and the format Howler can't read from that link. */
export type EngineSource = { url: string; format: string | undefined };

export type EngineHooks = {
  /** The music track ended by itself. */
  onMusicEnd(): void;
  /** The music track could not be loaded or played (link expired, file broken, browser refused). */
  onMusicError(): void;
  /** An ambience layer ended: it ran once without looping, or (`failed`) it could not be loaded or played. */
  onLayerEnd(key: string, failed: boolean): void;
};

type Layer = { howl: Howl; volume: number };

const howlOf = (source: EngineSource, options: { volume: number; loop?: boolean }) =>
  new Howl({
    src: [source.url],
    html5: true,
    preload: true,
    volume: options.volume,
    loop: options.loop ?? false,
    ...(source.format ? { format: [source.format] } : {}),
  });

/** Fades a sound out and unloads it once silent (at once without a fade). */
function fadeOutAndUnload(howl: Howl, fadeMs: number): void {
  if (fadeMs <= 0 || !howl.playing()) {
    howl.unload();
    return;
  }
  howl.once("fade", () => howl.unload());
  howl.fade(howl.volume(), 0, fadeMs);
}

export class AudioEngine {
  private music: Howl | null = null;
  private musicVolume = 1;
  private readonly layers = new Map<string, Layer>();

  constructor(private readonly hooks: EngineHooks) {}

  setMaster(volume: number): void {
    Howler.volume(volume);
  }

  /** Starts a music track, blending it in over `fadeMs` while the one before fades out. */
  playMusic(source: EngineSource, volume: number, fadeMs: number): void {
    const previous = this.music;
    const howl = howlOf(source, { volume: fadeMs > 0 ? 0 : volume });
    this.music = howl;
    this.musicVolume = volume;

    // With html5 playback Howler may report the end twice (its own timer and the element's `ended`);
    // the next track's link is still loading then, so a second report would skip a track.
    let ended = false;
    howl.on("end", () => {
      if (this.music !== howl || ended) return;
      ended = true;
      this.hooks.onMusicEnd();
    });
    const failed = () => {
      if (this.music !== howl) return;
      this.music = null;
      howl.unload();
      this.hooks.onMusicError();
    };
    howl.on("loaderror", failed);
    howl.on("playerror", failed);
    howl.once("play", () => {
      if (fadeMs > 0) howl.fade(0, this.musicVolume, fadeMs);
    });
    howl.play();

    if (previous) fadeOutAndUnload(previous, fadeMs);
  }

  pauseMusic(): void {
    this.music?.pause();
  }

  resumeMusic(): void {
    if (this.music && !this.music.playing()) this.music.play();
  }

  /** Ends the music, fading it out. */
  stopMusic(fadeMs = 0): void {
    if (this.music) fadeOutAndUnload(this.music, fadeMs);
    this.music = null;
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = volume;
    this.music?.volume(volume);
  }

  seekMusic(seconds: number): void {
    this.music?.seek(seconds);
  }

  /** Where the music track is and how long it lasts, in seconds (0 while loading). */
  musicTime(): { position: number; duration: number } {
    if (!this.music) return { position: 0, duration: 0 };
    const position = this.music.seek();
    return { position: typeof position === "number" ? position : 0, duration: this.music.duration() };
  }

  hasLayer(key: string): boolean {
    return this.layers.has(key);
  }

  /** Starts an ambience layer (looping or once), fading it in. */
  startLayer(key: string, source: EngineSource, volume: number, loop: boolean, fadeMs: number): void {
    this.stopLayer(key, 0);
    const howl = howlOf(source, { volume: fadeMs > 0 ? 0 : volume, loop });
    this.layers.set(key, { howl, volume });

    const failed = () => {
      if (this.layers.get(key)?.howl !== howl) return;
      this.layers.delete(key);
      howl.unload();
      this.hooks.onLayerEnd(key, true);
    };
    howl.on("loaderror", failed);
    howl.on("playerror", failed);
    howl.on("end", () => {
      // A layer that doesn't loop is over after its one run.
      if (!loop && this.layers.get(key)?.howl === howl) {
        this.layers.delete(key);
        howl.unload();
        this.hooks.onLayerEnd(key, false);
      }
    });
    howl.once("play", () => {
      if (fadeMs > 0) howl.fade(0, this.layers.get(key)?.volume ?? volume, fadeMs);
    });
    howl.play();
  }

  stopLayer(key: string, fadeMs: number): void {
    const layer = this.layers.get(key);
    if (!layer) return;
    this.layers.delete(key);
    fadeOutAndUnload(layer.howl, fadeMs);
  }

  setLayerVolume(key: string, volume: number): void {
    const layer = this.layers.get(key);
    if (!layer) return;
    layer.volume = volume;
    layer.howl.volume(volume);
  }

  /** Plays an effect once; it unloads itself when done. */
  playEffect(source: EngineSource, volume: number): void {
    const howl = howlOf(source, { volume });
    const done = () => howl.unload();
    howl.once("end", done);
    howl.once("loaderror", done);
    howl.once("playerror", done);
    howl.play();
  }

  /** Silences everything at once. */
  stopAll(): void {
    this.stopMusic(0);
    for (const key of [...this.layers.keys()]) this.stopLayer(key, 0);
  }
}
