import type { Readable } from "node:stream";

import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignImportPartDto } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** One part of the file, in any order, sent again after a lost connection. */
export class UploadCampaignImportPartUseCase {
  constructor(private readonly service: CampaignImportsService) {}

  async execute(
    _context: RequestContext,
    input: { campaignId: string; importId: string; partNumber: number; contentLength: number | null; stream: Readable },
  ): Promise<ResponseCampaignImportPartDto> {
    const row = await this.service.require(input.campaignId, input.importId, new Date());

    return this.service.uploadPart(row, input.partNumber, input.contentLength, input.stream);
  }
}
