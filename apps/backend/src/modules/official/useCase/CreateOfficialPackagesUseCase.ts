import type { RequestContext } from "#core/http/requestContext";
import type { CreateOfficialPackagesDto, ResponseOfficialPackagesDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/**
 * Makes official packages from content of a workbench or the official library, listed at once
 * (404 outside them; 409 `contentUnavailable`, `labelTaken`, `versionPending`).
 */
export class CreateOfficialPackagesUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, input: CreateOfficialPackagesDto): Promise<ResponseOfficialPackagesDto> {
    const actorId = this.official.assertAdministrator(context);
    const label = input.label ?? (await this.official.packageLabelOf(input.campaignId));

    return this.official.marketplace.official.generate(
      actorId,
      { campaignId: input.campaignId, assetIds: input.assetIds, label, together: input.together },
      new Date(),
    );
  }
}
