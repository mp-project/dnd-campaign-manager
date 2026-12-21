import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { registerAppModules } from "#src/modules/index";
import { storylinesModule } from "#src/modules/storylines/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("storylines module dependency injection", () => {
  it("registers storylines and scenes as unshared story content tracked under their own assets, naming story flags", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(storylinesModule.dependencies).toEqual([
        "system",
        "auth",
        "history",
        "campaigns",
        "import-export",
        "campaign-state",
        "assets",
        "asset-links",
        "audio",
      ]);

      const assets = container.dependencies.get<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES)?.service;
      expect(assets?.getContentType("STORYLINE")?.kind).toBe("STORY");
      expect(assets?.getContentType("STORYLINE_SECTION")?.kind).toBe("STORY");
      // Items its effects suggest stay in use.
      expect(assets?.getContentType("STORYLINE_SECTION")?.usesContent).toBe(true);

      const entities = container.ports.history?.listEntities() ?? [];
      const storyline = entities.find((entity) => entity.type === "storyline");
      const section = entities.find((entity) => entity.type === "storylineSection");
      expect(storyline?.root?.({ assetId: "a" } as never)).toEqual({ type: "asset", id: "a" });
      expect(section?.root?.({ assetId: "b" } as never)).toEqual({ type: "asset", id: "b" });
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
