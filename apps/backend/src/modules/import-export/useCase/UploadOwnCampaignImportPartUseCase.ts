import type { Readable } from "node:stream";

import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ResponseCampaignImportPartDto } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** One part of the export's ZIP, in any order, sent again after a lost connection. */
export class UploadOwnCampaignImportPartUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { importId: string; partNumber: number; contentLength: number | null; stream: Readable },
  ): Promise<ResponseCampaignImportPartDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.requireOwnCampaignImport(actorId, input.importId, new Date());

    return this.service.uploadPart(row, input.partNumber, input.contentLength, input.stream);
  }
}
