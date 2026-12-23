import { CHARACTER_TEXTS } from "#src/modules/characters/domain/texts";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  CAMPAIGN_INVITATIONS_MODULE_DEPENDENCIES,
  type CampaignInvitationsModuleDependencies,
} from "#src/modules/campaign-invitations/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import {
  BACKGROUNDS_MODULE_DEPENDENCIES,
  type BackgroundsModuleDependencies,
} from "#src/modules/backgrounds/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CharactersRepository } from "#src/modules/characters/domain/repository/CharactersRepository";
import { PublishCharacterChangesHandler } from "#src/modules/characters/events/PublishCharacterChangesHandler";
import { CHARACTER_ASSET_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import { CreateCharacterController } from "#src/modules/characters/http/controller/CreateCharacterController";
import { DeleteCharacterController } from "#src/modules/characters/http/controller/DeleteCharacterController";
import { GetCharacterController } from "#src/modules/characters/http/controller/GetCharacterController";
import { GetCharacterUsagesController } from "#src/modules/characters/http/controller/GetCharacterUsagesController";
import { ListCharactersController } from "#src/modules/characters/http/controller/ListCharactersController";
import { PreviewCharacterController } from "#src/modules/characters/http/controller/PreviewCharacterController";
import { RestoreCharacterController } from "#src/modules/characters/http/controller/RestoreCharacterController";
import { UpdateCharacterController } from "#src/modules/characters/http/controller/UpdateCharacterController";
import { registerCharactersRoutes } from "#src/modules/characters/http/routes/v1/CharactersRoutes";
import { charactersPermissionDefinitions } from "#src/modules/characters/permissions/CharactersPermissions";
import { accountCharactersErasure } from "#src/modules/characters/erase/eraseAccountCharacters";
import { purgeCampaignCharacters } from "#src/modules/characters/purge/purgeCampaignCharacters";
import { CharacterStateRepository } from "#src/modules/characters/domain/repository/CharacterStateRepository";
import { ChangeCharacterStateController } from "#src/modules/characters/http/controller/ChangeCharacterStateController";
import { AwardExperienceController } from "#src/modules/characters/http/controller/AwardExperienceController";
import { GrantMilestoneController } from "#src/modules/characters/http/controller/GrantMilestoneController";
import { LevelUpCharacterController } from "#src/modules/characters/http/controller/LevelUpCharacterController";
import { AwardExperienceUseCase } from "#src/modules/characters/useCase/AwardExperienceUseCase";
import { GrantMilestoneUseCase } from "#src/modules/characters/useCase/GrantMilestoneUseCase";
import { LevelUpCharacterUseCase } from "#src/modules/characters/useCase/LevelUpCharacterUseCase";
import { GroupRestController } from "#src/modules/characters/http/controller/GroupRestController";
import { AddInventoryItemController } from "#src/modules/characters/http/controller/AddInventoryItemController";
import { ChangeInventoryItemController } from "#src/modules/characters/http/controller/ChangeInventoryItemController";
import { AddInventoryItemUseCase } from "#src/modules/characters/useCase/AddInventoryItemUseCase";
import { ChangeInventoryItemUseCase } from "#src/modules/characters/useCase/ChangeInventoryItemUseCase";
import { CharacterProgressService } from "#src/modules/characters/service/CharacterProgressService";
import { CharacterInventoryService } from "#src/modules/characters/service/CharacterInventoryService";
import { CharacterStateService } from "#src/modules/characters/service/CharacterStateService";
import { ChangeCharacterStateUseCase } from "#src/modules/characters/useCase/ChangeCharacterStateUseCase";
import { GroupRestUseCase } from "#src/modules/characters/useCase/GroupRestUseCase";
import {
  CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  type CampaignSettingsModuleDependencies,
} from "#src/modules/campaign-settings/index";
import { CharacterChoicesService } from "#src/modules/characters/service/CharacterChoicesService";
import { CharacterSheetService } from "#src/modules/characters/service/CharacterSheetService";
import { CharactersService } from "#src/modules/characters/service/CharactersService";
import { CreateCharacterUseCase } from "#src/modules/characters/useCase/CreateCharacterUseCase";
import { DeleteCharacterUseCase } from "#src/modules/characters/useCase/DeleteCharacterUseCase";
import { GetCharacterUsagesUseCase } from "#src/modules/characters/useCase/GetCharacterUsagesUseCase";
import { GetCharacterUseCase } from "#src/modules/characters/useCase/GetCharacterUseCase";
import { ListCharactersUseCase } from "#src/modules/characters/useCase/ListCharactersUseCase";
import { PreviewCharacterUseCase } from "#src/modules/characters/useCase/PreviewCharacterUseCase";
import { RestoreCharacterUseCase } from "#src/modules/characters/useCase/RestoreCharacterUseCase";
import { UpdateCharacterUseCase } from "#src/modules/characters/useCase/UpdateCharacterUseCase";
import { CLASSES_MODULE_DEPENDENCIES, type ClassesModuleDependencies } from "#src/modules/classes/index";
import { FEATS_MODULE_DEPENDENCIES, type FeatsModuleDependencies } from "#src/modules/feats/index";
import { FEATURES_MODULE_DEPENDENCIES, type FeaturesModuleDependencies } from "#src/modules/features/index";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import { SPECIES_MODULE_DEPENDENCIES, type SpeciesModuleDependencies } from "#src/modules/species/index";
import { SPELLS_MODULE_DEPENDENCIES, type SpellsModuleDependencies } from "#src/modules/spells/index";
import { ITEMS_MODULE_DEPENDENCIES, type ItemsModuleDependencies } from "#src/modules/items/index";
import {
  SUBCLASSES_MODULE_DEPENDENCIES,
  type SubclassesModuleDependencies,
} from "#src/modules/subclasses/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";
import { characterStates } from "#src/modules/characters/domain/entities/CharacterStateTable";
import { registerCharacterImport } from "#src/modules/characters/imports/characterImport";
import { registerCharacterStatePart } from "#src/modules/characters/imports/characterStatePart";
import { TakeOverCharacterProgressUseCase } from "#src/modules/characters/useCase/TakeOverCharacterProgressUseCase";

export const CHARACTERS_MODULE_DEPENDENCIES = "characters.module.dependencies";

/** For the game table: who plays which character. */
export type CharactersModuleDependencies = {
  service: PublicService<CharactersService>;
};

async function registerCharactersModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("characters", charactersPermissionDefinitions);

  const require = <T>(token: string) => container.dependencies.require<T>(token);
  const assets = require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const rules = {
    species: require<SpeciesModuleDependencies>(SPECIES_MODULE_DEPENDENCIES),
    backgrounds: require<BackgroundsModuleDependencies>(BACKGROUNDS_MODULE_DEPENDENCIES),
    classes: require<ClassesModuleDependencies>(CLASSES_MODULE_DEPENDENCIES),
    subclasses: require<SubclassesModuleDependencies>(SUBCLASSES_MODULE_DEPENDENCIES),
    feats: require<FeatsModuleDependencies>(FEATS_MODULE_DEPENDENCIES),
    features: require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES),
    spells: require<SpellsModuleDependencies>(SPELLS_MODULE_DEPENDENCIES),
    items: require<ItemsModuleDependencies>(ITEMS_MODULE_DEPENDENCIES),
  };
  const sheets = new CharacterSheetService({
    ...rules,
    ruleset: require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES),
    findAssets: (ids, db) => assetsService.findMany(ids, db),
  });
  const repository = new CharactersRepository();
  const stateRepository = new CharacterStateRepository();
  const settings = require<CampaignSettingsModuleDependencies>(CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES).service;
  const service = new CharactersService(
    container.db,
    container.transactionManager,
    repository,
    assetsService,
    campaigns.access,
    sheets,
    new CharacterChoicesService(rules),
    new CharacterStateService(stateRepository, settings, container.ports.eventBus, rules.spells.service),
    new CharacterInventoryService(rules.items, settings, repository, stateRepository, rules.classes.service),
    new CharacterProgressService(settings),
  );

  history.register(service.trackedCharacter);
  // Members write characters themselves; every member reads every character of the campaign
  // (others' as the group's short view). No shares, no release.
  assetsService.registerContentType({
    assetType: "PLAYER_CHARACTER",
    kind: "AUTHORED",
    texts: CHARACTER_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: CHARACTER_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    // A character keeps the species, class, background and feats it is built of in the catalog.
    usesContent: true,
    privacy: {
      readableBy: (input) => service.readableAssetIds(input),
      // Nothing of a character is private to one member.
      hiddenFrom: () => service.repository.noAssetIdsQuery(),
      privateOwner: async () => null,
      historyOwner: async () => null,
      authorOf: (asset, db) => service.authorOf(asset, db),
      authoredBy: (input) => service.repository.authoredAssetIdsQuery(input.campaignId, input.viewerId),
    },
  });
  // An invitation may offer a prepared character; accepting hands it to the new member.
  container.dependencies
    .require<CampaignInvitationsModuleDependencies>(CAMPAIGN_INVITATIONS_MODULE_DEPENDENCIES)
    .service.registerCharacterSlot({
      assertFree: (db, input) => service.assertInvitable(db, input),
      assign: (scope, input) => service.assignInvited(scope, input),
      namesOf: (db, campaignId, ids) => service.repository.findNamesByIds(db, campaignId, ids),
    });
  // A player reads what their own characters are built of and hold, released to players or not.
  assetsService.registerVisibilityProvider({
    name: "ownCharacters",
    visibleIds: (input) => service.assignedContentIds(input),
  });
  container.ports.eventBus.register(new PublishCharacterChangesHandler(container.ports.realtime));
  container.dependencies.set<CharactersModuleDependencies>(CHARACTERS_MODULE_DEPENDENCIES, { service });
  campaigns.purge.register({ module: "characters", purge: purgeCampaignCharacters });
  container.accountErasure.register({ module: "characters", erase: accountCharactersErasure(container.accountErasure) });

  const characterUseCases = {
    create: new CreateCharacterUseCase(history, service.writer, service),
    update: new UpdateCharacterUseCase(history, service.writer, service),
    takeOverProgress: new TakeOverCharacterProgressUseCase(history, service),
  };

  app.register(async (charactersApp) => {
    registerCharactersRoutes(charactersApp, {
      listCharactersController: new ListCharactersController(new ListCharactersUseCase(service, assetsService)),
      createCharacterController: new CreateCharacterController(characterUseCases.create),
      getCharacterController: new GetCharacterController(new GetCharacterUseCase(service, assetsService)),
      updateCharacterController: new UpdateCharacterController(characterUseCases.update),
      deleteCharacterController: new DeleteCharacterController(new DeleteCharacterUseCase(history, service.writer, service)),
      restoreCharacterController: new RestoreCharacterController(
        new RestoreCharacterUseCase(history, service.writer, service),
      ),
      getCharacterUsagesController: new GetCharacterUsagesController(
        new GetCharacterUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      previewCharacterController: new PreviewCharacterController(new PreviewCharacterUseCase(service, assetsService)),
      changeCharacterStateController: new ChangeCharacterStateController(
        new ChangeCharacterStateUseCase(service, assetsService, container.ports.realtime),
      ),
      groupRestController: new GroupRestController(new GroupRestUseCase(service, assetsService, container.ports.realtime)),
      awardExperienceController: new AwardExperienceController(new AwardExperienceUseCase(history, service)),
      grantMilestoneController: new GrantMilestoneController(new GrantMilestoneUseCase(history, service, assetsService)),
      levelUpCharacterController: new LevelUpCharacterController(new LevelUpCharacterUseCase(history, service, assetsService)),
      addInventoryItemController: new AddInventoryItemController(new AddInventoryItemUseCase(history, service, assetsService)),
      changeInventoryItemController: new ChangeInventoryItemController(new ChangeInventoryItemUseCase(history, service, assetsService)),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(
    tableFile("characters", "characters", characters, { content: true, map: (row) => ({ ...row, playerId: null }) }),
  );
  importExport.exports.registerFile(tableFile("characters", "character-states", characterStates));
  registerCharacterImport(importExport, service, characterUseCases);
  registerCharacterStatePart(importExport, stateRepository);
}

export const charactersModule: AppModule = {
  name: "characters",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "import-export",
    "campaign-invitations",
    "campaign-settings",
    "assets",
    "asset-links",
    "ruleset",
    "features",
    "species",
    "backgrounds",
    "classes",
    "subclasses",
    "feats",
    "spells",
    "items",
  ],
  register: registerCharactersModule,
};
