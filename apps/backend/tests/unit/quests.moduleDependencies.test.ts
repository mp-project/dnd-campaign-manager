import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { registerAppModules } from "#src/modules/index";
import { questsModule } from "#src/modules/quests/index";
import { REPUTATION_MODULE_DEPENDENCIES, type ReputationModuleDependencies } from "#src/modules/reputation/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("quests module dependency injection", () => {
  it("books reputation through the reputation module and tracks quests under their asset", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(questsModule.dependencies).toEqual(["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "reputation"]);

      const reputation = container.dependencies.get<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES)?.service;
      expect(reputation?.applySource).toBeInstanceOf(Function);
      expect(reputation?.withdrawSource).toBeInstanceOf(Function);

      const quest = container.ports.history?.listEntities().find((entity) => entity.type === "quest");
      expect(quest?.root?.({ assetId: "a" } as never)).toEqual({ type: "asset", id: "a" });
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
