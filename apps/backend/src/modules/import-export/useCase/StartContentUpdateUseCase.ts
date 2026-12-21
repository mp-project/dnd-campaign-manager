import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/**
 * Starts updating a package the campaign took over to its newest version: an import the worker
 * checks right away, compared per entry; confirmed like any import.
 */
export class StartContentUpdateUseCase {
  constructor(
    private readonly updates: ContentUpdatesService,
    private readonly imports: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; installId: string }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const row = await this.updates.start({ ...input, actorId, now }, (file) =>
      this.imports.startPackageImport({
        campaignId: input.campaignId,
        actorId,
        packageId: file.packageId,
        packageVersionId: file.packageVersionId,
        update: { installId: file.updateInstallId, officialReleaseId: file.officialReleaseId },
        storageKey: file.storageKey,
        sizeBytes: file.sizeBytes,
        fileName: file.fileName,
        now,
      }),
    );

    return toCampaignImportResponse(row);
  }
}
