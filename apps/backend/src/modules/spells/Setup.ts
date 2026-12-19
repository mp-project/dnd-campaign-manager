import { SPELL_TEXTS, SPELL_LIST_TEXTS } from "#src/modules/spells/domain/texts";
import type { FastifyInstance } from "fastify";
import { registerSpellImports } from "#src/modules/spells/imports/spellImport";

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
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import {
  CLASSES_MODULE_DEPENDENCIES,
  type ClassesModuleDependencies,
} from "#src/modules/classes/index";
import {
  SpellListsRepository,
  SpellsRepository,
} from "#src/modules/spells/domain/repository/SpellsRepository";
import { PublishSpellChangesHandler } from "#src/modules/spells/events/PublishSpellChangesHandler";
import { SPELL_ASSET_ACTIONS } from "#src/modules/spells/history/TrackedSpell";
import { CreateSpellController } from "#src/modules/spells/http/controller/CreateSpellController";
import { CreateSpellListController } from "#src/modules/spells/http/controller/CreateSpellListController";
import { ForkSpellController } from "#src/modules/spells/http/controller/ForkSpellController";
import { DeleteSpellController } from "#src/modules/spells/http/controller/DeleteSpellController";
import { DeleteSpellListController } from "#src/modules/spells/http/controller/DeleteSpellListController";
import { GetSpellController } from "#src/modules/spells/http/controller/GetSpellController";
import { GetSpellEffectsController } from "#src/modules/spells/http/controller/GetSpellEffectsController";
import { GetSpellListController } from "#src/modules/spells/http/controller/GetSpellListController";
import { GetSpellListUsagesController } from "#src/modules/spells/http/controller/GetSpellListUsagesController";
import { GetSpellListsOfSpellController } from "#src/modules/spells/http/controller/GetSpellListsOfSpellController";
import { GetSpellUsagesController } from "#src/modules/spells/http/controller/GetSpellUsagesController";
import { ListCampaignSpellListsController } from "#src/modules/spells/http/controller/ListCampaignSpellListsController";
import { ListCampaignSpellsController } from "#src/modules/spells/http/controller/ListCampaignSpellsController";
import { ListSpellCatalogController } from "#src/modules/spells/http/controller/ListSpellCatalogController";
import { ListSpellListCatalogController } from "#src/modules/spells/http/controller/ListSpellListCatalogController";
import { ListSpellListSpellsController } from "#src/modules/spells/http/controller/ListSpellListSpellsController";
import { ResolveSpellController } from "#src/modules/spells/http/controller/ResolveSpellController";
import { RestoreSpellController } from "#src/modules/spells/http/controller/RestoreSpellController";
import { RestoreSpellListController } from "#src/modules/spells/http/controller/RestoreSpellListController";
import { UpdateSpellController } from "#src/modules/spells/http/controller/UpdateSpellController";
import { UpdateSpellListController } from "#src/modules/spells/http/controller/UpdateSpellListController";
import { ValidateSpellController } from "#src/modules/spells/http/controller/ValidateSpellController";
import { ValidateSpellListController } from "#src/modules/spells/http/controller/ValidateSpellListController";
import {
  registerSpellsRoutes,
  type SpellsRouteControllers,
} from "#src/modules/spells/http/routes/v1/SpellsRoutes";
import { spellsPermissionDefinitions } from "#src/modules/spells/permissions/SpellsPermissions";
import { SpellsService } from "#src/modules/spells/service/SpellsService";
import { CreateSpellListUseCase } from "#src/modules/spells/useCase/CreateSpellListUseCase";
import { CreateSpellUseCase } from "#src/modules/spells/useCase/CreateSpellUseCase";
import { DeleteSpellListUseCase } from "#src/modules/spells/useCase/DeleteSpellListUseCase";
import { DeleteSpellUseCase } from "#src/modules/spells/useCase/DeleteSpellUseCase";
import { ForkSpellUseCase } from "#src/modules/spells/useCase/ForkSpellUseCase";
import { GetSpellEffectsUseCase } from "#src/modules/spells/useCase/GetSpellEffectsUseCase";
import { GetSpellListUsagesUseCase } from "#src/modules/spells/useCase/GetSpellListUsagesUseCase";
import { GetSpellListUseCase } from "#src/modules/spells/useCase/GetSpellListUseCase";
import { GetSpellListsOfSpellUseCase } from "#src/modules/spells/useCase/GetSpellListsOfSpellUseCase";
import { GetSpellUsagesUseCase } from "#src/modules/spells/useCase/GetSpellUsagesUseCase";
import { GetSpellUseCase } from "#src/modules/spells/useCase/GetSpellUseCase";
import { ListCampaignSpellListsUseCase } from "#src/modules/spells/useCase/ListCampaignSpellListsUseCase";
import { ListCampaignSpellsUseCase } from "#src/modules/spells/useCase/ListCampaignSpellsUseCase";
import { ListSpellCatalogUseCase } from "#src/modules/spells/useCase/ListSpellCatalogUseCase";
import { ListSpellListCatalogUseCase } from "#src/modules/spells/useCase/ListSpellListCatalogUseCase";
import { ListSpellListSpellsUseCase } from "#src/modules/spells/useCase/ListSpellListSpellsUseCase";
import { ResolveSpellUseCase } from "#src/modules/spells/useCase/ResolveSpellUseCase";
import { RestoreSpellListUseCase } from "#src/modules/spells/useCase/RestoreSpellListUseCase";
import { RestoreSpellUseCase } from "#src/modules/spells/useCase/RestoreSpellUseCase";
import { SpellListing } from "#src/modules/spells/useCase/SpellListing";
import { SpellReader } from "#src/modules/spells/useCase/SpellReader";
import { UpdateSpellListUseCase } from "#src/modules/spells/useCase/UpdateSpellListUseCase";
import { UpdateSpellUseCase } from "#src/modules/spells/useCase/UpdateSpellUseCase";
import { ValidateSpellListUseCase } from "#src/modules/spells/useCase/ValidateSpellListUseCase";
import { ValidateSpellUseCase } from "#src/modules/spells/useCase/ValidateSpellUseCase";
import { purgeCampaignSpells } from "#src/modules/spells/purge/purgeCampaignSpells";

import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { spellLists, spells } from "#src/modules/spells/domain/entities/SpellsTable";
import { CreateSpellListSchema, CreateSpellSchema } from "#src/modules/spells/domain/dto/CreateSpellDto";
import {
  SpellLifecycleCommandSchema,
  UpdateSpellListSchema,
  UpdateSpellSchema,
} from "#src/modules/spells/domain/dto/UpdateSpellDto";

export const SPELLS_MODULE_DEPENDENCIES = "spells.module.dependencies";

/**
 * Public port of the spells module. The actor modules read spells through `service`
 * (`requireSelectableSpell`, `requireReadableSpell`, `checkSpellAccess` for a spell from given
 * lists up to a level, `listsOfSpell`) with the full view, and resolve a cast with
 * `resolveSpellCast` from `SpellCasting`. They store which spells an actor knows or prepared,
 * slots and concentration themselves, in their own transaction, and pass its handle as `db`.
 */
export type SpellsModuleDependencies = {
  service: PublicService<SpellsService>;
};

async function registerSpellsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("spells", spellsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const classes = container.dependencies.require<ClassesModuleDependencies>(CLASSES_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new SpellsService(
    container.db,
    container.transactionManager,
    new SpellsRepository(),
    new SpellListsRepository(),
    assetsService,
    assetLinks.service,
    campaigns.access,
  );

  history.register(service.trackedSpell);
  history.register(service.trackedSpellList);
  container.ports.eventBus.register(new PublishSpellChangesHandler(container.ports.realtime));
  // Custom spells of a released list become visible with it, as do those of a list a released class
  // or subclass casts from.
  assetsService.registerVisibilityProvider({
    name: "spell-list-entries",
    visibleIds: (input) => service.releasedEntryIds(input, classes.service.castingSpellListIdsQuery(input.campaignId)),
  });
  // Custom spells and lists reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "SPELL",
    kind: "RULE",
    texts: SPELL_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: SPELL_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });
  assetsService.registerContentType({
    assetType: "SPELL_LIST",
    kind: "RULE",
    texts: SPELL_LIST_TEXTS,
    editRoutes: (input, db) => service.findListEditRoutes(input, db),
    revertibleActions: SPELL_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });

  container.dependencies.set<SpellsModuleDependencies>(SPELLS_MODULE_DEPENDENCIES, { service });

  const listing = new SpellListing(service, assetsService, async (access, classId) => {
    const found = await classes.service.requireReadableClass(access, classId, "CATALOG");
    const spellcasting = found.characterClass.spellcasting as { spellListAssetId?: unknown } | null;

    return typeof spellcasting?.spellListAssetId === "string" ? spellcasting.spellListAssetId : null;
  });
  const reader = new SpellReader(service, assetsService);
  const createSpell = new CreateSpellUseCase(history, service.writer);
  const updateSpell = new UpdateSpellUseCase(history, service.writer);
  const archiveSpell = new DeleteSpellUseCase(history, service.writer);
  const restoreSpell = new RestoreSpellUseCase(history, service.writer);
  const createSpellList = new CreateSpellListUseCase(history, service.listWriter);
  const updateSpellList = new UpdateSpellListUseCase(history, service.listWriter);
  const archiveSpellList = new DeleteSpellListUseCase(history, service.listWriter);
  const restoreSpellList = new RestoreSpellListUseCase(history, service.listWriter);

  assetsService.global.register("SPELL", {
    create: (context, command) => createSpell.execute(context, { campaignId: null, command: CreateSpellSchema.parse(command) }),
    update: (context, spellId, command) =>
      updateSpell.execute(context, { campaignId: null, spellId, command: UpdateSpellSchema.parse(command) }),
    archive: (context, spellId, command) =>
      archiveSpell.execute(context, { campaignId: null, spellId, command: SpellLifecycleCommandSchema.parse(command) }),
    restore: (context, spellId, command) =>
      restoreSpell.execute(context, { campaignId: null, spellId, command: SpellLifecycleCommandSchema.parse(command) }),
  });
  assetsService.global.register("SPELL_LIST", {
    create: (context, command) =>
      createSpellList.execute(context, { campaignId: null, command: CreateSpellListSchema.parse(command) }),
    update: (context, spellListId, command) =>
      updateSpellList.execute(context, { campaignId: null, spellListId, command: UpdateSpellListSchema.parse(command) }),
    archive: (context, spellListId, command) =>
      archiveSpellList.execute(context, {
        campaignId: null,
        spellListId,
        command: SpellLifecycleCommandSchema.parse(command),
      }),
    restore: (context, spellListId, command) =>
      restoreSpellList.execute(context, {
        campaignId: null,
        spellListId,
        command: SpellLifecycleCommandSchema.parse(command),
      }),
  });

  const controllers: SpellsRouteControllers = {
    listCampaignSpells: new ListCampaignSpellsController(new ListCampaignSpellsUseCase(listing)),
    createCampaignSpell: new CreateSpellController(createSpell),
    getCampaignSpell: new GetSpellController(new GetSpellUseCase(service, reader, "campaign")),
    updateCampaignSpell: new UpdateSpellController(updateSpell),
    deleteCampaignSpell: new DeleteSpellController(archiveSpell),
    restoreCampaignSpell: new RestoreSpellController(restoreSpell),
    validateCampaignSpell: new ValidateSpellController(new ValidateSpellUseCase(service)),
    getCampaignSpellUsages: new GetSpellUsagesController(new GetSpellUsagesUseCase(reader, service, true)),
    listSpellCatalog: new ListSpellCatalogController(new ListSpellCatalogUseCase(listing)),
    getCatalogSpell: new GetSpellController(new GetSpellUseCase(service, reader, "catalog")),
    getCatalogSpellEffects: new GetSpellEffectsController(new GetSpellEffectsUseCase(reader)),
    getCatalogSpellLists: new GetSpellListsOfSpellController(new GetSpellListsOfSpellUseCase(reader, service)),
    getCatalogSpellUsages: new GetSpellUsagesController(new GetSpellUsagesUseCase(reader, service, false)),
    resolveSpell: new ResolveSpellController(new ResolveSpellUseCase(reader)),
    forkSpell: new ForkSpellController(new ForkSpellUseCase(history, service.writer, service, assetsService, media.service)),

    listCampaignSpellLists: new ListCampaignSpellListsController(new ListCampaignSpellListsUseCase(listing)),
    createCampaignSpellList: new CreateSpellListController(createSpellList),
    getCampaignSpellList: new GetSpellListController(new GetSpellListUseCase(service, reader, "campaign")),
    updateCampaignSpellList: new UpdateSpellListController(updateSpellList),
    deleteCampaignSpellList: new DeleteSpellListController(archiveSpellList),
    restoreCampaignSpellList: new RestoreSpellListController(restoreSpellList),
    validateCampaignSpellList: new ValidateSpellListController(new ValidateSpellListUseCase(service)),
    getCampaignSpellListUsages: new GetSpellListUsagesController(
      new GetSpellListUsagesUseCase(reader, service, true),
    ),
    listSpellListCatalog: new ListSpellListCatalogController(new ListSpellListCatalogUseCase(listing)),
    getCatalogSpellList: new GetSpellListController(new GetSpellListUseCase(service, reader, "catalog")),
    listCatalogSpellListSpells: new ListSpellListSpellsController(new ListSpellListSpellsUseCase(listing)),
    getCatalogSpellListUsages: new GetSpellListUsagesController(
      new GetSpellListUsagesUseCase(reader, service, false),
    ),
  };

  campaigns.purge.register({ module: "spells", purge: purgeCampaignSpells });

  app.register(async (spellsApp) => {
    registerSpellsRoutes(spellsApp, controllers);
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("spells", "spells", spells, { content: true }));
  importExport.exports.registerFile(tableFile("spells", "spell-lists", spellLists, { content: true }));
  registerSpellImports(importExport, service, {
    create: createSpell,
    update: updateSpell,
    createList: createSpellList,
    updateList: updateSpellList,
  });
}

export const spellsModule: AppModule = {
  name: "spells",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "classes", "media"],
  register: registerSpellsModule,
};
