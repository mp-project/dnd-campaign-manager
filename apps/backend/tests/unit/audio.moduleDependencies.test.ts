import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { audioModule } from "#src/modules/audio/index";
import { registerAppModules } from "#src/modules/index";
import { locationsModule } from "#src/modules/locations/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("audio module dependency injection", () => {
  it("registers playlists and sounds as unshared story content with tracks from media, named by places", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(audioModule.dependencies).toEqual(["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "media"]);
      expect(locationsModule.dependencies).toContain("audio");

      const assets = container.dependencies.get<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES)?.service;
      expect(assets?.getContentType("PLAYLIST")?.kind).toBe("STORY");
      expect(assets?.getContentType("SOUND")?.kind).toBe("STORY");

      const entities = container.ports.history?.listEntities() ?? [];
      const playlist = entities.find((entity) => entity.type === "playlist");
      const sound = entities.find((entity) => entity.type === "sound");
      expect(playlist?.root?.({ assetId: "a" } as never)).toEqual({ type: "asset", id: "a" });
      expect(sound?.root?.({ assetId: "b" } as never)).toEqual({ type: "asset", id: "b" });
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
