import { LOCATION_TEXTS } from "#src/modules/locations/domain/texts";
import type { FastifyInstance } from "fastify";

import { registerMapParts } from "#src/modules/locations/imports/mapParts";
import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import { AUDIO_MODULE_DEPENDENCIES, type AudioModuleDependencies } from "#src/modules/audio/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { LocationPlayerViewSchema } from "#src/modules/locations/domain/dto/ResponseLocationDto";
import { LocationMapRepository } from "#src/modules/locations/domain/repository/LocationMapRepository";
import { LocationsRepository } from "#src/modules/locations/domain/repository/LocationsRepository";
import { PublishLocationChangesHandler } from "#src/modules/locations/events/PublishLocationChangesHandler";
import { LOCATION_ASSET_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { CreateLocationMarkerController } from "#src/modules/locations/http/controller/CreateLocationMarkerController";
import { DeleteLocationMarkerController } from "#src/modules/locations/http/controller/DeleteLocationMarkerController";
import { ListLocationMarkersController } from "#src/modules/locations/http/controller/ListLocationMarkersController";
import { ListLocationPositionsController } from "#src/modules/locations/http/controller/ListLocationPositionsController";
import { SaveLocationPositionsController } from "#src/modules/locations/http/controller/SaveLocationPositionsController";
import { UpdateLocationMarkerController } from "#src/modules/locations/http/controller/UpdateLocationMarkerController";
import { registerLocationMapRoutes } from "#src/modules/locations/http/routes/v1/LocationMapRoutes";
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
import { LocationMapService } from "#src/modules/locations/service/LocationMapService";
import { LocationsService } from "#src/modules/locations/service/LocationsService";
import { CreateLocationMarkerUseCase } from "#src/modules/locations/useCase/CreateLocationMarkerUseCase";
import { DeleteLocationMarkerUseCase } from "#src/modules/locations/useCase/DeleteLocationMarkerUseCase";
import { ListLocationMarkersUseCase } from "#src/modules/locations/useCase/ListLocationMarkersUseCase";
import { ListLocationPositionsUseCase } from "#src/modules/locations/useCase/ListLocationPositionsUseCase";
import { SaveLocationPositionsUseCase } from "#src/modules/locations/useCase/SaveLocationPositionsUseCase";
import { UpdateLocationMarkerUseCase } from "#src/modules/locations/useCase/UpdateLocationMarkerUseCase";
import { registerLocationImport } from "#src/modules/locations/imports/locationImport";
import { CreateLocationUseCase } from "#src/modules/locations/useCase/CreateLocationUseCase";
import { DeleteLocationUseCase } from "#src/modules/locations/useCase/DeleteLocationUseCase";
import { GetLocationUseCase } from "#src/modules/locations/useCase/GetLocationUseCase";
import { GetLocationUsagesUseCase } from "#src/modules/locations/useCase/GetLocationUsagesUseCase";
import { ListLocationsUseCase } from "#src/modules/locations/useCase/ListLocationsUseCase";
import { RestoreLocationUseCase } from "#src/modules/locations/useCase/RestoreLocationUseCase";
import { UpdateLocationUseCase } from "#src/modules/locations/useCase/UpdateLocationUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";
import { locationMarkers, locationPositions } from "#src/modules/locations/domain/entities/LocationMapTables";

export const LOCATIONS_MODULE_DEPENDENCIES = "locations.module.dependencies";

/** For modules that ask what kind a place is. */
export type LocationsModuleDependencies = {
  service: PublicService<LocationsService>;
};

async function registerLocationsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("locations", locationsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const audio = container.dependencies.require<AudioModuleDependencies>(AUDIO_MODULE_DEPENDENCIES);
  const service = new LocationsService(
    container.db,
    container.transactionManager,
    new LocationsRepository(),
    assetsService,
    campaigns.access,
    audio.service,
  );

  audio.service.registerMusicUsage((db, input) => service.repository.listNamingMusic(db, input));

  const map = new LocationMapService(new LocationMapRepository(), service, assetsService, campaigns.access);

  history.register(service.trackedLocation);
  history.register(map.trackedPosition);
  history.register(map.trackedMarker);
  // Players learn of a place through a content share, which shows its player view.
  assetsService.registerContentType({
    assetType: "LOCATION",
    kind: "STORY",
    texts: LOCATION_TEXTS,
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
  container.dependencies.set<LocationsModuleDependencies>(LOCATIONS_MODULE_DEPENDENCIES, { service });

  const createLocationUseCase = new CreateLocationUseCase(history, service.writer, service);
  const updateLocationUseCase = new UpdateLocationUseCase(history, service.writer, service);

  app.register(async (locationsApp) => {
    registerLocationsRoutes(locationsApp, {
      listLocationsController: new ListLocationsController(new ListLocationsUseCase(service, assetsService)),
      createLocationController: new CreateLocationController(createLocationUseCase),
      getLocationController: new GetLocationController(new GetLocationUseCase(service, assetsService)),
      updateLocationController: new UpdateLocationController(updateLocationUseCase),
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
    registerLocationMapRoutes(locationsApp, {
      listLocationPositionsController: new ListLocationPositionsController(
        new ListLocationPositionsUseCase(map, assetsService),
      ),
      saveLocationPositionsController: new SaveLocationPositionsController(
        new SaveLocationPositionsUseCase(history, map, service, assetsService),
      ),
      listLocationMarkersController: new ListLocationMarkersController(
        new ListLocationMarkersUseCase(map, service, assetsService),
      ),
      createLocationMarkerController: new CreateLocationMarkerController(
        new CreateLocationMarkerUseCase(history, map, service, assetsService),
      ),
      updateLocationMarkerController: new UpdateLocationMarkerController(
        new UpdateLocationMarkerUseCase(history, map, service, assetsService),
      ),
      deleteLocationMarkerController: new DeleteLocationMarkerController(
        new DeleteLocationMarkerUseCase(history, map, service, assetsService),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("locations", "locations", locations, { content: true }));
  importExport.exports.registerFile(tableFile("locations", "location-positions", locationPositions));
  importExport.exports.registerFile(tableFile("locations", "location-markers", locationMarkers));
  registerLocationImport(importExport, service, { create: createLocationUseCase, update: updateLocationUseCase });
  registerMapParts(importExport, {
    savePositions: new SaveLocationPositionsUseCase(history, map, service, assetsService),
    createMarker: new CreateLocationMarkerUseCase(history, map, service, assetsService),
  });
}

export const locationsModule: AppModule = {
  name: "locations",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "audio"],
  register: registerLocationsModule,
};
