import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/Setup";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/**
 * A module that only hands out the assets service once every other module has registered its
 * content types, for the reindex job (`src/jobs/reindexContent.ts`).
 */
export function createContentReindexModule(
  modules: readonly AppModule[],
  onReady: (service: PublicService<AssetsService>) => void,
): AppModule {
  return {
    name: "content-reindex",
    dependencies: modules.map((module) => module.name),
    register: (_app, container) => {
      onReady(
        container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service,
      );
    },
  };
}
