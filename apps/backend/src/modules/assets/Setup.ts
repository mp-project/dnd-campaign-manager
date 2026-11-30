import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { reportError } from "#core/log/reportError";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import { registerAssetsRoutes } from "#src/modules/assets/http/routes/v1/AssetsRoutes";
import { assetsPermissionDefinitions } from "#src/modules/assets/permissions/AssetsPermissions";
import { AssetsService } from "#src/modules/assets/service/AssetsService";
import { ListCampaignAssetsUseCase } from "#src/modules/assets/useCase/ListCampaignAssetsUseCase";
import { GetAssetByIdUseCase } from "#src/modules/assets/useCase/GetAssetByIdUseCase";
import { ListCampaignCatalogUseCase } from "#src/modules/assets/useCase/ListCampaignCatalogUseCase";
import { ListCatalogUseCase } from "#src/modules/assets/useCase/ListCatalogUseCase";
import { UpdateAssetUseCase } from "#src/modules/assets/useCase/UpdateAssetUseCase";
import { DeleteAssetUseCase } from "#src/modules/assets/useCase/DeleteAssetUseCase";
import { RestoreAssetUseCase } from "#src/modules/assets/useCase/RestoreAssetUseCase";
import { LookupCampaignAssetsController } from "#src/modules/assets/http/controller/LookupCampaignAssetsController";
import { LookupCampaignAssetsUseCase } from "#src/modules/assets/useCase/LookupCampaignAssetsUseCase";
import { ListCampaignAssetsController } from "#src/modules/assets/http/controller/ListCampaignAssetsController";
import { GetAssetByIdController } from "#src/modules/assets/http/controller/GetAssetByIdController";
import { ListCampaignCatalogController } from "#src/modules/assets/http/controller/ListCampaignCatalogController";
import { ListCatalogController } from "#src/modules/assets/http/controller/ListCatalogController";
import { UpdateAssetController } from "#src/modules/assets/http/controller/UpdateAssetController";
import { DeleteAssetController } from "#src/modules/assets/http/controller/DeleteAssetController";
import { RestoreAssetController } from "#src/modules/assets/http/controller/RestoreAssetController";
import { purgeCampaignAssets } from "#src/modules/assets/purge/purgeCampaignAssets";

export const ASSETS_MODULE_DEPENDENCIES = "assets.module.dependencies";

const REFERENCE_INDEX_RETRY_MS = 30_000;

/**
 * Public port of the assets module. Domain modules use `service` (createBase, updateMetadata,
 * archiveBase, restoreBase, get, assertAvailable, assertSameCampaign, resolveVariant) inside
 * their own actions and may register visibility providers.
 */
export type AssetsModuleDependencies = {
  service: AssetsService;
  useCases: {
    listCampaignAssets: ListCampaignAssetsUseCase;
    getAssetById: GetAssetByIdUseCase;
    listCampaignCatalog: ListCampaignCatalogUseCase;
    listCatalog: ListCatalogUseCase;
  };
};

async function registerAssetsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService?.registerDefinitions(
    "assets",
    assetsPermissionDefinitions,
  );

  const campaignsDependencies = container.dependencies.get<CampaignsModuleDependencies>(
    CAMPAIGNS_MODULE_DEPENDENCIES,
  );

  if (!campaignsDependencies) {
    throw new Error("Campaigns module dependencies are missing");
  }

  const history = container.ports.history;

  if (!history) {
    throw new Error("History port is missing");
  }

  const repository = new AssetsRepository();
  const service = new AssetsService(
    container.db,
    container.transactionManager,
    repository,
    {
      findCampaignRole: (campaignId, actorId, db) =>
        campaignsDependencies.service.findCampaignRole(campaignId, actorId, db),
    },
  );

  history.register(service.trackedAsset);
  history.registerVerifier(service.contentVerifier);
  // Once all modules registered their content types: bring the reference index up to date. A
  // database that isn't reachable or migrated yet must not stop the app from starting (`/ready`
  // reports it), so a failed attempt is logged and tried again until it succeeds.
  let retry: NodeJS.Timeout | undefined;
  let failures = 0;
  const ensureReferenceIndex = async (): Promise<void> => {
    try {
      if (await service.ensureReferenceIndex()) {
        logEvent(LOG_EVENTS.system.contentReindexed, {}, { logger: app.log });
      }
    } catch (err) {
      // Reported once; the retries only warn (see the default rulesets).
      if (failures === 0) {
        reportError(app.log, err, "Content reference index could not be built; trying again", {
          task: "content.referenceIndex",
        });
      } else {
        app.log.warn({ err, failures }, "Content reference index could still not be built");
      }

      failures += 1;
      retry = setTimeout(() => void ensureReferenceIndex(), REFERENCE_INDEX_RETRY_MS);
      retry.unref();
    }
  };

  app.addHook("onReady", ensureReferenceIndex);
  app.addHook("onClose", async () => {
    clearTimeout(retry);
  });

  const listCampaignAssetsUseCase = new ListCampaignAssetsUseCase(service);
  const getAssetByIdUseCase = new GetAssetByIdUseCase(service);
  const listCampaignCatalogUseCase = new ListCampaignCatalogUseCase(service);
  const listCatalogUseCase = new ListCatalogUseCase(service);
  const updateAssetUseCase = new UpdateAssetUseCase(history, service);
  const deleteAssetUseCase = new DeleteAssetUseCase(history, service);
  const restoreAssetUseCase = new RestoreAssetUseCase(history, service);

  container.dependencies.set<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES, {
    service,
    useCases: {
      listCampaignAssets: listCampaignAssetsUseCase,
      getAssetById: getAssetByIdUseCase,
      listCampaignCatalog: listCampaignCatalogUseCase,
      listCatalog: listCatalogUseCase,
    },
  });

  campaignsDependencies.purge.register({ module: "assets", purge: purgeCampaignAssets });

  app.register(async (assetsApp) => {
    registerAssetsRoutes(assetsApp, {
      listCampaignAssetsController: new ListCampaignAssetsController(listCampaignAssetsUseCase),
      lookupCampaignAssetsController: new LookupCampaignAssetsController(new LookupCampaignAssetsUseCase(service)),
      getAssetByIdController: new GetAssetByIdController(getAssetByIdUseCase),
      listCampaignCatalogController: new ListCampaignCatalogController(
        listCampaignCatalogUseCase,
      ),
      listCatalogController: new ListCatalogController(listCatalogUseCase),
      updateAssetController: new UpdateAssetController(
        updateAssetUseCase,
      ),
      deleteAssetController: new DeleteAssetController(deleteAssetUseCase),
      restoreAssetController: new RestoreAssetController(restoreAssetUseCase),
    });
  });
}

export const assetsModule: AppModule = {
  name: "assets",
  dependencies: ["system", "auth", "history", "ruleset", "campaigns"],
  register: registerAssetsModule,
};
