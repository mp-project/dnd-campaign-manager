import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { ACTORS_MODULE_DEPENDENCIES, type ActorsModuleDependencies, actorsModule } from "#src/modules/actors/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { registerAppModules } from "#src/modules/index";
import { monstersModule } from "#src/modules/monsters/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("actors and monsters module dependency injection", () => {
  it("publishes the stat block port, tracks actors and monsters and makes monsters shareable story content", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(container.dependencies.get<ActorsModuleDependencies>(ACTORS_MODULE_DEPENDENCIES)?.service).toBeDefined();
      expect(actorsModule.dependencies).toEqual(["system", "history", "campaigns", "import-export", "assets"]);
      expect(monstersModule.dependencies).toEqual([
        "system",
        "auth",
        "history",
        "campaigns",
        "import-export",
        "assets",
        "asset-links",
        "media",
        "actors",
      ]);

      const entities = container.ports.history?.listEntities() ?? [];

      for (const type of ["actor", "monster"]) {
        expect(entities.find((entity) => entity.type === type)?.root?.({ assetId: "a" } as never)).toEqual({
          type: "asset",
          id: "a",
        });
      }

      const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

      expect(assets.service.getContentType("MONSTER")?.kind).toBe("STORY");
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
