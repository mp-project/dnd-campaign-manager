import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { OfficialContentKind } from "#src/modules/import-export/imports/contentClosure";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/**
 * Takes the official content of the campaign's ruleset over, whole, one kind or chosen pieces of it: an import of
 * the newest official version (else of the content as it is now) the worker checks right away,
 * confirmed like any import.
 */
export class StartOfficialContentUseCase {
  constructor(
    private readonly updates: ContentUpdatesService,
    private readonly imports: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; kind: OfficialContentKind | null; assetIds: string[] | null },
  ): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const rulesetId = context.campaign?.rulesetId;

    if (!rulesetId) throw new NotFoundError("Campaign not found");
    const now = new Date();
    const row = await this.updates.startOfficial({ rulesetId, hasCurrent: () => this.imports.hasOfficialContent(rulesetId, input.campaignId) }, (file) =>
      this.imports.startPackageImport({
        campaignId: input.campaignId,
        actorId,
        packageId: null,
        packageVersionId: null,
        officialReleaseId: file.officialReleaseId,
        onlyKind: input.assetIds ? null : input.kind,
        onlyAssetIds: input.assetIds,
        storageKey: file.storageKey,
        sizeBytes: file.sizeBytes,
        fileName: file.fileName,
        now,
      }),
    );

    return toCampaignImportResponse(row);
  }
}
