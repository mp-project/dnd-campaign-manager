import Fastify from "fastify";

import { createAppContainer } from "#core/app/container";
import { createPgPool } from "#core/db/pool";
import {
  CAMPAIGN_STATE_MODULE_DEPENDENCIES,
  type CampaignStateModuleDependencies,
  campaignStateModule,
} from "#src/modules/campaign-state/index";
import { registerAppModules } from "#src/modules/index";
import { createTestEnv } from "#test/helpers/testEnv";

describe("campaign-state module dependency injection", () => {
  it("publishes story flags for storylines and tracks them without an asset", async () => {
    const env = createTestEnv();
    const pool = createPgPool(env.DATABASE_URL);
    const container = createAppContainer({ config: env, pool });
    const app = Fastify();

    try {
      await registerAppModules(app, container);

      expect(campaignStateModule.dependencies).toEqual(["system", "auth", "history", "campaigns", "import-export"]);

      const service = container.dependencies.get<CampaignStateModuleDependencies>(CAMPAIGN_STATE_MODULE_DEPENDENCIES)?.service;
      expect(service?.flagsAmong).toBeInstanceOf(Function);
      expect(service?.registerFlagUsage).toBeInstanceOf(Function);

      const flag = (container.ports.history?.listEntities() ?? []).find((entity) => entity.type === "campaignFlag");
      expect(flag?.campaignId?.({ campaignId: "c" } as never)).toBe("c");
      expect(flag?.root).toBeUndefined();
    } finally {
      await app.close();
      await pool.end();
    }
  });
});
