import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { encountersModule } from "#src/modules/encounters/index";
import { registerAppModules } from "#src/modules/index";
import { MONSTERS_MODULE_DEPENDENCIES, type MonstersModuleDependencies } from "#src/modules/monsters/index";
import { REPUTATION_MODULE_DEPENDENCIES, type ReputationModuleDependencies } from "#src/modules/reputation/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("encounters module dependency injection", () => {
  it("weighs monsters through the monsters module, books reputation and tracks encounters under their asset", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(encountersModule.dependencies).toEqual([
        "system",
        "auth",
        "history",
        "campaigns",
        "import-export",
        "campaign-settings",
        "ruleset",
        "assets",
        "asset-links",
        "media",
        "monsters",
        "reputation",
        "audio",
      ]);

      const monsters = container.dependencies.get<MonstersModuleDependencies>(MONSTERS_MODULE_DEPENDENCIES)?.service;
      expect(monsters?.experienceOf).toBeInstanceOf(Function);

      const reputation = container.dependencies.get<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES)?.service;
      expect(reputation?.applySource).toBeInstanceOf(Function);

      const encounter = container.ports.history?.listEntities().find((entity) => entity.type === "encounter");
      expect(encounter?.root?.({ assetId: "a" } as never)).toEqual({ type: "asset", id: "a" });
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
