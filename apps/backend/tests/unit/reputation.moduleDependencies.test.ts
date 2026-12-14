import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import { LOCATIONS_MODULE_DEPENDENCIES, type LocationsModuleDependencies } from "#src/modules/locations/index";
import { registerAppModules } from "#src/modules/index";
import { reputationModule } from "#src/modules/reputation/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("reputation module dependency injection", () => {
  it("reads place kinds from locations, tracks accounts and entries under their subject and pushes tier changes durably", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(reputationModule.dependencies).toEqual([
        "system",
        "auth",
        "history",
        "campaigns",
        "import-export",
        "campaign-settings",
        "assets",
        "locations",
        "factions",
        "notifications",
      ]);
      expect(
        container.dependencies.get<LocationsModuleDependencies>(LOCATIONS_MODULE_DEPENDENCIES)?.service.typesOf,
      ).toBeInstanceOf(Function);

      const entities = container.ports.history?.listEntities() ?? [];

      for (const type of ["reputationAccount", "reputationEntry"]) {
        expect(entities.find((entity) => entity.type === type)?.root?.({ subjectAssetId: "a" } as never)).toEqual({
          type: "asset",
          id: "a",
        });
      }

      expect(container.ports.eventBus.durableHandlersFor("reputation.account.tierChanged")).toEqual([
        "NotifyTierChangeHandler",
      ]);
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
