import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { CHRONICLE_MODULE_DEPENDENCIES, type ChronicleModuleDependencies, chronicleModule } from "#src/modules/chronicle/index";
import { registerAppModules } from "#src/modules/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("chronicle module dependency injection", () => {
  it("finds sessions through the sessions module and publishes its service for the recording handlers", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(chronicleModule.dependencies).toEqual(["system", "auth", "campaigns", "import-export", "assets", "sessions"]);
      expect(
        container.dependencies.require<ChronicleModuleDependencies>(CHRONICLE_MODULE_DEPENDENCIES).service,
      ).toBeDefined();
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
