import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { GlobalSearchController } from "#src/modules/search/http/controller/GlobalSearchController";
import { GlobalSearchUseCase } from "#src/modules/search/useCase/GlobalSearchUseCase";
import { SearchRepository } from "#src/modules/search/domain/repository/SearchRepository";
import { SearchCampaignController } from "#src/modules/search/http/controller/SearchCampaignController";
import { registerSearchRoutes } from "#src/modules/search/http/routes/v1/SearchRoutes";
import { SearchCampaignUseCase } from "#src/modules/search/useCase/SearchCampaignUseCase";

/**
 * Search (no table of its own: indexes on names and tags). The general search of the app finds
 * campaigns and the people in them; the campaign search finds content, where `ContentAccess`
 * decides who finds what. Pickers, mentions and the quick search of the frontend use them.
 */
async function registerSearchModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  app.register(async (searchApp) => {
    registerSearchRoutes(searchApp, {
      searchCampaignController: new SearchCampaignController(
        new SearchCampaignUseCase(container.db, new SearchRepository(), assets),
      ),
      globalSearchController: new GlobalSearchController(new GlobalSearchUseCase(campaigns)),
    });
  });
}

export const searchModule: AppModule = {
  name: "search",
  dependencies: ["system", "auth", "assets", "tags", "campaigns"],
  register: registerSearchModule,
};
