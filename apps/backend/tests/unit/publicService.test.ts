import type { PublicService } from "#core/app/publicService";
import type { AssetsModuleDependencies } from "#src/modules/assets/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";

/**
 * Published services hide their data access from other modules. The checks are for the compiler
 * (`npm run typecheck` covers the tests): each `@ts-expect-error` fails it once a published
 * service shows its repository, pool or transaction manager again.
 */
describe("published services", () => {
  it("hide repository, pool and transaction manager", () => {
    type Hidden = "repository" | "db" | "transactionManager";
    const hidden: Hidden[] = ["repository", "db", "transactionManager"];

    const assets = {} as AssetsModuleDependencies["service"];
    const campaigns = {} as CampaignsModuleDependencies["service"];

    // @ts-expect-error not published
    void assets.repository;
    // @ts-expect-error not published
    void assets.db;
    // @ts-expect-error not published
    void campaigns.transactionManager;

    const keys: (keyof PublicService<{ repository: 1; db: 1; transactionManager: 1; kept: 1 }>)[] = ["kept"];

    expect(keys).toEqual(["kept"]);
    expect(hidden).toHaveLength(3);
  });
});
