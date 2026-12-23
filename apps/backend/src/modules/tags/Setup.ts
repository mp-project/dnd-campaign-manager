import type { FastifyInstance } from "fastify";

import { toAuditActorId } from "#core/db/auditActor";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { TagsRepository } from "#src/modules/tags/domain/repository/TagsRepository";
import { CreateTagController } from "#src/modules/tags/http/controller/CreateTagController";
import { DeleteTagController } from "#src/modules/tags/http/controller/DeleteTagController";
import { ListAssetTagsController } from "#src/modules/tags/http/controller/ListAssetTagsController";
import { ListTagsController } from "#src/modules/tags/http/controller/ListTagsController";
import { ReplaceAssetTagsController } from "#src/modules/tags/http/controller/ReplaceAssetTagsController";
import { UpdateTagController } from "#src/modules/tags/http/controller/UpdateTagController";
import { registerTagsRoutes } from "#src/modules/tags/http/routes/v1/TagsRoutes";
import { tagsPermissionDefinitions } from "#src/modules/tags/permissions/TagsPermissions";
import { TagsService } from "#src/modules/tags/service/TagsService";
import { CreateTagUseCase } from "#src/modules/tags/useCase/CreateTagUseCase";
import { DeleteTagUseCase } from "#src/modules/tags/useCase/DeleteTagUseCase";
import { ListAssetTagsUseCase } from "#src/modules/tags/useCase/ListAssetTagsUseCase";
import { ListTagsUseCase } from "#src/modules/tags/useCase/ListTagsUseCase";
import { ReplaceAssetTagsUseCase } from "#src/modules/tags/useCase/ReplaceAssetTagsUseCase";
import { UpdateTagUseCase } from "#src/modules/tags/useCase/UpdateTagUseCase";
import { removeAssetTags } from "#src/modules/tags/erase/removeAssetTags";
import { purgeCampaignTags } from "#src/modules/tags/purge/purgeCampaignTags";
import { registerTagExports } from "#src/modules/tags/export/tagExports";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";

export const TAGS_MODULE_DEPENDENCIES = "tags.module.dependencies";

/**
 * Public port of the tags module. Domain modules use `service` (`assign`, `replaceAssignments`,
 * `getUsageCount`) inside their own actions; `repository.listForAsset` reads the tags of an asset.
 */
export type TagsModuleDependencies = {
  service: PublicService<TagsService>;
};

async function registerTagsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions("tags", tagsPermissionDefinitions);

  const assetsDependencies = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

  const campaignsDependencies = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");

  const assetsService = assetsDependencies.service;
  const service = new TagsService(
    container.db,
    container.transactionManager,
    new TagsRepository(),
    assetsService,
    campaignsDependencies.access,
  );

  history.register(service.trackedTag);
  assetsService.registerDeleteHook({
    name: "tags",
    onDelete: (scope, asset) => service.dropAssignmentsOfDeleted(scope.tx, asset.id, toAuditActorId(scope.context.actorId)),
  });

  container.dependencies.set<TagsModuleDependencies>(TAGS_MODULE_DEPENDENCIES, { service });

  campaignsDependencies.purge.register({ module: "tags", purge: purgeCampaignTags });
  container.accountErasure.registerAssetRemoval({ module: "tags", remove: removeAssetTags });

  app.register(async (tagsApp) => {
    registerTagsRoutes(tagsApp, {
      listTagsController: new ListTagsController(new ListTagsUseCase(service, assetsService)),
      createTagController: new CreateTagController(
        new CreateTagUseCase(history, service, assetsService),
      ),
      updateTagController: new UpdateTagController(
        new UpdateTagUseCase(history, service, assetsService),
      ),
      deleteTagController: new DeleteTagController(
        new DeleteTagUseCase(history, service, assetsService),
      ),
      listAssetTagsController: new ListAssetTagsController(
        new ListAssetTagsUseCase(service, assetsService),
      ),
      replaceAssetTagsController: new ReplaceAssetTagsController(
        new ReplaceAssetTagsUseCase(history, service, assetsService),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  registerTagExports(importExport);
  importExport.imports.provide({ tags: { assignByNames: (scope, params) => service.assignByNames(scope, params) } });
}

export const tagsModule: AppModule = {
  name: "tags",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets"],
  register: registerTagsModule,
};
