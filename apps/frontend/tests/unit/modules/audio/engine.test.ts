import { beforeEach, describe, expect, it, vi } from "vitest";

import { AudioEngine, type EngineHooks } from "@/modules/audio/player/engine";

type Handler = () => void;

const howler = vi.hoisted(() => {
  const created: FakeHowl[] = [];
  class FakeHowl {
    handlers = new Map<string, Handler[]>();
    current: number;
    unloaded = false;
    constructor(public options: { src: string[]; volume: number; loop: boolean; format?: string[] }) {
      this.current = options.volume;
      created.push(this);
    }
    on(event: string, handler: Handler) {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
      return this;
    }
    once(event: string, handler: Handler) {
      return this.on(event, handler);
    }
    emit(event: string) {
      for (const handler of this.handlers.get(event) ?? []) handler();
    }
    play = vi.fn(() => this.emit("play"));
    playing = vi.fn(() => true);
    pause = vi.fn();
    fade = vi.fn();
    unload = vi.fn(() => {
      this.unloaded = true;
    });
    volume(value?: number) {
      if (value === undefined) return this.current;
      this.current = value;
      return this;
    }
    seek = vi.fn(() => 4);
    duration = vi.fn(() => 10);
  }
  return { created, FakeHowl, volume: vi.fn() };
});

vi.mock("howler", () => ({ Howl: howler.FakeHowl, Howler: { volume: howler.volume } }));

const source = (name: string) => ({ url: `https://files/${name}`, format: "mp3" });

describe("audio engine", () => {
  let hooks: EngineHooks;

  beforeEach(() => {
    howler.created.length = 0;
    hooks = { onMusicEnd: vi.fn(), onMusicError: vi.fn(), onLayerEnd: vi.fn() };
  });

  it("streams a track and blends it in while the one before fades out", () => {
    const engine = new AudioEngine(hooks);
    engine.playMusic(source("a"), 0.5, 0);
    engine.playMusic(source("b"), 0.5, 2000);
    const [first, second] = howler.created;

    expect(second?.options).toMatchObject({ src: ["https://files/b"], format: ["mp3"], volume: 0 });
    expect(second?.fade).toHaveBeenCalledWith(0, 0.5, 2000);
    expect(first?.fade).toHaveBeenCalledWith(0.5, 0, 2000);
    first?.emit("fade");
    expect(first?.unloaded).toBe(true);
    expect(engine.musicTime()).toEqual({ position: 4, duration: 10 });
  });

  it("reports the end of a track once, and nothing for a track that was replaced", () => {
    const engine = new AudioEngine(hooks);
    engine.playMusic(source("a"), 0.5, 0);
    const [first] = howler.created;
    first?.emit("end");
    first?.emit("end");
    expect(hooks.onMusicEnd).toHaveBeenCalledTimes(1);

    engine.playMusic(source("b"), 0.5, 0);
    first?.emit("end");
    expect(hooks.onMusicEnd).toHaveBeenCalledTimes(1);
  });

  it("reports a failed track and a failed or finished layer", () => {
    const engine = new AudioEngine(hooks);
    engine.playMusic(source("a"), 0.5, 0);
    howler.created[0]?.emit("loaderror");
    expect(hooks.onMusicError).toHaveBeenCalledTimes(1);

    engine.startLayer("rain", source("rain"), 0.3, true, 0);
    engine.startLayer("bell", source("bell"), 0.3, false, 0);
    howler.created[2]?.emit("end");
    expect(hooks.onLayerEnd).toHaveBeenCalledWith("bell", false);
    howler.created[1]?.emit("playerror");
    expect(hooks.onLayerEnd).toHaveBeenCalledWith("rain", true);
    expect(engine.hasLayer("rain")).toBe(false);
  });

  it("silences everything at once", () => {
    const engine = new AudioEngine(hooks);
    engine.playMusic(source("a"), 0.5, 0);
    engine.startLayer("rain", source("rain"), 0.3, true, 0);
    engine.stopAll();
    expect(howler.created.every((howl) => howl.unloaded)).toBe(true);
  });
});
