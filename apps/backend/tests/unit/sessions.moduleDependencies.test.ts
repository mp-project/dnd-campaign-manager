import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { registerAppModules } from "#src/modules/index";
import { sessionsModule } from "#src/modules/sessions/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("sessions module dependency injection", () => {
  it("tells participants through the notifications module and tracks sessions under their asset", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(sessionsModule.dependencies).toEqual([
        "system",
        "auth",
        "users",
        "history",
        "campaigns",
        "import-export",
        "assets",
        "asset-links",
        "notifications",
      ]);

      const session = container.ports.history?.listEntities().find((entity) => entity.type === "session");
      expect(session?.root?.({ assetId: "a" } as never)).toEqual({ type: "asset", id: "a" });
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
