import { z } from "zod";

import type { AppModule } from "#core/app/moduleSystem";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { ASSET_ACTIONS } from "#src/modules/assets/history/TrackedAsset";

type Assets = AssetsModuleDependencies["service"];
type Input = { assetId: string; expectedVersion: number };

/**
 * Archives or restores an asset through the kernel alone, as a module's own archive or restore
 * would (its write rule, the kernel's guards and end-of-action checks), for tests whose assets
 * have no module rows. The app has no such route: every kind of content archives through its own.
 */
class AssetLifecycleUseCase extends MutationUseCase<Input, { status: string; version: number; updatedBy: string | null }> {
  constructor(
    history: HistoryPort,
    private readonly assets: Assets,
    protected readonly action: string,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: Input): Promise<void> {
    await this.assets.assertCampaignWritableForAsset(input.assetId, (db) => this.authorize(context, input, db).then(() => undefined));
  }

  protected async authorize(context: RequestContext, input: Input, db: AppDatabase): Promise<Authorization> {
    const asset = await this.assets.requireAsset(db, input.assetId);
    await this.assets.assertNotPrivateToOther(context.actorId, asset, db);
    await this.assets.assertCanWrite(context, "CHANGE_LIFECYCLE", asset.campaignId, db, "Asset not found");
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: Input) {
    const command = { assetId: input.assetId, expectedVersion: input.expectedVersion };
    const { asset } =
      this.action === ASSET_ACTIONS.archive ? await this.assets.archiveBase(scope, command) : await this.assets.restoreBase(scope, command);
    return { status: asset.status, version: asset.version, updatedBy: asset.updatedBy };
  }
}

const params = z.object({ assetId: z.uuid() });
const command = z.object({ expectedVersion: z.coerce.number().int() });

/** `DELETE /api/v1/test-assets/:assetId?expectedVersion=` and `POST …/:assetId/restore` (body `expectedVersion`). */
export const assetLifecycleModule: AppModule = {
  name: "test-asset-lifecycle",
  dependencies: ["assets", "history"],
  register: (app, container) => {
    const history = container.requirePort("history");
    const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service;
    const archive = new AssetLifecycleUseCase(history, assets, ASSET_ACTIONS.archive);
    const restore = new AssetLifecycleUseCase(history, assets, ASSET_ACTIONS.restore);
    const config = { permission: { key: "assets.read" } };

    app.delete("/test-assets/:assetId", { config }, async (request) => {
      const { assetId } = params.parse(request.params);
      return archive.execute(request.requestContext, { assetId, ...command.parse(request.query) });
    });
    app.post("/test-assets/:assetId/restore", { config }, async (request) => {
      const { assetId } = params.parse(request.params);
      return restore.execute(request.requestContext, { assetId, ...command.parse(request.body) });
    });
  },
};
