import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/**
 * Takes the official content over into a campaign created without it: an import of the newest
 * official version the worker checks right away, confirmed like any import.
 */
export class StartOfficialContentUseCase {
  constructor(
    private readonly updates: ContentUpdatesService,
    private readonly imports: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const rulesetId = context.campaign?.rulesetId;

    if (!rulesetId) throw new NotFoundError("Campaign not found");
    const now = new Date();
    const row = await this.updates.startOfficial({ campaignId: input.campaignId, rulesetId }, (file) =>
      this.imports.startPackageImport({
        campaignId: input.campaignId,
        actorId,
        packageId: null,
        packageVersionId: null,
        officialReleaseId: file.officialReleaseId,
        storageKey: file.storageKey,
        sizeBytes: file.sizeBytes,
        fileName: file.fileName,
        now,
      }),
    );

    return toCampaignImportResponse(row);
  }
}
