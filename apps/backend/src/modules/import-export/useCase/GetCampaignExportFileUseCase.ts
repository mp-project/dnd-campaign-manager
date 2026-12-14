import type { Readable } from "node:stream";

import type { RequestContext } from "#core/http/requestContext";
import type { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";

/** A finished export's file through the API, where storage hands out no links (local development). */
export class GetCampaignExportFileUseCase {
  constructor(private readonly service: CampaignExportsService) {}

  execute(
    _context: RequestContext,
    input: { campaignId: string; exportId: string },
  ): Promise<{ stream: Readable; headers: Record<string, string> }> {
    return this.service.file(input.campaignId, input.exportId, new Date());
  }
}
