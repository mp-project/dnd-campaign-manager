import { z } from "zod";

import type { AppModule } from "#core/app/moduleSystem";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { toAssetFullResponse } from "#src/modules/assets/domain/dto/ResponseAssetDto";
import { UpdateAssetMetadataSchema, type UpdateAssetMetadataDto } from "#src/modules/assets/domain/dto/UpdateAssetDto";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { ASSET_ACTIONS } from "#src/modules/assets/history/TrackedAsset";

type Assets = AssetsModuleDependencies["service"];
type Input = { assetId: string; command: UpdateAssetMetadataDto };

/**
 * Changes an asset's metadata through the kernel alone (`AssetsService.updateMetadata` in an
 * `asset.update` action), as a module's own update does with its write rule, for tests whose
 * assets have no module rows. The app has no such route: every kind of content changes through
 * its own.
 */
class AssetMetadataUseCase extends MutationUseCase<Input, unknown> {
  protected readonly action = ASSET_ACTIONS.update;

  constructor(
    history: HistoryPort,
    private readonly assets: Assets,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: Input): Promise<void> {
    await this.assets.assertCampaignWritableForAsset(input.assetId, (db) => this.authorize(context, input, db).then(() => undefined));
  }

  protected async authorize(context: RequestContext, input: Input, db: AppDatabase): Promise<Authorization> {
    const asset = await this.assets.requireAsset(db, input.assetId);
    await this.assets.assertNotPrivateToOther(context.actorId, asset, db);
    await this.assets.assertCanWrite(context, "EDIT", asset.campaignId, db, "Asset not found");
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: Input) {
    const { expectedVersion, ...patch } = input.command;
    const record = await this.assets.updateMetadata(scope, {
      actorId: context.actorId as string,
      assetId: input.assetId,
      expectedVersion,
      patch,
    });
    return { ...toAssetFullResponse(record), merged: record.merged };
  }
}

const params = z.object({ assetId: z.uuid() });

/** `PATCH /api/v1/test-assets/:assetId/metadata` (body like a module's asset fields, with `expectedVersion`). */
export const assetMetadataModule: AppModule = {
  name: "test-asset-metadata",
  dependencies: ["assets", "history"],
  register: (app, container) => {
    const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service;
    const update = new AssetMetadataUseCase(container.requirePort("history"), assets);

    app.patch(
      "/test-assets/:assetId/metadata",
      { config: { permission: { key: "assets.read" } }, schema: { params, body: UpdateAssetMetadataSchema } },
      async (request) => update.execute(request.requestContext, { ...(request.params as z.infer<typeof params>), command: request.body as UpdateAssetMetadataDto }),
    );
  },
};
