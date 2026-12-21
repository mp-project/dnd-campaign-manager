import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Joins the parts; the worker reads what the export holds and the preview follows over realtime. */
export class CompleteOwnCampaignImportUploadUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { importId: string }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const now = new Date();
    const row = await this.service.requireOwnCampaignImport(actorId, input.importId, now);

    return toCampaignImportResponse(await this.service.completeUpload(row, actorId, now));
  }
}
