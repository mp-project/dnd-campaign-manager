import type { RequestContext } from "#core/http/requestContext";
import { NotFoundError } from "#core/error/http/index";
import { isSysAdminRole } from "#core/permissions/roles";
import {
  type ResponseAssetDto,
  toAssetFullResponse,
  toAssetPlayerResponse,
} from "#src/modules/assets/domain/dto/ResponseAssetDto";
import { AssetsService } from "#src/modules/assets/service/AssetsService";

export class GetAssetByIdUseCase {
  constructor(private readonly assetsService: AssetsService) {}

  async execute(
    context: RequestContext,
    assetId: string,
  ): Promise<ResponseAssetDto> {
    this.assetsService.assertAuthenticated(context);
    const asset = await this.assetsService.requireAsset(this.assetsService.db, assetId);
    const record = await this.assetsService.toRecord(this.assetsService.db, asset);

    if (isSysAdminRole(context.systemRole)) {
      // Content private to somebody else doesn't exist for administrators either.
      await this.assetsService.assertNotPrivateToOther(context.actorId, asset, this.assetsService.db);
      return toAssetFullResponse(record);
    }

    if (asset.scope === "SYSTEM") {
      if (asset.status !== "ACTIVE") {
        throw new NotFoundError("Asset not found");
      }

      return toAssetPlayerResponse(record);
    }

    const access = await this.assetsService
      .access(context, asset.campaignId as string)
      .catch((error: unknown) => {
        throw error instanceof NotFoundError ? new NotFoundError("Asset not found") : error;
      });

    await access.require("READ", asset);

    return access.isFullView ? toAssetFullResponse(record) : toAssetPlayerResponse(record);
  }
}
