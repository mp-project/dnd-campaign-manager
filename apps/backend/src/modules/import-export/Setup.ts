import type { FastifyInstance } from "fastify";
import { accountImportsErasure } from "#src/modules/import-export/erase/eraseAccountImports";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { holdLockForKey } from "#core/db/advisoryLock";
import type { AppDatabase } from "#core/db/pool";
import type { CampaignImportRow } from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CampaignExportsRepository } from "#src/modules/import-export/domain/repository/CampaignExportsRepository";
import { BuildCampaignExportHandler } from "#src/modules/import-export/events/BuildCampaignExportHandler";
import { CampaignExports } from "#src/modules/import-export/exports/CampaignExports";
import { narrowOfficial } from "#src/modules/import-export/imports/contentClosure";
import type { ImportArchive } from "#src/modules/import-export/imports/ImportArchive";
import { DeleteCampaignExportController } from "#src/modules/import-export/http/controller/DeleteCampaignExportController";
import { CreateCampaignExportController } from "#src/modules/import-export/http/controller/CreateCampaignExportController";
import { GetCampaignExportController } from "#src/modules/import-export/http/controller/GetCampaignExportController";
import { GetCampaignExportFileController } from "#src/modules/import-export/http/controller/GetCampaignExportFileController";
import { GetCampaignExportLinkController } from "#src/modules/import-export/http/controller/GetCampaignExportLinkController";
import { ListCampaignExportsController } from "#src/modules/import-export/http/controller/ListCampaignExportsController";
import { PreviewCampaignExportController } from "#src/modules/import-export/http/controller/PreviewCampaignExportController";
import { registerCampaignExportsRoutes } from "#src/modules/import-export/http/routes/v1/CampaignExportsRoutes";
import { importExportPermissionDefinitions } from "#src/modules/import-export/permissions/ImportExportPermissions";
import { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import { ApplyCampaignImportHandler } from "#src/modules/import-export/events/ApplyCampaignImportHandler";
import { CheckCampaignImportHandler } from "#src/modules/import-export/events/CheckCampaignImportHandler";
import { CompleteCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteCampaignImportUploadController";
import { ConfirmCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmCampaignImportController";
import { CreateCampaignImportController } from "#src/modules/import-export/http/controller/CreateCampaignImportController";
import { DeleteCampaignImportController } from "#src/modules/import-export/http/controller/DeleteCampaignImportController";
import { GetCampaignImportController } from "#src/modules/import-export/http/controller/GetCampaignImportController";
import { GetCampaignImportTemplateController } from "#src/modules/import-export/http/controller/GetCampaignImportTemplateController";
import { ListCampaignImportsController } from "#src/modules/import-export/http/controller/ListCampaignImportsController";
import { ListCampaignImportTypesController } from "#src/modules/import-export/http/controller/ListCampaignImportTypesController";
import { UploadCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadCampaignImportPartController";
import { CreateOwnCampaignImportController } from "#src/modules/import-export/http/controller/CreateOwnCampaignImportController";
import { CreateOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateOwnCampaignImportUseCase";
import { ListOwnCampaignImportsController } from "#src/modules/import-export/http/controller/ListOwnCampaignImportsController";
import { ListOwnCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListOwnCampaignImportsUseCase";
import { GetOwnCampaignImportController } from "#src/modules/import-export/http/controller/GetOwnCampaignImportController";
import { GetOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/GetOwnCampaignImportUseCase";
import { UploadOwnCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadOwnCampaignImportPartController";
import { UploadOwnCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadOwnCampaignImportPartUseCase";
import { CompleteOwnCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteOwnCampaignImportUploadController";
import { CompleteOwnCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteOwnCampaignImportUploadUseCase";
import { ConfirmOwnCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmOwnCampaignImportController";
import { ConfirmOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmOwnCampaignImportUseCase";
import { DeleteOwnCampaignImportController } from "#src/modules/import-export/http/controller/DeleteOwnCampaignImportController";
import { DeleteOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteOwnCampaignImportUseCase";
import { registerOwnCampaignImportsRoutes } from "#src/modules/import-export/http/routes/v1/OwnCampaignImportsRoutes";
import { registerCampaignImportsRoutes } from "#src/modules/import-export/http/routes/v1/CampaignImportsRoutes";
import { CampaignImportRunner } from "#src/modules/import-export/imports/CampaignImportRunner";
import { CampaignImports, type ImportRecord, RULE_ASSET_TYPES } from "#src/modules/import-export/imports/CampaignImports";
import { campaignImportsPurge } from "#src/modules/import-export/purge/campaignImportsPurge";
import { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import { CompleteCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteCampaignImportUploadUseCase";
import { CompleteImportedContentUseCase } from "#src/modules/import-export/useCase/CompleteImportedContentUseCase";
import { ConfirmCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmCampaignImportUseCase";
import { ResumeCampaignImportController } from "#src/modules/import-export/http/controller/ResumeCampaignImportController";
import { ResumeOwnCampaignImportController } from "#src/modules/import-export/http/controller/ResumeOwnCampaignImportController";
import { ResumeCampaignImportUseCase } from "#src/modules/import-export/useCase/ResumeCampaignImportUseCase";
import { ResumeOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/ResumeOwnCampaignImportUseCase";
import { CreateCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateCampaignImportUseCase";
import { DeleteCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignImportUseCase";
import { GetCampaignImportTemplateUseCase } from "#src/modules/import-export/useCase/GetCampaignImportTemplateUseCase";
import { GetCampaignImportUseCase } from "#src/modules/import-export/useCase/GetCampaignImportUseCase";
import { ListCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListCampaignImportsUseCase";
import { ListCampaignImportTypesUseCase } from "#src/modules/import-export/useCase/ListCampaignImportTypesUseCase";
import { UploadCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadCampaignImportPartUseCase";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";
import { campaignExportsPurge } from "#src/modules/import-export/purge/campaignExportsPurge";
import { CampaignExportBuilder } from "#src/modules/import-export/service/CampaignExportBuilder";
import { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";
import { PackageInspector } from "#src/modules/import-export/service/PackageInspector";
import { PackageSnapshots } from "#src/modules/import-export/service/PackageSnapshots";
import { ContentUpdatesRepository } from "#src/modules/import-export/domain/repository/ContentUpdatesRepository";
import { OfferContentUpdateHandler } from "#src/modules/import-export/events/OfferContentUpdateHandler";
import type { ExportRecord } from "#src/modules/import-export/exports/CampaignExports";
import { ListContentOriginsController } from "#src/modules/import-export/http/controller/ListContentOriginsController";
import { ListContentUpdatesController } from "#src/modules/import-export/http/controller/ListContentUpdatesController";
import { StartContentUpdateController } from "#src/modules/import-export/http/controller/StartContentUpdateController";
import { ListOfficialEntriesController } from "#src/modules/import-export/http/controller/ListOfficialEntriesController";
import { ListOfficialEntriesUseCase } from "#src/modules/import-export/useCase/ListOfficialEntriesUseCase";
import { StartOfficialContentController } from "#src/modules/import-export/http/controller/StartOfficialContentController";
import { registerContentUpdatesRoutes } from "#src/modules/import-export/http/routes/v1/ContentUpdatesRoutes";
import { DatasetImportService } from "#src/modules/import-export/service/DatasetImportService";
import { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";
import { ListContentOriginsUseCase } from "#src/modules/import-export/useCase/ListContentOriginsUseCase";
import { ListContentUpdatesUseCase } from "#src/modules/import-export/useCase/ListContentUpdatesUseCase";
import { StartContentUpdateUseCase } from "#src/modules/import-export/useCase/StartContentUpdateUseCase";
import { StartOfficialContentUseCase } from "#src/modules/import-export/useCase/StartOfficialContentUseCase";
import { NOTIFICATIONS_MODULE_DEPENDENCIES, type NotificationsModuleDependencies } from "#src/modules/notifications/index";
import { DeleteCampaignExportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignExportUseCase";
import { CreateCampaignExportUseCase } from "#src/modules/import-export/useCase/CreateCampaignExportUseCase";
import { GetCampaignExportFileUseCase } from "#src/modules/import-export/useCase/GetCampaignExportFileUseCase";
import { GetCampaignExportLinkUseCase } from "#src/modules/import-export/useCase/GetCampaignExportLinkUseCase";
import { GetCampaignExportUseCase } from "#src/modules/import-export/useCase/GetCampaignExportUseCase";
import { ListCampaignExportsUseCase } from "#src/modules/import-export/useCase/ListCampaignExportsUseCase";
import { PreviewCampaignExportUseCase } from "#src/modules/import-export/useCase/PreviewCampaignExportUseCase";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";

/**
 * Where a ruleset's official package comes from: its workbench, without one (or for the workbench
 * itself, which starts from the content before it) the global rule content fitting it.
 */
async function officialWorkbenchOf(
  db: AppDatabase,
  campaigns: CampaignsModuleDependencies,
  rulesetId: string,
  forCampaignId: string | null,
): Promise<string | null> {
  const [workbench] = await campaigns.service.listWorkbenches(db, rulesetId);

  return workbench && workbench.id !== forCampaignId ? workbench.id : null;
}

/**
 * The official package of a ruleset as it is now: the rule content files of an export (with a
 * workbench its monsters and their stat blocks too) over the official content.
 */
async function officialData(
  db: AppDatabase,
  rulesetId: string,
  forCampaignId: string | null,
  campaigns: CampaignsModuleDependencies,
  imports: CampaignImports,
  builder: CampaignExportBuilder,
): Promise<{ data: Map<string, ExportRecord[]>; workbenchId: string | null }> {
  const workbenchId = await officialWorkbenchOf(db, campaigns, rulesetId, forCampaignId);
  const types = new Set<string>([...RULE_ASSET_TYPES, ...(workbenchId ? ["MONSTER"] : [])]);
  const files = new Set(imports.types().filter((type) => types.has(type.assetType)).map((type) => type.file));
  const assetIds = new Set(await imports.parts().content.listOfficialContent(db, rulesetId, workbenchId));

  if (workbenchId) files.add("actors");
  return { data: await builder.officialPackage(db, files, assetIds, workbenchId), workbenchId };
}

/**
 * The official package of a ruleset in the shape an import reads, for a ruleset without release:
 * the content as it is now (as JSON would bring it).
 */
async function officialPackage(data: Map<string, ExportRecord[]>): Promise<ImportArchive> {
  return {
    files: new Map([...data].map(([name, records]) => [name, JSON.parse(JSON.stringify(records)) as ImportRecord[]])),
    campaign: null,
    systemReferences: [],
    media: () => null,
    mediaPaths: () => [],
    close: async () => {},
  };
}

export const IMPORT_EXPORT_MODULE_DEPENDENCIES = "import-export.module.dependencies";

/**
 * For every module with rows of a campaign: register what it contributes to an export (files,
 * parts of the content's asset, media files, global references) or which tables stay out and why.
 */
export type ImportExportModuleDependencies = {
  exports: CampaignExports;
  /** Kinds of content an import can bring; the content kernel, tags and media provide their parts. */
  imports: CampaignImports;
  /** Marketplace packages: their frozen files in the export format, and adopting them as imports. */
  packages: {
    selection: PackageSnapshots["selection"];
    build: PackageSnapshots["build"];
    /** What a built package file holds and what each piece of content names (the admin website's review). */
    inspect: PackageInspector["inspect"];
    /** A built package file opened for reading its pictures and music (closed by the caller). */
    open: PackageInspector["open"];
    startImport: CampaignImportsService["startPackageImport"];
    /** Queues package versions chosen with a new campaign (in its create action), built one after another. */
    queueImports: CampaignImportsService["queuePackageImports"];
    /**
     * The newest history entry of the chosen content and everything going along with it: a library
     * entry built at an older one is behind its content.
     */
    sourceSequence(db: AppDatabase, campaignId: string, actorId: string, assetIds: readonly string[]): Promise<number>;
    /**
     * The rule content a package of the campaign brings of its own (copies of official content left
     * out, the adopting campaign takes its own): the chosen content's for a content package, the
     * campaign's for a whole campaign. Its rulesets decide the package's edition.
     */
    ownRuleContent(db: AppDatabase, input: { campaignId: string; actorId: string; kind: "CONTENT" | "CAMPAIGN"; assetIds: readonly string[] }): Promise<string[]>;
  };
  /** Where content was taken over from, so files of one campaign find the same content in another. */
  origins: {
    originsOf(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>>;
    copiesOf(db: AppDatabase, campaignId: string, originIds: readonly string[]): Promise<{ assetId: string; originAssetId: string }[]>;
    /** The package and version readable content came from, as dialogs name it; `withChanges` for game masters and editors. */
    describedOf: ContentUpdatesService["originsOfReadable"];
  };
  /** Datasets kept in step with files on this machine (`src/jobs/importContent.ts`). */
  datasets: { import: DatasetImportService["import"] };
  /**
   * Updates of what campaigns took over: the marketplace tells how its versions are found and
   * announces an approved one (in the approving action); the official module releases official versions.
   */
  updates: {
    registerPackageSource: ContentUpdatesService["registerPackageSource"];
    announce: ContentUpdatesService["announce"];
    release: ContentUpdatesService["release"];
    listReleases: ContentUpdatesService["listReleases"];
    releaseFile: ContentUpdatesService["releaseFile"];
    pendingChanges: ContentUpdatesService["pendingChanges"];
    findInstall: ContentUpdatesService["findInstallOf"];
    /** Which campaigns hold which marketplace packages (the viewer's "used in"). */
    campaignsHolding: ContentUpdatesService["campaignsHolding"];
    /** Starts updating an install to its newest version (an import, confirmed like any). */
    startUpdate(input: { campaignId: string; installId: string; actorId: string; now: Date }): Promise<CampaignImportRow>;
  };
};

/** Cleanup of exports past their week and of builds that never finished. */
const EXPORT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
/** Cleanup of imports past their time and of checks and writes that never finished. */
const IMPORT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
/** How often writes whose worker went silent are looked after. */
const IMPORT_WATCH_INTERVAL_MS = 60 * 1000;

async function registerImportExportModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("import-export", importExportPermissionDefinitions);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const storage = container.ports.storagePort;
  const exports = new CampaignExports();
  const builder = new CampaignExportBuilder(exports, storage);
  const service = new CampaignExportsService(
    container.db,
    container.transactionManager,
    new CampaignExportsRepository(),
    builder,
    storage,
    container.ports.realtime,
    container.ports.eventBus,
    campaigns.service,
    rulesets.service,
    { downloadUrlTtlSeconds: container.config.STORAGE_DOWNLOAD_URL_TTL_SECONDS },
  );

  exports.exclude({
    module: "import-export",
    tables: ["campaign_exports", "campaign_imports"],
    reason: "Export and import jobs themselves, no content",
  });
  exports.exclude({
    module: "import-export",
    tables: ["content_installs"],
    reason: "Which packages the campaign took over; a campaign built from the export holds copies of its own",
  });
  // Tables of modules below this one (they can't depend on it): who plays, and what the system notes.
  exports.exclude({
    module: "campaigns",
    tables: ["campaign_memberships", "kept_campaigns"],
    reason: "Members and the owner's plan choice belong to this campaign's people",
  });
  exports.exclude({ module: "campaigns", tables: ["campaign_support_accesses"], reason: "Administrators' support visits, a record of the operators" });
  exports.exclude({ module: "campaigns", tables: ["campaign_runtime_state"], reason: "Technical state of the campaign" });
  exports.exclude({ module: "history", tables: ["entity_change_events"], reason: "The history stays with the campaign" });
  exports.exclude({ module: "events", tables: ["event_outbox"], reason: "Messages still to deliver, no content" });
  exports.exclude({ module: "notifications", tables: ["notifications"], reason: "Letters to accounts" });
  container.ports.eventBus.register(new BuildCampaignExportHandler(service));
  container.schedules.register({
    name: "import-export.exports.cleanup",
    intervalMs: EXPORT_CLEANUP_INTERVAL_MS,
    run: (now) => service.cleanup(now),
  });
  campaigns.purge.register({ module: "import-export", purge: campaignExportsPurge(storage) });

  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const notifications = container.dependencies.require<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES);
  const imports = new CampaignImports();
  const importsRepository = new CampaignImportsRepository();
  const isDataFile = (name: string) => exports.files().some((file) => file.name === name);
  const updates = new ContentUpdatesService(
    container.db,
    container.transactionManager,
    new ContentUpdatesRepository(),
    importsRepository,
    storage,
    container.ports.eventBus,
    container.requirePort("history"),
    builder,
    imports,
    rulesets.service,
    campaigns.service,
    users.service,
    notifications.service,
    { port: container.ports.emailPort, frontendOrigin: container.config.FRONTEND_ORIGIN },
    isDataFile,
    (db, rulesetId) => officialData(db, rulesetId, null, campaigns, imports, builder),
  );
  const runner = new CampaignImportRunner(
    container.db,
    imports,
    importsRepository,
    new CompleteImportedContentUseCase(container.requirePort("history"), imports),
  );
  const libraryRulesets = async (db: AppDatabase, campaignId: string, ruleset: { code: string } | null) => {
    const target = await campaigns.service.findExportedCampaign(db, campaignId);

    if (target?.kind !== "LIBRARY") return undefined;
    const named = ruleset ? await rulesets.service.listSummaries(db, { code: ruleset.code }) : [];

    return [named[0]?.id ?? target.rulesetId];
  };
  const datasets = new DatasetImportService(
    container.db,
    runner,
    importsRepository,
    new ContentUpdatesRepository(),
    container.requirePort("history"),
    imports,
    libraryRulesets,
    isDataFile,
  );
  const importsService = new CampaignImportsService(
    container.db,
    container.transactionManager,
    importsRepository,
    storage,
    container.ports.realtime,
    container.ports.eventBus,
    campaigns.service,
    users.service,
    imports,
    runner,
    campaigns,
    isDataFile,
    libraryRulesets,
    {
      archive: async (db, rulesetId, campaignId, only) => {
        const { data: all, workbenchId } = await officialData(db, rulesetId, campaignId, campaigns, imports, builder);
        const data = new Map(narrowOfficial(all, only));

        if (workbenchId) await updates.shareMedia(data, workbenchId, null);
        return officialPackage(data);
      },
      count: async (db, rulesetId, campaignId) =>
        (
          await imports
            .parts()
            .content.listOfficialContent(db, rulesetId, await officialWorkbenchOf(db, campaigns, rulesetId, campaignId))
        ).length,
      entries: async (db, rulesetId, campaignId, kind) => {
        const workbenchId = await officialWorkbenchOf(db, campaigns, rulesetId, campaignId);
        const assetIds = new Set(await imports.parts().content.listOfficialContent(db, rulesetId, workbenchId));
        const records = (await builder.officialPackage(db, new Set([kind]), assetIds, workbenchId)).get(kind) ?? [];
        const ids = records.map((record) => record.assetId as string);
        const origins = await importsRepository.findOriginsOf(db, ids);
        const held = new Set(
          (await importsRepository.findByOrigins(db, campaignId, [...ids, ...origins.values()])).map((copy) => copy.originAssetId),
        );
        const isHeld = (id: string) => held.has(id) || held.has(origins.get(id) ?? "");

        return records
          .map((record) => {
            const asset = record.asset as { title: string; summary: string | null };
            return { assetId: record.assetId as string, name: asset.title, summary: asset.summary, held: isHeld(record.assetId as string) };
          })
          .sort((a, b) => a.name.localeCompare(b.name, "de"));
      },
    },
    updates,
    datasets,
    (key) => holdLockForKey(container.pool, key),
  );
  campaigns.registerCreateStep((tx, created) => importsService.startOfficialPackage(tx, created));
  // Campaigns an import is building are read-only until it is done.
  campaigns.registerImporting((campaignIds) => importsService.building(campaignIds));

  // Re-exports keep where content came from first, so importing it again finds it.
  exports.registerAssetPart({
    module: "import-export",
    key: "origin",
    tables: ["asset_origins"],
    async of(context, assetIds) {
      return importsRepository.findOriginsOf(context.db, assetIds);
    },
  });
  container.ports.eventBus.register(new CheckCampaignImportHandler(importsService));
  container.ports.eventBus.register(new ApplyCampaignImportHandler(importsService));
  container.ports.eventBus.register(new OfferContentUpdateHandler(updates));
  container.schedules.register({
    name: "import-export.imports.cleanup",
    intervalMs: IMPORT_CLEANUP_INTERVAL_MS,
    run: (now) => importsService.cleanup(now),
  });
  container.schedules.register({
    name: "import-export.imports.watch",
    intervalMs: IMPORT_WATCH_INTERVAL_MS,
    run: (now) => importsService.watch(now),
  });
  campaigns.purge.register({ module: "import-export.imports", purge: campaignImportsPurge(importsService) });
  container.accountErasure.register({ module: "import-export", erase: accountImportsErasure(importsService) });
  const snapshots = new PackageSnapshots(exports, imports, builder, importsRepository);
  const inspector = new PackageInspector(storage, imports, isDataFile);

  container.dependencies.set<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES, {
    exports,
    imports,
    packages: {
      selection: (db, campaignId, actorId, assetIds) => snapshots.selection(db, campaignId, actorId, assetIds),
      build: (input) => snapshots.build(input),
      inspect: (storageKey) => inspector.inspect(storageKey),
      open: (storageKey) => inspector.open(storageKey),
      startImport: (input) => importsService.startPackageImport(input),
      queueImports: (tx, input) => importsService.queuePackageImports(tx, input),
      sourceSequence: async (db, campaignId, actorId, assetIds) => {
        const { included } = await snapshots.selection(db, campaignId, actorId, assetIds);
        const sequences = await container.requirePort("history").latestAssetSequences(
          db,
          included.map((entry) => entry.assetId),
        );

        return Math.max(0, ...sequences.values());
      },
      ownRuleContent: async (db, input) => {
        if (input.kind === "CAMPAIGN") return importsRepository.listOwnContentOfTypes(db, input.campaignId, RULE_ASSET_TYPES);
        const { included } = await snapshots.selection(db, input.campaignId, input.actorId, input.assetIds);
        const ruleTypes: ReadonlySet<string> = new Set(RULE_ASSET_TYPES);

        return included.filter((entry) => ruleTypes.has(entry.assetType)).map((entry) => entry.assetId);
      },
    },
    origins: {
      originsOf: (db, assetIds) => importsRepository.findOriginsOf(db, assetIds),
      copiesOf: (db, campaignId, originIds) => importsRepository.findByOrigins(db, campaignId, originIds),
      describedOf: (campaignId, assetIds, withChanges) => updates.originsOfReadable(campaignId, assetIds, withChanges),
    },
    datasets: { import: (input) => datasets.import(input) },
    updates: {
      registerPackageSource: (source) => updates.registerPackageSource(source),
      announce: (tx, input) => updates.announce(tx, input),
      release: (input) => updates.release(input),
      listReleases: (rulesetId) => updates.listReleases(rulesetId),
      releaseFile: (releaseId) => updates.releaseFile(releaseId),
      pendingChanges: (rulesetId) => updates.pendingChanges(rulesetId),
      findInstall: (db, campaignId, sourceKind, sourceId) => updates.findInstallOf(db, campaignId, sourceKind, sourceId),
      campaignsHolding: (campaignIds, packageIds) => updates.campaignsHolding(campaignIds, packageIds),
      startUpdate: (input) =>
        updates.start(input, (file) =>
          importsService.startPackageImport({
            campaignId: input.campaignId,
            actorId: input.actorId,
            packageId: file.packageId,
            packageVersionId: file.packageVersionId,
            update: { installId: file.updateInstallId, officialReleaseId: file.officialReleaseId },
            storageKey: file.storageKey,
            sizeBytes: file.sizeBytes,
            fileName: file.fileName,
            now: input.now,
          }),
        ),
    },
  });

  app.register(async (exportApp) => {
    registerCampaignExportsRoutes(exportApp, {
      createCampaignExportController: new CreateCampaignExportController(
        new CreateCampaignExportUseCase(service, campaigns.service),
      ),
      listCampaignExportsController: new ListCampaignExportsController(new ListCampaignExportsUseCase(service)),
      getCampaignExportController: new GetCampaignExportController(new GetCampaignExportUseCase(service)),
      getCampaignExportLinkController: new GetCampaignExportLinkController(new GetCampaignExportLinkUseCase(service)),
      getCampaignExportFileController: new GetCampaignExportFileController(new GetCampaignExportFileUseCase(service)),
      previewCampaignExportController: new PreviewCampaignExportController(
        new PreviewCampaignExportUseCase(service, campaigns.service),
      ),
      deleteCampaignExportController: new DeleteCampaignExportController(new DeleteCampaignExportUseCase(service)),
    });
  });

  app.register(async (importApp) => {
    // Parts go straight to the storage, unread and not limited by the body limit: the service
    // checks their size against what the import announced.
    importApp.addContentTypeParser("application/octet-stream", (_request, payload, done) => {
      done(null, payload);
    });

    registerCampaignImportsRoutes(importApp, {
      listCampaignImportTypesController: new ListCampaignImportTypesController(new ListCampaignImportTypesUseCase(importsService)),
      getCampaignImportTemplateController: new GetCampaignImportTemplateController(
        new GetCampaignImportTemplateUseCase(importsService),
      ),
      createCampaignImportController: new CreateCampaignImportController(
        new CreateCampaignImportUseCase(importsService, campaigns.service),
      ),
      listCampaignImportsController: new ListCampaignImportsController(new ListCampaignImportsUseCase(importsService)),
      getCampaignImportController: new GetCampaignImportController(new GetCampaignImportUseCase(importsService)),
      uploadCampaignImportPartController: new UploadCampaignImportPartController(
        new UploadCampaignImportPartUseCase(importsService),
      ),
      completeCampaignImportUploadController: new CompleteCampaignImportUploadController(
        new CompleteCampaignImportUploadUseCase(importsService, campaigns.service),
      ),
      resumeCampaignImportController: new ResumeCampaignImportController(new ResumeCampaignImportUseCase(importsService, campaigns.service)),
      confirmCampaignImportController: new ConfirmCampaignImportController(
        new ConfirmCampaignImportUseCase(importsService, campaigns.service),
      ),
      deleteCampaignImportController: new DeleteCampaignImportController(new DeleteCampaignImportUseCase(importsService)),
    });
    registerContentUpdatesRoutes(importApp, {
      listContentUpdatesController: new ListContentUpdatesController(new ListContentUpdatesUseCase(updates)),
      startContentUpdateController: new StartContentUpdateController(
        new StartContentUpdateUseCase(updates, importsService, campaigns.service),
      ),
      startOfficialContentController: new StartOfficialContentController(
        new StartOfficialContentUseCase(updates, importsService, campaigns.service),
      ),
      listContentOriginsController: new ListContentOriginsController(new ListContentOriginsUseCase(updates)),
      listOfficialEntriesController: new ListOfficialEntriesController(new ListOfficialEntriesUseCase(importsService)),
    });
    registerOwnCampaignImportsRoutes(importApp, {
      createOwnCampaignImportController: new CreateOwnCampaignImportController(new CreateOwnCampaignImportUseCase(importsService, campaigns.service)),
      listOwnCampaignImportsController: new ListOwnCampaignImportsController(new ListOwnCampaignImportsUseCase(importsService, campaigns.service)),
      getOwnCampaignImportController: new GetOwnCampaignImportController(new GetOwnCampaignImportUseCase(importsService, campaigns.service)),
      uploadOwnCampaignImportPartController: new UploadOwnCampaignImportPartController(new UploadOwnCampaignImportPartUseCase(importsService, campaigns.service)),
      completeOwnCampaignImportUploadController: new CompleteOwnCampaignImportUploadController(new CompleteOwnCampaignImportUploadUseCase(importsService, campaigns.service)),
      confirmOwnCampaignImportController: new ConfirmOwnCampaignImportController(new ConfirmOwnCampaignImportUseCase(importsService, campaigns.service)),
      resumeOwnCampaignImportController: new ResumeOwnCampaignImportController(new ResumeOwnCampaignImportUseCase(importsService, campaigns.service)),
      deleteOwnCampaignImportController: new DeleteOwnCampaignImportController(new DeleteOwnCampaignImportUseCase(importsService, campaigns.service)),
    });
  });
}

/**
 * Campaigns as files: exports of a whole campaign as ZIP (built by the worker, kept a week), and
 * imports of one kind of content from such a ZIP or a filled-in template (checked and written by
 * the worker). Modules register their part of an export and their kinds of content through
 * `ImportExportModuleDependencies`; assets, tags and media provide their part of every import.
 */
export const importExportModule: AppModule = {
  name: "import-export",
  dependencies: ["system", "auth", "history", "users", "campaigns", "ruleset", "notifications"],
  register: registerImportExportModule,
};
