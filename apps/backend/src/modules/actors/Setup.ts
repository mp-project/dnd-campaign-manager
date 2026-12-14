import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { ActorsRepository } from "#src/modules/actors/domain/repository/ActorsRepository";
import { purgeCampaignActors } from "#src/modules/actors/purge/purgeCampaignActors";
import { ActorsService } from "#src/modules/actors/service/ActorsService";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { actors } from "#src/modules/actors/domain/entities/ActorsTable";

export const ACTORS_MODULE_DEPENDENCIES = "actors.module.dependencies";

/**
 * Public port of the actors module: stat blocks of creatures. Monsters (later persons and
 * characters) create and change the stat block of their asset through `service` in their own
 * action and show it with `service.toResponse`. The module has no routes of its own.
 */
export type ActorsModuleDependencies = {
  service: PublicService<ActorsService>;
};

async function registerActorsModule(_app: FastifyInstance, container: AppContainer): Promise<void> {
  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const service = new ActorsService(
    container.db,
    container.transactionManager,
    new ActorsRepository(),
    assets.service,
    campaigns.access,
  );

  container.requirePort("history").register(service.trackedActor);
  // Registered before the modules owning the assets, so their purge steps run first.
  campaigns.purge.register({ module: "actors", purge: purgeCampaignActors });
  container.dependencies.set<ActorsModuleDependencies>(ACTORS_MODULE_DEPENDENCIES, { service });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("actors", "actors", actors));
}

export const actorsModule: AppModule = {
  name: "actors",
  dependencies: ["system", "history", "campaigns", "import-export", "assets"],
  register: registerActorsModule,
};
