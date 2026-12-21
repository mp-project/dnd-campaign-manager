import { contentViewOf } from "#core/content/viewer";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { ResponseContentOriginsDto } from "#src/modules/import-export/domain/dto/ResponseContentUpdateDto";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/**
 * Where content of the campaign came from (official package or marketplace package, with the
 * version); game masters and editors also learn whether the campaign changed it since.
 */
export class ListContentOriginsUseCase {
  constructor(private readonly service: ContentUpdatesService) {}

  async execute(context: RequestContext, input: { campaignId: string; assetIds: string[] }): Promise<ResponseContentOriginsDto> {
    const fullView = contentViewOf({ isAdmin: isSysAdminRole(context.systemRole), campaignRole: context.campaign?.campaignRole ?? null }) === "FULL";

    return { data: await this.service.origins(context, input.campaignId, input.assetIds, fullView) };
  }
}
