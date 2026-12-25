import type { RequestContext } from "#core/http/requestContext";
import type { AssetType } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** What official packages can be made of: one kind of content of a workbench or the official library (404 elsewhere). */
export class ListOfficialCandidatesUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, input: { campaignId: string; assetType: AssetType }) {
    this.official.assertAdministrator(context);

    return { data: await this.official.marketplace.official.candidates(input.campaignId, input.assetType) };
  }
}
