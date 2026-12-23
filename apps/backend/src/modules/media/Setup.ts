import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import type { AppDatabase } from "#core/db/pool";
import { parseMimeAllowlist } from "#core/storage/index";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";
import { PublishMediaChangesHandler } from "#src/modules/media/events/PublishMediaChangesHandler";
import { AbortMediaUploadController } from "#src/modules/media/http/controller/AbortMediaUploadController";
import { AttachMediaController } from "#src/modules/media/http/controller/AttachMediaController";
import { CompleteMediaUploadController } from "#src/modules/media/http/controller/CompleteMediaUploadController";
import { CreateMediaUploadController } from "#src/modules/media/http/controller/CreateMediaUploadController";
import { DeleteMediaController } from "#src/modules/media/http/controller/DeleteMediaController";
import { DetachMediaController } from "#src/modules/media/http/controller/DetachMediaController";
import { GetMediaContentController } from "#src/modules/media/http/controller/GetMediaContentController";
import { GetMediaController } from "#src/modules/media/http/controller/GetMediaController";
import { GetMediaLinkContentController } from "#src/modules/media/http/controller/GetMediaLinkContentController";
import { GetMediaLinkController } from "#src/modules/media/http/controller/GetMediaLinkController";
import { GetMediaUploadController } from "#src/modules/media/http/controller/GetMediaUploadController";
import { ListAssetMediaController } from "#src/modules/media/http/controller/ListAssetMediaController";
import { ListMediaController } from "#src/modules/media/http/controller/ListMediaController";
import { ListAssetCoversController } from "#src/modules/media/http/controller/ListAssetCoversController";
import { ListAssetPicturesController } from "#src/modules/media/http/controller/ListAssetPicturesController";
import { ListMediaLinksController } from "#src/modules/media/http/controller/ListMediaLinksController";
import { UpdateAssetMediaController } from "#src/modules/media/http/controller/UpdateAssetMediaController";
import { UploadMediaPartController } from "#src/modules/media/http/controller/UploadMediaPartController";
import { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";
import { GetCampaignPictureController } from "#src/modules/media/http/controller/GetCampaignPictureController";
import { ListMyCampaignPicturesController } from "#src/modules/media/http/controller/ListMyCampaignPicturesController";
import { SetCampaignPictureController } from "#src/modules/media/http/controller/SetCampaignPictureController";
import { GetCampaignPictureUseCase } from "#src/modules/media/useCase/GetCampaignPictureUseCase";
import { ListMyCampaignPicturesUseCase } from "#src/modules/media/useCase/ListMyCampaignPicturesUseCase";
import { SetCampaignPictureUseCase } from "#src/modules/media/useCase/SetCampaignPictureUseCase";
import { registerMediaRoutes } from "#src/modules/media/http/routes/v1/MediaRoutes";
import { mediaPermissionDefinitions } from "#src/modules/media/permissions/MediaPermissions";
import { MediaCleanupService } from "#src/modules/media/service/MediaCleanupService";
import { MediaImportService } from "#src/modules/media/service/MediaImportService";
import { type AccountStorageSource, MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";
import { MediaService } from "#src/modules/media/service/MediaService";
import { MediaUploadService } from "#src/modules/media/service/MediaUploadService";
import { AbortMediaUploadUseCase } from "#src/modules/media/useCase/AbortMediaUploadUseCase";
import { AttachMediaUseCase } from "#src/modules/media/useCase/AttachMediaUseCase";
import { CompleteMediaUploadUseCase } from "#src/modules/media/useCase/CompleteMediaUploadUseCase";
import { CreateMediaUploadUseCase } from "#src/modules/media/useCase/CreateMediaUploadUseCase";
import { DeleteMediaUseCase } from "#src/modules/media/useCase/DeleteMediaUseCase";
import { DetachMediaUseCase } from "#src/modules/media/useCase/DetachMediaUseCase";
import { GetMediaContentUseCase } from "#src/modules/media/useCase/GetMediaContentUseCase";
import { GetMediaLinkContentUseCase } from "#src/modules/media/useCase/GetMediaLinkContentUseCase";
import { GetMediaLinkUseCase } from "#src/modules/media/useCase/GetMediaLinkUseCase";
import { GetMediaUseCase } from "#src/modules/media/useCase/GetMediaUseCase";
import { GetMediaUploadUseCase } from "#src/modules/media/useCase/GetMediaUploadUseCase";
import { ListAssetMediaUseCase } from "#src/modules/media/useCase/ListAssetMediaUseCase";
import { ListAssetCoversUseCase } from "#src/modules/media/useCase/ListAssetCoversUseCase";
import { ListAssetPicturesUseCase } from "#src/modules/media/useCase/ListAssetPicturesUseCase";
import { ListMediaLinksUseCase } from "#src/modules/media/useCase/ListMediaLinksUseCase";
import { ListMediaUseCase } from "#src/modules/media/useCase/ListMediaUseCase";
import { UpdateAssetMediaUseCase } from "#src/modules/media/useCase/UpdateAssetMediaUseCase";
import { UploadMediaPartUseCase } from "#src/modules/media/useCase/UploadMediaPartUseCase";
import { accountMediaErasure, removeAssetMedia } from "#src/modules/media/erase/eraseAccountMedia";
import { campaignMediaPurge } from "#src/modules/media/purge/purgeCampaignMedia";
import { registerMediaExports, sharedFileRecord } from "#src/modules/media/export/mediaExports";
import { AttachMediaSchema } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";

export const MEDIA_MODULE_DEPENDENCIES = "media.module.dependencies";

/**
 * Public port of the media module. Domain modules use `service` (`attach`, `updateAssignment`,
 * `detach`) inside their own actions. Limits come from `#core/entitlements`, not from here.
 * `accountStorage` is the account's storage (`media.accountBytes`) for files kept outside a
 * campaign's media (library entries): `register` counts them in, `findUsage` tells what it holds,
 * `findLimit` (before a transaction), then `lock` and `assertFits` in it refuse what doesn't fit.
 */
export type MediaModuleDependencies = {
  service: PublicService<MediaService>;
  accountStorage: {
    register: (source: AccountStorageSource) => void;
    findLimit: (accountId: string) => Promise<number>;
    findUsage: (accountId: string) => Promise<number>;
    lock: (db: AppDatabase, accountId: string) => Promise<void>;
    assertFits: (db: AppDatabase, input: { accountId: string; limitBytes: number; sizeBytes: number; now: Date }) => Promise<void>;
  };
};

async function registerMediaModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions("media", mediaPermissionDefinitions);
  container.ports.eventBus.register(new PublishMediaChangesHandler(container.ports.realtime));

  const assetsDependencies = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

  const campaignsDependencies = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");

  const storage = container.ports.storagePort;

  const assetsService = assetsDependencies.service;
  const repository = new MediaRepository();
  const service = new MediaService(
    container.db,
    container.transactionManager,
    repository,
    storage,
    assetsService,
    campaignsDependencies.access,
    new MediaCleanupService(container.db, repository, storage, app.log),
    { downloadUrlTtlSeconds: container.config.STORAGE_DOWNLOAD_URL_TTL_SECONDS },
  );
  const quota = new MediaQuotaService(container.db, repository, container.ports.entitlements);
  quota.registerUsage();
  assetsService.registerDeleteHook({
    name: "media",
    onDelete: (scope, asset) => service.detachAllOfAsset(scope, asset.id),
  });
  const uploadService = new MediaUploadService(
    container.db,
    container.transactionManager,
    repository,
    storage,
    quota,
    {
      allowedMimeTypes: parseMimeAllowlist(container.config.STORAGE_ALLOWED_MIME_TYPES),
      scanUploads: Boolean(container.config.CLAMAV_HOST),
    },
  );

  history.register(service.trackedAssignment);

  container.dependencies.set<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES, {
    service,
    accountStorage: {
      register: (source) => quota.registerAccountStorage(source),
      findLimit: (accountId) => quota.findAccountLimit(accountId),
      findUsage: (accountId) => quota.accountUsage(container.db, accountId, new Date()),
      lock: (db, accountId) => quota.lockOwner(db, accountId),
      assertFits: (db, input) => quota.assertAccountFits(db, input),
    },
  });

  const mediaImports = new MediaImportService(container.db, container.transactionManager, repository, storage, quota, {
    allowedMimeTypes: parseMimeAllowlist(container.config.STORAGE_ALLOWED_MIME_TYPES),
    scanUploads: Boolean(container.config.CLAMAV_HOST),
  });

  campaignsDependencies.purge.register({ module: "media", purge: campaignMediaPurge(storage) });
  container.accountErasure.registerAssetRemoval({ module: "media", remove: removeAssetMedia });
  container.accountErasure.register({ module: "media", erase: accountMediaErasure(storage) });

  const writeRules = new MediaWriteRules(assetsService);

  app.register(async (mediaApp) => {
    // Parts go straight to the storage, unread and not limited by the body limit: the use case
    // checks their size against what the upload announced.
    mediaApp.addContentTypeParser("application/octet-stream", (_request, payload, done) => {
      done(null, payload);
    });

    registerMediaRoutes(mediaApp, {
      setCampaignPictureController: new SetCampaignPictureController(new SetCampaignPictureUseCase(service, container.ports.realtime)),
      getCampaignPictureController: new GetCampaignPictureController(new GetCampaignPictureUseCase(service, assetsService)),
      listMyCampaignPicturesController: new ListMyCampaignPicturesController(
        new ListMyCampaignPicturesUseCase(service, campaignsDependencies.service),
      ),
      listMediaController: new ListMediaController(new ListMediaUseCase(service, assetsService, quota)),
      createMediaUploadController: new CreateMediaUploadController(
        new CreateMediaUploadUseCase(uploadService, assetsService, quota, writeRules),
      ),
      getMediaUploadController: new GetMediaUploadController(
        new GetMediaUploadUseCase(uploadService, assetsService, writeRules),
      ),
      uploadMediaPartController: new UploadMediaPartController(
        new UploadMediaPartUseCase(uploadService, assetsService, writeRules),
      ),
      completeMediaUploadController: new CompleteMediaUploadController(
        new CompleteMediaUploadUseCase(uploadService, assetsService, writeRules, quota),
      ),
      abortMediaUploadController: new AbortMediaUploadController(
        new AbortMediaUploadUseCase(uploadService, assetsService, writeRules, quota),
      ),
      getMediaController: new GetMediaController(new GetMediaUseCase(service, assetsService)),
      getMediaContentController: new GetMediaContentController(
        new GetMediaContentUseCase(service, assetsService),
      ),
      getMediaLinkController: new GetMediaLinkController(
        new GetMediaLinkUseCase(service, assetsService),
      ),
      listMediaLinksController: new ListMediaLinksController(
        new ListMediaLinksUseCase(service, assetsService),
      ),
      getMediaLinkContentController: new GetMediaLinkContentController(
        new GetMediaLinkContentUseCase(service),
      ),
      deleteMediaController: new DeleteMediaController(
        new DeleteMediaUseCase(service, assetsService, quota),
      ),
      listAssetCoversController: new ListAssetCoversController(
        new ListAssetCoversUseCase(service, assetsService),
      ),
      listAssetPicturesController: new ListAssetPicturesController(
        new ListAssetPicturesUseCase(service, assetsService),
      ),
      listAssetMediaController: new ListAssetMediaController(
        new ListAssetMediaUseCase(service, assetsService),
      ),
      attachMediaController: new AttachMediaController(
        new AttachMediaUseCase(history, service, assetsService, writeRules),
      ),
      updateAssetMediaController: new UpdateAssetMediaController(
        new UpdateAssetMediaUseCase(history, service, assetsService, writeRules),
      ),
      detachMediaController: new DetachMediaController(
        new DetachMediaUseCase(history, service, assetsService, writeRules),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  registerMediaExports(importExport);
  importExport.imports.provide({
    media: {
      assignmentSchema: AttachMediaSchema,
      assertRoomFor: (params) => mediaImports.assertRoomFor(params),
      store: (params) => mediaImports.store(params),
      findStored: (params) => mediaImports.findStored(params),
      assignmentsOf: async (db, assetId) =>
        (await repository.listAssignmentsOfAsset(db, assetId)).map(({ assignment }) => assignment),
      detach: (scope, params) => service.detach(scope, params),
      sharedAmong: (mediaIds) => mediaImports.sharedAmong(mediaIds),
      freezeShared: async (params) =>
        new Map([...(await mediaImports.freezeShared(params))].map(([id, file]) => [id, sharedFileRecord(file)])),
      attach: async (scope, { campaignId, assetId, assignment }) => {
        const parsed = AttachMediaSchema.safeParse(assignment);

        if (!parsed.success) return false;
        await service.attach(scope, { campaignId, assetId }, parsed.data);
        return true;
      },
    },
  });
}

export const mediaModule: AppModule = {
  name: "media",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets"],
  register: registerMediaModule,
};
