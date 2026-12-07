import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { LocationPlayerViewSchema } from "#src/modules/locations/domain/dto/ResponseLocationDto";
import { LocationsRepository } from "#src/modules/locations/domain/repository/LocationsRepository";
import { PublishLocationChangesHandler } from "#src/modules/locations/events/PublishLocationChangesHandler";
import { LOCATION_ASSET_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { CreateLocationController } from "#src/modules/locations/http/controller/CreateLocationController";
import { DeleteLocationController } from "#src/modules/locations/http/controller/DeleteLocationController";
import { GetLocationController } from "#src/modules/locations/http/controller/GetLocationController";
import { GetLocationUsagesController } from "#src/modules/locations/http/controller/GetLocationUsagesController";
import { ListLocationsController } from "#src/modules/locations/http/controller/ListLocationsController";
import { RestoreLocationController } from "#src/modules/locations/http/controller/RestoreLocationController";
import { UpdateLocationController } from "#src/modules/locations/http/controller/UpdateLocationController";
import { registerLocationsRoutes } from "#src/modules/locations/http/routes/v1/LocationsRoutes";
import { locationsPermissionDefinitions } from "#src/modules/locations/permissions/LocationsPermissions";
import { purgeCampaignLocations } from "#src/modules/locations/purge/purgeCampaignLocations";
import { LocationsService } from "#src/modules/locations/service/LocationsService";
import { CreateLocationUseCase } from "#src/modules/locations/useCase/CreateLocationUseCase";
import { DeleteLocationUseCase } from "#src/modules/locations/useCase/DeleteLocationUseCase";
import { GetLocationUseCase } from "#src/modules/locations/useCase/GetLocationUseCase";
import { GetLocationUsagesUseCase } from "#src/modules/locations/useCase/GetLocationUsagesUseCase";
import { ListLocationsUseCase } from "#src/modules/locations/useCase/ListLocationsUseCase";
import { RestoreLocationUseCase } from "#src/modules/locations/useCase/RestoreLocationUseCase";
import { UpdateLocationUseCase } from "#src/modules/locations/useCase/UpdateLocationUseCase";

async function registerLocationsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("locations", locationsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new LocationsService(
    container.db,
    container.transactionManager,
    new LocationsRepository(),
    assetsService,
    campaigns.access,
  );

  history.register(service.trackedLocation);
  // Players learn of a place through a content share, which shows its player view.
  assetsService.registerContentType({
    assetType: "LOCATION",
    kind: "STORY",
    playerView: {
      schema: LocationPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: LOCATION_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });
  container.ports.eventBus.register(new PublishLocationChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "locations", purge: purgeCampaignLocations });

  app.register(async (locationsApp) => {
    registerLocationsRoutes(locationsApp, {
      listLocationsController: new ListLocationsController(new ListLocationsUseCase(service, assetsService)),
      createLocationController: new CreateLocationController(
        new CreateLocationUseCase(history, service.writer, service),
      ),
      getLocationController: new GetLocationController(new GetLocationUseCase(service, assetsService)),
      updateLocationController: new UpdateLocationController(
        new UpdateLocationUseCase(history, service.writer, service),
      ),
      deleteLocationController: new DeleteLocationController(
        new DeleteLocationUseCase(history, service.writer, service),
      ),
      restoreLocationController: new RestoreLocationController(
        new RestoreLocationUseCase(history, service.writer, service),
      ),
      getLocationUsagesController: new GetLocationUsagesController(
        new GetLocationUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
  });
}

export const locationsModule: AppModule = {
  name: "locations",
  dependencies: ["system", "auth", "history", "campaigns", "assets", "asset-links"],
  register: registerLocationsModule,
};
