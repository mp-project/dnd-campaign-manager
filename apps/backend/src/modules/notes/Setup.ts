import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  assets as assetsTable,
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import {
  CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  type CampaignSettingsModuleDependencies,
} from "#src/modules/campaign-settings/index";
import { PublishNoteChangesHandler } from "#src/modules/notes/events/PublishNoteChangesHandler";
import { NOTE_CATEGORIES, notes } from "#src/modules/notes/domain/entities/NotesTable";
import { NotesRepository } from "#src/modules/notes/domain/repository/NotesRepository";
import { NOTE_ASSET_ACTIONS } from "#src/modules/notes/history/TrackedNote";
import { CreateNoteController } from "#src/modules/notes/http/controller/CreateNoteController";
import { DeleteNoteController } from "#src/modules/notes/http/controller/DeleteNoteController";
import { GetNoteController } from "#src/modules/notes/http/controller/GetNoteController";
import { GetNoteUsagesController } from "#src/modules/notes/http/controller/GetNoteUsagesController";
import { ListNotesController } from "#src/modules/notes/http/controller/ListNotesController";
import { RestoreNoteController } from "#src/modules/notes/http/controller/RestoreNoteController";
import { UpdateNoteController } from "#src/modules/notes/http/controller/UpdateNoteController";
import { registerNotesRoutes } from "#src/modules/notes/http/routes/v1/NotesRoutes";
import { notesPermissionDefinitions } from "#src/modules/notes/permissions/NotesPermissions";
import { NotesService } from "#src/modules/notes/service/NotesService";
import { CreateNoteUseCase } from "#src/modules/notes/useCase/CreateNoteUseCase";
import { DeleteNoteUseCase } from "#src/modules/notes/useCase/DeleteNoteUseCase";
import { GetNoteUseCase } from "#src/modules/notes/useCase/GetNoteUseCase";
import { GetNoteUsagesUseCase } from "#src/modules/notes/useCase/GetNoteUsagesUseCase";
import { ListNotesUseCase } from "#src/modules/notes/useCase/ListNotesUseCase";
import { RestoreNoteUseCase } from "#src/modules/notes/useCase/RestoreNoteUseCase";
import { UpdateNoteUseCase } from "#src/modules/notes/useCase/UpdateNoteUseCase";
import { TAGS_MODULE_DEPENDENCIES, type TagsModuleDependencies } from "#src/modules/tags/index";
import { purgeCampaignNotes } from "#src/modules/notes/purge/purgeCampaignNotes";

export const NOTES_MODULE_DEPENDENCIES = "notes.module.dependencies";

/** Public port of the notes module; other modules read notes through `service`. */
export type NotesModuleDependencies = {
  service: NotesService;
};

async function registerNotesModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService?.registerDefinitions("notes", notesPermissionDefinitions);

  const assets = container.dependencies.get<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

  if (!assets) {
    throw new Error("Assets module dependencies are missing");
  }

  const campaigns = container.dependencies.get<CampaignsModuleDependencies>(
    CAMPAIGNS_MODULE_DEPENDENCIES,
  );

  if (!campaigns) {
    throw new Error("Campaigns module dependencies are missing");
  }

  const tags = container.dependencies.get<TagsModuleDependencies>(TAGS_MODULE_DEPENDENCIES);

  if (!tags) {
    throw new Error("Tags module dependencies are missing");
  }

  const assetLinks = container.dependencies.get<AssetLinksModuleDependencies>(
    ASSET_LINKS_MODULE_DEPENDENCIES,
  );

  if (!assetLinks) {
    throw new Error("Asset links module dependencies are missing");
  }

  const history = container.ports.history;

  if (!history) {
    throw new Error("History port is missing");
  }

  const settings = container.dependencies.require<CampaignSettingsModuleDependencies>(
    CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  );
  const assetsService = assets.service;
  const service = new NotesService(
    container.db,
    container.transactionManager,
    new NotesRepository(),
    assetsService,
    tags.service,
    assetLinks.service,
    {
      findCampaignRole: (campaignId, actorId, db) =>
        campaigns.service.findCampaignRole(campaignId, actorId, db),
    },
    {
      playerRights: (campaignId, db) => settings.service.playerRights(campaignId, db),
    },
  );

  history.register(service.trackedNote);
  // Members write notes themselves, and each note says who reads it: no shares, no release.
  assetsService.registerContentType({
    assetType: "NOTE",
    kind: "AUTHORED",
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: NOTE_ASSET_ACTIONS,
    // The category is the note's search group, so "Lore" is a section of its own in pickers.
    searchFacets: {
      of: (assetIds, db) => service.repository.listCategories(db, assetIds),
      where: (facet) =>
        (NOTE_CATEGORIES as readonly string[]).includes(facet)
          ? sql`${assetsTable.id} in (select ${notes.assetId} from ${notes} where ${notes.category} = ${facet} and ${notes.deletedAt} is null)`
          : sql`false`,
    },
    privacy: {
      readableBy: (input, db) => service.listReadableAssetIds(input, db),
      hiddenFrom: (input, db) => service.listHiddenAssetIds(input, db),
      privateOwner: (asset, db) => service.privateOwnerOf(asset, db),
      historyOwner: (asset, db) => service.historyOwnerOfAsset(asset, db),
    },
  });

  container.ports.eventBus.register(new PublishNoteChangesHandler(container.ports.realtime));
  container.dependencies.set<NotesModuleDependencies>(NOTES_MODULE_DEPENDENCIES, { service });

  campaigns.purge.register({ module: "notes", purge: purgeCampaignNotes });

  app.register(async (notesApp) => {
    registerNotesRoutes(notesApp, {
      listNotesController: new ListNotesController(
        new ListNotesUseCase(service, assetsService, tags.service),
      ),
      getNoteController: new GetNoteController(new GetNoteUseCase(service, assetsService)),
      getNoteUsagesController: new GetNoteUsagesController(
        new GetNoteUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      createNoteController: new CreateNoteController(
        new CreateNoteUseCase(history, service),
      ),
      updateNoteController: new UpdateNoteController(
        new UpdateNoteUseCase(history, service),
      ),
      deleteNoteController: new DeleteNoteController(
        new DeleteNoteUseCase(history, service),
      ),
      restoreNoteController: new RestoreNoteController(
        new RestoreNoteUseCase(history, service),
      ),
    });
  });
}

export const notesModule: AppModule = {
  name: "notes",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "campaign-settings",
    "assets",
    "asset-links",
    "tags",
  ],
  register: registerNotesModule,
};
